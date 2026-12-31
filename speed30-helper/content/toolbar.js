import {currentDocument, readAttachments} from '../adapters/miaoli-speed30/document.js';
import {opinionField, opinionCandidatesInfo, editorEnvironment, fillOpinion} from '../adapters/miaoli-speed30/editor.js';
import {inspectCountersign} from '../adapters/miaoli-speed30/workflow.js';
import {collectDiagnostics} from '../adapters/miaoli-speed30/diagnostics.js';
import {loadTemplates, saveTemplates, recommendTemplates} from '../modules/templates/templates.js';
import {getSettings} from '../shared/storage.js';
import {attachmentNames as rename} from '../modules/attachments/naming.js';

const COMMON_UNITS = ['教務處', '學務處', '總務處', '輔導室', '人事室', '會計室'];

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

function selectedCandidate(root) {
  const candidates = opinionCandidatesInfo();
  if (!candidates.length) return null;
  const select = root.getElementById('targetSelect');
  const idx = Number(select?.value);
  if (Number.isInteger(idx) && candidates[idx]) return candidates[idx];
  const unique = opinionField();
  if (unique) return candidates.find(c => c.field === unique) || candidates[0];
  return candidates[0];
}

export function refreshToolbarStatus() {
  const host = document.getElementById('speed30-helper-host');
  const root = host?.shadowRoot;
  if (!root) return;
  const badge = root.getElementById('statusBadge');
  const targetWrap = root.getElementById('targetWrap');
  const targetSelect = root.getElementById('targetSelect');
  if (!badge || !targetWrap || !targetSelect) return;

  const doc = currentDocument();
  const env = editorEnvironment();
  const candidates = opinionCandidatesInfo();
  const prevValue = targetSelect.value;

  const tags = [];
  if (doc.number) tags.push(`文號 ${doc.number}`);
  if (doc.restricted) tags.push('密件（不自動擷取）');
  else if (env.decided) tags.push('已決行（唯讀）');
  else if (env.readOnly) tags.push('唯讀畫面');
  else if (candidates.length === 1) tags.push(`目標：${candidates[0].label}`);
  else if (candidates.length > 1) tags.push(`偵測到 ${candidates.length} 個意見欄`);
  else tags.push('尚未偵測到擬辦欄');
  badge.textContent = tags.join('｜');

  targetSelect.replaceChildren();
  candidates.forEach((c, i) => {
    const suffix = c.frameDepth > 0 ? `（框架 #${c.frameDepth}）` : '';
    targetSelect.append(new Option(`${c.label}${suffix}`, String(i)));
  });
  if (candidates[Number(prevValue)]) targetSelect.value = prevValue;
  targetWrap.hidden = candidates.length <= 1;
}

export function mountToolbar() {
  if (document.getElementById('speed30-helper-host')) return;
  const host = document.createElement('div');
  host.id = 'speed30-helper-host';
  host.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483640';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{font-family:system-ui,'Noto Sans TC',sans-serif;color:#14283b}
    button{cursor:pointer;border:0;border-radius:10px;padding:8px 11px;background:#105d70;color:#fff;font:inherit}
    button.secondary{background:#e7eff3;color:#14283b}
    button:focus-visible,select:focus-visible{outline:3px solid #edaa38}
    #toggle{box-shadow:0 3px 14px #0003}
    #panel{width:min(340px,88vw);max-height:68vh;overflow:auto;background:#fff;border:1px solid #c5d5dd;border-radius:12px;margin-bottom:8px;padding:12px;box-shadow:0 4px 20px #0003}
    h2{font-size:16px;margin:0 0 6px}
    #statusBadge{font-size:12px;color:#105d70;background:#eef6f8;border:1px solid #c7dfe5;border-radius:8px;padding:5px 8px;margin:0 0 8px;line-height:1.4}
    #targetWrap{margin:0 0 8px;font-size:12px}
    #targetSelect{width:100%;margin-top:4px;padding:5px 6px;border:1px solid #b9ccd5;border-radius:8px;font:inherit}
    .actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    .actions button{font-size:13px}
    .subactions{margin-top:6px;display:flex;gap:6px}
    .subactions button{flex:1;font-size:12px;padding:6px 8px}
    #drawer{margin-top:8px;padding-top:8px;border-top:1px solid #dce6eb;display:grid;gap:6px}
    #drawer[hidden]{display:none}
    .tpl-btn{text-align:left;background:#f4f8fa;color:#14283b;border:1px solid #cfe0e7;padding:7px 9px;font-size:12.5px}
    .tpl-btn:hover{background:#e6f2f6}
    .meta{font-size:12px;color:#36546a;line-height:1.5;margin:0;white-space:pre-wrap}
    p{font-size:12px;line-height:1.5;margin:8px 0 0}
    #message{white-space:pre-wrap;color:#36546a}
    @media(prefers-color-scheme:dark){
      #panel{background:#1c2a36;color:#f3f6f8;border-color:#567}
      #statusBadge{background:#13323e;color:#cdeef5;border-color:#2b5d6d}
      button.secondary,.tpl-btn{background:#2a3c4b;color:#f3f6f8;border-color:#4b6478}
      #targetSelect{background:#14202a;color:#f3f6f8;border-color:#4b6478}
      #message,.meta{color:#c7d8e4}
    }
  </style>
  <div id="panel" hidden>
    <h2>公文輔助工具</h2>
    <div id="statusBadge" role="status">偵測畫面中…</div>
    <div id="targetWrap" hidden>
      <label for="targetSelect">擬辦填入目標欄位</label>
      <select id="targetSelect"></select>
    </div>
    <div class="actions">
      <button data-action="quick">快速擬辦</button>
      <button data-action="templates">常用範本</button>
      <button data-action="countersign">快速會辦</button>
      <button data-action="summary">公文摘要</button>
      <button data-action="subject">複製主旨</button>
      <button data-action="attachments">附件整理</button>
      <button data-action="announcement">轉成公告</button>
      <button data-action="calendar">加入行事曆</button>
    </div>
    <div class="subactions">
      <button class="secondary" data-action="diagnostics">複製欄位診斷</button>
    </div>
    <div id="drawer" hidden></div>
    <p id="message" role="status">正式操作請於 SPEED30 畫面人工確認。</p>
  </div>
  <button id="toggle" aria-expanded="false" aria-controls="panel">公文小助手</button>`;

  const panel = root.getElementById('panel');
  const toggle = root.getElementById('toggle');
  const msg = root.getElementById('message');
  const drawer = root.getElementById('drawer');

  function clearDrawer() {
    drawer.replaceChildren();
    drawer.hidden = true;
  }

  async function applyTemplate(chosen) {
    const target = selectedCandidate(root);
    if (!target) {
      msg.textContent = '目前找不到可編輯的擬辦欄位；請先切換至可簽辦畫面或點擊「複製欄位診斷」核對。';
      return;
    }
    const result = fillOpinion(target.field, chosen.content, { mode: target.mode });
    if (result.ok) {
      const all = await loadTemplates();
      const current = all.find(x => x.id === chosen.id);
      if (current) {
        current.useCount = (current.useCount || 0) + 1;
        await saveTemplates(all);
      }
      msg.textContent = `已將草稿填入「${target.label}」；請自行檢查、儲存及傳送。`;
    } else {
      msg.textContent = result.reason || '未填入擬辦草稿。';
    }
  }

  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) refreshToolbarStatus();
  };

  panel.addEventListener('click', async e => {
    const action = e.target?.dataset?.action;
    if (!action) return;
    refreshToolbarStatus();
    clearDrawer();

    const doc = currentDocument();
    const settings = await getSettings();

    if (action === 'diagnostics') {
      const diag = collectDiagnostics(document, { page: 'editor' });
      const copied = await copyText(JSON.stringify(diag, null, 2));
      msg.textContent = copied
        ? '去識別化欄位診斷已複製（不含公文內容）。請檢視後再提供開發者核對。'
        : '無法存取剪貼簿；請改由擴充功能視窗點選「複製欄位診斷」。';
      return;
    }

    if (action === 'subject') {
      if (doc.restricted) { msg.textContent = '偵測到密件或限閱標記，本工具不自動擷取內容。'; return; }
      if (!doc.subject) { msg.textContent = '目前找不到主旨欄位。'; return; }
      const copied = await copyText(doc.subject);
      msg.textContent = copied ? '主旨已複製。' : '無法存取剪貼簿，請直接於原站複製主旨。';
      return;
    }

    if (action === 'quick') {
      const target = selectedCandidate(root);
      if (!target) { msg.textContent = '目前找不到擬辦欄位；請於正式畫面確認欄位。'; return; }
      const templates = recommendTemplates(doc.restricted ? '' : doc.subject, await loadTemplates(), settings.role);
      if (!templates.length) { msg.textContent = '尚無可用範本。'; return; }
      await applyTemplate(templates[0]);
      return;
    }

    if (action === 'templates') {
      const target = selectedCandidate(root);
      if (!target) { msg.textContent = '目前找不到擬辦欄位；請於正式畫面確認欄位。'; return; }
      const templates = recommendTemplates(doc.restricted ? '' : doc.subject, await loadTemplates(), settings.role);
      if (!templates.length) { msg.textContent = '尚無可用範本。'; return; }
      const hint = document.createElement('p');
      hint.className = 'meta';
      hint.textContent = `目標欄位：${target.label}（點選範本後將預覽並確認）`;
      drawer.append(hint);
      for (const tpl of templates.slice(0, 12)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tpl-btn';
        const badge = tpl.score >= 10 ? '【推薦】' : tpl.favorite ? '★ ' : '';
        btn.textContent = `${badge}${tpl.name}`;
        btn.onclick = () => applyTemplate(tpl);
        drawer.append(btn);
      }
      drawer.hidden = false;
      msg.textContent = `已列出 ${Math.min(templates.length, 12)} 筆適用範本。`;
      return;
    }

    if (action === 'countersign') {
      const info = inspectCountersign();
      const templates = recommendTemplates(doc.restricted ? '' : doc.subject, await loadTemplates(), settings.role);
      const suggested = [...new Set(templates.slice(0, 3).flatMap(t => t.countersign || []).filter(Boolean))];
      const units = suggested.length ? suggested : COMMON_UNITS;
      const summary = document.createElement('p');
      summary.className = 'meta';
      const lines = [
        info.message,
        info.selectedUnits.length ? `目前已選對象：${info.selectedUnits.join('、')}` : '',
        info.mode ? `會辦方式參考：${info.mode}` : '',
        suggested.length ? `範本建議會辦：${suggested.join('、')}` : `常見會辦處室參考：${COMMON_UNITS.join('、')}`
      ].filter(Boolean);
      summary.textContent = lines.join('\n');
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'secondary';
      copyBtn.textContent = '複製建議會辦處室清單';
      copyBtn.onclick = async () => {
        const copied = await copyText(units.join('、'));
        msg.textContent = copied
          ? '建議會辦處室已複製；請於 SPEED30 原站人工選取並確認送出。'
          : '無法存取剪貼簿，請直接參考上方建議會辦處室。';
      };
      drawer.append(summary, copyBtn);
      drawer.hidden = false;
      msg.textContent = '會辦送出須由承辦人於原站人工操作，本工具不自動送出。';
      return;
    }

    if (action === 'attachments') {
      if (doc.restricted) { msg.textContent = '偵測到密件或限閱標記，本工具不自動處理附件資訊。'; return; }
      const rawItems = readAttachments();
      if (!rawItems.length) {
        msg.textContent = '目前畫面未偵測到附件清單；請先展開 SPEED30 附件區或使用「複製欄位診斷」。';
        return;
      }
      const ready = rawItems.filter(x => !x.pending);
      const pending = rawItems.filter(x => x.pending);
      const meta = { date: doc.issuedDate || doc.deadline, agency: doc.agency, number: doc.number, subject: doc.subject };
      const list = rename(ready.map(x => x.name), meta, settings.namingFormat || 'flat');
      const detail = document.createElement('p');
      detail.className = 'meta';
      detail.textContent = ready.map((item, i) => `${i + 1}. [${item.kind}] ${item.name}\n   → ${list[i]}`).join('\n')
        + (pending.length ? `\n（另有 ${pending.length} 個附件狀態為上傳中／待存檔，已略過）` : '');
      drawer.append(detail);
      drawer.hidden = false;
      if (list.length) {
        const copied = await copyText(list.join('\n'));
        msg.textContent = copied
          ? `已偵測 ${ready.length} 個附件並複製建議檔名；實際原站附件未變更。`
          : `已偵測 ${ready.length} 個附件（剪貼簿受限未自動複製）；請參考上方建議檔名。`;
      } else {
        msg.textContent = '偵測到的附件皆為上傳中或待存檔狀態，請稍後再試。';
      }
      return;
    }

    if (action === 'announcement' || action === 'calendar') {
      if (doc.restricted) { msg.textContent = '偵測到密件或限閱標記，已停止轉出草稿。'; return; }
      const attachments = readAttachments().filter(x => !x.pending).map(x => x.name);
      const draft = {
        subject: doc.subject || '',
        agency: doc.agency || '',
        number: doc.number || '',
        issuedDate: doc.issuedDate || '',
        deadline: doc.deadline || '',
        attachments
      };
      chrome.runtime.sendMessage({ type: 'OPEN_CONVERTER', draft }).catch(() => {});
      msg.textContent = action === 'calendar'
        ? '已開啟轉換預覽頁並暫帶摘要欄位；請確認活動日期後自行下載 ICS。'
        : '已開啟轉換預覽頁並暫帶摘要欄位；請確認公告草稿（不自動發布）。';
      return;
    }

    if (action === 'summary') {
      if (doc.restricted) {
        msg.textContent = '偵測到密件或限閱標記，已停止擷取公文摘要。';
        return;
      }
      const lines = [
        '摘要草稿（僅依目前可見欄位）：',
        `文號：${doc.number || '尚未支援'}`,
        `主旨：${doc.subject || '尚未支援'}`,
        `來文機關：${doc.agency || '尚未支援'}`,
        doc.speed ? `速別：${doc.speed}` : '',
        doc.deadline ? `辦理期限：${doc.deadline}` : '',
        '請閱讀公文本文後自行補充。'
      ].filter(Boolean);
      msg.textContent = lines.join('\n');
    }
  });

  document.body.append(host);
  refreshToolbarStatus();
}
