import {SELECTORS} from './selectors.js';
import {text} from '../../shared/utils.js';

// 欄位代碼僅作候選；苗栗正式站仍須以去識別化表頭結構核對。
const fields={
  subject:['SubjectDisplay','Subject','CaseSubject'],
  agency:['SourceDepartment','Sender','SenderName','SendOrgan','FromOrg'],
  deadline:['Deadline','DeadlineDate','DueDate','LimitDate'],
  category:['CaseType','DocType','DocumentType','Category'],
  status:['Status','CaseStatus','FlowStatus','ProcessStatus'],
  number:['DocNumber','DocumentNumber','ReceiveNumber','Number']
};
const labels={
  subject:['主旨','公文主旨'],agency:['來文機關','發文機關','來文單位','發文單位','機關'],
  deadline:['辦理期限','限辦日期','限辦日','期限','到期日'],
  category:['公文類別','文別','類別'],status:['辦理狀態','流程狀態','狀態'],
  number:['公文文號','收文號','發文字號','文號']
};
const norm=s=>text(s).toLowerCase().replace(/[\s_\-:：]/g,'');
function tables(grid){
  return {head:grid.matches('table')?grid:grid.querySelector('.k-grid-header table')||grid.querySelector('table'),
    body:grid.matches('table')?grid:grid.querySelector('.k-grid-content table')||grid.querySelector('table')};
}
function columns(grid){
  const {head}=tables(grid), row=head?.querySelector('thead tr:last-child');
  return [...(row?.cells||[])].map((cell,index)=>({index,field:text(cell.getAttribute('data-field')),label:text(cell.getAttribute('data-title')||cell.textContent||cell.getAttribute('aria-label')),hidden:cell.hidden||getComputedStyle(cell).display==='none'}));
}
function indexFor(cols,key){
  const codes=fields[key].map(norm),names=labels[key].map(norm);
  let found=cols.find(c=>codes.includes(norm(c.field)));
  if(!found)found=cols.find(c=>names.includes(norm(c.label)));
  if(!found)found=cols.find(c=>names.some(n=>n.length>=3&&norm(c.label).includes(n)));
  return found?.index??-1;
}
export function getGrid(root=document){
  const candidates=[...new Set(SELECTORS.grid.flatMap(s=>[...root.querySelectorAll(s)]))].filter(g=>!g.closest('[hidden]'));
  return candidates.map(grid=>({grid,score:columns(grid).some(c=>fields.subject.map(norm).includes(norm(c.field))||labels.subject.some(x=>norm(c.label).includes(norm(x))))?1:0}))
    .sort((a,b)=>b.score-a.score).find(x=>x.score)?.grid||null;
}
export function inspectGrid(root=document){
  const grid=getGrid(root);if(!grid)return {found:false,columns:[],rows:0};
  const {body}=tables(grid);
  return {found:true,columns:columns(grid).map(({index,field,label,hidden})=>({index,field,label:label.slice(0,50),hidden})),rows:body?.querySelectorAll('tbody > tr').length||0};
}
export function readGrid(root=document){
  const grid=getGrid(root);if(!grid)return null;
  const cols=columns(grid),{body}=tables(grid);if(!body)return [];
  return [...body.querySelectorAll('tbody > tr')].filter(r=>!r.classList.contains('k-grouping-row')&&!r.classList.contains('k-detail-row')).map((row,index)=>{
    const value=key=>{const i=indexFor(cols,key);return i>=0&&row.cells[i]?text(row.cells[i].textContent):null;};
    const number=value('number'),subject=value('subject');
    const date=value('deadline')?.match(/\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?/)?.[0]||null;
    return {id:number||row.getAttribute('data-uid')||row.getAttribute('data-id')||String(index+1),subject,agency:value('agency'),deadline:date,category:value('category'),status:value('status'),number};
  }).filter(d=>d.subject||d.number);
}
