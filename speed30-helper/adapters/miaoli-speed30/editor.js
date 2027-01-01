import {SELECTORS, isVisible, walkSameOriginDocs} from './selectors.js';
import {text} from '../../shared/utils.js';

const PRIORITY = {
  'flow-opinion': 1,
  'docnet-memo': 1,
  'comment-active': 2,
  'docnet-jdoc': 2,
  'generic-opinion': 3,
  'unit-opinion': 4
};

const LABELS = {
  'flow-opinion': '個人意見（SPEED30）',
  'docnet-memo': '目前意見（DocNet）',
  'comment-active': '簽核意見欄',
  'docnet-jdoc': '本文擬辦區（DocNet）',
  'generic-opinion': '擬辦欄位',
  'unit-opinion': '單位意見（SPEED30）'
};

function isEditableControl(field) {
  if (!field || !isVisible(field)) return false;
  if (field.disabled || field.readOnly) return false;
  if (field.closest?.('.ContentEditor,[readonly],[disabled],[aria-readonly="true"],[aria-disabled="true"],[contenteditable="false"]')) return false;
  const view = field.ownerDocument?.defaultView || globalThis;
  if (typeof view?.getComputedStyle === 'function' && view.getComputedStyle(field).pointerEvents === 'none') return false;
  return field.matches('textarea,[contenteditable="true"]');
}

function isDecided(doc) {
  const title = [...(doc?.querySelectorAll?.(SELECTORS.desktopTitle.join(',')) || [])].find(el => isVisible(el, { ignoreAriaHidden: true }));
  return /公\s*文\s*已\s*決\s*行/.test(text(title?.innerText ?? title?.textContent));
}

function isBlockedByMask(doc) {
  return [...(doc?.querySelectorAll?.(SELECTORS.masks) || [])].some(el => isVisible(el, { ignoreAriaHidden: true }));
}

export function editorEnvironment(root = document) {
  const decided = isDecided(root);
  const readOnly = !!root.body?.matches?.('.editor-read-doc:not(.editor-normal)');
  const blockedByMask = isBlockedByMask(root);
  return { decided, readOnly, blockedByMask, writable: !decided && !readOnly && !blockedByMask };
}

function jdocDraftSummary(doc) {
  if (!doc?.body) return null;
  const paras = [...doc.querySelectorAll('div[type="div_paragraph"]')];
  for (const para of paras) {
    const raw = text(para.textContent);
    const match = raw.match(/^(擬\s*辦|說\s*明)\s*[：:]\s*(.*)$/);
    if (match) {
      return { label: `${match[1].replace(/\s+/g, '')}：`, existing: match[2].trim() };
    }
  }
  const all = text(doc.body.textContent);
  const fallback = all.match(/(擬辦|說明)[：:]\s*([^\n]{0,80})/);
  if (!fallback) return null;
  return { label: `${fallback[1]}：`, existing: fallback[2].trim() };
}

function looksLikeJdoc(doc, path) {
  if (/\/jdocs2\/jdoc\.htm$/i.test(path)) return true;
  return !!doc.querySelector('div[type="div_paragraph"]') || /(?:擬辦|說明)[：:]/.test(text(doc.body?.textContent));
}

export function opinionCandidatesInfo(root = document) {
  const candidates = [];
  const seen = new Set();

  function register(field, kind, depth, path) {
    if (!field || seen.has(field) || !isEditableControl(field)) return;
    if (kind === 'flow-opinion' && field.closest('#unit-opinion-input')) return;
    if (kind === 'docnet-jdoc' && !looksLikeJdoc(field.ownerDocument, path)) return;
    seen.add(field);
    candidates.push({
      field,
      kind,
      label: LABELS[kind] || '擬辦欄位',
      priority: PRIORITY[kind] ?? 9,
      mode: kind === 'docnet-jdoc' ? 'jdoc' : field.isContentEditable ? 'contenteditable' : 'textarea',
      frameDepth: depth,
      path
    });
  }

  for (const { doc, depth, path } of walkSameOriginDocs(root, { visibleOnly: true })) {
    for (const el of doc.querySelectorAll(SELECTORS.opinionGroups.flow.join(','))) register(el, 'flow-opinion', depth, path);
    for (const el of doc.querySelectorAll(SELECTORS.opinionGroups.docnetMemo.join(','))) register(el, 'docnet-memo', depth, path);
    for (const el of doc.querySelectorAll(SELECTORS.opinionGroups.comment.join(','))) register(el, 'comment-active', depth, path);
    for (const el of doc.querySelectorAll(SELECTORS.opinionGroups.docnetJdoc.join(','))) register(el, 'docnet-jdoc', depth, path);
    for (const el of doc.querySelectorAll(SELECTORS.opinionGroups.generic.join(','))) register(el, 'generic-opinion', depth, path);
    for (const label of doc.querySelectorAll('label')) {
      if (!/擬辦|簽辦意見|便簽|個人意見/.test(label.textContent || '')) continue;
      const field = label.htmlFor
        ? doc.getElementById(label.htmlFor)
        : label.querySelector('textarea,[contenteditable="true"]') || label.parentElement?.querySelector('textarea,[contenteditable="true"]');
      register(field, 'generic-opinion', depth, path);
    }
    for (const el of doc.querySelectorAll(SELECTORS.opinionGroups.unit.join(','))) register(el, 'unit-opinion', depth, path);
  }

  return candidates.sort((a, b) => a.priority - b.priority || a.frameDepth - b.frameDepth);
}

export function opinionField(root = document) {
  const list = opinionCandidatesInfo(root);
  if (!list.length) return null;
  const bestPriority = list[0].priority;
  const topGroup = list.filter(x => x.priority === bestPriority);
  return topGroup.length === 1 ? topGroup[0].field : null;
}

function readContentEditable(field) {
  if (!field) return '';
  if (!field.childNodes?.length) return String(field.textContent || '').replace(/[\u00a0\u3000]/g, ' ').trim();
  const extract = node => {
    if (node.nodeType === 3) return node.data;
    if (node.nodeName === 'BR') return '\n';
    if (node.nodeType !== 1) return '';
    const inner = [...node.childNodes].map(extract).join('');
    return ['DIV', 'P'].includes(node.nodeName) ? `${inner}\n` : inner;
  };
  return [...field.childNodes].map(extract).join('').replace(/\r\n?/g, '\n').replace(/[\u00a0\u3000]/g, ' ').trim();
}

export function getOpinion(field, { mode } = {}) {
  if (!field) return '';
  const detectedMode = mode || (field.id === 'input_elem' && looksLikeJdoc(field.ownerDocument, field.ownerDocument?.location?.pathname || '') ? 'jdoc' : field.isContentEditable ? 'contenteditable' : 'textarea');
  if (detectedMode === 'jdoc') {
    return jdocDraftSummary(field.ownerDocument)?.existing || '';
  }
  if (detectedMode === 'contenteditable') return readContentEditable(field);
  return String(field.value ?? '');
}

function dispatchInputEvents(field, win) {
  const EventCtor = win?.Event || globalThis.Event;
  const InputEventCtor = win?.InputEvent || globalThis.InputEvent;
  if (typeof InputEventCtor === 'function') {
    try {
      field.dispatchEvent(new InputEventCtor('input', { bubbles: true, inputType: 'insertText' }));
    } catch {
      field.dispatchEvent(new EventCtor('input', { bubbles: true }));
    }
  } else {
    field.dispatchEvent(new EventCtor('input', { bubbles: true }));
  }
  field.dispatchEvent(new EventCtor('change', { bubbles: true }));
}

function writeJdocPaste(field, value) {
  const doc = field.ownerDocument;
  const win = doc?.defaultView || globalThis;
  const normalize = s => String(s || '').replace(/[\s\u00a0\u200b\ufeff]+/g, '');
  const want = normalize(value);
  const count = () => normalize(doc?.body?.textContent).split(want).length - 1;
  const before = count();
  field.focus?.();
  try {
    if (typeof win.DataTransfer === 'function' && typeof win.ClipboardEvent === 'function') {
      const dt = new win.DataTransfer();
      dt.setData('text/plain', value);
      field.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }
  } catch {}
  if (count() > before) return { ok: true, mode: 'jdoc' };
  return { ok: false, unsure: true, reason: 'DocNet 文稿區未確認接收填入內容；請在「擬辦：」處點一下後手動貼上草稿。' };
}

export function applyOpinionConfirmed(field, value, { mode, strategy = 'replace' } = {}) {
  if (!field) return { ok: false, reason: '找不到擬辦欄位' };
  const doc = field.ownerDocument;
  const docsToCheck = [doc];
  try {
    const topDoc = doc?.defaultView?.top?.document;
    if (topDoc && topDoc !== doc) docsToCheck.push(topDoc);
  } catch {}
  for (const targetDoc of docsToCheck) {
    if (!targetDoc) continue;
    const env = editorEnvironment(targetDoc);
    if (env.decided) return { ok: false, reason: '公文已決行，不執行填入。' };
    if (env.readOnly) return { ok: false, reason: '目前為唯讀畫面，不執行填入。' };
    if (env.blockedByMask) return { ok: false, reason: '畫面有系統對話框、密碼框或載入遮罩，請先處理後再試。' };
  }
  if (field.disabled || field.readOnly) return { ok: false, reason: '擬辦欄位為唯讀或停用狀態。' };

  const detectedMode = mode || (field.id === 'input_elem' && looksLikeJdoc(doc, doc?.location?.pathname || '') ? 'jdoc' : field.isContentEditable ? 'contenteditable' : 'textarea');
  const previous = getOpinion(field, { mode: detectedMode });
  const incoming = String(value ?? '').replace(/\r\n?/g, '\n');
  const nextValue = strategy === 'append' && previous.trim()
    ? `${previous.replace(/\s+$/, '')}\n${incoming}`
    : incoming;
  const win = doc?.defaultView || globalThis;

  if (detectedMode === 'jdoc') {
    const res = writeJdocPaste(field, incoming);
    return { ...res, previous };
  }

  if (detectedMode === 'contenteditable') {
    if (doc && typeof doc.createDocumentFragment === 'function' && typeof field.replaceChildren === 'function') {
      const fragment = doc.createDocumentFragment();
      nextValue.split('\n').forEach((line, index) => {
        if (index > 0) fragment.append(doc.createElement('br'));
        fragment.append(doc.createTextNode(line));
      });
      field.replaceChildren(fragment);
    } else {
      field.textContent = nextValue;
    }
    dispatchInputEvents(field, win);
    const verified = getOpinion(field, { mode: 'contenteditable' });
    if (nextValue.trim() && !verified.includes(incoming.trim().split('\n')[0])) {
      return { ok: false, previous, reason: '欄位未保留填入內容，請於 SPEED30 畫面確認或手動貼上。' };
    }
    return { ok: true, mode: 'contenteditable', previous };
  }

  field.value = nextValue;
  dispatchInputEvents(field, win);
  if (field.value !== nextValue) {
    return { ok: false, previous, reason: '欄位未接受填入內容，請手動貼上。' };
  }
  return { ok: true, mode: 'textarea', previous };
}

export function fillOpinion(field, value, { confirm = globalThis.confirm, mode } = {}) {
  if (!field) return { ok: false, reason: '找不到擬辦欄位' };
  const doc = field.ownerDocument;
  const detectedMode = mode || (field.id === 'input_elem' && looksLikeJdoc(doc, doc?.location?.pathname || '') ? 'jdoc' : field.isContentEditable ? 'contenteditable' : 'textarea');
  const existing = getOpinion(field, { mode: detectedMode });
  if (existing.trim() && !confirm('擬辦欄位已有內容，確定覆蓋？')) {
    return { ok: false, reason: '使用者取消' };
  }
  if (!confirm(`確認填入以下擬辦草稿？\n\n${value}`)) {
    return { ok: false, reason: '使用者取消' };
  }
  return applyOpinionConfirmed(field, value, { mode: detectedMode, strategy: 'replace' });
}

const OPINION_EXCLUDE_SELECTOR = '#flow-opinion-input,#unit-opinion-input,#txtMemo,.comment-content,.comment-text-input,.aside,#speed30-inline-bar,#speed30-settings-modal,#speed30-compose-modal,[readonly],[disabled],[aria-readonly="true"],[aria-disabled="true"],[contenteditable="false"]';

function isEditableBodyControl(field) {
  if (!field || !isVisible(field)) return false;
  if (field.disabled || field.readOnly) return false;
  if (field.closest?.(OPINION_EXCLUDE_SELECTOR)) return false;
  const view = field.ownerDocument?.defaultView || globalThis;
  if (typeof view?.getComputedStyle === 'function' && view.getComputedStyle(field).pointerEvents === 'none') return false;
  return field.matches('textarea,[contenteditable="true"]');
}

// 僅尋找真正的「公文本文」編輯區（創簽／創稿），硬性排除右欄簽核意見欄與擴充功能自身介面。
export function documentBodyCandidates(root = document) {
  const candidates = [];
  const seen = new Set();
  const labels = {
    'docnet-jdoc-body': '創簽稿本文區（DocNet）',
    'content-editor-body': '公文本文編輯區（SPEED30）',
    'generic-body': '公文本文欄位'
  };
  const register = (field, kind, priority, depth, path) => {
    if (!field || seen.has(field) || !isEditableBodyControl(field)) return;
    if (kind === 'docnet-jdoc-body' && !looksLikeJdoc(field.ownerDocument, path)) return;
    seen.add(field);
    candidates.push({
      field,
      kind,
      label: labels[kind] || '公文本文區',
      priority,
      mode: kind === 'docnet-jdoc-body' ? 'jdoc' : field.isContentEditable ? 'contenteditable' : 'textarea',
      frameDepth: depth,
      path
    });
  };
  for (const { doc, depth, path } of walkSameOriginDocs(root, { visibleOnly: true })) {
    for (const el of doc.querySelectorAll(SELECTORS.documentBody.jdoc.join(','))) register(el, 'docnet-jdoc-body', 1, depth, path);
    for (const el of doc.querySelectorAll(SELECTORS.documentBody.contentEditor.join(','))) register(el, 'content-editor-body', 2, depth, path);
    for (const el of doc.querySelectorAll(SELECTORS.documentBody.generic.join(','))) register(el, 'generic-body', 3, depth, path);
  }
  return candidates.sort((a, b) => a.priority - b.priority || a.frameDepth - b.frameDepth);
}

export function getDocumentBodyText(field, { mode } = {}) {
  if (!field) return '';
  if (mode === 'jdoc') {
    const doc = field.ownerDocument;
    const paras = [...(doc?.querySelectorAll?.('div[type="div_paragraph"]') || [])].map(p => text(p.textContent)).filter(Boolean);
    return paras.join('\n').trim();
  }
  return getOpinion(field, { mode });
}

export function applyDocumentBodyConfirmed(field, value, { mode, strategy = 'replace', allowEmpty = false } = {}) {
  if (!field) return { ok: false, reason: '目前畫面未偵測到可編輯之「公文本文」編輯區（已排除簽核意見欄），請改用分段複製貼入。' };
  if (field.closest?.('#flow-opinion-input,#unit-opinion-input,#txtMemo,.comment-content,.comment-text-input,.aside')) {
    return { ok: false, reason: '目標欄位屬於簽核意見欄，已拒絕將公文本文寫入簽核意見欄。' };
  }
  const incoming = String(value ?? '').replace(/\r\n?/g, '\n');
  if (!allowEmpty && !incoming.trim()) {
    return { ok: false, reason: '目前尚無公文本文草稿，已拒絕以空白內容覆蓋原本文。' };
  }
  const doc = field.ownerDocument;
  const docsToCheck = [doc];
  try {
    const topDoc = doc?.defaultView?.top?.document;
    if (topDoc && topDoc !== doc) docsToCheck.push(topDoc);
  } catch {}
  for (const targetDoc of docsToCheck) {
    if (!targetDoc) continue;
    const env = editorEnvironment(targetDoc);
    if (env.decided) return { ok: false, reason: '公文已決行，不執行填入本文。' };
    if (env.readOnly) return { ok: false, reason: '目前為唯讀畫面，不執行填入本文。' };
    if (env.blockedByMask) return { ok: false, reason: '畫面有系統對話框、密碼框或載入遮罩，請先處理後再試。' };
  }
  if (field.disabled || field.readOnly) return { ok: false, reason: '公文本文欄位為唯讀或停用狀態。' };

  const detectedMode = mode || (field.id === 'input_elem' ? 'jdoc' : field.isContentEditable ? 'contenteditable' : 'textarea');
  const previous = getDocumentBodyText(field, { mode: detectedMode });
  const nextValue = strategy === 'append' && previous.trim()
    ? `${previous.replace(/\s+$/, '')}\n${incoming}`
    : incoming;
  const win = doc?.defaultView || globalThis;

  if (detectedMode === 'jdoc') {
    const res = writeJdocPaste(field, incoming);
    return { ...res, previous };
  }
  if (detectedMode === 'contenteditable') {
    if (doc && typeof doc.createDocumentFragment === 'function' && typeof field.replaceChildren === 'function') {
      const fragment = doc.createDocumentFragment();
      nextValue.split('\n').forEach((line, index) => {
        if (index > 0) fragment.append(doc.createElement('br'));
        fragment.append(doc.createTextNode(line));
      });
      field.replaceChildren(fragment);
    } else {
      field.textContent = nextValue;
    }
    dispatchInputEvents(field, win);
    const verified = getDocumentBodyText(field, { mode: 'contenteditable' });
    if (nextValue.trim() && !verified.includes(incoming.trim().split('\n')[0])) {
      return { ok: false, previous, reason: '公文本文區未保留填入內容，請改用分段複製手動貼入。' };
    }
    return { ok: true, mode: 'contenteditable', previous };
  }
  field.value = nextValue;
  dispatchInputEvents(field, win);
  if (field.value !== nextValue) {
    return { ok: false, previous, reason: '公文本文欄位未接受填入內容，請改用分段複製手動貼入。' };
  }
  return { ok: true, mode: 'textarea', previous };
}
