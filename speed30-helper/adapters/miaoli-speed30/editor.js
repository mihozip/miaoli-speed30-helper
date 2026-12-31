import {SELECTORS} from './selectors.js';
function visible(field){return !!field&&!field.closest('[hidden]')&&field.getClientRects().length>0;}
export function opinionField(root=document){
  const explicit=SELECTORS.opinion.map(selector=>root.querySelector(selector)).find(visible);
  if(explicit)return explicit;
  for(const label of root.querySelectorAll('label')){
    if(!/擬辦|簽辦意見|便簽/.test(label.textContent||''))continue;
    const field=label.htmlFor?root.getElementById(label.htmlFor):label.querySelector('textarea,[contenteditable="true"]')||label.parentElement?.querySelector('textarea,[contenteditable="true"]');
    if(visible(field))return field;
  }
  return null;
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
