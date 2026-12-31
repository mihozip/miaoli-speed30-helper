import {deadlineStatus,parseDate} from '../shared/utils.js';
import {classifyStatus} from '../adapters/miaoli-speed30/workflow.js';
const el=id=>document.getElementById(id);let items=[],filtered=[];
async function message(type){return chrome.runtime.sendMessage({type});}
function stat(name,value){const div=document.createElement('div');div.textContent=`${name}：${value??'尚未支援'}`;return div;}
function render(){
  const q=el('search').value.trim(),agency=el('agency').value.trim(),category=el('category').value;
  filtered=items.filter(d=>(!q||d.subject?.includes(q))&&(!agency||d.agency?.includes(agency))&&(!category||d.category===category));
  if(el('sort').value==='deadline')filtered.sort((a,b)=>(parseDate(a.deadline)?.getTime()??Infinity)-(parseDate(b.deadline)?.getTime()??Infinity));
  const list=el('documents');list.replaceChildren();
  if(!filtered.length){list.textContent='目前沒有可顯示的公文。';return;}
  for(const d of filtered.slice(0,100)){
    const row=document.createElement('div');row.className='doc';
    const mark=document.createElement('button');mark.className='mark secondary';mark.textContent=d.marked?'★ 關注':'☆ 關注';mark.setAttribute('aria-label',`${d.subject} 關注標記`);mark.onclick=async()=>{d.marked=!d.marked;mark.textContent=d.marked?'★ 關注':'☆ 關注';await chrome.storage.session.set({speed30Marks:Object.fromEntries(items.filter(x=>x.marked).map(x=>[x.id,true]))});};
    const title=document.createElement('strong');title.textContent=d.subject||'未提供主旨';
    const sub=document.createElement('small');const status=deadlineStatus(d.deadline);sub.textContent=`${d.agency||'機關未提供'}｜${d.deadline||'無期限'}｜${status.label}`;sub.className=`status ${status.code}`;
    row.append(title,sub,mark);list.append(row);
  }
}
async function refresh(){
  const [s,d,marks]=await Promise.all([message('GET_TODAY_STATUS'),message('GET_DOCUMENTS'),chrome.storage.session.get('speed30Marks')]);
  if(s?.ok){el('morning').textContent=s.result.morning.checked?`已檢查 ${s.result.morning.lastTime}`:'尚未檢查';el('afternoon').textContent=s.result.afternoon.checked?`已檢查 ${s.result.afternoon.lastTime}`:'尚未檢查';el('log').textContent=s.result.events.map(x=>`${x.localTime} ${x.source==='page_visit'?'進入公文系統':'背景檢查成功'}`).join('｜')||'尚無紀錄';}
  items=d?.result?.items||[];for(const item of items)item.marked=!!marks.speed30Marks?.[item.id];
  const hasList=!!d?.result?.at;
  el('todoCount').textContent=hasList?String(items.length):'尚未支援';
  el('lastUpdate').textContent=d?.result?.at?`最後更新：${new Date(d.result.at).toLocaleString('zh-TW')}`:'尚無清單資料；可手動背景讀取待辦數量。';
  const counts={todo:0,countersign:0,approval:0,archive:0};for(const item of items){const s=classifyStatus(item.status);if(s)counts[s]++;}
  const stats=el('stats');stats.replaceChildren();
  for(const [name,value] of [['未處理',hasList?counts.todo:null],['待會辦',hasList?counts.countersign:null],['待決行',hasList?counts.approval:null],['待歸檔',hasList?counts.archive:null],['即將到期',hasList?items.filter(x=>deadlineStatus(x.deadline).code==='soon').length:null],['已逾期',hasList?items.filter(x=>deadlineStatus(x.deadline).code==='overdue').length:null]])stats.append(stat(name,value));
  const select=el('category');select.replaceChildren(new Option('全部類別',''),...[...new Set(items.map(x=>x.category).filter(Boolean))].map(x=>new Option(x,x)));render();
}
el('probe').onclick=async()=>{el('probe').disabled=true;try{const r=await message('BACKGROUND_TODO_PROBE'),x=r?.result||{};el('probeStatus').textContent=x.sessionAlive===false?'Session 已失效，請重新登入。':x.countParsed?`目前待辦數量：${x.count}`:x.success?'背景連線成功，數量尚未支援。':'背景查詢未成功；請於原站確認。';await refresh();if(x.countParsed)el('todoCount').textContent=String(x.count);}catch(e){el('probeStatus').textContent=String(e);}finally{el('probe').disabled=false;}};
el('refresh').onclick=refresh;el('test').onclick=()=>message('TEST_REMINDER');el('copy').onclick=()=>navigator.clipboard.writeText(filtered.map(d=>`${d.subject||''}\t${d.agency||''}\t${d.deadline||''}`).join('\n'));
for(const id of ['search','agency','category','sort'])el(id).addEventListener(id==='sort'||id==='category'?'change':'input',render);
refresh();
