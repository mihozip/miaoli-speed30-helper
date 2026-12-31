import {ensureAlarms,notifyIfMissed} from './scheduler.js';
import {backgroundTodoProbe} from './probe.js';
import {recordCheck,todayStatus,setDocuments,getDocuments,clearDocuments} from '../shared/storage.js';
import {BASE} from '../shared/constants.js';
chrome.runtime.onInstalled.addListener(ensureAlarms);
chrome.runtime.onStartup.addListener(async()=>{await ensureAlarms();const now=new Date(),m=now.getHours()*60+now.getMinutes();if(m>=720)await notifyIfMissed('morning',now);if(m>=960)await notifyIfMissed('afternoon',now);});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='speed30-morning-reminder')notifyIfMissed('morning');if(a.name==='speed30-afternoon-reminder')notifyIfMissed('afternoon');});
chrome.notifications.onClicked.addListener(()=>chrome.tabs.create({url:`${BASE}/SPEED30/`}));
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  (async()=>{
    switch(msg?.type){
      case 'SPEED30_AUTH_VISIT': if(sender.tab?.url?.startsWith(`${BASE}/SPEED30/`))await recordCheck('page_visit');return {ok:true};
      case 'SPEED30_DOCUMENTS': if(!sender.tab?.url?.startsWith(`${BASE}/SPEED30/`))throw Error('來源不符'); await setDocuments(Array.isArray(msg.items)?msg.items.slice(0,500):[]);return {ok:true};
      case 'SPEED30_LOGOUT': await clearDocuments();return {ok:true};
      case 'GET_DOCUMENTS': return {ok:true,result:await getDocuments()};
      case 'REFRESH_DOCUMENTS': {
        const tabs=(await chrome.tabs.query({url:`${BASE}/SPEED30/*`})).sort((a,b)=>Number(b.active)-Number(a.active));
        for(const tab of tabs){try{const result=await chrome.tabs.sendMessage(tab.id,{type:'SPEED30_READ_VISIBLE_GRID'});if(result?.ok){await setDocuments(result.items);return {ok:true,count:result.items.length};}}catch{}}
        return {ok:false,error:'找不到目前可讀取的公文清單畫面。'};
      }
      case 'GET_PAGE_DIAGNOSTICS': {
        const tabs=(await chrome.tabs.query({url:`${BASE}/SPEED30/*`})).sort((a,b)=>Number(b.active)-Number(a.active));
        for(const tab of tabs){try{const result=await chrome.tabs.sendMessage(tab.id,{type:'SPEED30_DIAGNOSTICS'});if(result?.ok)return result;}catch{}}
        return {ok:false,error:'找不到可診斷的公文畫面。'};
      }
      case 'GET_TODAY_STATUS':return {ok:true,result:await todayStatus()};
      case 'BACKGROUND_TODO_PROBE':return {ok:true,result:await backgroundTodoProbe()};
      case 'TEST_REMINDER':await chrome.notifications.create(`speed30-test-${Date.now()}`,{type:'basic',iconUrl:'assets/icon128.png',title:'SPEED30 公文小助手測試',message:'提醒功能正常。',priority:1});return {ok:true};
      case 'OPEN_CONVERTER':await chrome.tabs.create({url:chrome.runtime.getURL('converter/index.html')});return {ok:true};
      case 'OPEN_ARCHIVE_ITEM': {
        const id=String(msg.id||'');if(!id||id.length>100)throw Error('公文識別碼不正確');
        const tabs=await chrome.tabs.query({url:`${BASE}/SPEED30/*`});
        for(const tab of tabs){try{const r=await chrome.tabs.sendMessage(tab.id,{type:'SPEED30_OPEN_VISIBLE_ITEM',id});if(r?.ok){await chrome.tabs.update(tab.id,{active:true});return r;}}catch{}}
        return {ok:false,error:'目前頁面找不到這筆公文；請在原站換頁後重試。'};
      }
      default:return {ok:false,error:'未知操作'};
    }
  })().then(respond).catch(e=>respond({ok:false,error:String(e)}));return true;
});
