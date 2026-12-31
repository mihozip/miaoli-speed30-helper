import {dateKey,minuteOfDay,isWeekday} from '../shared/utils.js';
import {LOG_KEY,NOTIFY_KEY} from '../shared/constants.js';
export function nextLocal(hour,now=new Date()) {const d=new Date(now);d.setHours(hour,0,0,0);if(d<=now)d.setDate(d.getDate()+1);return d.getTime();}
export async function ensureAlarms() {
  await chrome.alarms.clear('speed30-morning-reminder');
  await chrome.alarms.clear('speed30-afternoon-reminder');
  await chrome.alarms.clear('speed30-update-check');
  chrome.alarms.create('speed30-morning-reminder',{when:nextLocal(12),periodInMinutes:1440});
  chrome.alarms.create('speed30-afternoon-reminder',{when:nextLocal(16),periodInMinutes:1440});
  chrome.alarms.create('speed30-update-check',{delayInMinutes:5,periodInMinutes:1440});
}
export async function notifyIfMissed(period,now=new Date()) {
  if(!isWeekday(now))return false;
  const key=dateKey(now), o=await chrome.storage.local.get([LOG_KEY,NOTIFY_KEY]), sent=o[NOTIFY_KEY]||{};
  if(sent[`${key}:${period}`])return false;
  const [start,end]=period==='morning'?[480,720]:[720,960];
  const ev=o[LOG_KEY]?.[key]?.events||[];
  if(ev.some(e=>{const m=minuteOfDay(new Date(e.at));return m>=start&&m<end;}))return false;
  await chrome.notifications.create(`speed30-${key}-${period}`,{type:'basic',iconUrl:'assets/icon128.png',title:period==='morning'?'上午還沒檢查公文':'下午還沒檢查公文',message:`${period==='morning'?'08:00–12:00':'12:00–16:00'} 尚未偵測到 SPEED30 登入或成功檢查，記得確認公文。`,priority:1});
  sent[`${key}:${period}`]=true; await chrome.storage.local.set({[NOTIFY_KEY]:sent}); return true;
}
