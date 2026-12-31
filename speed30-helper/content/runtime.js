import {opinionField} from '../adapters/miaoli-speed30/editor.js';
import {pageState,isEditorPage} from './page-detector.js';
import {readGrid,getGrid,inspectGrid} from '../adapters/miaoli-speed30/grid.js';
import {openDocument} from '../adapters/miaoli-speed30/workflow.js';
import {mountToolbar} from './toolbar.js';
let lastState='',lastSignature='',timer=null;
function update(){
  const state=pageState();
  if(state==='logged-out'){
    if(lastState!=='logged-out')chrome.runtime.sendMessage({type:'SPEED30_LOGOUT'}).catch(()=>{});
    document.getElementById('speed30-helper-host')?.remove();lastState=state;lastSignature='';return;
  }
  if(window===top&&state!=='unknown'&&(lastState==='unknown'||lastState==='logged-out'||!lastState))chrome.runtime.sendMessage({type:'SPEED30_AUTH_VISIT'}).catch(()=>{});
  if(state==='list'){
    const docs=readGrid();const signature=JSON.stringify(docs);
    if(signature!==lastSignature){lastSignature=signature;chrome.runtime.sendMessage({type:'SPEED30_DOCUMENTS',items:docs}).catch(()=>{});}
  }
  if(isEditorPage())mountToolbar();
  else document.getElementById('speed30-helper-host')?.remove();
  lastState=state;
}
function schedule(){
  if(timer===null)timer=setTimeout(()=>{timer=null;update();},200);
}
const observer=new MutationObserver(schedule);observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden']});
window.navigation?.addEventListener('currententrychange',schedule);
window.addEventListener('popstate',schedule);
update();
chrome.runtime.onMessage.addListener((msg,_sender,respond)=>{
  if(msg?.type==='SPEED30_READ_VISIBLE_GRID'){
    const items=readGrid();if(items!==null)respond({ok:true,items});return;
  }
  if(msg?.type==='SPEED30_DIAGNOSTICS'){
    const grid=inspectGrid();if(grid.found||isEditorPage())respond({ok:true,page:isEditorPage()?'editor':pageState(),grid,editor:{opinionCandidate:!!opinionField(),textareas:document.querySelectorAll('textarea').length,contentEditable:document.querySelectorAll('[contenteditable="true"]').length,hasTxtMemo:!!document.querySelector('#txtMemo'),hasInputElem:!!document.querySelector('#input_elem')},frames:document.querySelectorAll('iframe').length});return;
  }
  if(msg?.type!=='SPEED30_OPEN_VISIBLE_ITEM')return;
  const grid=getGrid(),docs=readGrid(),rows=[...(grid?.querySelectorAll('.k-grid-content tbody > tr, tbody > tr')||[])].filter(r=>!r.classList.contains('k-grouping-row')&&!r.classList.contains('k-detail-row'));
  const row=rows[docs?.findIndex(d=>d.id===msg.id)]||null;
  respond({ok:!!row&&openDocument(row)});
});
