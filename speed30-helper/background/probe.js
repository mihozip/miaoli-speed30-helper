import {BASE} from '../shared/constants.js';
import {recordCheck,clearDocuments} from '../shared/storage.js';
export function looksLikeLogin(body,url='') {
  if(/login|signin|openid/i.test(url))return true;
  if(/ToDoCaseHandling|CaseHandlingWaitForAccept|data-speed-funcid/i.test(body))return false;
  return [/登入/,/自然人憑證/,/OpenID/i].filter(re=>re.test(body)).length>=2;
}
export function parseCount(body,ct='') {
  const raw=String(body||'').trim();
  if(/json/i.test(ct)){try{const d=JSON.parse(raw);for(const v of [d,d?.count,d?.Count,d?.total,d?.Total,d?.data,d?.Data])if(typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&/^\d+$/.test(v.trim()))return Number(v);}catch{}}
  const stripped=raw.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').trim();
  return /^\d+$/.test(stripped)?Number(stripped):null;
}
async function fetchSpeed(path) {
  const url=new URL(path,BASE); if(url.origin!==BASE||!url.pathname.startsWith('/SPEED30/'))throw Error('端點不在允許範圍');
  const r=await fetch(url.href,{method:'GET',credentials:'include',redirect:'follow',cache:'no-store',headers:{'X-Requested-With':'XMLHttpRequest','Accept':'text/html,application/json,text/plain,*/*'}});
  return {ok:r.ok,status:r.status,url:r.url,contentType:r.headers.get('content-type')||'',text:await r.text()};
}
export async function backgroundTodoProbe() {
  let home=null;const steps=[];
  for(const path of ['/SPEED30/','/SPEED30/Home/']){try{const r=await fetchSpeed(path);steps.push({name:`讀取 ${path}`,ok:r.ok,status:r.status});if(r.ok&&r.text){home=r;if(/ToDoCaseHandling|data-speed-funcid/i.test(r.text))break;}}catch(e){steps.push({name:`讀取 ${path}`,ok:false,error:String(e)});}}
  if(!home)return {success:false,stage:'home',steps};
  if(looksLikeLogin(home.text,home.url)){await clearDocuments();return {success:false,stage:'session',sessionAlive:false,steps};}
  const match=home.text.match(/data-speed-badge=["']([^"']*\/ToDoCaseHandling\/ToDoCount\/[^"']+)["']/i)||home.text.match(/["']([^"']*\/CaseHandling\/ToDoCaseHandling\/ToDoCount\/[^"']+)["']/i);
  if(!match)return {success:false,stage:'discover',sessionAlive:true,steps};
  let r;try{r=await fetchSpeed(match[1]);}catch(e){return {success:false,stage:'endpoint',sessionAlive:true,steps:[...steps,{name:'讀取待辦數量',ok:false,error:String(e)}]};}
  if(looksLikeLogin(r.text,r.url)){await clearDocuments();return {success:false,stage:'session',sessionAlive:false,steps};}
  const count=parseCount(r.text,r.contentType);if(r.ok)await recordCheck('background_probe',{todoCount:count});
  return {success:r.ok,stage:'done',sessionAlive:true,count,countParsed:count!==null,steps};
}
