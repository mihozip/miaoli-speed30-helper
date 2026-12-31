import {currentDocument,attachmentNames} from '../adapters/miaoli-speed30/document.js';
import {opinionField,fillOpinion} from '../adapters/miaoli-speed30/editor.js';
import {loadTemplates,saveTemplates,recommendTemplates} from '../modules/templates/templates.js';
import {getSettings} from '../shared/storage.js';
import {attachmentNames as rename} from '../modules/attachments/naming.js';
export function mountToolbar(state){
  if(document.getElementById('speed30-helper-host'))return;
  const host=document.createElement('div');host.id='speed30-helper-host';host.style.cssText='position:fixed;right:12px;bottom:12px;z-index:2147483640';
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>:host{font-family:system-ui,'Noto Sans TC',sans-serif;color:#14283b}button{cursor:pointer;border:0;border-radius:10px;padding:9px 12px;background:#105d70;color:white;font:inherit}button:focus-visible{outline:3px solid #edaa38}#toggle{box-shadow:0 3px 14px #0003}#panel{width:min(320px,85vw);max-height:55vh;overflow:auto;background:#fff;border:1px solid #c5d5dd;border-radius:12px;margin-bottom:8px;padding:12px;box-shadow:0 4px 20px #0003}h2{font-size:16px;margin:0 0 8px}.actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}.actions button{font-size:13px}p{font-size:12px;line-height:1.5;margin:8px 0 0}#message{white-space:pre-wrap;color:#36546a} @media(prefers-color-scheme:dark){#panel{background:#1c2a36;color:#f3f6f8;border-color:#567}}</style><div id="panel" hidden><h2>公文輔助工具</h2><div class="actions"><button data-action="quick">快速擬辦</button><button data-action="templates">常用範本</button><button data-action="countersign">快速會辦</button><button data-action="summary">公文摘要</button><button data-action="subject">複製主旨</button><button data-action="attachments">附件整理</button><button data-action="announcement">轉成公告</button><button data-action="calendar">加入行事曆</button></div><p id="message" role="status">正式操作請於 SPEED30 畫面人工確認。</p></div><button id="toggle" aria-expanded="false" aria-controls="panel">公文小助手</button>`;
  const panel=root.getElementById('panel'), toggle=root.getElementById('toggle'), msg=root.getElementById('message');
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));};
  root.querySelector('.actions').onclick=async e=>{
    const action=e.target?.dataset?.action;if(!action)return;
    const doc=currentDocument(), field=opinionField();
    if(action==='subject'){if(!doc.subject){msg.textContent='目前找不到主旨欄位。';return;}await navigator.clipboard.writeText(doc.subject);msg.textContent='主旨已複製。';return;}
    if(action==='quick'||action==='templates'){
      if(!field){msg.textContent='目前找不到擬辦欄位；請於正式畫面確認欄位。';return;}
      const templates=recommendTemplates(doc.subject,await loadTemplates(),(await getSettings()).role);
      const chosen=action==='quick'?templates[0]:templates.find(t=>t.name===prompt(`請輸入範本名稱：\n${templates.map(t=>t.name).join('、')}`,templates[0]?.name||''));
      if(!chosen){msg.textContent='未選取範本。';return;}
      const result=fillOpinion(field,chosen.content);if(result.ok){const all=await loadTemplates();const current=all.find(x=>x.id===chosen.id);if(current){current.useCount=(current.useCount||0)+1;await saveTemplates(all);}}msg.textContent=result.ok?'已填入草稿；請自行檢查、儲存及傳送。':result.reason;return;
    }
    if(action==='attachments'){const names=attachmentNames();if(!names.length){msg.textContent='目前找不到附件清單。';return;}const list=rename(names,{subject:doc.subject,agency:doc.agency});await navigator.clipboard.writeText(list.join('\n'));msg.textContent='建議檔名已複製；實際附件未變更。';return;}
    if(action==='announcement'||action==='calendar'){chrome.runtime.sendMessage({type:'OPEN_CONVERTER'}).catch(()=>{});msg.textContent=action==='calendar'?'請在轉換預覽頁輸入活動日期後下載 ICS。':'請在轉換預覽頁確認公告草稿。';return;}
    if(action==='summary'){msg.textContent=`摘要草稿（僅依可見欄位）：\n主旨：${doc.subject||'尚未支援'}\n來文機關：${doc.agency||'尚未支援'}\n請閱讀公文本文後自行補充。`;return;}
    if(action==='countersign'){msg.textContent='請在 SPEED30 人工選擇會辦單位並確認；本工具不自動送出。';}
  };
  document.body.append(host);
}
