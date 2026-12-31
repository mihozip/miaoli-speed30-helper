import {currentDocument, readAttachments} from '../adapters/miaoli-speed30/document.js';
import {opinionField, opinionCandidatesInfo, editorEnvironment, fillOpinion} from '../adapters/miaoli-speed30/editor.js';
import {readGrid, getGrid, getGridRows} from '../adapters/miaoli-speed30/grid.js';
import {inspectCountersign, openDocument, previewDocument} from '../adapters/miaoli-speed30/workflow.js';
import {collectDiagnostics} from '../adapters/miaoli-speed30/diagnostics.js';
import {isEditorPage} from './page-detector.js';
import {openSettingsModal, openWorkspaceModal, closeSettingsModal, isSettingsModalOpen} from './settings-modal.js';
import {loadTemplates, saveTemplates, recommendTemplates} from '../modules/templates/templates.js';
import {AI_TASKS, buildPromptPayload} from '../modules/ai/provider.js';
import {getSettings, setSettings} from '../shared/storage.js';
import {attachmentNames as rename} from '../modules/attachments/naming.js';
import {deadlineStatus} from '../shared/utils.js';

const COMMON_UNITS = ['教務處', '學務處', '總務處', '輔導室', '人事室', '會計室'];

let activeTab = 'sign';
let selectedDocId = '';
let cachedDocs = [];
let pendingDraft = null;
let lastMode = '';

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

async function sendRuntime(msg) {
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch {
    return { ok: false };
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

function findRowEntryById(id) {
  const grid = getGrid();
  const docs = readGrid();
  if (!grid || !docs?.length) return null;
  const rows = getGridRows(grid);
  const idx = docs.findIndex(d => d.id === id);
  return idx >= 0 ? rows[idx] || null : null;
}

function applyDockSide(root, side) {
  const shell = root.getElementById('shell');
  const dockBtn = root.getElementById('dockSide');
  if (!shell) return;
  const normalized = ['center', 'right', 'left'].includes(side) ? side : 'center';
  shell.dataset.side = normalized;
  if (dockBtn) {
    const labelMap = { center: '切換右側', right: '切換左側', left: '切換置中' };
    dockBtn.textContent = labelMap[normalized];
    dockBtn.setAttribute('aria-label', `切換工作面板位置（目前：${normalized === 'center' ? '置中大視窗' : normalized === 'right' ? '畫面右側' : '畫面左側'}）`);
  }
}

function switchTab(root, tab) {
  activeTab = tab;
  for (const btn of root.querySelectorAll('.tab-btn')) {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  for (const pane of root.querySelectorAll('.tab-pane')) {
    pane.hidden = pane.dataset.pane !== tab;
  }
}

function renderPendingBanner(root, doc, applyDraftFn) {
  const box = root.getElementById('pendingBanner');
  if (!box) return;
  box.replaceChildren();
  if (!pendingDraft?.content) {
    box.hidden = true;
    return;
  }
  const sameNumber = !!(pendingDraft.number && doc.number && pendingDraft.number === doc.number);
  const title = document.createElement('div');
  title.className = 'banner-title';
  title.textContent = sameNumber
    ? `清單預擬辦草稿（已核對文號 ${pendingDraft.number}）`
    : `清單預擬辦草稿（請先核對是否為同一案件${pendingDraft.number ? `：${pendingDraft.number}` : ''}）`;

  const meta = document.createElement('div');
  meta.className = 'banner-meta';
  meta.textContent = pendingDraft.subject ? `主旨參考：${pendingDraft.subject}` : '請先核對目前公文原文後再確認填入。';

  const preview = document.createElement('div');
  preview.className = 'banner-body';
  preview.textContent = pendingDraft.content;

  const actions = document.createElement('div');
  actions.className = 'banner-actions';

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.id = 'applyPendingDraft';
  applyBtn.textContent = '確認填入擬辦欄';
  applyBtn.onclick = () => applyDraftFn(pendingDraft.content, true);

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'secondary';
  dismissBtn.textContent = '捨棄草稿';
  dismissBtn.onclick = async () => {
    await sendRuntime({ type: 'CLEAR_PENDING_OPINION_DRAFT' });
    pendingDraft = null;
    box.hidden = true;
    root.getElementById('message').textContent = '已清除暫存的預擬辦草稿。';
  };

  actions.append(applyBtn, dismissBtn);
  box.append(title, meta, preview, actions);
  box.hidden = false;
}

async function renderListWorkspace(root, applyDraftFn) {
  const listEl = root.getElementById('listItems');
  const countEl = root.getElementById('listCount');
  const detailEl = root.getElementById('listSelectedBox');
  const searchInput = root.getElementById('listSearch');
  if (!listEl || !countEl || !detailEl) return;

  const gridDocs = readGrid();
  cachedDocs = Array.isArray(gridDocs) ? gridDocs : [];
  const query = (searchInput?.value || '').trim().toLowerCase();
  const visibleDocs = cachedDocs.filter(d => !query || `${d.subject || ''} ${d.number || ''} ${d.agency || ''}`.toLowerCase().includes(query));

  countEl.textContent = cachedDocs.length ? `目前可見頁 ${visibleDocs.length} / ${cachedDocs.length} 筆` : '目前畫面未偵測到待辦清單';
  const badge = root.getElementById('toggleBadge');
  if (badge) {
    badge.textContent = cachedDocs.length ? String(cachedDocs.length) : '';
    badge.hidden = !cachedDocs.length;
  }

  listEl.replaceChildren();
  if (!visibleDocs.length) {
    const empty = document.createElement('p');
    empty.className = 'meta';
    empty.textContent = cachedDocs.length ? '沒有符合搜尋條件的公文。' : '請於 SPEED30 待辦清單頁使用，或按「系統工具 → 複製欄位診斷」核對表頭結構。';
    listEl.append(empty);
    detailEl.hidden = true;
    return;
  }

  if (!selectedDocId || !visibleDocs.some(d => d.id === selectedDocId)) {
    selectedDocId = visibleDocs[0].id;
  }

  for (const item of visibleDocs.slice(0, 40)) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `doc-card${item.id === selectedDocId ? ' selected' : ''}`;
    card.dataset.docId = item.id;

    const topRow = document.createElement('div');
    topRow.className = 'doc-card-top';
    const numSpan = document.createElement('span');
    numSpan.className = 'doc-num';
    numSpan.textContent = item.number || item.id;
    const dl = deadlineStatus(item.deadline);
    const pill = document.createElement('span');
    pill.className = `pill ${dl.code}`;
    pill.textContent = item.deadline ? `${item.deadline}｜${dl.label}` : dl.label;
    topRow.append(numSpan, pill);

    const subj = document.createElement('div');
    subj.className = 'doc-subj';
    subj.textContent = item.subject || '未提供主旨';

    const sub = document.createElement('div');
    sub.className = 'doc-sub';
    sub.textContent = [item.agency || '機關未提供', item.status || item.decision || ''].filter(Boolean).join('｜');

    card.append(topRow, subj, sub);
    card.onclick = () => {
      if (selectedDocId !== item.id) {
        selectedDocId = item.id;
        const draftBox = root.getElementById('listDraftInput');
        if (draftBox) draftBox.value = '';
      }
      renderListWorkspace(root, applyDraftFn);
    };
    listEl.append(card);
  }

  const chosen = visibleDocs.find(d => d.id === selectedDocId);
  if (!chosen) {
    detailEl.hidden = true;
    return;
  }

  detailEl.hidden = false;
  root.getElementById('selectedTitle').textContent = chosen.subject || '未提供主旨';
  root.getElementById('selectedMeta').textContent = [
    chosen.number ? `文號：${chosen.number}` : '',
    chosen.agency ? `來文機關：${chosen.agency}` : '',
    chosen.deadline ? `辦理期限：${chosen.deadline}` : '',
    chosen.status || chosen.decision ? `狀態：${chosen.status || chosen.decision}` : ''
  ].filter(Boolean).join('｜') || '僅取得主旨，其餘欄位請開啟原文核對。';

  // 若頁面上已有滑出明細或內容，一併讀取顯示（非密件才顯示）
  const liveDoc = currentDocument();
  const detailPreview = root.getElementById('selectedContent');
  if (liveDoc.restricted) {
    detailPreview.textContent = '偵測到密件或限閱標記，本工具不自動擷取公文本文。';
  } else if (liveDoc.body && (!chosen.number || !liveDoc.number || liveDoc.number === chosen.number)) {
    detailPreview.textContent = `目前畫面明細摘要：\n${liveDoc.body.slice(0, 320)}`;
  } else {
    detailPreview.textContent = '可先點「讀原站明細」查看原站滑出說明，或直接選好擬辦草稿後點「開啟公文並帶入草稿」。';
  }

  // 載入推薦範本膠囊
  const settings = await getSettings();
  const templates = recommendTemplates(chosen.subject, await loadTemplates(), settings.role);
  const chipWrap = root.getElementById('listTemplates');
  const draftInput = root.getElementById('listDraftInput');
  chipWrap.replaceChildren();
  for (const tpl of templates.slice(0, 6)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip-btn';
    chip.textContent = tpl.score >= 10 ? `★ ${tpl.name}` : tpl.name;
    chip.onclick = () => {
      draftInput.value = tpl.content;
      root.getElementById('message').textContent = `已套入範本「${tpl.name}」至預擬辦草稿框，可自行微調後開啟公文帶入。`;
    };
    chipWrap.append(chip);
  }
  if (!draftInput.value.trim() && templates[0]) {
    draftInput.placeholder = `例：${templates[0].content}`;
  }

  // 綁定「讀原站明細」
  root.getElementById('btnPreviewOriginal').onclick = () => {
    const entry = findRowEntryById(chosen.id);
    const ok = !!(entry && (previewDocument(entry.row) || previewDocument(entry.lockedRow)));
    root.getElementById('message').textContent = ok
      ? '已觸發原站明細面板；若原站載入完成，上方會同步顯示可見內容摘要。'
      : '此列沒有原站滑出明細連結；請點「開啟公文並帶入草稿」直接開啟公文。';
    if (ok) setTimeout(() => renderListWorkspace(root, applyDraftFn), 450);
  };

  // 若清單畫面當下已存在可見擬辦欄，允許直接填入
  const directBtn = root.getElementById('btnDirectFill');
  const hasVisibleOpinion = opinionCandidatesInfo().length > 0;
  directBtn.hidden = !hasVisibleOpinion;
  directBtn.onclick = () => {
    const content = draftInput.value.trim() || templates[0]?.content || '';
    if (!content) {
      root.getElementById('message').textContent = '請先選擇範本或輸入擬辦草稿。';
      return;
    }
    applyDraftFn(content, false);
  };

  // 綁定「開啟公文並帶入草稿」
  root.getElementById('btnOpenWithDraft').onclick = async () => {
    const content = draftInput.value.trim() || templates[0]?.content || '';
    if (content) {
      await sendRuntime({
        type: 'SET_PENDING_OPINION_DRAFT',
        draft: { id: chosen.id, number: chosen.number || '', subject: chosen.subject || '', content }
      });
    }
    const entry = findRowEntryById(chosen.id);
    const opened = !!(entry && (openDocument(entry.lockedRow) || openDocument(entry.row)));
    root.getElementById('message').textContent = opened
      ? '已暫存擬辦草稿並開啟原站公文；進入編輯頁後可核對原文並一鍵確認填入。'
      : content
        ? '已暫存擬辦草稿（目前列找不到明確開啟連結，請自行點選原站該筆公文，進入編輯頁後即可一鍵帶入）。'
        : '找不到目前列的開啟連結，請直接在原站點選該筆公文。';
    if (opened && root.getElementById('shell')?.dataset.side === 'center') {
      root.getElementById('panel').hidden = true;
      root.getElementById('toggle')?.setAttribute('aria-expanded', 'false');
      root.getElementById('backdrop').hidden = true;
    }
  };
}

export async function refreshToolbarStatus() {
  const host = document.getElementById('speed30-helper-host');
  const root = host?.shadowRoot;
  if (!root) return;

  const isEditor = isEditorPage();
  const mode = isEditor ? 'editor' : 'list';
  const modeBadge = root.getElementById('modeBadge');
  if (modeBadge) modeBadge.textContent = isEditor ? '簽辦編輯' : '清單預擬辦';

  if (mode !== lastMode) {
    lastMode = mode;
    switchTab(root, isEditor ? 'sign' : 'list');
  }

  const badge = root.getElementById('statusBadge');
  const targetWrap = root.getElementById('targetWrap');
  const targetSelect = root.getElementById('targetSelect');
  const doc = currentDocument();
  const env = editorEnvironment();
  const candidates = opinionCandidatesInfo();

  if (badge && targetWrap && targetSelect) {
    const prevValue = targetSelect.value;
    const tags = [];
    if (doc.number) tags.push(`文號 ${doc.number}`);
    if (doc.restricted) tags.push('密件（不自動擷取）');
    else if (env.decided) tags.push('已決行（唯讀）');
    else if (env.readOnly) tags.push('唯讀畫面');
    else if (candidates.length === 1) tags.push(`目標：${candidates[0].label}`);
    else if (candidates.length > 1) tags.push(`偵測到 ${candidates.length} 個意見欄`);
    else tags.push(isEditor ? '尚未偵測到擬辦欄' : '清單頁模式（可先預選草稿）');
    badge.textContent = tags.join('｜');

    targetSelect.replaceChildren();
    candidates.forEach((c, i) => {
      const suffix = c.frameDepth > 0 ? `（框架 #${c.frameDepth}）` : '';
      targetSelect.append(new Option(`${c.label}${suffix}`, String(i)));
    });
    if (candidates[Number(prevValue)]) targetSelect.value = prevValue;
    targetWrap.hidden = candidates.length <= 1;
  }

  const pendingRes = await sendRuntime({ type: 'GET_PENDING_OPINION_DRAFT' });
  pendingDraft = pendingRes?.ok ? pendingRes.result : null;
  const aiBtn = root.querySelector('button[data-action="ai"]');
  if (aiBtn) {
    getSettings().then(s => { aiBtn.hidden = !s.aiEnabled; }).catch(() => {});
  }

  const applyDraft = async (content, clearPending = false) => {
    const target = selectedCandidate(root);
    const msg = root.getElementById('message');
    if (!target) {
      msg.textContent = '目前找不到可編輯的擬辦欄位；請先進入可簽辦畫面或按「系統工具 → 複製欄位診斷」。';
      return false;
    }
    const result = fillOpinion(target.field, content, { mode: target.mode });
    if (result.ok) {
      if (clearPending) {
        await sendRuntime({ type: 'CLEAR_PENDING_OPINION_DRAFT' });
        pendingDraft = null;
        renderPendingBanner(root, doc, applyDraft);
      }
      msg.textContent = `已將草稿填入「${target.label}」；請自行檢查、儲存及傳送。`;
      return true;
    }
    msg.textContent = result.reason || '未填入擬辦草稿。';
    return false;
  };

  renderPendingBanner(root, doc, applyDraft);
  if (!root.getElementById('panel').hidden || !isEditor) {
    await renderListWorkspace(root, applyDraft);
  }
}

export function mountToolbar() {
  if (document.getElementById('speed30-helper-host')) return;
  const host = document.createElement('div');
  host.id = 'speed30-helper-host';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483640';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{font-family:system-ui,'Microsoft JhengHei','Noto Sans TC',sans-serif;color:#14283b}
    *{box-sizing:border-box}
    #backdrop{position:fixed;inset:0;background:rgba(15,35,60,.42);pointer-events:auto}
    #backdrop[hidden]{display:none}
    #shell{position:fixed;top:56px;bottom:12px;right:0;display:flex;align-items:flex-start;pointer-events:none}
    #shell[data-side="left"]{right:auto;left:0;flex-direction:row-reverse}
    #shell[data-side="center"]{inset:0;align-items:center;justify-content:center;padding:18px}
    #shell[data-side="center"] #toggle{position:fixed;right:0;top:18vh;margin-top:0}
    #toggle{pointer-events:auto;margin-top:12vh;width:40px;padding:12px 6px;border:0;border-radius:12px 0 0 12px;background:#2c4f85;color:#fff;cursor:pointer;box-shadow:-2px 4px 16px rgba(44,79,133,.28);display:flex;flex-direction:column;align-items:center;gap:6px;font:700 13px/1.2 inherit;letter-spacing:1px}
    #toggle[hidden]{display:none}
    #shell[data-side="left"] #toggle{border-radius:0 12px 12px 0;box-shadow:2px 4px 16px rgba(44,79,133,.28)}
    #toggle .label{writing-mode:vertical-rl;text-orientation:upright}
    #toggleBadge{background:#1885e6;color:#fff;border-radius:999px;padding:1px 6px;font-size:11px;font-weight:800;min-width:20px;text-align:center}
    #toggleBadge[hidden]{display:none}
    #panel{position:relative;z-index:2;pointer-events:auto;width:min(420px,92vw);height:100%;margin-right:10px;background:#f4f7fb;border:1px solid #cddceb;border-radius:10px;box-shadow:0 8px 28px rgba(44,79,133,.2);display:flex;flex-direction:column;overflow:hidden}
    #shell[data-side="left"] #panel{margin-right:0;margin-left:10px}
    #shell[data-side="center"] #panel{width:min(980px,94vw);height:min(84vh,740px);margin:0;border-radius:12px;box-shadow:0 16px 48px rgba(15,35,60,.34)}
    #panel[hidden]{display:none}
    .header{background:#2c4f85;color:#fff;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px}
    .header-title{display:flex;align-items:center;gap:8px;min-width:0}
    .header h2{font-size:15px;margin:0;white-space:nowrap}
    #modeBadge{font-size:11px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.32);border-radius:999px;padding:2px 8px;white-space:nowrap}
    .header-actions{display:flex;gap:6px;flex:none}
    .header-actions button{background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.28);border-radius:6px;padding:4px 8px;font-size:12px;cursor:pointer}
    .header-actions button:hover{background:rgba(255,255,255,.28)}
    .tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:8px 12px;background:#e9f0f8;border-bottom:1px solid #d4e2f0}
    .tab-btn{border:0;border-radius:999px;padding:6px 6px;background:transparent;color:#2c4f85;font:600 13px/1.2 inherit;cursor:pointer}
    .tab-btn.active{background:#2c4f85;color:#fff;box-shadow:0 1px 4px rgba(44,79,133,.2)}
    .body{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;min-height:0}
    .tab-pane{display:flex;flex-direction:column;gap:10px;min-height:0}
    .tab-pane[hidden]{display:none}
    #shell[data-side="center"] .tab-pane[data-pane="list"]{display:grid;grid-template-columns:minmax(280px,360px) 1fr;gap:12px;height:100%;align-items:stretch}
    #shell[data-side="center"] .tab-pane[data-pane="list"][hidden]{display:none}
    #shell[data-side="center"] .tab-pane[data-pane="list"] > .card{min-height:0;overflow:hidden}
    #shell[data-side="center"] #listItems{max-height:none;flex:1;min-height:0}
    #shell[data-side="center"] #listSelectedBox{display:flex;flex-direction:column;overflow-y:auto}
    #shell[data-side="center"] #listSelectedBox[hidden]{display:none}
    #shell[data-side="center"] #listDraftInput{min-height:110px;flex:1}
    #shell[data-side="center"] .tab-pane[data-pane="sign"]{display:grid;grid-template-columns:340px 1fr;gap:12px;align-items:start}
    #shell[data-side="center"] .tab-pane[data-pane="sign"][hidden]{display:none}
    @media(max-width:760px){
      #shell[data-side="center"] .tab-pane[data-pane="list"],
      #shell[data-side="center"] .tab-pane[data-pane="sign"]{display:flex;flex-direction:column;height:auto}
    }
    .card{background:#fff;border:1px solid #d4e2f0;border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;box-shadow:0 1px 2px rgba(44,79,133,.05)}
    .card h3{margin:0;font-size:13.5px;color:#2c4f85}
    #statusBadge{font-size:12.5px;color:#244476;background:#edf4fc;border:1px solid #c7d9ec;border-radius:6px;padding:7px 10px;line-height:1.45}
    #pendingBanner{background:#fff9eb;border:1.5px solid #e7b546;border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
    #pendingBanner[hidden]{display:none}
    .banner-title{font-size:13px;font-weight:700;color:#7a4b00}
    .banner-meta{font-size:12px;color:#6c5328}
    .banner-body{font-size:13px;background:#fff;border:1px solid #efd79c;border-radius:6px;padding:7px 9px;white-space:pre-wrap;color:#14283b}
    .banner-actions{display:flex;gap:6px}
    button{cursor:pointer;border:1px solid #2c4f85;border-radius:5px;padding:7px 11px;background:#2c4f85;color:#fff;font:600 13px/1.3 inherit}
    button[hidden]{display:none}
    button:hover{background:#223f6b}
    button.secondary{background:#fff;color:#2c4f85;border:1px solid #c5d7ea}
    button.secondary:hover{background:#edf4fc;border-color:#2c4f85}
    button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #edaa38;outline-offset:1px}
    .actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}
    input[type="search"],select,textarea{width:100%;padding:7px 9px;border:1px solid #bdd0da;border-radius:8px;font:inherit;font-size:13px;background:#fff;color:#14283b}
    textarea{min-height:76px;resize:vertical}
    #listItems{display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto}
    .doc-card{text-align:left;background:#fff;color:#14283b;border:1px solid #d4e1e8;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;font-weight:400}
    .doc-card:hover{border-color:#0e6b7c;background:#f4fafc}
    .doc-card.selected{border:2px solid #0e6b7c;background:#eef7f9}
    .doc-card-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px}
    .doc-num{font-weight:700;color:#0f3454}
    .doc-subj{font-size:13px;font-weight:600;line-height:1.4;color:#14283b;word-break:break-word}
    .doc-sub{font-size:11.5px;color:#4a677c}
    .pill{border-radius:999px;padding:1px 7px;font-size:11px;font-weight:700;white-space:nowrap}
    .pill.overdue{background:#fde2e1;color:#9b1c1c}
    .pill.today{background:#ffedd5;color:#9a3412}
    .pill.soon{background:#fef3c7;color:#854d0e}
    .pill.normal{background:#dcfce7;color:#166534}
    .pill.none{background:#e5e7eb;color:#374151}
    .chips{display:flex;flex-wrap:wrap;gap:5px}
    .chip-btn{background:#eef5f8;color:#0f3454;border:1px solid #c3d9e3;border-radius:999px;padding:4px 9px;font-size:12px;font-weight:600}
    .chip-btn:hover{background:#dceef4}
    .row-actions{display:flex;flex-wrap:wrap;gap:6px}
    .row-actions button{flex:1;min-width:120px}
    #drawer{display:flex;flex-direction:column;gap:6px}
    #drawer[hidden]{display:none}
    .tpl-btn{text-align:left;background:#f4f8fa;color:#14283b;border:1px solid #cfe0e7;padding:8px 10px;font-size:13px;font-weight:500}
    .tpl-btn:hover{background:#e6f2f6}
    .meta{font-size:12px;color:#3b576d;line-height:1.5;margin:0;white-space:pre-wrap}
    .footer{padding:9px 12px;background:#eef4f7;border-top:1px solid #d2e0e7}
    #message{margin:0;font-size:12px;line-height:1.45;white-space:pre-wrap;color:#1f445c}
    #targetWrap[hidden],#listSelectedBox[hidden]{display:none}
    @media(prefers-color-scheme:dark){
      #panel{background:#131f2a;color:#eef4f8;border-color:#33495c}
      .tabs{background:#192836;border-color:#33495c}
      .tab-btn{color:#b6cbd9}
      .tab-btn.active{background:#233748;color:#fff}
      .card,.doc-card{background:#1b2b39;border-color:#365064;color:#eef4f8}
      .doc-card.selected{background:#153644;border-color:#3ca3b5}
      .card h3,.doc-num,.doc-subj{color:#eef4f8}
      .doc-sub,.meta{color:#b7cbd8}
      #statusBadge{background:#13323e;color:#cdeef5;border-color:#2b5d6d}
      #pendingBanner{background:#2d2515;border-color:#b48322}
      .banner-title{color:#fbd38d}
      .banner-meta{color:#e6cf9e}
      .banner-body{background:#1c2630;border-color:#685124;color:#eef4f8}
      button.secondary,.tpl-btn,.chip-btn{background:#263949;color:#eef4f8;border-color:#445e73}
      input[type="search"],select,textarea{background:#101a23;color:#eef4f8;border-color:#445e73}
      .footer{background:#182633;border-color:#33495c}
      #message{color:#cde0ec}
    }
  </style>
  <div id="shell" data-side="center">
    <div id="backdrop" hidden></div>
    <button id="toggle" type="button" aria-expanded="false" aria-controls="panel" title="展開或收合公文小助手工作面板">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5h16M4 12h16M4 19h10"/></svg>
      <span class="label">公文助手</span>
      <span id="toggleBadge" hidden></span>
    </button>
    <aside id="panel" hidden aria-label="SPEED30 公文輔助工作面板">
      <div class="header">
        <div class="header-title">
          <h2>公文小助手</h2>
          <span id="modeBadge">簽辦編輯</span>
        </div>
        <div class="header-actions">
          <button id="openSettings" type="button">設定</button>
          <button id="dockSide" type="button">移至左側</button>
          <button id="closePanel" type="button" aria-label="收合工作面板">收合</button>
        </div>
      </div>
      <div class="tabs" role="tablist">
        <button type="button" class="tab-btn" data-tab="list" role="tab" aria-selected="false">清單預擬辦</button>
        <button type="button" class="tab-btn active" data-tab="sign" role="tab" aria-selected="true">簽辦輔助</button>
        <button type="button" class="tab-btn" data-tab="tools" role="tab" aria-selected="false">附件與診斷</button>
      </div>
      <div class="body">
        <div id="pendingBanner" hidden></div>

        <section class="tab-pane" data-pane="list" hidden>
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <h3>可見頁待辦公文</h3>
              <span id="listCount" class="meta"></span>
            </div>
            <input id="listSearch" type="search" placeholder="搜尋主旨、文號或來文機關…" aria-label="搜尋可見頁公文">
            <div id="listItems"></div>
          </div>
          <div id="listSelectedBox" class="card" hidden>
            <h3 id="selectedTitle"></h3>
            <p id="selectedMeta" class="meta"></p>
            <p id="selectedContent" class="meta"></p>
            <div class="chips" id="listTemplates"></div>
            <textarea id="listDraftInput" placeholder="點選上方範本或直接輸入預擬辦草稿…" aria-label="預擬辦草稿"></textarea>
            <div class="row-actions">
              <button id="btnPreviewOriginal" type="button" class="secondary">讀原站明細</button>
              <button id="btnDirectFill" type="button" hidden>直接預覽填入</button>
              <button id="btnOpenWithDraft" type="button">開啟公文並帶入草稿</button>
            </div>
          </div>
        </section>

        <section class="tab-pane" data-pane="sign">
          <div style="display:flex;flex-direction:column;gap:10px">
            <div id="statusBadge" role="status">偵測畫面中…</div>
            <div id="targetWrap" class="card" hidden>
              <label for="targetSelect" style="font-size:12.5px;font-weight:600">擬辦填入目標欄位</label>
              <select id="targetSelect"></select>
            </div>
            <div class="card">
              <h3>快速簽辦操作</h3>
              <div class="actions">
                <button type="button" data-action="quick">快速擬辦</button>
                <button type="button" data-action="templates">常用範本</button>
                <button type="button" data-action="countersign">快速會辦</button>
                <button type="button" data-action="summary">公文摘要</button>
                <button type="button" data-action="ai" hidden>AI 建議（本機）</button>
                <button type="button" data-action="subject" class="secondary">複製主旨</button>
              </div>
            </div>
          </div>
          <div id="drawer" class="card" hidden></div>
        </section>

        <section class="tab-pane" data-pane="tools" hidden>
          <div class="card">
            <h3>附件與公文轉換</h3>
            <div class="actions">
              <button type="button" data-action="attachments">附件整理</button>
              <button type="button" data-action="announcement">轉成公告</button>
              <button type="button" data-action="calendar">加入行事曆</button>
              <button type="button" class="secondary" data-action="diagnostics">複製欄位診斷</button>
            </div>
            <p class="meta">轉成公告與加入行事曆僅帶入非密件摘要至轉換預覽頁，不會自動發布或送出。</p>
          </div>
        </section>
      </div>
      <div class="footer">
        <p id="message" role="status">正式存檔、簽核、會辦與歸檔請於 SPEED30 畫面人工確認（v1.0.12｜苗栗縣永貞國小彭智標開發）。</p>
      </div>
    </aside>
  </div>`;

  const panel = root.getElementById('panel');
  const backdrop = root.getElementById('backdrop');
  const toggle = root.getElementById('toggle');
  const closeBtn = root.getElementById('closePanel');
  const dockBtn = root.getElementById('dockSide');
  const msg = root.getElementById('message');
  const drawer = root.getElementById('drawer');

  function clearDrawer() {
    drawer.replaceChildren();
    drawer.hidden = true;
  }

  function syncBackdrop() {
    const isCenter = root.getElementById('shell')?.dataset.side === 'center';
    if (backdrop) backdrop.hidden = panel.hidden || !isCenter;
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    syncBackdrop();
    if (open) refreshToolbarStatus();
  }

  async function applyTemplate(chosen) {
    const target = selectedCandidate(root);
    if (!target) {
      msg.textContent = '目前找不到可編輯的擬辦欄位；請先切換至可簽辦畫面或使用「附件與診斷 → 複製欄位診斷」核對。';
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
      const refLines = [
        chosen.classification && `建議分類號：${chosen.classification}`,
        chosen.caseNumber && `建議案次號：${chosen.caseNumber}`,
        chosen.approvalLevel && `建議決行層級：${chosen.approvalLevel}`,
        chosen.countersign?.length && `建議會辦單位：${chosen.countersign.join('、')}`
      ].filter(Boolean);
      if (refLines.length) {
        clearDrawer();
        const cardTitle = document.createElement('h3');
        cardTitle.textContent = `範本「${chosen.name}」行政欄位對照卡`;
        const refText = document.createElement('p');
        refText.className = 'meta';
        refText.textContent = `${refLines.join('\n')}\n（請於 SPEED30 原站自行核對與輸入，本工具不自動推定或送出）`;
        drawer.append(cardTitle, refText);
        drawer.hidden = false;
      }
      msg.textContent = `已將草稿填入「${target.label}」；請自行檢查、儲存及傳送。`;
    } else {
      msg.textContent = result.reason || '未填入擬辦草稿。';
    }
  }

  toggle.onclick = () => setOpen(panel.hidden);
  closeBtn.onclick = () => setOpen(false);
  backdrop.onclick = () => setOpen(false);
  root.getElementById('openSettings').onclick = () => openSettingsModal({
    onSaved: async () => {
      const s = await getSettings();
      applyDockSide(root, s.panelSide);
      syncBackdrop();
      refreshToolbarStatus();
    }
  });
  dockBtn.onclick = async () => {
    const cur = root.getElementById('shell').dataset.side;
    const next = cur === 'center' ? 'right' : cur === 'right' ? 'left' : 'center';
    applyDockSide(root, next);
    syncBackdrop();
    await setSettings({ panelSide: next });
  };

  for (const btn of root.querySelectorAll('.tab-btn')) {
    btn.onclick = () => {
      switchTab(root, btn.dataset.tab);
      refreshToolbarStatus();
    };
  }

  root.getElementById('listSearch').addEventListener('input', () => refreshToolbarStatus());

  if (!globalThis.__speed30Keybound) {
    globalThis.__speed30Keybound = true;
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (isSettingsModalOpen()) {
        closeSettingsModal();
        return;
      }
      const activeRoot = document.getElementById('speed30-helper-host')?.shadowRoot;
      const activePanel = activeRoot?.getElementById('panel');
      const activeToggle = activeRoot?.getElementById('toggle');
      const activeBackdrop = activeRoot?.getElementById('backdrop');
      if (activePanel && !activePanel.hidden) {
        activePanel.hidden = true;
        if (activeBackdrop) activeBackdrop.hidden = true;
        activeToggle?.setAttribute('aria-expanded', 'false');
      }
    });
  }

  panel.addEventListener('click', async e => {
    const action = e.target?.dataset?.action;
    if (!action) return;
    await refreshToolbarStatus();
    clearDrawer();

    const doc = currentDocument();
    const settings = await getSettings();

    if (action === 'diagnostics') {
      const diag = collectDiagnostics(document, { page: isEditorPage() ? 'editor' : 'list' });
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
      switchTab(root, 'sign');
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
      switchTab(root, 'sign');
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
      switchTab(root, 'sign');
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
      await openWorkspaceModal({ tab: 'converter', draft });
      msg.textContent = action === 'calendar'
        ? '已於同頁開啟轉換預覽並暫帶摘要欄位；請確認活動日期後下載 ICS 或建立日曆。'
        : '已於同頁開啟轉換預覽並暫帶摘要欄位；請確認公告草稿（不自動發布）。';
      return;
    }

    if (action === 'ai') {
      if (doc.restricted) {
        msg.textContent = '偵測到密件或限閱標記，依資安規定禁止送交任何 AI 模型。';
        return;
      }
      if (!settings.aiEnabled) {
        switchTab(root, 'sign');
        const info = document.createElement('p');
        info.className = 'meta';
        info.textContent = '本機 AI 功能目前為關閉狀態（預設不連線任何模型）。\n如需使用，請至擴充功能「個人設定」啟用並設定本機模型端點（如 Ollama 或 LM Studio，禁止外送外部雲端 AI）。';
        drawer.append(info);
        drawer.hidden = false;
        msg.textContent = '本機 AI 尚未啟用；所有核心功能不受影響。';
        return;
      }
      switchTab(root, 'sign');
      const heading = document.createElement('h3');
      heading.textContent = '本機 AI 建議草稿（送出前去識別化確認）';
      const taskSelect = document.createElement('select');
      taskSelect.setAttribute('aria-label', 'AI 任務類型');
      for (const [k, v] of Object.entries(AI_TASKS)) taskSelect.append(new Option(v.label, k));
      const previewBox = document.createElement('textarea');
      previewBox.readOnly = true;
      previewBox.setAttribute('aria-label', '去識別化傳送預覽');
      const redactHint = document.createElement('p');
      redactHint.className = 'meta';
      const resultBox = document.createElement('div');
      resultBox.style.cssText = 'display:flex;flex-direction:column;gap:6px';

      const updatePreview = () => {
        const built = buildPromptPayload({
          task: taskSelect.value,
          role: settings.role,
          subject: doc.subject,
          agency: doc.agency,
          deadline: doc.deadline,
          body: doc.body
        });
        previewBox.value = built.redactedPreview || '（目前畫面未擷取到公文文字）';
        redactHint.textContent = built.redactedHits.length
          ? `已自動去識別化：${built.redactedHits.map(h => `${h.label} ${h.count} 處`).join('、')}。請確認無敏感資訊後再送至本機端點（${settings.aiEndpoint}）。`
          : `將傳送上述摘要至本機端點（${settings.aiEndpoint}），不外傳至外部雲端服務。`;
      };
      taskSelect.onchange = updatePreview;
      updatePreview();

      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.textContent = '確認送至本機模型產生草稿';
      runBtn.onclick = async () => {
        runBtn.disabled = true;
        resultBox.replaceChildren();
        msg.textContent = '正在呼叫本機模型產生建議草稿…';
        try {
          const res = await sendRuntime({
            type: 'AI_SUGGEST',
            task: taskSelect.value,
            restricted: !!doc.restricted,
            subject: doc.subject,
            agency: doc.agency,
            deadline: doc.deadline,
            body: doc.body
          });
          if (!res?.ok) throw Error(res?.error || '本機模型呼叫失敗');
          const tag = document.createElement('strong');
          tag.style.fontSize = '12.5px';
          tag.textContent = res.result.label;
          const out = document.createElement('textarea');
          out.value = res.result.content;
          out.setAttribute('aria-label', 'AI 建議草稿內容');
          const rowBtns = document.createElement('div');
          rowBtns.className = 'row-actions';
          const fillBtn = document.createElement('button');
          fillBtn.type = 'button';
          fillBtn.textContent = '預覽填入擬辦欄';
          fillBtn.onclick = () => {
            const target = selectedCandidate(root);
            if (!target) { msg.textContent = '目前找不到可編輯的擬辦欄位。'; return; }
            const r = fillOpinion(target.field, out.value, { mode: target.mode });
            msg.textContent = r.ok ? `已填入 AI 建議草稿至「${target.label}」；請務必人工核對後再存檔或傳送。` : r.reason;
          };
          const cpBtn = document.createElement('button');
          cpBtn.type = 'button';
          cpBtn.className = 'secondary';
          cpBtn.textContent = '複製草稿';
          cpBtn.onclick = async () => {
            const ok = await copyText(out.value);
            msg.textContent = ok ? 'AI 建議草稿已複製。' : '無法存取剪貼簿。';
          };
          rowBtns.append(fillBtn, cpBtn);
          resultBox.append(tag, out, rowBtns);
          msg.textContent = '本機模型已回傳建議草稿；請人工核對，不可直接當作正式公文送出。';
        } catch (err) {
          msg.textContent = `本機 AI 呼叫失敗：${err.message || err}`;
        } finally {
          runBtn.disabled = false;
        }
      };

      drawer.append(heading, taskSelect, previewBox, redactHint, runBtn, resultBox);
      drawer.hidden = false;
      msg.textContent = '請檢視上方去識別化內容，確認無誤後再按送出。';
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
        doc.body ? `說明摘錄：${doc.body.slice(0, 180)}` : '',
        '請閱讀公文本文後自行補充。'
      ].filter(Boolean);
      msg.textContent = lines.join('\n');
    }
  });

  document.body.append(host);
  getSettings().then(s => applyDockSide(root, s.panelSide)).catch(() => {});
  refreshToolbarStatus();
}

export async function syncDockSide() {
  const root = document.getElementById('speed30-helper-host')?.shadowRoot;
  if (!root) return;
  const s = await getSettings();
  applyDockSide(root, s.panelSide);
  const panel = root.getElementById('panel');
  const backdrop = root.getElementById('backdrop');
  if (backdrop && panel) backdrop.hidden = panel.hidden || root.getElementById('shell')?.dataset.side !== 'center';
}

export function setInlineBarMounted(mounted) {
  const toggle = document.getElementById('speed30-helper-host')?.shadowRoot?.getElementById('toggle');
  if (toggle) toggle.hidden = !!mounted;
}

export function togglePanel() {
  mountToolbar();
  const root = document.getElementById('speed30-helper-host')?.shadowRoot;
  const panel = root?.getElementById('panel');
  const toggle = root?.getElementById('toggle');
  const backdrop = root?.getElementById('backdrop');
  if (!panel) return;
  const nextOpen = panel.hidden;
  panel.hidden = !nextOpen;
  if (backdrop) backdrop.hidden = !nextOpen || root.getElementById('shell')?.dataset.side !== 'center';
  toggle?.setAttribute('aria-expanded', String(nextOpen));
  if (nextOpen) refreshToolbarStatus();
}

export async function openPanelTab(tab) {
  mountToolbar();
  const root = document.getElementById('speed30-helper-host')?.shadowRoot;
  if (!root) return;
  root.getElementById('panel').hidden = false;
  const backdrop = root.getElementById('backdrop');
  if (backdrop) backdrop.hidden = root.getElementById('shell')?.dataset.side !== 'center';
  root.getElementById('toggle')?.setAttribute('aria-expanded', 'true');
  switchTab(root, tab);
  await refreshToolbarStatus();
}

export async function openPanelForDocument(docId, { preview = false } = {}) {
  mountToolbar();
  const root = document.getElementById('speed30-helper-host')?.shadowRoot;
  if (!root) return;
  if (selectedDocId !== docId) {
    selectedDocId = docId;
    const draftBox = root.getElementById('listDraftInput');
    if (draftBox) draftBox.value = '';
  }
  root.getElementById('panel').hidden = false;
  const backdrop = root.getElementById('backdrop');
  if (backdrop) backdrop.hidden = root.getElementById('shell')?.dataset.side !== 'center';
  root.getElementById('toggle')?.setAttribute('aria-expanded', 'true');
  switchTab(root, 'list');
  await refreshToolbarStatus();
  if (preview) root.getElementById('btnPreviewOriginal')?.click();
}

export async function triggerToolbarAction(action) {
  mountToolbar();
  const root = document.getElementById('speed30-helper-host')?.shadowRoot;
  if (!root) return;
  root.getElementById('panel').hidden = false;
  const backdrop = root.getElementById('backdrop');
  if (backdrop) backdrop.hidden = root.getElementById('shell')?.dataset.side !== 'center';
  root.getElementById('toggle')?.setAttribute('aria-expanded', 'true');
  if (['attachments', 'announcement', 'calendar', 'diagnostics'].includes(action)) {
    switchTab(root, 'tools');
  } else {
    switchTab(root, 'sign');
  }
  await refreshToolbarStatus();
  root.querySelector(`button[data-action="${action}"]`)?.click();
}
