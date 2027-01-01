import {pageState, isEditorPage} from './page-detector.js';
import {readGrid, getGrid, getGridRows} from '../adapters/miaoli-speed30/grid.js';
import {openDocument, openArchiveDialogAsync, executeAutoArchiveOne, waitForRowRemoval} from '../adapters/miaoli-speed30/workflow.js';
import {SELECTORS, isVisible} from '../adapters/miaoli-speed30/selectors.js';
import {collectDiagnostics} from '../adapters/miaoli-speed30/diagnostics.js';
import {syncInlineUI, unmountInlineUI} from './inline-ui.js';
import {openWorkspaceModal, closeSettingsModal} from './settings-modal.js';
import {isContextInvalidatedError, isExtensionContextInvalidated} from '../shared/storage.js';

let lastState = '', lastSignature = '', timer = null, stopped = false, autoArchiveAbort = false;

function shouldMountUI(state) {
  return window === top && (isEditorPage() || state === 'list' || state === 'document' || state === 'authenticated');
}

function teardown() {
  if (stopped) return;
  stopped = true;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  observer.disconnect();
  window.navigation?.removeEventListener('currententrychange', schedule);
  window.removeEventListener('popstate', schedule);
  window.removeEventListener('hashchange', schedule);
  unmountInlineUI();
}

function safeSendMessage(msg) {
  if (stopped || isExtensionContextInvalidated()) {
    teardown();
    return;
  }
  try {
    chrome.runtime.sendMessage(msg)?.catch?.(err => {
      if (isContextInvalidatedError(err)) teardown();
    });
  } catch (err) {
    if (isContextInvalidatedError(err)) teardown();
  }
}

function update() {
  if (stopped || isExtensionContextInvalidated()) {
    teardown();
    return;
  }
  const state = pageState();
  if (state === 'logged-out') {
    if (lastState !== 'logged-out') safeSendMessage({ type: 'SPEED30_LOGOUT' });
    unmountInlineUI();
    lastState = state;
    lastSignature = '';
    return;
  }
  if (window === top && state !== 'unknown' && (lastState === 'unknown' || lastState === 'logged-out' || !lastState)) {
    safeSendMessage({ type: 'SPEED30_AUTH_VISIT' });
  }
  if (state === 'list') {
    const docs = readGrid();
    const signature = JSON.stringify(docs);
    if (signature !== lastSignature) {
      lastSignature = signature;
      safeSendMessage({ type: 'SPEED30_DOCUMENTS', items: docs });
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
  if (stopped || isExtensionContextInvalidated()) {
    teardown();
    return;
  }
  if (timer === null) timer = setTimeout(() => { timer = null; update(); }, 200);
}

const observer = new MutationObserver(schedule);
observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
window.navigation?.addEventListener('currententrychange', schedule);
window.addEventListener('popstate', schedule);
window.addEventListener('hashchange', schedule);
update();

chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  if (stopped || isExtensionContextInvalidated()) {
    teardown();
    return;
  }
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
  if (msg?.type === 'SPEED30_ABORT_AUTO_ARCHIVE') {
    autoArchiveAbort = true;
    respond({ ok: true });
    return;
  }
  if (msg?.type === 'SPEED30_EXECUTE_AUTO_ARCHIVE') {
    autoArchiveAbort = false;
    const grid = getGrid();
    const docs = readGrid();
    const rows = getGridRows(grid);
    const index = docs?.findIndex(d => d.id === msg.item?.id) ?? -1;
    if (index < 0 || !rows[index]) {
      respond({ ok: false, status: 'skipped', reason: '目前畫面找不到該筆公文，交由人工處理。' });
      return;
    }
    const liveDoc = docs[index];
    if (msg.item?.number && liveDoc.number && String(msg.item.number).trim() !== String(liveDoc.number).trim()) {
      respond({ ok: false, status: 'aborted', reason: `即時讀取文號（${liveDoc.number}）與確認名單（${msg.item.number}）不符，已中止交由人工接管。` });
      return;
    }
    executeAutoArchiveOne(rows[index], grid, liveDoc, {
      root: document,
      riskConfirmed: msg.riskConfirmed === true,
      shouldAbort: () => autoArchiveAbort || stopped
    }).then(async result => {
      let verifiedRemoved = false;
      let removalStatus = '';
      if (result.status === 'submitted') {
        const removal = await waitForRowRemoval(() => readGrid(), liveDoc.id, {
          isMaskActive: () => [...document.querySelectorAll(SELECTORS.archiveDialog.loadingMasks)].some(isVisible),
          shouldAbort: () => autoArchiveAbort || stopped
        });
        verifiedRemoved = removal.verifiedRemoved;
        removalStatus = removal.removalStatus;
      }
      respond({ ...result, id: liveDoc.id, number: liveDoc.number || '', verifiedRemoved, removalStatus });
    }).catch(e => {
      respond({ ok: false, status: 'aborted', reason: `執行過程發生異常：${String(e?.message || e)}`, id: liveDoc.id, number: liveDoc.number || '' });
    });
    return true;
  }
  if (msg?.type !== 'SPEED30_OPEN_VISIBLE_ITEM') return;
  const grid = getGrid();
  const docs = readGrid();
  const rows = getGridRows(grid);
  const index = docs?.findIndex(d => d.id === msg.id) ?? -1;
  const entry = index >= 0 ? rows[index] : null;
  if (!entry) {
    respond({ ok: false, action: '' });
    return;
  }
  if (msg.preferArchive) {
    openArchiveDialogAsync(entry, grid, document)
      .then(result => {
        if (result?.ok) {
          closeSettingsModal();
          respond({ ok: true, action: 'archive-dialog', mode: result.mode });
          return;
        }
        const fallbackOk = openDocument(entry.lockedRow) || openDocument(entry.row);
        if (fallbackOk) closeSettingsModal();
        respond({ ok: fallbackOk, action: fallbackOk ? 'document' : '' });
      })
      .catch(() => respond({ ok: false, action: '' }));
    return true;
  }
  const ok = openDocument(entry.lockedRow) || openDocument(entry.row);
  if (ok) closeSettingsModal();
  respond({ ok, action: ok ? 'document' : '' });
});
