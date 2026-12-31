
const BASE = "https://od30.miaoli.gov.tw";
const LOG_KEY = "speed30CheckLog";
const NOTIFY_KEY = "speed30ReminderSent";

function dateKey(d=new Date()){
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function minuteOfDay(d=new Date()){ return d.getHours()*60+d.getMinutes(); }
function isWeekday(d=new Date()){ const x=d.getDay(); return x>=1 && x<=5; }
function periodOf(d=new Date()){
  const m=minuteOfDay(d);
  if(m>=480 && m<720) return "morning";
  if(m>=720 && m<960) return "afternoon";
  return "other";
}

async function recordCheck(source, extra={}){
  const now=new Date(), key=dateKey(now);
  const o=await chrome.storage.local.get(LOG_KEY);
  const log=o[LOG_KEY]||{};
  const day=log[key]||{events:[]};
  day.events.push({
    at:now.toISOString(),
    localTime:now.toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}),
    period:periodOf(now), source, ...extra
  });
  day.events=day.events.slice(-50);
  log[key]=day;
  const keys=Object.keys(log).sort();
  while(keys.length>30) delete log[keys.shift()];
  await chrome.storage.local.set({[LOG_KEY]:log});
}

async function hasCheck(key,start,end){
  const o=await chrome.storage.local.get(LOG_KEY);
  const ev=o[LOG_KEY]?.[key]?.events||[];
  return ev.some(e=>{
    const d=new Date(e.at), m=d.getHours()*60+d.getMinutes();
    return m>=start && m<end;
  });
}

async function sentAlready(key,period){
  const o=await chrome.storage.local.get(NOTIFY_KEY);
  return !!(o[NOTIFY_KEY]||{})[`${key}:${period}`];
}
async function markSent(key,period){
  const o=await chrome.storage.local.get(NOTIFY_KEY);
  const sent=o[NOTIFY_KEY]||{};
  sent[`${key}:${period}`]=true;
  await chrome.storage.local.set({[NOTIFY_KEY]:sent});
}

async function notifyIfMissed(period){
  const now=new Date();
  if(!isWeekday(now)) return;
  const key=dateKey(now);
  const cfg=period==="morning"
    ? {start:480,end:720,title:"上午還沒檢查公文",msg:"08:00–12:00 尚未偵測到 SPEED30 登入或成功檢查，記得確認公文。"}
    : {start:720,end:960,title:"下午還沒檢查公文",msg:"12:00–16:00 尚未偵測到 SPEED30 登入或成功檢查，記得再確認一次公文。"};
  if(await sentAlready(key,period)) return;
  if(await hasCheck(key,cfg.start,cfg.end)) return;
  await chrome.notifications.create(`speed30-${key}-${period}`,{
    type:"basic",
    iconUrl:"icon128.png",
    title:cfg.title,
    message:cfg.msg,
    priority:1
  });
  await markSent(key,period);
}

function nextLocal(hour){
  const now=new Date(), d=new Date(now);
  d.setHours(hour,0,0,0);
  if(d<=now) d.setDate(d.getDate()+1);
  return d.getTime();
}
async function ensureAlarms(){
  await chrome.alarms.clear("speed30-morning-reminder");
  await chrome.alarms.clear("speed30-afternoon-reminder");
  chrome.alarms.create("speed30-morning-reminder",{when:nextLocal(12),periodInMinutes:1440});
  chrome.alarms.create("speed30-afternoon-reminder",{when:nextLocal(16),periodInMinutes:1440});
}
chrome.runtime.onInstalled.addListener(ensureAlarms);
chrome.runtime.onStartup.addListener(async()=>{
  await ensureAlarms();
  const now=new Date(), m=minuteOfDay(now);
  if(isWeekday(now) && m>=720) await notifyIfMissed("morning");
  if(isWeekday(now) && m>=960) await notifyIfMissed("afternoon");
});
chrome.alarms.onAlarm.addListener(async a=>{
  if(a.name==="speed30-morning-reminder") await notifyIfMissed("morning");
  if(a.name==="speed30-afternoon-reminder") await notifyIfMissed("afternoon");
});
chrome.notifications.onClicked.addListener(()=>{
  chrome.tabs.create({url:"https://od30.miaoli.gov.tw/SPEED30/"});
});

async function fetchSpeed(path){
  const r=await fetch(path.startsWith("http")?path:BASE+path,{
    method:"GET",
    credentials:"include",
    redirect:"follow",
    cache:"no-store",
    headers:{
      "X-Requested-With":"XMLHttpRequest",
      "Accept":"text/html,application/json,text/plain,*/*"
    }
  });
  return {
    ok:r.ok,status:r.status,url:r.url,
    contentType:r.headers.get("content-type")||"",
    text:await r.text()
  };
}
function firstMatch(text, patterns){
  for(const p of patterns){ const m=String(text||"").match(p); if(m) return m[1]; }
  return null;
}
function stripHtml(s){
  return String(s||"").replace(/<script[\s\S]*?<\/script>/gi," ")
    .replace(/<style[\s\S]*?<\/style>/gi," ")
    .replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
}
function parseCount(text,ct){
  const raw=String(text||"").trim();
  if(/json/i.test(ct)){
    try{
      const d=JSON.parse(raw);
      if(typeof d==="number") return d;
      if(typeof d==="string" && /^\d+$/.test(d.trim())) return Number(d);
      for(const v of [d?.count,d?.Count,d?.total,d?.Total,d?.data,d?.Data]){
        if(typeof v==="number") return v;
        if(typeof v==="string" && /^\d+$/.test(v.trim())) return Number(v);
      }
    }catch(_){}
  }
  const p=stripHtml(raw);
  if(/^\d+$/.test(p)) return Number(p);
  return null;
}
function looksLikeLogin(text,url){
  const t=String(text||""), u=String(url||"");
  if(/login|signin|openid/i.test(u)) return true;
  if(/ToDoCaseHandling|CaseHandlingWaitForAccept|data-speed-funcid/i.test(t)) return false;
  return [/登入/,/自然人憑證/,/OpenID/i].filter(re=>re.test(t)).length>=2;
}
async function backgroundTodoProbe(){
  let home=null, steps=[];
  for(const path of ["/SPEED30/","/SPEED30/Home/"]){
    try{
      const r=await fetchSpeed(path);
      steps.push({name:`讀取 ${path}`,ok:r.ok,status:r.status});
      if(r.ok&&r.text){ home=r; if(/ToDoCaseHandling|data-speed-funcid/i.test(r.text)) break; }
    }catch(e){ steps.push({name:`讀取 ${path}`,ok:false,error:String(e)}); }
  }
  if(!home) return {success:false,stage:"home",steps};
  if(looksLikeLogin(home.text,home.url)) return {success:false,stage:"session",sessionAlive:false,steps};

  const todoCountPath=firstMatch(home.text,[
    /data-speed-badge=["']([^"']*\/ToDoCaseHandling\/ToDoCount\/[^"']+)["']/i,
    /["']([^"']*\/CaseHandling\/ToDoCaseHandling\/ToDoCount\/[^"']+)["']/i
  ]);
  steps.push({name:"尋找待辦數量端點",ok:!!todoCountPath});
  if(!todoCountPath) return {success:false,stage:"discover",sessionAlive:true,steps};

  const r=await fetchSpeed(todoCountPath);
  steps.push({name:"背景讀取待辦數量",ok:r.ok,status:r.status});
  if(looksLikeLogin(r.text,r.url)) return {success:false,stage:"session",sessionAlive:false,steps};

  const count=parseCount(r.text,r.contentType);
  if(r.ok) await recordCheck("background_probe",{todoCount:count});
  return {
    success:r.ok,stage:"done",sessionAlive:true,count,
    countParsed:count!==null,contentType:r.contentType,steps
  };
}

async function getTodayStatus(){
  const now=new Date(), key=dateKey(now);
  const o=await chrome.storage.local.get(LOG_KEY);
  const ev=o[LOG_KEY]?.[key]?.events||[];
  const between=(a,b)=>ev.filter(e=>{
    const d=new Date(e.at),m=d.getHours()*60+d.getMinutes();
    return m>=a&&m<b;
  });
  const am=between(480,720), pm=between(720,960);
  return {
    weekday:isWeekday(now),
    morning:{checked:am.length>0,lastTime:am.at(-1)?.localTime||null},
    afternoon:{checked:pm.length>0,lastTime:pm.at(-1)?.localTime||null},
    events:ev.slice(-10).reverse()
  };
}

chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
  (async()=>{
    if(msg?.type==="SPEED30_AUTH_VISIT"){
      await recordCheck("page_visit",{path:msg.path||""});
      sendResponse({ok:true}); return;
    }
    if(msg?.type==="BACKGROUND_TODO_PROBE"){
      sendResponse({ok:true,result:await backgroundTodoProbe()}); return;
    }
    if(msg?.type==="GET_TODAY_STATUS"){
      sendResponse({ok:true,result:await getTodayStatus()}); return;
    }
    if(msg?.type==="TEST_REMINDER"){
      await chrome.notifications.create(`speed30-test-${Date.now()}`,{
        type:"basic",iconUrl:"icon128.png",
        title:"SPEED30 公文小助手測試",
        message:"提醒功能正常。",priority:1
      });
      sendResponse({ok:true}); return;
    }
  })().catch(e=>sendResponse({ok:false,error:String(e)}));
  return true;
});
