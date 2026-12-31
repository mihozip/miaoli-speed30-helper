import {SELECTORS, isVisible, walkSameOriginDocs} from './selectors.js';
import {inspectGrid} from './grid.js';
import {opinionField, opinionCandidatesInfo, editorEnvironment} from './editor.js';
import {readAttachments} from './document.js';
import {inspectCountersign} from './workflow.js';

// 只允許固定行政關鍵字白名單，絕不輸出公文主旨、本文、機關名稱、姓名或長數字。
const KEYWORD_WHITELIST = /簽辦|便簽|擬辦|意見|說明|主旨|文號|分類號|案次號|檔號|決行|層級|會辦|單位|保存年限|存檔|傳送|歸檔|附件|順會|並會/g;

export function sanitizeToken(raw, maxLen = 60) {
  return String(raw || '')
    .replace(/[^\x21-\x7e ]+/g, '')
    .replace(/\d{3,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeLabel(raw, maxLen = 30) {
  return String(raw || '')
    .replace(/[^\x21-\x7e \u4e00-\u9fff]+/g, '')
    .replace(/\d{3,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizePath(urlOrPath) {
  try {
    const parsed = new URL(urlOrPath, 'https://od30.miaoli.gov.tw');
    return sanitizeToken(parsed.pathname, 100);
  } catch {
    return sanitizeToken(urlOrPath, 100);
  }
}

function allowedKeywords(text) {
  const matched = [...new Set(String(text || '').slice(0, 120).match(KEYWORD_WHITELIST) || [])];
  return matched.slice(0, 4);
}

function inspectFrameTree(root = document, maxDepth = 5) {
  const tree = [];
  const visited = new Set();

  function walk(doc, depth, shown) {
    if (!doc || visited.has(doc) || depth > maxDepth) return;
    visited.add(doc);
    let path = '';
    try { path = sanitizePath(doc.location?.pathname || ''); } catch { path = ''; }
    tree.push({
      depth,
      sameOrigin: true,
      visible: shown,
      path,
      textareas: doc.querySelectorAll('textarea').length,
      contentEditable: doc.querySelectorAll('[contenteditable="true"]').length,
      hasContentEditor: !!doc.querySelector('.ContentEditor'),
      hasDesktopTitle: !!doc.querySelector('.desktop-title'),
      hasFlowOpinion: !!doc.querySelector('#flow-opinion-input'),
      hasUnitOpinion: !!doc.querySelector('#unit-opinion-input'),
      hasTxtMemo: !!doc.querySelector('#txtMemo'),
      hasInputElem: !!doc.querySelector('#input_elem')
    });

    for (const frame of doc.querySelectorAll('iframe,frame')) {
      const frameVisible = shown && isVisible(frame);
      let childDoc = null;
      try { childDoc = frame.contentDocument; } catch { childDoc = null; }
      if (!childDoc?.documentElement) {
        tree.push({
          depth: depth + 1,
          sameOrigin: false,
          visible: frameVisible,
          path: sanitizePath(frame.getAttribute('src') || ''),
          textareas: 0,
          contentEditable: 0
        });
        continue;
      }
      walk(childDoc, depth + 1, frameVisible);
    }
  }

  walk(root, 0, true);
  return tree;
}

function nodeSignature(el) {
  if (!el || el.nodeType !== 1) return null;
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
  return {
    tag: el.tagName.toLowerCase(),
    id: sanitizeToken(el.id, 40),
    cls: sanitizeToken(typeof el.className === 'string' ? el.className : '', 80),
    w: Math.round(r.width || 0),
    h: Math.round(r.height || 0)
  };
}

function ancestorChain(el, maxSteps = 4) {
  const out = [];
  let cur = el;
  for (let i = 0; i <= maxSteps && cur && cur !== cur.ownerDocument?.body; i++) {
    out.push(nodeSignature(cur));
    cur = cur.parentElement;
  }
  return out;
}

function inspectEditorLayout(root = document) {
  const skip = el => !el || el.closest?.('#speed30-inline-bar,#speed30-settings-modal,#speed30-helper-host,.ContentEditor');
  const textOf = el => String(el?.textContent || '').replace(/\s+/g, '').trim();

  // 1. 頂部原站功能列（存檔／關閉視窗）
  let topBtn = null;
  for (const el of root.querySelectorAll('a,button,li')) {
    if (skip(el) || !isVisible(el)) continue;
    const t = textOf(el);
    if (t === '關閉視窗' || t === '存檔' || t === '簽辦流程圖') {
      topBtn = el;
      if (t === '關閉視窗') break;
    }
  }

  // 2. 右欄意見輸入框與原站「如擬／同意」小詞片
  let opinionEl = root.querySelector('#flow-opinion-input,#unit-opinion-input');
  if (!opinionEl) {
    for (const el of root.querySelectorAll('textarea,[contenteditable="true"]')) {
      if (skip(el) || !isVisible(el)) continue;
      const ph = String(el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '');
      if (/意見|擬辦/.test(ph)) { opinionEl = el; break; }
    }
  }
  let quickChip = null;
  for (const el of root.querySelectorAll('a,button,span,li')) {
    if (skip(el) || !isVisible(el)) continue;
    const t = textOf(el);
    if (t === '如擬' || t === '同意') {
      quickChip = el;
      break;
    }
  }

  // 3. 右欄下半部「簽核意見」歷史區塊（只回傳容器標籤／class／筆數，不輸出任何意見內容）
  let historyHeading = null;
  let showMoreBtn = null;
  for (const el of root.querySelectorAll('h1,h2,h3,h4,div,span,a,button')) {
    if (skip(el) || !isVisible(el)) continue;
    const t = textOf(el);
    if (!historyHeading && t === '簽核意見' && el.children.length <= 2) historyHeading = el;
    if (!showMoreBtn && (t === '...顯示全部' || t === '顯示全部')) showMoreBtn = el;
  }
  const historyContainer = historyHeading?.parentElement?.nextElementSibling || historyHeading?.closest?.('section,aside,div')?.parentElement || null;
  const historyChildClasses = historyContainer
    ? [...new Set([...historyContainer.querySelectorAll(':scope > *')].slice(0, 10).map(c => sanitizeToken(typeof c.className === 'string' ? c.className : '', 60)).filter(Boolean))]
    : [];

  return {
    topBar: topBtn ? ancestorChain(topBtn, 3) : null,
    opinionInput: opinionEl ? ancestorChain(opinionEl, 4) : null,
    quickChip: quickChip ? ancestorChain(quickChip, 3) : null,
    historyHeading: historyHeading ? ancestorChain(historyHeading, 3) : null,
    historyShowMore: showMoreBtn ? ancestorChain(showMoreBtn, 3) : null,
    historyChildren: historyContainer ? historyContainer.children.length : 0,
    historyChildClasses
  };
}

export function collectDiagnostics(root = document, { page = 'unknown' } = {}) {
  const grid = inspectGrid(root);
  const candidates = opinionCandidatesInfo(root);
  const env = editorEnvironment(root);
  const attachments = readAttachments(root);
  const countersign = inspectCountersign(root);
  const frameTree = inspectFrameTree(root);
  const docs = walkSameOriginDocs(root, { visibleOnly: false });

  const actionControls = [];
  for (const { doc, depth } of docs) {
    for (const el of doc.querySelectorAll('ul.nav-list > li.sg-btn > a, [data-speed-action], [data-speed-control]')) {
      if (el.closest('#speed30-helper-host,.ContentEditor')) continue;
      if (actionControls.length >= 25) break;
      const keywords = allowedKeywords(el.textContent);
      actionControls.push({
        depth,
        tag: el.tagName.toLowerCase(),
        id: sanitizeToken(el.id, 40),
        action: sanitizeToken(el.getAttribute('data-speed-action'), 40),
        control: sanitizeToken(el.getAttribute('data-speed-control'), 40),
        visible: isVisible(el),
        keywords
      });
    }
  }

  return {
    page,
    path: sanitizePath(root.location?.pathname || ''),
    grid: {
      found: grid.found,
      matched: grid.matched || null,
      columns: (grid.columns || []).map(c => ({
        index: c.index,
        field: sanitizeToken(c.field, 40),
        label: sanitizeLabel(c.label, 30),
        hidden: !!c.hidden
      })),
      rows: grid.rows || 0,
      ...(grid.candidates ? {
        candidates: grid.candidates.map(c => ({
          id: sanitizeToken(c.id, 40),
          rows: c.rows,
          columns: c.columns.map(col => ({
            index: col.index,
            field: sanitizeToken(col.field, 40),
            label: sanitizeLabel(col.label, 30),
            hidden: !!col.hidden
          }))
        }))
      } : {})
    },
    editor: {
      opinionCandidate: !!opinionField(root),
      candidateCount: candidates.length,
      candidates: candidates.map(c => ({
        kind: c.kind,
        mode: c.mode,
        tag: c.field.tagName.toLowerCase(),
        id: sanitizeToken(c.field.id, 40),
        name: sanitizeToken(c.field.getAttribute('name'), 40),
        frameDepth: c.frameDepth,
        path: sanitizePath(c.path)
      })),
      environment: env,
      textareas: root.querySelectorAll('textarea').length,
      contentEditable: root.querySelectorAll('[contenteditable="true"]').length,
      hasContentEditor: !!root.querySelector('.ContentEditor'),
      hasDesktopTitle: !!root.querySelector('.desktop-title'),
      hasFlowOpinion: !!root.querySelector('#flow-opinion-input'),
      hasUnitOpinion: !!root.querySelector('#unit-opinion-input'),
      hasTxtMemo: docs.some(d => !!d.doc.querySelector('#txtMemo')),
      hasInputElem: docs.some(d => !!d.doc.querySelector('#input_elem'))
    },
    attachments: {
      count: attachments.length,
      kinds: [...new Set(attachments.map(a => a.kind))],
      sources: [...new Set(attachments.map(a => a.source))]
    },
    countersign: {
      hasEntry: countersign.hasEntry,
      hasForm: countersign.hasForm,
      mode: countersign.mode || null,
      selectedCount: countersign.selectedUnits.length,
      departmentCount: countersign.departmentCount
    },
    actionControls,
    layout: inspectEditorLayout(root),
    frames: root.querySelectorAll('iframe').length,
    frameTree
  };
}
