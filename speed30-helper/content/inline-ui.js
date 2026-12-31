import {getGrid, getGridRows, getGridColumnIndices, readGrid} from '../adapters/miaoli-speed30/grid.js';
import {isEditorPage} from './page-detector.js';
import {getSettings} from '../shared/storage.js';
import {openPanelForDocument, openPanelTab, triggerToolbarAction, togglePanel, setInlineBarMounted, refreshToolbarStatus, syncDockSide} from './toolbar.js';
import {openWorkspaceModal, closeSettingsModal} from './settings-modal.js';

const BAR_ID = 'speed30-inline-bar';
const ROW_STYLE_ID = 'speed30-row-style';

function ensureRowStyle() {
  if (document.getElementById(ROW_STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = ROW_STYLE_ID;
  st.textContent = `
    .speed30-row-actions{display:inline-flex;flex-wrap:wrap;gap:4px;margin-left:6px;vertical-align:middle}
    .speed30-row-cell{white-space:normal !important;overflow:visible !important}
    .speed30-row-btn{font:600 12px/1.3 'Microsoft JhengHei','Noto Sans TC',system-ui,sans-serif;padding:2px 8px;border-radius:4px;border:1px solid #c5d7ea;background:#fff;color:#2c4f85;cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s}
    .speed30-row-btn:hover{background:#edf4fc;border-color:#2c4f85}
    .speed30-row-btn.primary{background:#2c4f85;border-color:#2c4f85;color:#fff}
    .speed30-row-btn.primary:hover{background:#223f6b}
    .speed30-row-btn:focus-visible{outline:2px solid #edaa38;outline-offset:1px}
    .speed30-row-secret{display:inline-block;font:600 11.5px/1.3 'Microsoft JhengHei',sans-serif;padding:2px 7px;border-radius:4px;background:#f3f4f6;color:#6b7280;border:1px solid #d1d5db}
  `;
  (document.head || document.documentElement).append(st);
}

function findInlineAnchor(isEditor) {
  if (isEditor) {
    return document.querySelector('.desktop-title')
      || document.querySelector('ul.nav-list')
      || document.querySelector('.ContentEditor')
      || document.querySelector('#detailView:not([hidden])')
      || document.querySelector('main')
      || document.body?.firstElementChild
      || null;
  }
  const grid = getGrid();
  if (grid) {
    const tableWrap = grid.closest('.table-scroll');
    return tableWrap || grid;
  }
  return document.querySelector('[data-speed-funcid="ToDoCaseHandling"]') || null;
}

function openExtensionPage(page) {
  chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_PAGE', page }).catch(() => {});
}

function buildInlineBar(mode, docCount) {
  const host = document.createElement('div');
  host.id = BAR_ID;
  host.dataset.mode = mode;
  host.style.cssText = 'display:block;width:100%;margin:6px 0;box-sizing:border-box';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{display:block;font-family:'Microsoft JhengHei','Noto Sans TC',system-ui,sans-serif}
    .bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px;background:#ffffff;border:1px solid #d4e2f0;border-radius:6px;box-shadow:0 1px 2px rgba(44,79,133,.06)}
    .brand{display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:999px;border:0;background:#2c4f85;color:#fff;font:700 12.5px/1.3 inherit;cursor:pointer;white-space:nowrap}
    .brand:hover{background:#223f6b}
    .btn{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:4px;border:1px solid #cddceb;background:#fff;color:#2c4f85;font:600 12.5px/1.3 inherit;cursor:pointer;white-space:nowrap}
    .btn[hidden]{display:none}
    .btn:hover{background:#edf4fc;border-color:#2c4f85}
    .btn:focus-visible,.brand:focus-visible{outline:2px solid #edaa38;outline-offset:1px}
    .count{background:#1885e6;color:#fff;border-radius:999px;padding:0 6px;font-size:11px;font-weight:700;margin-left:2px}
    .spacer{flex:1}
    .hint{font-size:11.5px;color:#5a7490;white-space:nowrap}
    @media(prefers-color-scheme:dark){
      .bar{background:#1b2938;border-color:#354d66}
      .btn{background:#233548;border-color:#3d5875;color:#dce9f7}
      .btn:hover{background:#2d445c}
      .hint{color:#9ab2ca}
    }
  </style>
  <div class="bar" role="toolbar" aria-label="SPEED30 公文小助手內嵌工具列">
    <button type="button" class="brand" data-cmd="toggle">公文小助手</button>
    <div id="btns" style="display:contents"></div>
    <span class="spacer"></span>
    <span class="hint">人工確認輔助｜不自動送出｜苗栗縣永貞國小彭智標開發</span>
  </div>`;

  const btns = root.getElementById('btns');
  const addBtn = (label, cmd, badge = '') => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.dataset.cmd = cmd;
    btn.textContent = label;
    if (badge !== '') {
      const span = document.createElement('span');
      span.className = 'count';
      span.textContent = String(badge);
      btn.append(span);
    }
    btns.append(btn);
  };

  if (mode === 'editor') {
    addBtn('快速擬辦', 'action:quick');
    addBtn('常用範本', 'action:templates');
    addBtn('會辦核對', 'action:countersign');
    addBtn('附件整理', 'action:attachments');
    addBtn('轉公告／日曆', 'action:announcement');
    addBtn('本機 AI 建議', 'action:ai');
    addBtn('欄位診斷', 'action:diagnostics');
    addBtn('設定與範本', 'settings');
    addBtn('展開完整面板', 'tab:sign');
    const aiBtn = root.querySelector('button[data-cmd="action:ai"]');
    if (aiBtn) aiBtn.hidden = true;
    getSettings().then(s => { if (aiBtn) aiBtn.hidden = !s.aiEnabled; }).catch(() => {});
  } else {
    addBtn('清單預擬辦', 'tab:list', docCount);
    addBtn('公文轉換／ZIP', 'modal:converter');
    addBtn('歸檔核對', 'modal:archive');
    addBtn('欄位診斷', 'action:diagnostics');
    addBtn('設定與範本', 'modal:general');
  }

  root.querySelector('.bar').addEventListener('click', e => {
    const btn = e.target?.closest?.('button[data-cmd]');
    const cmd = btn?.dataset?.cmd;
    if (!cmd) return;
    if (cmd === 'toggle') { togglePanel(); return; }
    if (cmd === 'settings' || cmd.startsWith('modal:')) {
      const targetTab = cmd === 'settings' ? 'general' : cmd.slice(6);
      openWorkspaceModal({ tab: targetTab, onSaved: async () => { await syncDockSide(); syncInlineUI(); refreshToolbarStatus(); } });
      return;
    }
    if (cmd.startsWith('tab:')) { openPanelTab(cmd.slice(4)); return; }
    if (cmd.startsWith('action:')) { triggerToolbarAction(cmd.slice(7)); }
  });

  return host;
}

export function syncInlineUI() {
  if (window !== top) return false;
  const isEditor = isEditorPage();
  const mode = isEditor ? 'editor' : 'list';
  const anchor = findInlineAnchor(isEditor);
  const existing = document.getElementById(BAR_ID);

  if (!anchor || !anchor.parentElement) {
    existing?.remove();
    setInlineBarMounted(false);
    return false;
  }

  const docs = isEditor ? [] : (readGrid() || []);
  if (!existing || existing.dataset.mode !== mode) {
    existing?.remove();
    const bar = buildInlineBar(mode, docs.length);
    if (isEditor && (anchor.matches('main') || anchor === document.body.firstElementChild)) {
      anchor.prepend(bar);
    } else {
      anchor.parentElement.insertBefore(bar, anchor);
    }
  } else if (mode === 'list') {
    const countBadge = existing.shadowRoot?.querySelector('.count');
    if (countBadge) countBadge.textContent = String(docs.length);
  } else if (mode === 'editor') {
    const aiBtn = existing.shadowRoot?.querySelector('button[data-cmd="action:ai"]');
    if (aiBtn) getSettings().then(s => { aiBtn.hidden = !s.aiEnabled; }).catch(() => {});
  }

  if (!isEditor) syncRowButtons(docs);
  setInlineBarMounted(true);
  return true;
}

function syncRowButtons(docs) {
  const grid = getGrid();
  if (!grid || !docs?.length) return;
  ensureRowStyle();
  const rows = getGridRows(grid);
  const idx = getGridColumnIndices(grid);
  if (!idx) return;

  rows.forEach(({ cells }, i) => {
    const doc = docs[i];
    if (!doc) return;
    const targetCell = (idx.number >= 0 && cells[idx.number]) || (idx.subject >= 0 && cells[idx.subject]);
    if (!targetCell) return;
    targetCell.classList.add('speed30-row-cell');

    const existing = targetCell.querySelector('.speed30-row-actions');
    if (existing && existing.dataset.speed30DocId === doc.id) return;
    existing?.remove();

    const wrap = document.createElement('div');
    wrap.className = 'speed30-row-actions';
    wrap.dataset.speed30DocId = doc.id;

    if (doc.restricted) {
      const badge = document.createElement('span');
      badge.className = 'speed30-row-secret';
      badge.textContent = '密件（不自動擷取）';
      wrap.append(badge);
    } else {
      const draftBtn = document.createElement('button');
      draftBtn.type = 'button';
      draftBtn.className = 'speed30-row-btn primary';
      draftBtn.textContent = '預擬辦';
      draftBtn.title = '於工作面板預選範本並編輯本案擬辦草稿';
      draftBtn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        openPanelForDocument(doc.id, { preview: false });
      };

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'speed30-row-btn';
      previewBtn.textContent = '讀明細';
      previewBtn.title = '嘗試開啟原站明細並於面板檢視摘要';
      previewBtn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        openPanelForDocument(doc.id, { preview: true });
      };
      wrap.append(draftBtn, previewBtn);
    }
    targetCell.append(wrap);
  });
}

export function unmountInlineUI() {
  closeSettingsModal();
  document.getElementById(BAR_ID)?.remove();
  document.querySelectorAll('.speed30-row-actions').forEach(el => el.remove());
  document.querySelectorAll('.speed30-row-cell').forEach(el => el.classList.remove('speed30-row-cell'));
  document.getElementById(ROW_STYLE_ID)?.remove();
  setInlineBarMounted(false);
}
