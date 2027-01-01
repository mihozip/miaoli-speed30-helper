import {SELECTORS, isVisible, walkSameOriginDocs} from './selectors.js';
import {text} from '../../shared/utils.js';

const DECISION_PENDING_RE = /未決|尚未|未註記|未完成|無註記|無歸檔|不歸檔|免歸檔|不存查|待決|待註記|退回|撤回|暫緩|取消|陳核中|簽核中|會辦中/;
// 嚴格規則：僅明確表達「已完成歸檔註記」或「決存／存查」者，才可視為 archiveReady 進入自動歸檔名單。
// 單純日期、「決」、「決行」、「已決行」可能僅代表決行完但尚未完成歸檔註記，僅供人工核對清單提醒。
const DECISION_ARCHIVE_NOTE_DONE_PART = '(?:決行歸檔註記完成|歸檔註記完成|已歸檔註記|註記完成|已註記|可送歸檔|決行存查|決存|已存查|存查)';
const DECISION_ARCHIVE_NOTE_DONE_TEXT = new RegExp(`^${DECISION_ARCHIVE_NOTE_DONE_PART}(?:[\\/・、\\s]*(?:${DECISION_ARCHIVE_NOTE_DONE_PART}|線|紙))*$`);
const DECISION_ONLY_TEXT = /^(?:決|存|決行|已決|已決行|決行歸檔)(?:[\\/・、\s]*(?:決|存|決行|已決|已決行|歸檔|線|紙))*$/;
const DECISION_DATE_RE = /\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?|\b\d{7}\b/;
const ARCHIVE_STATUS_PENDING_RE = /未歸檔|免歸檔|不歸檔|不存查|待歸檔註記|歸檔註記未|未註記|尚未|退回|撤回/;
const ARCHIVE_STATUS_READY_RE = /待歸檔|送歸檔|可送歸檔|決行存查|歸檔|存查/;
const FORBIDDEN_FINAL_ACTION = /確定|送出|儲存|確認送出|final|submit|save|confirm/i;
// 「決行歸檔註記」是送歸檔前的前置步驟，絕不可當成「送歸檔」按鈕或表單。
const DECISION_NOTE_ACTION_RE = /DecisionArchiveNotes|NoteDecisionAndSendArchiveInfo|決行歸檔註記|歸檔註記/i;
const SEND_TO_ARCHIVE_LABEL = /^(?:送歸檔|傳送歸檔|送至歸檔|執行送歸檔)$/;

const cleanDecision = decision => text(decision)
  .replace(/[▲▼↑↓↕]/g, '')
  .replace(/[（(]\s*(?:線|紙|線上|紙本)\s*[)）]/g, '')
  .trim();

export function isDecisionPending(decision) {
  const dec = cleanDecision(decision);
  if (!dec) return false;
  return DECISION_PENDING_RE.test(dec);
}

export function hasDecisionArchiveNote(decision) {
  const dec = cleanDecision(decision);
  if (!dec || /^[-—–無尚未\s]+$/.test(dec) || DECISION_PENDING_RE.test(dec)) return false;
  return DECISION_ARCHIVE_NOTE_DONE_TEXT.test(dec);
}

// 已決行／僅有決行日期但尚未明確確認完成歸檔註記（僅列人工核對提醒，禁止進入自動歸檔名單）。
export function hasDecisionWithoutNote(decision) {
  const dec = cleanDecision(decision);
  if (!dec || /^[-—–無尚未\s]+$/.test(dec) || DECISION_PENDING_RE.test(dec)) return false;
  if (DECISION_ARCHIVE_NOTE_DONE_TEXT.test(dec)) return false;
  return DECISION_ONLY_TEXT.test(dec) || DECISION_DATE_RE.test(dec);
}

export function isArchiveStatusText(status) {
  const value = text(status);
  if (!value || ARCHIVE_STATUS_PENDING_RE.test(value)) return false;
  return ARCHIVE_STATUS_READY_RE.test(value);
}

export function classifyStatus(status, decision = '') {
  const value = text(status);
  if (hasDecisionArchiveNote(decision)) return 'archive';
  if (!isDecisionPending(decision) && !hasDecisionWithoutNote(decision) && isArchiveStatusText(value)) return 'archive';
  if (/會辦|受會|順會|並會/.test(value)) return 'countersign';
  if (/決行|待決|核判|陳核/.test(value)) return 'approval';
  if (/待辦|未處理|承辦|辦理中|擬辦/.test(value)) return 'todo';
  return null;
}

export function isArchivableDoc(doc) {
  if (!doc) return false;
  if (doc.decision && isDecisionPending(doc.decision)) return false;
  return Boolean(
    doc.archiveReady
    || classifyStatus(doc.status, doc.decision) === 'archive'
    || hasDecisionWithoutNote(doc.decision)
  );
}

function isDecisionArchiveNoteElement(el) {
  if (!el) return false;
  const hay = [
    el.id,
    el.getAttribute?.('data-speed-id'),
    el.getAttribute?.('data-speed-action'),
    el.getAttribute?.('title'),
    el.getAttribute?.('aria-label'),
    el.textContent
  ].map(text).join(' ');
  return DECISION_NOTE_ACTION_RE.test(hay);
}

function isSafeArchiveTrigger(el) {
  if (!el) return false;
  if (isDecisionArchiveNoteElement(el)) return false;
  const label = text(el.textContent || el.getAttribute?.('title') || el.getAttribute?.('aria-label'));
  const action = text(el.getAttribute?.('data-speed-action'));
  return !FORBIDDEN_FINAL_ACTION.test(label) && !FORBIDDEN_FINAL_ACTION.test(action);
}

function isTriggerDisabled(el) {
  if (!el) return true;
  if (el.disabled || el.hasAttribute?.('disabled')) return true;
  if (el.getAttribute?.('aria-disabled') === 'true') return true;
  return !!el.classList?.contains('k-state-disabled');
}

// 僅尋找真正的「送歸檔」入口（已明確排除「決行歸檔註記」按鈕與任何最終確認送出鍵）。
export function findArchiveAction(row) {
  if (!row) return null;
  for (const sel of SELECTORS.archiveDialog.sendTrigger) {
    const byAttr = row.querySelector?.(sel);
    if (byAttr && isSafeArchiveTrigger(byAttr)) return byAttr;
  }
  const byAction = [...(row.querySelectorAll?.('a[data-speed-action*="SendToArchive" i], button[data-speed-action*="SendToArchive" i], a[data-speed-id*="SendToArchive" i], button[data-speed-id*="SendToArchive" i]') || [])]
    .find(isSafeArchiveTrigger);
  if (byAction) return byAction;
  return [...(row.querySelectorAll?.('a[href], a[data-speed-id], button') || [])]
    .find(el => SEND_TO_ARCHIVE_LABEL.test(text(el.textContent)) && isSafeArchiveTrigger(el)) || null;
}

export function findToolbarArchiveAction(root = document) {
  if (!root?.querySelectorAll) return null;
  const candidates = [
    ...SELECTORS.archiveDialog.sendTrigger.flatMap(sel => [...root.querySelectorAll(sel)]),
    ...[...root.querySelectorAll('a[href], a[data-speed-id], button')].filter(el => SEND_TO_ARCHIVE_LABEL.test(text(el.textContent)))
  ];
  const seen = new Set();
  for (const el of candidates) {
    if (seen.has(el)) continue;
    seen.add(el);
    if (el.closest?.('tbody tr')) continue;
    if (!isVisible(el)) continue;
    if (isSafeArchiveTrigger(el)) return el;
  }
  return null;
}

export function selectSingleGridRow(entry, grid) {
  const rowCheckbox = entry?.lockedRow?.querySelector?.('input[type="checkbox"]')
    || entry?.row?.querySelector?.('input[type="checkbox"]');
  if (!rowCheckbox || rowCheckbox.disabled) return false;
  if (grid?.querySelectorAll) {
    for (const cb of grid.querySelectorAll('tbody tr input[type="checkbox"]')) {
      if (cb !== rowCheckbox && cb.checked && !cb.disabled) cb.click();
    }
  }
  if (!rowCheckbox.checked) rowCheckbox.click();
  return true;
}

export function openArchiveDialog(row) {
  const trigger = findArchiveAction(row);
  if (!trigger || isTriggerDisabled(trigger)) return false;
  trigger.click();
  return true;
}

export async function openArchiveDialogAsync(entry, grid, root = document, { waitMs = 1500, pollMs = 100 } = {}) {
  const rowTrigger = findArchiveAction(entry?.lockedRow) || findArchiveAction(entry?.row);
  if (rowTrigger && !isTriggerDisabled(rowTrigger)) {
    rowTrigger.click();
    return { ok: true, mode: 'row-trigger' };
  }
  const toolbarTrigger = findToolbarArchiveAction(root);
  if (!toolbarTrigger) return { ok: false, mode: '' };
  if (!selectSingleGridRow(entry, grid)) return { ok: false, mode: '' };
  const deadline = Date.now() + waitMs;
  while (isTriggerDisabled(toolbarTrigger) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  if (isTriggerDisabled(toolbarTrigger) || !isSafeArchiveTrigger(toolbarTrigger)) {
    return { ok: false, mode: '' };
  }
  toolbarTrigger.click();
  return { ok: true, mode: 'toolbar-trigger' };
}

function readFieldValue(container, selectors) {
  for (const sel of selectors) {
    const el = container?.querySelector?.(sel);
    if (!el) continue;
    const raw = 'value' in el && el.tagName !== 'DIV' && el.tagName !== 'SPAN'
      ? el.value
      : el.textContent;
    return { el, value: text(raw) };
  }
  return { el: null, value: '' };
}

function findVisibleArchiveForm(root = document) {
  for (const sel of SELECTORS.archiveDialog.form) {
    const nodes = root?.querySelectorAll ? [...root.querySelectorAll(sel)] : [];
    for (const node of nodes) {
      if (isDecisionArchiveNoteElement(node)) continue;
      const container = node.closest?.('.k-window, .form-box') || node;
      if (isVisible(node) || isVisible(container)) return { form: node, container };
    }
  }
  return null;
}

function getArchiveValidationError(container) {
  for (const sel of SELECTORS.archiveDialog.validationError) {
    const nodes = container?.querySelectorAll ? [...container.querySelectorAll(sel)] : [];
    for (const el of nodes) {
      if (!isVisible(el)) continue;
      const msg = text(el.textContent);
      if (msg) return msg;
    }
  }
  return '';
}

function findArchiveSubmitButton(container) {
  for (const sel of SELECTORS.archiveDialog.submitButton) {
    const btn = container?.querySelector?.(sel);
    if (btn && isVisible(btn)) return btn;
  }
  return null;
}

function isArchiveMaskActive(root = document) {
  if (!root?.querySelectorAll) return false;
  return [...root.querySelectorAll(SELECTORS.archiveDialog.loadingMasks)].some(isVisible);
}

// 送出後輪詢確認目標公文是否已確實自有效清單移出；readGrid 回傳 null 代表讀不到清單，不得誤判為已移出。
// 若讀到空陣列 []，須連續 minEmptyHits 次（預設 2 次）無遮罩且仍為空，避免表格先清空重繪時誤判。
export async function waitForRowRemoval(readGridFn, targetId, {
  isMaskActive = () => false,
  shouldAbort = () => false,
  waitMs = 5000,
  pollMs = 200,
  minEmptyHits = 2
} = {}) {
  const requiredEmpty = Math.max(1, Number(minEmptyHits) || 2);
  const deadline = Date.now() + waitMs;
  let lastValid = false;
  let emptyHits = 0;
  let lastEmpty = false;
  while (Date.now() <= deadline) {
    if (shouldAbort()) {
      return { verifiedRemoved: false, removalStatus: 'aborted' };
    }
    if (!isMaskActive()) {
      const docs = readGridFn();
      if (Array.isArray(docs)) {
        lastValid = true;
        if (docs.length === 0) {
          lastEmpty = true;
          emptyHits++;
          if (emptyHits >= requiredEmpty) {
            return { verifiedRemoved: true, removalStatus: 'removed' };
          }
        } else {
          lastEmpty = false;
          emptyHits = 0;
          if (!docs.some(d => d.id === targetId)) {
            return { verifiedRemoved: true, removalStatus: 'removed' };
          }
        }
      } else {
        lastValid = false;
        lastEmpty = false;
        emptyHits = 0;
      }
    } else {
      emptyHits = 0;
    }
    if (Date.now() >= deadline) break;
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  return {
    verifiedRemoved: false,
    removalStatus: lastValid ? (lastEmpty ? 'grid-empty-unconfirmed' : 'still-present') : 'grid-unavailable'
  };
}

function missingRequiredArchiveFields(form, root = document) {
  const missing = [];
  const cfg = SELECTORS.archiveDialog;
  const reqCls = text(root?.querySelector?.(cfg.requiredFlags.classification)?.value).toLowerCase() === 'true';
  const reqFolder = text(root?.querySelector?.(cfg.requiredFlags.folder)?.value).toLowerCase() === 'true';
  const cls = readFieldValue(form, cfg.classification);
  if ((reqCls || cls.el?.required || cls.el?.hasAttribute?.('required')) && !cls.value) missing.push('分類號');
  const folder = readFieldValue(form, cfg.folder);
  if ((reqFolder || folder.el?.required || folder.el?.hasAttribute?.('required')) && !folder.value) missing.push('案次號');
  const retention = readFieldValue(form, cfg.retention);
  if (retention.el && !retention.value) missing.push('保存年限');
  return missing;
}

// 受控自動歸檔單筆執行器：必須通過風險警訊確認且零高風險條件才點擊送出，異常一律中止交由人工接管。
export async function executeAutoArchiveOne(entry, grid, docMeta, {
  root = globalThis.document,
  riskConfirmed = false,
  shouldAbort = () => false,
  waitFormMs = 5000,
  waitCloseMs = 5000,
  pollMs = 100
} = {}) {
  if (!riskConfirmed) {
    return { ok: false, status: 'aborted', reason: '未通過風險警訊確認，拒絕執行自動歸檔。' };
  }
  if (shouldAbort()) {
    return { ok: false, status: 'aborted', reason: '使用者已中止作業。' };
  }
  if (!docMeta || docMeta.restricted) {
    return { ok: false, status: 'skipped', reason: '密件／限閱公文禁止自動歸檔，交由人工處理。' };
  }
  if (docMeta.merged) {
    return { ok: false, status: 'skipped', reason: '併案公文禁止自動歸檔，交由人工處理。' };
  }
  if (!docMeta.archiveReady) {
    return { ok: false, status: 'skipped', reason: '尚未確認完成決行歸檔註記，交由人工處理。' };
  }
  if (!docMeta.number || !docMeta.subject || !docMeta.category) {
    return { ok: false, status: 'skipped', reason: '公文基本欄位（主旨／文號／類別）不完整，交由人工處理。' };
  }

  const opened = await openArchiveDialogAsync(entry, grid, root, { pollMs });
  if (!opened?.ok) {
    return { ok: false, status: 'skipped', reason: '找不到可用之「送歸檔」按鈕入口（已排除「決行歸檔註記」），交由人工處理。' };
  }

  let found = findVisibleArchiveForm(root);
  const formDeadline = Date.now() + waitFormMs;
  while (!found && Date.now() < formDeadline) {
    if (shouldAbort()) return { ok: false, status: 'aborted', reason: '使用者已中止作業（已停在原站畫面）。' };
    await new Promise(resolve => setTimeout(resolve, pollMs));
    found = findVisibleArchiveForm(root);
  }
  if (!found) {
    return { ok: false, status: 'aborted', reason: '等候「送歸檔」確認表單逾時（若開啟的是「決行歸檔註記」視窗將被忽略），已中止並交由人工接管。' };
  }

  const { form, container } = found;
  const dialogDocNo = readFieldValue(form, SELECTORS.archiveDialog.docNumber).value;
  const normDocNo = v => {
    const s = text(v);
    return s.match(/\b(\d{10})\b/)?.[1] || s;
  };
  if (!dialogDocNo) {
    return { ok: false, status: 'aborted', reason: '歸檔視窗讀不到文號，無法核對是否為同一筆公文，已中止並交由人工接管。' };
  }
  if (normDocNo(dialogDocNo) !== normDocNo(docMeta.number)) {
    return { ok: false, status: 'aborted', reason: `彈窗文號（${dialogDocNo}）與清單（${docMeta.number}）不符，已中止並交由人工接管。` };
  }

  const initialErr = getArchiveValidationError(container);
  if (initialErr) {
    return { ok: false, status: 'aborted', reason: `歸檔表單出現驗證錯誤：${initialErr}` };
  }

  const missingFields = missingRequiredArchiveFields(form, root);
  if (missingFields.length) {
    return { ok: false, status: 'aborted', reason: `歸檔表單欄位未完整帶入（${missingFields.join('、')}），已停在原站視窗交由人工接管。` };
  }

  if (shouldAbort()) {
    return { ok: false, status: 'aborted', reason: '使用者已於送出前中止作業（未點擊送出）。' };
  }

  const submitBtn = findArchiveSubmitButton(container);
  if (!submitBtn || isTriggerDisabled(submitBtn)) {
    return { ok: false, status: 'aborted', reason: '找不到可點擊之原站送出確認按鈕，已停在原站視窗交由人工接管。' };
  }

  submitBtn.click();

  const closeDeadline = Date.now() + waitCloseMs;
  while (Date.now() < closeDeadline) {
    if (shouldAbort()) {
      return { ok: false, status: 'aborted', reason: '已點擊送出後收到中止指示，請人工確認該筆狀態。' };
    }
    const stillOpen = !!findVisibleArchiveForm(root);
    const errAfter = stillOpen ? getArchiveValidationError(container) : '';
    if (errAfter) {
      return { ok: false, status: 'aborted', reason: `送出失敗（${errAfter}），請人工接管處理。` };
    }
    if (!stillOpen && !isArchiveMaskActive(root)) {
      return { ok: true, status: 'submitted', reason: '已點擊送出且彈窗關閉。' };
    }
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
  return { ok: false, status: 'aborted', reason: '送出後彈窗未於時限內關閉，請人工確認原站狀態後再決定是否繼續。' };
}

export function openDocument(row) {
  if (!row) return false;
  const link = row.querySelector('a[data-speed-id="docNumber"]')
    || row.querySelector('a[data-speed-action="HandleDocument"]')
    || [...row.querySelectorAll('a[href],button')].find(x => /^(開啟|檢視)$/.test(text(x.textContent)));
  if (!link) return false;
  link.click();
  return true;
}

export function previewDocument(row) {
  if (!row) return false;
  const slideLink = row.querySelector('a.page-slide-click')
    || row.querySelector('a[data-speed-id="subject"]');
  if (!slideLink) return false;
  slideLink.click();
  return true;
}

export function inspectCountersign(root = document) {
  let hasEntry = false;
  let hasForm = false;
  let mode = '';
  let departmentCount = 0;
  const selectedUnits = [];

  for (const { doc } of walkSameOriginDocs(root, { visibleOnly: true })) {
    const entryButtons = [...doc.querySelectorAll('ul.nav-list > li.sg-btn > a, a[data-speed-action*="Countersign" i], a[data-speed-id*="Countersign" i], button, a[role="button"]')]
      .filter(el => isVisible(el) && !el.closest('.ContentEditor,#speed30-helper-host') && /^(?:會辦|送會辦|加會)$/.test(text(el.textContent)));
    if (entryButtons.length) hasEntry = true;

    const dept = SELECTORS.countersign.deptSelect.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const right = SELECTORS.countersign.rightList.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const left = SELECTORS.countersign.leftList.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const serial = SELECTORS.countersign.serial.map(s => doc.querySelector(s)).find(el => el && isVisible(el));
    const parallel = SELECTORS.countersign.parallel.map(s => doc.querySelector(s)).find(el => el && isVisible(el));

    if (dept || right || left) {
      hasForm = true;
      if (dept?.options) departmentCount = Math.max(departmentCount, [...dept.options].filter(o => text(o.textContent) && !/請選擇/.test(o.textContent)).length);
      if (right?.options) {
        for (const opt of right.options) {
          const label = text(opt.textContent);
          if (label && !selectedUnits.includes(label)) selectedUnits.push(label);
        }
      }
      if (serial?.checked) mode = '順會';
      else if (parallel?.checked) mode = '並會';
    }
  }

  return {
    hasEntry,
    hasForm,
    mode: mode || (selectedUnits.length > 1 ? '建議並會' : selectedUnits.length === 1 ? '建議順會' : ''),
    departmentCount,
    selectedUnits,
    message: hasForm
      ? `已偵測到會辦名單表單（目前右欄 ${selectedUnits.length} 位）；請由人工確認對象與方式後自行送出。`
      : hasEntry
        ? '已偵測到原站「會辦」入口按鈕；請於 SPEED30 畫面自行點選會辦並人工確認送出。'
        : '目前畫面未偵測到會辦控制項；請於 SPEED30 原站人工選擇會辦單位並確認。'
  };
}
