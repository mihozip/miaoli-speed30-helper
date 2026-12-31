import {SELECTORS,first} from './selectors.js';
import {text} from '../../shared/utils.js';
const aliases={subject:['主旨','公文主旨','Subject'],agency:['來文機關','發文機關','機關','Sender'],deadline:['辦理期限','限辦日期','期限','Deadline'],category:['公文類別','類別','Category'],status:['狀態','辦理狀態','Status'],number:['文號','發文字號','Number']};
export function getGrid(root=document){const grid=first(root,SELECTORS.grid);return grid?.closest('[hidden]')?null:grid;}
export function readGrid(root=document){
  const grid=getGrid(root);if(!grid)return null;
  const headerTable=grid.matches('table')?grid:grid.querySelector('.k-grid-header table')||grid.querySelector('table');
  const bodyTable=grid.matches('table')?grid:grid.querySelector('.k-grid-content table')||grid.querySelector('table');
  if(!headerTable||!bodyTable)return [];
  const headers=[...headerTable.querySelectorAll('thead th')].map(x=>text(x.getAttribute('data-title')||x.getAttribute('data-field')||x.textContent));
  const rows=[...bodyTable.querySelectorAll('tbody tr')].filter(r=>!r.classList.contains('k-grouping-row'));
  return rows.map((row,index)=>{
    const cells=[...row.querySelectorAll('td')].map(x=>text(x.textContent));
    const value=k=>{const pos=headers.findIndex(h=>aliases[k].some(a=>h.includes(a)));return pos>=0?cells[pos]||'':null;};
    const id=row.getAttribute('data-uid')||row.getAttribute('data-id')||String(index+1);
    return {id,subject:value('subject'),agency:value('agency'),deadline:value('deadline')?.match(/\d{2,4}[-/.年]\d{1,2}[-/.月]\d{1,2}/)?.[0]||null,category:value('category'),status:value('status'),number:value('number')};
  }).filter(d=>d.subject||d.number);
}
