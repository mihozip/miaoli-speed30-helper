
const el=id=>document.getElementById(id);
function setPeriod(id,timeId,obj){
  el(id).textContent=obj.checked?"✅ 已檢查":"○ 尚未檢查";
  el(id).className="period-status "+(obj.checked?"ok":"warn");
  el(timeId).textContent=obj.checked?`最近 ${obj.lastTime}`:"尚無紀錄";
}
async function refresh(){
  const r=await chrome.runtime.sendMessage({type:"GET_TODAY_STATUS"});
  if(!r?.ok)return;
  const s=r.result;
  setPeriod("morningStatus","morningTime",s.morning);
  setPeriod("afternoonStatus","afternoonTime",s.afternoon);
  el("workday").textContent=s.weekday?"週一至週五工作日":"非平日";
  el("workday").className="value "+(s.weekday?"ok":"");
  el("log").innerHTML=s.events?.length?s.events.map(e=>{
    const src=e.source==="page_visit"?"進入 SPEED30":"背景檢查成功";
    const c=e.todoCount===null||e.todoCount===undefined?"":`｜待辦 ${e.todoCount}`;
    return `<div class="log-item">${e.localTime}｜${src}${c}</div>`;
  }).join(""):'<div class="muted">尚無紀錄</div>';
}
el("probe").addEventListener("click",async()=>{
  const b=el("probe");b.disabled=true;b.textContent="背景檢查中…";
  try{
    const r=await chrome.runtime.sendMessage({type:"BACKGROUND_TODO_PROBE"});
    const x=r.result||{};
    el("session").textContent=x.sessionAlive===false?"❌ 已登出":x.sessionAlive?"✅ 可用":"未確認";
    el("session").className="value "+(x.sessionAlive?"ok":"bad");
    if(x.countParsed){el("todoCount").textContent=String(x.count);el("todoCaption").textContent="目前待辦數量";}
    else if(x.success){el("todoCount").textContent="✅";el("todoCaption").textContent="背景連線成功";}
    else{el("todoCount").textContent="🔐";el("todoCaption").textContent="請重新登入 SPEED30";}
    await refresh();
  }finally{b.disabled=false;b.textContent="背景讀取待辦";}
});
el("test").addEventListener("click",()=>chrome.runtime.sendMessage({type:"TEST_REMINDER"}));
refresh();
