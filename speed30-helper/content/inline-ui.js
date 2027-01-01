import {getGrid, getGridRows, getGridColumnIndices, readGrid} from '../adapters/miaoli-speed30/grid.js';
import {currentDocument, readAttachments} from '../adapters/miaoli-speed30/document.js';
import {opinionField, opinionCandidatesInfo, editorEnvironment, getOpinion, applyOpinionConfirmed} from '../adapters/miaoli-speed30/editor.js';
import {isArchivableDoc, inspectCountersign} from '../adapters/miaoli-speed30/workflow.js';
import {isEditorPage} from './page-detector.js';
import {openWorkspaceModal, closeSettingsModal} from './settings-modal.js';
import {openComposeModal, closeComposeModal} from './compose-modal.js';
import {loadTemplates, saveTemplates, recommendTemplates, isSupervisorRole} from '../modules/templates/templates.js';
import {attachmentNames as rename} from '../modules/attachments/naming.js';
import {OPINION_AI_TASKS, buildPromptPayload, extractDraftOptions} from '../modules/ai/provider.js';
import {detectHostThemeColor, resolveThemePalette, applyPaletteVars} from '../modules/theme/detect.js';
import {getSettings, getDetectedThemeHex, setDetectedThemeHex, isContextInvalidatedError, isExtensionContextInvalidated} from '../shared/storage.js';
import {deadlineStatus} from '../shared/utils.js';

const BAR_ID = 'speed30-inline-bar';
const ROW_STYLE_ID = 'speed30-row-style';
const NAV_ITEM_CLASS = 'speed30-nav-item';
const COMMON_UNITS = ['教務處', '學務處', '總務處', '輔導室', '人事室', '會計室'];

let openSubPanelKind = '';
let lastEditorSignature = '';
let reviewModeDocKey = '';
let reviewModeOverride = null;
let headerActionHandlers = { compose: null, announcement: null, attachments: null, settings: null };

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

async function sendRuntime(msg) {
  if (isExtensionContextInvalidated()) {
    return { ok: false, error: '擴充功能剛剛更新或重新載入，請先按 F5 重新整理此公文分頁。' };
  }
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch (e) {
    return {
      ok: false,
      error: isContextInvalidatedError(e)
        ? '擴充功能剛剛更新或重新載入，請先按 F5 重新整理此公文分頁。'
        : '無法連線至擴充功能背景服務'
    };
  }
}

function ensureRowStyle() {
  if (document.getElementById(ROW_STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = ROW_STYLE_ID;
  st.textContent = `
    .speed30-due-badge{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;font:700 11px/1.3 'Microsoft JhengHei',sans-serif;vertical-align:middle;white-space:nowrap}
    .speed30-due-badge.overdue{background:#fde2e1;color:#9b1c1c;border:1px solid #f8b4b4}
    .speed30-due-badge.today{background:#ffedd5;color:#9a3412;border:1px solid #fdba74}
    .speed30-due-badge.soon{background:#fef3c7;color:#854d0e;border:1px solid #fcd34d}
    .speed30-row-secret{display:inline-block;margin-left:6px;font:600 11px/1.3 'Microsoft JhengHei',sans-serif;padding:1px 6px;border-radius:4px;background:#f3f4f6;color:#6b7280;border:1px solid #d1d5db;vertical-align:middle}
    .speed30-archive-badge{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;font:700 11px/1.3 'Microsoft JhengHei',sans-serif;background:#e0f2fe;color:#075985;border:1px solid #7dd3fc;vertical-align:middle;white-space:nowrap}
    .speed30-archive-badge.pending-note{background:#fef9c3;color:#854d0e;border-color:#fde047}
    .speed30-nav-item.speed30-nav-first{margin-left:10px;position:relative}
    .speed30-nav-item.speed30-nav-first::before{content:'';position:absolute;left:-6px;top:6px;bottom:6px;width:1px;background:#cbd5e1}
    .speed30-nav-item a{cursor:pointer;text-decoration:none}
  `;
  (document.head || document.documentElement).append(st);
}

function isElVisible(el) {
  if (!el || !el.isConnected) return false;
  try {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
  } catch {}
  const r = el.getBoundingClientRect?.();
  return !r || (r.width > 0 && r.height > 0);
}

function findHeaderNavList() {
  const list = document.querySelector('div.header ul.nav.nav-list, .priority-nav ul.nav.nav-list');
  return (list && isElVisible(list)) ? list : null;
}

function clearHeaderNavButtons() {
  document.querySelectorAll(`.${NAV_ITEM_CLASS}`).forEach(el => el.remove());
}

function syncHeaderNavButtons({ showCompose = false } = {}) {
  const navList = findHeaderNavList();
  if (!navList) {
    clearHeaderNavButtons();
    return false;
  }
  ensureRowStyle();
  const existingCompose = navList.querySelector('[data-speed30-nav="compose"]');
  if (navList.querySelector(`.${NAV_ITEM_CLASS}`) && Boolean(existingCompose) === showCompose) return true;
  clearHeaderNavButtons();

  const items = [
    ...(showCompose ? [{ key: 'compose', label: 'AI 創簽稿(試用)', title: '以本機 Ollama 草擬公文本文（主旨／說明／擬辦或辦法），不會填入簽核意見欄' }] : []),
    { key: 'announcement', label: '轉公告／日曆', title: '於同頁視窗整理公文公告、苗栗校網草稿與行事曆' },
    { key: 'attachments', label: '整理附件', title: '檢視本公文附件並複製建議檔名' },
    { key: 'settings', label: '小助手設定', title: '於同頁開啟個人設定、簽辦範本與本機 AI 設定' }
  ];
  items.forEach((item, idx) => {
    const li = document.createElement('li');
    li.className = `sg-btn sg-btn-default ${NAV_ITEM_CLASS}${idx === 0 ? ' speed30-nav-first' : ''}`;
    li.dataset.speed30Nav = item.key;
    const a = document.createElement('a');
    a.href = 'javascript:void(0)';
    a.textContent = item.label;
    a.title = item.title;
    a.onclick = e => {
      e.preventDefault();
      headerActionHandlers[item.key]?.();
    };
    li.append(a);
    navList.append(li);
  });
  return true;
}

function findEditorDock() {
  // 1. 優先緊貼右欄原站「可／閱／發／如擬／同意」詞片列正下方（零遮擋中間公文本文）
  const chips = [...document.querySelectorAll('[data-speed-action="InsertOpinion0"]')].filter(isElVisible);
  if (chips.length) {
    const chipRow = chips[0].parentElement;
    if (chipRow?.parentElement) {
      return { anchor: chipRow, position: 'after', dock: 'aside' };
    }
  }
  // 2. 次優先：右欄「發表意見」的 .comment-content 卡片正下方
  const commentBox = [...document.querySelectorAll('.aside .comment-content, .aside .aside-mod-content .comment-tab-content')].find(isElVisible);
  if (commentBox?.parentElement) {
    return { anchor: commentBox, position: 'after', dock: 'aside' };
  }
  // 3. 退回：傳統頂部嵌入（適用於無三欄結構之舊版頁面或離線模擬站）
  const topAnchor = document.querySelector('.desktop-title')
    || document.querySelector('ul.nav-list')
    || document.querySelector('.ContentEditor')
    || document.querySelector('#detailView:not([hidden])')
    || document.querySelector('main')
    || document.body?.firstElementChild
    || null;
  if (!topAnchor) return null;
  const pos = (topAnchor.matches('main') || topAnchor === document.body.firstElementChild) ? 'prepend' : 'before';
  return { anchor: topAnchor, position: pos, dock: 'top' };
}

function findInlineAnchor(isEditor) {
  if (isEditor) return findEditorDock();
  const grid = getGrid();
  if (grid) {
    const tableWrap = grid.closest('.table-scroll');
    return { anchor: tableWrap || grid, position: 'before', dock: 'top' };
  }
  const fallback = document.querySelector('[data-speed-funcid="ToDoCaseHandling"]');
  return fallback ? { anchor: fallback, position: 'before', dock: 'top' } : null;
}

let lastThemeApplied = '';

async function syncInlineTheme(host) {
  if (!host) return;
  try {
    const [settings, savedHex] = await Promise.all([getSettings(), getDetectedThemeHex()]);
    const liveHex = detectHostThemeColor(document) || savedHex || '';
    if (liveHex && liveHex !== savedHex) {
      setDetectedThemeHex(liveHex).catch(() => {});
    }
    const palette = resolveThemePalette({ preset: settings.themePreset || 'auto', detectedHex: liveHex });
    const sig = `${palette.primary}|${settings.themePreset || 'auto'}`;
    if (sig !== lastThemeApplied) {
      lastThemeApplied = sig;
      applyPaletteVars(host, palette);
    }
  } catch {}
}

function createBarHost(mode, dock = 'top') {
  const host = document.createElement('div');
  host.id = BAR_ID;
  host.dataset.mode = mode;
  host.dataset.dock = dock;
  host.style.cssText = dock === 'aside'
    ? 'display:block;width:100%;margin:6px 0 8px;box-sizing:border-box'
    : 'display:block;width:100%;margin:6px 0;box-sizing:border-box';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{--s30-primary:#2c4f85;--s30-primary-hover:#223f6b;--s30-soft:#edf4fc;--s30-soft2:#e3eef9;--s30-border:#cddceb;--s30-border-strong:#bfd2e6;--s30-text:#244476;--s30-on-primary:#ffffff;display:block;font-family:'Microsoft JhengHei','Noto Sans TC',system-ui,sans-serif;color:#14283b}
    *{box-sizing:border-box}
    .wrap{background:#ffffff;border:1px solid var(--s30-border);border-radius:6px;box-shadow:0 1px 2px rgba(44,79,133,.06);overflow:hidden}
    :host([data-dock="aside"]) .wrap{background:#f8fafd;border-color:var(--s30-border);border-radius:4px;box-shadow:none}
    .bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px}
    :host([data-dock="aside"]) .bar{gap:5px;padding:6px 8px}
    .tag-title{font-size:12px;font-weight:700;color:var(--s30-primary);padding:3px 8px;background:var(--s30-soft);border-radius:999px;white-space:nowrap}
    .btn{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:4px;border:1px solid var(--s30-border);background:#fff;color:var(--s30-primary);font:600 12.5px/1.3 inherit;cursor:pointer;white-space:nowrap}
    :host([data-dock="aside"]) .btn{padding:3px 8px;font-size:12px}
    .btn:hover{background:var(--s30-soft);border-color:var(--s30-primary)}
    .btn.primary{background:var(--s30-primary);border-color:var(--s30-primary);color:var(--s30-on-primary)}
    .btn.primary:hover{background:var(--s30-primary-hover)}
    .btn.rec{background:var(--s30-soft);border-color:var(--s30-primary);color:var(--s30-text)}
    .btn.warn{background:#fff8eb;border-color:#e5a93c;color:#7a4b00}
    .btn[hidden]{display:none}
    .btn:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #edaa38;outline-offset:1px}
    .sep{width:1px;height:18px;background:var(--s30-border);margin:0 2px}
    .count{background:var(--s30-primary);color:var(--s30-on-primary);border-radius:999px;padding:0 6px;font-size:11px;font-weight:700}
    .count.urgent{background:#dc2626}
    .spacer{flex:1}
    .hint{font-size:12px;color:var(--s30-text);opacity:.82;white-space:nowrap}
    .status-pill{font-size:12px;font-weight:600;padding:3px 8px;border-radius:999px;background:#f3f4f6;color:#4b5563;white-space:nowrap}
    .status-pill.warn{background:#fef3c7;color:#92400e}
    select{padding:3px 7px;border:1px solid var(--s30-border-strong);border-radius:4px;font:inherit;font-size:12px;color:var(--s30-text);background:#fff}
    #confirmStrip{padding:8px 12px;background:var(--s30-soft);border-top:1px solid var(--s30-border);display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12.5px}
    #confirmStrip.has-existing{background:#fffbeb;border-top-color:#f6d379}
    #confirmStrip.done{background:#f0fdf4;border-top-color:#bbf7d0}
    #confirmStrip[hidden]{display:none}
    #updateBanner{padding:6px 12px;background:#ecfdf5;border-top:1px solid #a7f3d0;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12.5px;color:#065f46}
    #updateBanner[hidden]{display:none}
    #updateBanner .u-text{flex:1;min-width:200px;font-weight:600}
    .strip-text{flex:1;min-width:220px;line-height:1.45;white-space:pre-wrap;color:#14283b}
    .strip-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    #subPanel{padding:10px 12px;background:#f8fbff;border-top:1px solid var(--s30-border);display:flex;flex-direction:column;gap:8px;font-size:12.5px}
    #subPanel[hidden]{display:none}
    .tpl-grid{display:flex;flex-wrap:wrap;gap:6px}
    .meta{margin:0;color:#3b576d;line-height:1.5;white-space:pre-wrap}
    textarea{width:100%;min-height:70px;padding:7px 9px;border:1px solid #bfd2e6;border-radius:6px;font:inherit;font-size:12.5px;background:#fff;color:#14283b;resize:vertical}
    @media(prefers-color-scheme:dark){
      .wrap{background:#1b2938;border-color:#354d66;color:#eef4f8}
      .tag-title{background:#243a52;color:#cfe2f7}
      .btn{background:#233548;border-color:#3d5875;color:#dce9f7}
      .btn:hover{background:#2d445c}
      .btn.rec{background:#264263;border-color:#5f8cc2;color:#fff}
      .sep{background:#354d66}
      .hint,.meta{color:#a8bfd6}
      select,textarea{background:#101923;color:#eef4f8;border-color:#445e78}
      #confirmStrip,#subPanel{background:#162230;border-top-color:#354d66}
      #confirmStrip.has-existing{background:#2c2413;border-top-color:#8a6a1f}
      #confirmStrip.done{background:#14291d;border-top-color:#266341}
      .strip-text{color:#eef4f8}
    }
  </style>
  <div class="wrap">
    <div class="bar" id="bar" role="toolbar" aria-label="SPEED30 公文小助手工具列"></div>
    <div id="updateBanner" hidden role="status"></div>
    <div id="confirmStrip" hidden role="status"></div>
    <div id="subPanel" hidden></div>
  </div>`;
  return host;
}

async function renderUpdateBanner(host) {
  const banner = host?.shadowRoot?.getElementById('updateBanner');
  if (!banner) return;
  const res = await sendRuntime({ type: 'GET_UPDATE_STATUS' });
  const info = res?.ok ? res.result : null;
  if (!info?.hasUpdate || !info.latestVersion) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }
  banner.replaceChildren();
  const text = document.createElement('span');
  text.className = 'u-text';
  text.textContent = `發現公文小助手新版本 v${info.latestVersion}（目前 v${info.currentVersion}）`;
  const updaterBtn = document.createElement('button');
  updaterBtn.type = 'button';
  updaterBtn.className = 'btn primary';
  updaterBtn.textContent = '下載桌面更新小助手';
  updaterBtn.title = '下載 Miaoli-SPEED30-Updater.cmd，點兩下自動更新並於桌面建立石虎圖示捷徑';
  updaterBtn.onclick = () => sendRuntime({ type: 'OPEN_RELEASE_URL', url: info.updaterUrl || info.releaseUrl });
  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.className = 'btn';
  dlBtn.textContent = info.downloadUrl ? `下載 ZIP` : '前往更新頁';
  dlBtn.onclick = () => sendRuntime({ type: 'OPEN_RELEASE_URL', url: info.downloadUrl || info.releaseUrl });
  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'btn';
  dismissBtn.textContent = '略過此版';
  dismissBtn.onclick = async () => {
    await sendRuntime({ type: 'DISMISS_UPDATE_NOTICE', version: info.latestVersion });
    banner.hidden = true;
    banner.replaceChildren();
  };
  banner.append(text, updaterBtn, dlBtn, dismissBtn);
  banner.hidden = false;
}

function decorateListRows(docs) {
  const grid = getGrid();
  if (!grid || !docs?.length) return;
  ensureRowStyle();
  const rows = getGridRows(grid);
  const idx = getGridColumnIndices(grid);
  if (!idx) return;

  rows.forEach(({ cells }, i) => {
    const doc = docs[i];
    if (!doc) return;

    // 1. 直接在原站「限辦日期」格加上低干擾到期徽章（逾期／今日／三日內）
    if (idx.deadline >= 0 && cells[idx.deadline]) {
      const cell = cells[idx.deadline];
      const existing = cell.querySelector('.speed30-due-badge');
      const dl = deadlineStatus(doc.deadline);
      if (['overdue', 'today', 'soon'].includes(dl.code)) {
        const shortLabel = dl.code === 'soon' ? '三日內' : dl.label;
        if (!existing || existing.textContent !== shortLabel) {
          existing?.remove();
          const badge = document.createElement('span');
          badge.className = `speed30-due-badge ${dl.code}`;
          badge.textContent = shortLabel;
          cell.append(badge);
        }
      } else {
        existing?.remove();
      }
    }

    // 2. 密件列在文號旁顯示柔和唯讀「密件」標記
    if (doc.restricted) {
      const targetCell = (idx.number >= 0 && cells[idx.number]) || (idx.subject >= 0 && cells[idx.subject]);
      if (targetCell && !targetCell.querySelector('.speed30-row-secret')) {
        const badge = document.createElement('span');
        badge.className = 'speed30-row-secret';
        badge.textContent = '密件';
        targetCell.append(badge);
      }
    }

    // 3. 決行歸檔註記完成（可送歸檔）列加上低干擾「可送歸檔」徽章
    const archiveTargetCell = (idx.decision >= 0 && cells[idx.decision])
      || (idx.status >= 0 && cells[idx.status])
      || (idx.number >= 0 && cells[idx.number]);
    if (archiveTargetCell) {
      const existingArchive = archiveTargetCell.querySelector('.speed30-archive-badge');
      if (isArchivableDoc(doc)) {
        const ready = !!doc.archiveReady;
        const label = ready ? '可送歸檔' : '待確認註記';
        if (!existingArchive || existingArchive.textContent !== label) {
          existingArchive?.remove();
          const badge = document.createElement('span');
          badge.className = `speed30-archive-badge${ready ? '' : ' pending-note'}`;
          badge.textContent = label;
          badge.title = ready
            ? '決行歸檔註記已完成，可至「待歸檔核對」或於原站人工送歸檔'
            : '僅偵測到決行日期或「已決行」，尚未明確確認完成歸檔註記；請先人工確認';
          archiveTargetCell.append(badge);
        }
      } else {
        existingArchive?.remove();
      }
    }
  });
}

function renderListBar(host, docs) {
  const root = host.shadowRoot;
  const bar = root.getElementById('bar');
  const archiveCount = docs.filter(isArchivableDoc).length;
  const urgentCount = docs.filter(d => ['overdue', 'today', 'soon'].includes(deadlineStatus(d.deadline).code)).length;

  bar.replaceChildren();

  const makeBtn = (label, tab, badgeCount = 0) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.dataset.cmd = `modal:${tab}`;
    btn.textContent = label;
    if (badgeCount > 0) {
      const span = document.createElement('span');
      span.className = 'count';
      span.textContent = String(badgeCount);
      btn.append(span);
    }
    btn.onclick = () => openWorkspaceModal({ tab, onSaved: () => syncInlineUI() });
    return btn;
  };

  bar.append(
    makeBtn('轉公告／整理ZIP', 'converter'),
    makeBtn('待歸檔核對', 'archive', archiveCount),
    makeBtn('設定與範本', 'general')
  );

  const spacer = document.createElement('span');
  spacer.className = 'spacer';
  const hint = document.createElement('span');
  hint.className = 'hint';
  hint.textContent = docs.length
    ? `本頁 ${docs.length} 筆${archiveCount ? `｜可送歸檔 ${archiveCount} 筆` : ''}${urgentCount ? `｜急件 ${urgentCount} 筆` : ''}`
    : '公文小助手就緒';
  bar.append(spacer, hint);
  renderUpdateBanner(host).catch(() => {});
}

async function renderEditorBar(host) {
  const root = host.shadowRoot;
  const bar = root.getElementById('bar');
  const strip = root.getElementById('confirmStrip');
  const subPanel = root.getElementById('subPanel');
  const inAside = host.dataset.dock === 'aside';
  const doc = currentDocument();
  const env = editorEnvironment();
  const candidates = opinionCandidatesInfo();
  const settings = await getSettings();
  const allTemplates = await loadTemplates();
  if (isExtensionContextInvalidated()) {
    unmountInlineUI();
    return;
  }
  const hasHeaderNav = syncHeaderNavButtons({ showCompose: !!(settings.aiEnabled && !doc.restricted) });
  const supervisor = isSupervisorRole(settings.role);
  const currentDocKey = `${doc.number || ''}|${doc.subject || ''}`;
  if (currentDocKey !== reviewModeDocKey) {
    reviewModeDocKey = currentDocKey;
    reviewModeOverride = null;
  }
  const reviewMode = supervisor && (reviewModeOverride !== null ? reviewModeOverride : !!doc.hasPriorOpinion);
  const recommended = recommendTemplates(doc.restricted ? '' : doc.subject, allTemplates, settings.role, { reviewMode });

  const sig = JSON.stringify({
    dock: host.dataset.dock,
    hasHeaderNav,
    subject: doc.subject,
    restricted: doc.restricted,
    decided: env.decided,
    readOnly: env.readOnly,
    role: settings.role,
    reviewMode,
    hasPriorOpinion: !!doc.hasPriorOpinion,
    aiEnabled: settings.aiEnabled,
    candidates: candidates.map(c => `${c.kind}:${c.frameDepth}`),
    topIds: recommended.slice(0, 5).map(t => t.id)
  });
  if (sig === lastEditorSignature && bar.childElementCount > 0) return;
  lastEditorSignature = sig;

  let selectedCandidateIdx = 0;
  const getTarget = () => {
    const live = opinionCandidatesInfo();
    if (!live.length) return null;
    if (live[selectedCandidateIdx]) return live[selectedCandidateIdx];
    const uniq = opinionField();
    return uniq ? (live.find(c => c.field === uniq) || live[0]) : live[0];
  };

  function closeStrip() {
    strip.hidden = true;
    strip.className = '';
    strip.replaceChildren();
  }

  function closeSubPanel() {
    openSubPanelKind = '';
    subPanel.hidden = true;
    subPanel.replaceChildren();
  }

  function showStripMessage(text, cls = '', extraButtons = []) {
    strip.className = cls;
    strip.replaceChildren();
    const span = document.createElement('div');
    span.className = 'strip-text';
    span.textContent = text;
    const actions = document.createElement('div');
    actions.className = 'strip-actions';
    for (const b of extraButtons) actions.append(b);
    strip.append(span, actions);
    strip.hidden = false;
  }

  function makeStripBtn(label, cls, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn ${cls}`.trim();
    b.textContent = label;
    b.onclick = onClick;
    return b;
  }

  // 頁內預覽確認填入（淘汰原生 window.confirm 兩連跳，並提供 1 鍵復原！）
  function promptFillTemplate(tpl) {
    closeSubPanel();
    const target = getTarget();
    if (!target) {
      showStripMessage('目前畫面找不到可編輯的擬辦欄位（請先進入可簽辦狀態，或在「設定 → 問題回報」複製欄位診斷）。', 'has-existing', [
        makeStripBtn('關閉', '', closeStrip)
      ]);
      return;
    }
    if (env.decided) {
      showStripMessage('公文已決行，不執行填入。', 'has-existing', [makeStripBtn('關閉', '', closeStrip)]);
      return;
    }
    if (env.readOnly) {
      showStripMessage('目前為唯讀畫面，不執行填入。', 'has-existing', [makeStripBtn('關閉', '', closeStrip)]);
      return;
    }

    const existing = getOpinion(target.field, { mode: target.mode }).trim();
    const executeFill = async strategy => {
      const res = applyOpinionConfirmed(target.field, tpl.content, { mode: target.mode, strategy });
      if (!res.ok) {
        showStripMessage(res.reason || '無法填入擬辦草稿。', 'has-existing', [makeStripBtn('關閉', '', closeStrip)]);
        return;
      }
      if (tpl.id) {
        try {
          const latest = await loadTemplates();
          const found = latest.find(x => x.id === tpl.id);
          if (found) {
            found.useCount = (found.useCount || 0) + 1;
            await saveTemplates(latest);
          }
        } catch {}
      }
      const refParts = [
        tpl.classification && `分類號 ${tpl.classification}`,
        tpl.caseNumber && `案次 ${tpl.caseNumber}`,
        tpl.approvalLevel && `決行 ${tpl.approvalLevel}`,
        tpl.countersign?.length && `建議會辦：${tpl.countersign.join('、')}`
      ].filter(Boolean);
      const doneMsg = `✓ 已填入「${target.label}」（尚未存檔／傳送，請人工確認）${refParts.length ? `\n對照提示：${refParts.join('｜')}` : ''}`;
      const buttons = [];
      if (res.mode !== 'jdoc') {
        buttons.push(makeStripBtn('↩ 復原', 'warn', () => {
          applyOpinionConfirmed(target.field, res.previous || '', { mode: target.mode, strategy: 'replace' });
          showStripMessage('已復原為填入前內容。', '', [makeStripBtn('關閉', '', closeStrip)]);
        }));
      }
      buttons.push(makeStripBtn('關閉', '', closeStrip));
      showStripMessage(doneMsg, 'done', buttons);
    };

    if (existing) {
      showStripMessage(
        `「${target.label}」已有內容，請選擇如何填入「${tpl.content}」：`,
        'has-existing',
        [
          makeStripBtn('附加在後面', 'primary', () => executeFill('append')),
          makeStripBtn('覆蓋原文', 'warn', () => executeFill('replace')),
          makeStripBtn('取消', '', closeStrip)
        ]
      );
    } else {
      showStripMessage(
        `預覽填入「${target.label}」：${tpl.content}`,
        '',
        [
          makeStripBtn('確認填入', 'primary', () => executeFill('replace')),
          makeStripBtn('取消', '', closeStrip)
        ]
      );
    }
  }

  function toggleSubPanel(kind, renderFn) {
    if (openSubPanelKind === kind && !subPanel.hidden) {
      closeSubPanel();
      return;
    }
    openSubPanelKind = kind;
    subPanel.replaceChildren();
    renderFn(subPanel);
    subPanel.hidden = false;
  }

  bar.replaceChildren();

  if (doc.restricted) {
    const pill = document.createElement('span');
    pill.className = 'status-pill warn';
    pill.textContent = '密件／限閱（不自動擷取或套用）';
    bar.append(pill);
  } else if (env.decided || env.readOnly) {
    const pill = document.createElement('span');
    pill.className = 'status-pill';
    pill.textContent = env.decided ? '公文已決行（唯讀）' : '唯讀畫面';
    bar.append(pill);
  } else {
    if (supervisor) {
      const modeBtn = document.createElement('button');
      modeBtn.type = 'button';
      modeBtn.className = reviewMode ? 'btn primary' : 'btn';
      modeBtn.dataset.cmd = 'toggle-review';
      modeBtn.textContent = reviewMode
        ? (doc.hasPriorOpinion ? '前手已擬辦・如擬 ⇄' : '核稿／批示 ⇄')
        : '自行擬辦 ⇄';
      modeBtn.title = reviewMode
        ? '目前為主管核稿／批示模式（優先顯示「如擬」與簡要補充範本）；點擊切換為自行擬辦。'
        : '目前為自行擬辦模式；若組長已擬辦過，點擊切換為主管核稿／批示模式（如擬／補充）。';
      modeBtn.onclick = () => {
        reviewModeOverride = !reviewMode;
        lastEditorSignature = '';
        syncInlineUI();
      };
      bar.append(modeBtn);
    }
    // 右欄緊湊顯示 3 顆、頂部橫條顯示 4 顆常用推薦範本按鈕
    const topTemplates = recommended.slice(0, inAside ? 3 : 4);
    topTemplates.forEach((tpl, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = tpl.score >= 10 || i === 0 ? 'btn rec' : 'btn';
      btn.dataset.tplId = tpl.id;
      btn.textContent = tpl.score >= 10 ? `★ ${tpl.name}` : tpl.name;
      btn.title = tpl.content;
      btn.onclick = () => promptFillTemplate(tpl);
      bar.append(btn);
    });

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn';
    moreBtn.dataset.cmd = 'more-templates';
    moreBtn.textContent = '更多範本 ▾';
    moreBtn.onclick = () => toggleSubPanel('templates', box => {
      const grid = document.createElement('div');
      grid.className = 'tpl-grid';
      for (const tpl of recommended.slice(0, 18)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = tpl.score >= 10 ? 'btn rec' : 'btn';
        b.textContent = `${tpl.favorite ? '★ ' : ''}${tpl.name}`;
        b.title = tpl.content;
        b.onclick = () => promptFillTemplate(tpl);
        grid.append(b);
      }
      box.append(grid);
    });
    bar.append(moreBtn);
  }

  const openAttachmentsPanel = () => toggleSubPanel('attachments', box => {
    if (doc.restricted) {
      const p = document.createElement('p');
      p.className = 'meta';
      p.textContent = '密件不自動處理附件資訊。';
      box.append(p);
      return;
    }
    const rawItems = readAttachments();
    const ready = rawItems.filter(x => !x.pending);
    const p = document.createElement('p');
    p.className = 'meta';
    if (!ready.length) {
      p.textContent = '目前畫面未偵測到附件清單；請先展開原站附件區，或至「轉公告／整理ZIP」處理本機檔案。';
      box.append(p);
      return;
    }
    const list = rename(ready.map(x => x.name), { date: doc.issuedDate || doc.deadline, agency: doc.agency, number: doc.number, subject: doc.subject });
    p.textContent = ready.map((item, i) => `${i + 1}. [${item.kind}] ${item.name} → ${list[i]}`).join('\n');
    const cp = document.createElement('button');
    cp.type = 'button';
    cp.className = 'btn';
    cp.textContent = '複製建議檔名';
    cp.onclick = async () => {
      const ok = await copyText(list.join('\n'));
      showStripMessage(ok ? `已複製 ${list.length} 筆建議檔名（原站附件未變更）。` : '無法存取剪貼簿。', ok ? 'done' : '', [makeStripBtn('關閉', '', closeStrip)]);
    };
    box.append(p, cp);
  });

  const openAnnouncementModal = async () => {
    if (doc.restricted) {
      showStripMessage('偵測到密件或限閱標記，已停止轉出草稿。', 'has-existing', [makeStripBtn('關閉', '', closeStrip)]);
      return;
    }
    const attachments = readAttachments().filter(x => !x.pending).map(x => x.name);
    await openWorkspaceModal({
      tab: 'converter',
      draft: {
        subject: doc.subject || '',
        agency: doc.agency || '',
        number: doc.number || '',
        issuedDate: doc.issuedDate || '',
        deadline: doc.deadline || '',
        attachments
      },
      onSaved: () => { lastEditorSignature = ''; syncInlineUI(); }
    });
  };

  const openSettings = () => openWorkspaceModal({ tab: 'general', onSaved: () => { lastEditorSignature = ''; syncInlineUI(); } });

  headerActionHandlers = {
    compose: () => openComposeModal(),
    announcement: openAnnouncementModal,
    attachments: openAttachmentsPanel,
    settings: openSettings
  };

  if (!inAside || !hasHeaderNav) {
    const sep = document.createElement('span');
    sep.className = 'sep';
    bar.append(sep);

    const csBtn = document.createElement('button');
    csBtn.type = 'button';
    csBtn.className = 'btn';
    csBtn.dataset.cmd = 'countersign';
    csBtn.textContent = '會辦';
    csBtn.onclick = () => toggleSubPanel('countersign', box => {
      const info = inspectCountersign();
      const suggested = [...new Set(recommended.slice(0, 3).flatMap(t => t.countersign || []).filter(Boolean))];
      const units = suggested.length ? suggested : COMMON_UNITS;
      const p = document.createElement('p');
      p.className = 'meta';
      p.textContent = [
        info.message,
        info.selectedUnits.length ? `目前已選對象：${info.selectedUnits.join('、')}` : '',
        suggested.length ? `範本建議會辦：${suggested.join('、')}` : `常見處室參考：${COMMON_UNITS.join('、')}`
      ].filter(Boolean).join('\n');
      const cp = document.createElement('button');
      cp.type = 'button';
      cp.className = 'btn';
      cp.textContent = '複製建議會辦處室';
      cp.onclick = async () => {
        const ok = await copyText(units.join('、'));
        showStripMessage(ok ? '已複製建議會辦處室；請於 SPEED30 原站人工選取並送出。' : '無法存取剪貼簿。', ok ? 'done' : '', [makeStripBtn('關閉', '', closeStrip)]);
      };
      box.append(p, cp);
    });

    const attBtn = document.createElement('button');
    attBtn.type = 'button';
    attBtn.className = 'btn';
    attBtn.dataset.cmd = 'attachments';
    attBtn.textContent = '附件';
    attBtn.onclick = openAttachmentsPanel;

    const convBtn = document.createElement('button');
    convBtn.type = 'button';
    convBtn.className = 'btn';
    convBtn.dataset.cmd = 'announcement';
    convBtn.textContent = '轉公告／日曆';
    convBtn.onclick = openAnnouncementModal;

    bar.append(csBtn, attBtn, convBtn);
  }

  // 僅在已手動啟用本機 AI 時顯示；右欄專管「簽核意見／核稿」，創簽稿「公文本文」獨立開啟視窗
  if (settings.aiEnabled && !doc.restricted) {
    if (!inAside || !hasHeaderNav) {
      const composeBtn = document.createElement('button');
      composeBtn.type = 'button';
      composeBtn.className = 'btn';
      composeBtn.dataset.cmd = 'compose-doc';
      composeBtn.textContent = 'AI 創簽稿(試用)';
      composeBtn.title = '以本機 Ollama 起草「公文本文」（主旨／說明／擬辦或辦法），不會寫入簽核意見欄';
      composeBtn.onclick = () => openComposeModal();
      bar.append(composeBtn);
    }

    const aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = inAside ? 'btn primary' : 'btn';
    aiBtn.dataset.cmd = 'ai';
    aiBtn.textContent = inAside ? '本機 AI 擬辦／核稿' : '本機 AI';
    aiBtn.onclick = () => toggleSubPanel('ai', box => {
      const taskSelect = document.createElement('select');
      for (const [k, v] of Object.entries(OPINION_AI_TASKS)) taskSelect.append(new Option(v.label, k));
      taskSelect.value = 'auto';

      let priorInput = null;
      const modeStatus = document.createElement('p');
      modeStatus.className = 'meta';
      modeStatus.style.fontWeight = '700';

      if (supervisor) {
        const priorLabel = document.createElement('p');
        priorLabel.className = 'meta';
        priorLabel.textContent = doc.priorOpinions?.length
          ? '前手／組長已擬辦內容（已自動擷取，可補充或清空以改為自行擬稿）：'
          : '前手／組長已擬辦內容（選填：若組長已擬辦可貼上，本機 AI 將自動切換核稿把關並判斷如擬或補充；留空則自動自行擬稿）：';
        priorInput = document.createElement('textarea');
        priorInput.id = 'aiPriorInput';
        priorInput.style.minHeight = '48px';
        priorInput.placeholder = '例如：擬依限填報並公告周知本校教職員工。';
        priorInput.value = (doc.priorOpinions || []).join('\n');
        box.append(priorLabel, priorInput);
      }

      const getPriorList = () => {
        if (!priorInput) return doc.priorOpinions || [];
        return priorInput.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      };

      const preview = document.createElement('textarea');
      preview.readOnly = true;
      const hint = document.createElement('p');
      hint.className = 'meta';
      const refreshPreview = () => {
        const priorOpinions = getPriorList();
        const built = buildPromptPayload({
          task: taskSelect.value,
          role: settings.role,
          subject: doc.subject,
          agency: doc.agency,
          deadline: doc.deadline,
          body: doc.body,
          priorOpinions
        });
        modeStatus.textContent = `AI 自動判定：${built.modeLabel}`;
        preview.value = built.redactedPreview || '（未擷取到公文文字）';
        hint.textContent = built.redactedHits.length
          ? `已去識別化：${built.redactedHits.map(h => `${h.label} ${h.count} 處`).join('、')}（僅傳送至本機 ${settings.aiEndpoint}）`
          : `僅傳送至本機端點（${settings.aiEndpoint}），不外傳雲端。`;
      };
      taskSelect.onchange = refreshPreview;
      if (priorInput) priorInput.oninput = refreshPreview;
      refreshPreview();

      const resultWrap = document.createElement('div');
      resultWrap.style.cssText = 'display:flex;flex-direction:column;gap:6px';
      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'btn primary';
      runBtn.textContent = '確認送至本機模型';
      runBtn.onclick = async () => {
        runBtn.disabled = true;
        runBtn.textContent = '本機模型運算中…';
        resultWrap.replaceChildren();
        const progress = document.createElement('p');
        progress.className = 'meta';
        let sec = 0;
        progress.textContent = `正在由本機模型（${settings.aiModel}）分析公文與生成建議，純 CPU 電腦約需 15～45 秒，請稍候…`;
        resultWrap.append(progress);
        const tick = setInterval(() => {
          sec++;
          progress.textContent = `正在由本機模型（${settings.aiModel}）分析公文與生成建議，已等待 ${sec} 秒…（純 CPU 電腦約需 15～45 秒）`;
        }, 1000);
        try {
          const priorOpinions = getPriorList();
          const res = await sendRuntime({
            type: 'AI_SUGGEST',
            task: taskSelect.value,
            restricted: !!doc.restricted,
            subject: doc.subject,
            agency: doc.agency,
            deadline: doc.deadline,
            body: doc.body,
            priorOpinions
          });
          if (!res?.ok) throw Error(res?.error || '本機模型呼叫失敗');
          resultWrap.replaceChildren();
          const out = document.createElement('textarea');
          out.style.minHeight = '104px';
          out.value = res.result.content;
          const label = document.createElement('p');
          label.className = 'meta';
          label.textContent = `${res.result.label}（耗時 ${sec || 1} 秒）`;
          const actionRow = document.createElement('div');
          actionRow.className = 'tpl-grid';
          const options = Array.isArray(res.result.options) && res.result.options.length
            ? res.result.options
            : extractDraftOptions(res.result.content);
          options.forEach((optText, idx) => {
            const pickBtn = document.createElement('button');
            pickBtn.type = 'button';
            pickBtn.className = idx === 0 ? 'btn primary' : 'btn';
            pickBtn.textContent = `帶入第 ${idx + 1} 則`;
            pickBtn.title = optText;
            pickBtn.onclick = () => promptFillTemplate({ name: `AI 建議第 ${idx + 1} 則`, content: optText });
            actionRow.append(pickBtn);
          });
          const useAllBtn = document.createElement('button');
          useAllBtn.type = 'button';
          useAllBtn.className = options.length ? 'btn' : 'btn primary';
          useAllBtn.textContent = options.length ? '帶入整欄文字' : '帶入擬辦預覽';
          useAllBtn.onclick = () => promptFillTemplate({ name: 'AI 建議草稿', content: out.value });
          actionRow.append(useAllBtn);
          resultWrap.append(label, out, actionRow);
        } catch (err) {
          resultWrap.replaceChildren();
          const p = document.createElement('p');
          p.className = 'meta';
          p.textContent = `呼叫失敗：${err.message || err}`;
          resultWrap.append(p);
        } finally {
          clearInterval(tick);
          runBtn.disabled = false;
          runBtn.textContent = '確認送至本機模型';
        }
      };
      box.append(taskSelect, modeStatus, preview, hint, runBtn, resultWrap);
    });
    bar.append(aiBtn);
  }

  if (!inAside || !hasHeaderNav) {
    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn';
    settingsBtn.dataset.cmd = 'modal:general';
    settingsBtn.textContent = '設定';
    settingsBtn.onclick = openSettings;
    bar.append(settingsBtn);
  }

  // 多個意見欄時直接於右側提供目標欄位選擇
  if (candidates.length > 1) {
    const spacer = document.createElement('span');
    spacer.className = 'spacer';
    const targetSelect = document.createElement('select');
    targetSelect.id = 'targetSelect';
    targetSelect.setAttribute('aria-label', '擬辦填入目標欄位');
    candidates.forEach((c, i) => targetSelect.append(new Option(`填入：${c.label}`, String(i))));
    targetSelect.onchange = () => { selectedCandidateIdx = Number(targetSelect.value) || 0; };
    bar.append(spacer, targetSelect);
  }
}

export function syncInlineUI() {
  if (window !== top) return false;
  if (isExtensionContextInvalidated()) {
    unmountInlineUI();
    return false;
  }
  const isEditor = isEditorPage();
  const mode = isEditor ? 'editor' : 'list';
  const target = findInlineAnchor(isEditor);
  let host = document.getElementById(BAR_ID);

  if (!isEditor) clearHeaderNavButtons();

  if (!target?.anchor || !target.anchor.parentElement) {
    host?.remove();
    clearHeaderNavButtons();
    lastEditorSignature = '';
    return false;
  }

  if (!host || host.dataset.mode !== mode || host.dataset.dock !== target.dock) {
    host?.remove();
    lastEditorSignature = '';
    openSubPanelKind = '';
    host = createBarHost(mode, target.dock);
    if (target.position === 'prepend') {
      target.anchor.prepend(host);
    } else if (target.position === 'after') {
      target.anchor.parentElement.insertBefore(host, target.anchor.nextSibling);
    } else {
      target.anchor.parentElement.insertBefore(host, target.anchor);
    }
  }

  if (isEditor) {
    renderEditorBar(host).catch(() => {});
  } else {
    const docs = readGrid() || [];
    decorateListRows(docs);
    renderListBar(host, docs);
  }
  syncInlineTheme(host).catch(() => {});
  return true;
}

export function unmountInlineUI() {
  closeSettingsModal();
  closeComposeModal();
  clearHeaderNavButtons();
  document.getElementById(BAR_ID)?.remove();
  document.querySelectorAll('.speed30-due-badge,.speed30-row-secret,.speed30-archive-badge').forEach(el => el.remove());
  document.getElementById(ROW_STYLE_ID)?.remove();
  lastEditorSignature = '';
  lastThemeApplied = '';
  openSubPanelKind = '';
}
