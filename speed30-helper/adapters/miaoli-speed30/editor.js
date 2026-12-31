import {SELECTORS} from './selectors.js';
function visible(field){return !!field&&!field.closest('[hidden],[inert]')&&field.getClientRects().length>0&&getComputedStyle(field).visibility==='visible';}
export function opinionField(root=document){
  const fields=opinionCandidates(root);
  return fields.size===1?[...fields][0]:null;
}
function opinionCandidates(root){
  const candidates=new Set();
  function add(field){
    if(field?.matches('textarea,[contenteditable="true"]')&&visible(field)&&!field.disabled&&!field.readOnly)candidates.add(field);
  }
  for(const field of root.querySelectorAll(SELECTORS.opinion.join(',')))add(field);
  for(const label of root.querySelectorAll('label')){
    if(!/擬辦|簽辦意見|便簽/.test(label.textContent||''))continue;
    const field=label.htmlFor?root.getElementById(label.htmlFor):label.querySelector('textarea,[contenteditable="true"]')||label.parentElement?.querySelector('textarea,[contenteditable="true"]');
    add(field);
  }
  for(const frame of root.querySelectorAll('iframe')){
    if(!visible(frame))continue;
    const child=frame.contentDocument;
    if(!child?.location.pathname.startsWith('/SPEED30/'))continue;
    for(const field of opinionCandidates(child))candidates.add(field);
  }
  return candidates;
}
export function getOpinion(field){return field?.isContentEditable?field.textContent:field?.value;}
export function fillOpinion(field,value,{confirm=globalThis.confirm}={}){
  if(!field)return {ok:false,reason:'找不到擬辦欄位'};
  if(getOpinion(field)?.trim()&&!confirm('擬辦欄位已有內容，確定覆蓋？'))return {ok:false,reason:'使用者取消'};
  if(!confirm(`確認填入以下擬辦草稿？\n\n${value}`))return {ok:false,reason:'使用者取消'};
  if(field.isContentEditable)field.textContent=value;else field.value=value;
  field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
  return {ok:true};
}
