import {pageState, isEditorPage} from './page-detector.js';
import {readGrid, getGrid, getGridRows} from '../adapters/miaoli-speed30/grid.js';
import {openDocument} from '../adapters/miaoli-speed30/workflow.js';
import {collectDiagnostics} from '../adapters/miaoli-speed30/diagnostics.js';
import {syncInlineUI, unmountInlineUI} from './inline-ui.js';
import {openWorkspaceModal, closeSettingsModal} from './settings-modal.js';

let lastState = '', lastSignature = '', timer = null;

function shouldMountUI(state) {
  return window === top && (isEditorPage() || state === 'list' || state === 'document' || state === 'authenticated');
}

function isExtensionInvalidated() {
  if (!globalThis.chrome?.runtime) return false;
  try {
    if (typeof chrome.runtime.getURL === 'function') chrome.runtime.getURL('');
    return typeof chrome.runtime.getManifest === 'function' && !chrome.runtime.id;
  } catch {
    return true;
  }
}

function update() {
  if (isExtensionInvalidated()) {
    observer.disconnect();
    unmountInlineUI();
    return;
  }
  const state = pageState();
  if (state === 'logged-out') {
    if (lastState !== 'logged-out') chrome.runtime.sendMessage({ type: 'SPEED30_LOGOUT' }).catch(() => {});
    unmountInlineUI();
    lastState = state;
    lastSignature = '';
    return;
  }
  if (window === top && state !== 'unknown' && (lastState === 'unknown' || lastState === 'logged-out' || !lastState)) {
    chrome.runtime.sendMessage({ type: 'SPEED30_AUTH_VISIT' }).catch(() => {});
  }
  if (state === 'list') {
    const docs = readGrid();
    const signature = JSON.stringify(docs);
    if (signature !== lastSignature) {
      lastSignature = signature;
      chrome.runtime.sendMessage({ type: 'SPEED30_DOCUMENTS', items: docs }).catch(() => {});
    }
  }
  if (shouldMountUI(state)) {
    syncInlineUI();
  } else {
    unmountInlineUI();
  }
  lastState = state;
}

function schedule() {
  if (timer === null) timer = setTimeout(() => { timer = null; update(); }, 200);
}

const observer = new MutationObserver(schedule);
observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
window.navigation?.addEventListener('currententrychange', schedule);
window.addEventListener('popstate', schedule);
window.addEventListener('hashchange', schedule);
update();

chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  if (msg?.type === 'SPEED30_READ_VISIBLE_GRID') {
    const items = readGrid();
    if (items !== null) respond({ ok: true, items });
    return;
  }
  if (msg?.type === 'SPEED30_DIAGNOSTICS') {
    const page = isEditorPage() ? 'editor' : pageState();
    const diag = collectDiagnostics(document, { page });
    if (window === top || diag.grid.found || isEditorPage()) {
      respond({ ok: true, ...diag });
    }
    return;
  }
  if (msg?.type === 'SPEED30_OPEN_MODAL') {
    if (window === top) {
      openWorkspaceModal({ tab: msg.tab || 'general', onSaved: () => syncInlineUI() });
      respond({ ok: true });
    }
    return;
  }
  if (msg?.type !== 'SPEED30_OPEN_VISIBLE_ITEM') return;
  const grid = getGrid();
  const docs = readGrid();
  const rows = getGridRows(grid);
  const index = docs?.findIndex(d => d.id === msg.id) ?? -1;
  const entry = index >= 0 ? rows[index] : null;
  const ok = !!entry && (openDocument(entry.lockedRow) || openDocument(entry.row));
  if (ok) closeSettingsModal();
  respond({ ok });
});
