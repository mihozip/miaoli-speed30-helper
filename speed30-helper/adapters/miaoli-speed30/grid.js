import {SELECTORS, isVisible} from './selectors.js';
import {
  findArchiveAction, findToolbarArchiveAction,
  hasDecisionArchiveNote, hasDecisionWithoutNote, isDecisionPending, isArchiveStatusText
} from './workflow.js';
import {text} from '../../shared/utils.js';

// 欄位代碼與表頭文字依優先順序排列；已納入苗栗 SPEED30 實機表頭結構（文/速/密/決/公文文號/主旨/來文單位/限辦日期）。
const fields = {
  subject: ['SubjectDisplay', 'Subject', 'CaseSubject', 'DocSubject', 'Title', 'Summary'],
  agency: ['SourceDepartment', 'Sender', 'SenderName', 'SendOrgan', 'FromOrg', 'SendUnit', 'FromUnit', 'Originator', 'SourceUnit'],
  deadline: ['Deadline', 'DeadlineDate', 'DueDate', 'LimitDate', 'ExpireDate', 'ProcessLimitDate', 'HandleLimitDate'],
  category: ['CaseType', 'DocType', 'DocumentType', 'Category', 'DocCategory', 'DocKind', 'CaseKind', 'DocumentKind'],
  speed: ['SpeedType', 'Speed', 'Urgency', 'Priority'],
  confidential: ['ConfidentialityClass', 'Confidential', 'Secret', 'SecurityLevel'],
  status: ['Status', 'CaseStatus', 'FlowStatus', 'ProcessStatus', 'HandleStatus', 'CaseState', 'StepName', 'NodeName', 'CurrentStep', 'SignStatus'],
  decision: ['DecisionDate', 'Decision', 'DecisionStatus', 'ArchiveStatus', 'CloseoutDate'],
  number: ['DocNumber', 'DocumentNumber', 'DocNo', 'CaseNumber', 'OfficialDocNo', 'ReceiveNumber', 'Number']
};

const labels = {
  subject: ['公文主旨', '主旨', '案由', '開會事由'],
  agency: ['來文機關', '發文機關', '來文單位', '發文單位', '來源機關', '來源單位', '機關'],
  deadline: ['限辦日期', '辦理期限', '處理期限', '限辦日', '到期日', '期限'],
  category: ['公文類別', '案件類別', '公文文別', '文別', '類別', '文'],
  speed: ['速別', '速'],
  confidential: ['密等', '機密等級', '密'],
  status: ['辦理狀態', '流程狀態', '處理狀態', '案件狀態', '簽核狀態', '作業狀態', '狀態'],
  decision: ['決行歸檔', '決行狀態', '決行', '決', '結'],
  number: ['公文文號', '收文文號', '收文號', '發文字號', '文號']
};

const norm = s => text(s).toLowerCase().replace(/[▲▼↑↓↕\s_\-:：()（）]/g, '');

function headerLabel(cell) {
  const raw = cell.getAttribute('data-title')
    || cell.querySelector?.('.k-link')?.textContent
    || cell.getAttribute('aria-label')
    || cell.textContent;
  return text(raw).replace(/[▲▼↑↓↕]/g, '').trim();
}

function leafHeaderCells(table) {
  const rows = [...(table?.querySelectorAll('thead tr') || [])];
  if (!rows.length) return [];
  const matrix = [];
  rows.forEach((tr, r) => {
    matrix[r] = matrix[r] || [];
    let c = 0;
    for (const cell of tr.cells) {
      while (matrix[r][c]) c++;
      const rs = Math.max(1, Number(cell.rowSpan) || 1);
      const cs = Math.max(1, Number(cell.colSpan) || 1);
      for (let dr = 0; dr < rs; dr++) {
        matrix[r + dr] = matrix[r + dr] || [];
        for (let dc = 0; dc < cs; dc++) matrix[r + dr][c + dc] = cell;
      }
      c += cs;
    }
  });
  return (matrix[matrix.length - 1] || []).filter(Boolean);
}

function tableParts(grid) {
  if (grid.matches('table')) return { headTables: [grid], bodyTables: [grid] };
  const lockedHead = grid.querySelector('.k-grid-header-locked table');
  const wrapHead = grid.querySelector('.k-grid-header-wrap table') || grid.querySelector('.k-grid-header table');
  const headTables = [lockedHead, wrapHead].filter((t, i, arr) => t && arr.indexOf(t) === i);
  if (!headTables.length) {
    const fallback = grid.querySelector('table');
    if (fallback) headTables.push(fallback);
  }
  const lockedBody = grid.querySelector('.k-grid-content-locked table');
  const wrapBody = grid.querySelector('.k-grid-content table');
  const bodyTables = [lockedBody, wrapBody].filter((t, i, arr) => t && arr.indexOf(t) === i);
  if (!bodyTables.length) {
    const fallback = grid.querySelector('table');
    if (fallback) bodyTables.push(fallback);
  }
  return { headTables, bodyTables };
}

function columns(grid) {
  const { headTables } = tableParts(grid);
  const allCells = headTables.flatMap(leafHeaderCells);
  const view = grid.ownerDocument?.defaultView || globalThis;
  return allCells.map((cell, index) => ({
    index,
    field: text(cell.getAttribute('data-field')),
    label: headerLabel(cell),
    hidden: !!cell.hidden || (typeof view?.getComputedStyle === 'function' && view.getComputedStyle(cell).display === 'none')
  }));
}

// 依候選優先序比對（避免左方無關欄位如「承辦單位」搶先配對掉「來文單位」）。
function indexFor(cols, key) {
  const codes = fields[key].map(norm);
  const names = labels[key].map(norm);
  for (const code of codes) {
    const hit = cols.find(c => c.field && norm(c.field) === code);
    if (hit) return hit.index;
  }
  for (const name of names) {
    const hit = cols.find(c => c.label && norm(c.label) === name);
    if (hit) return hit.index;
  }
  for (const name of names) {
    if (name.length < 2) continue;
    const hit = cols.find(c => c.label && norm(c.label).includes(name));
    if (hit) return hit.index;
  }
  return -1;
}

function extractDate(raw) {
  const s = text(raw);
  if (!s) return null;
  const formatted = s.match(/\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?/)?.[0];
  if (formatted) return formatted;
  const compact = s.match(/\b(\d{3})(\d{2})(\d{2})\b/);
  if (compact) return `${compact[1]}/${compact[2]}/${compact[3]}`;
  return null;
}

function extractDocNumber(raw) {
  const s = text(raw);
  if (!s) return null;
  const tenDigit = s.match(/\b(\d{10})\b/)?.[1];
  return tenDigit || s;
}

function cellOwnText(cell) {
  if (!cell) return '';
  const clone = cell.cloneNode(true);
  clone.querySelectorAll?.('.speed30-row-actions,.speed30-due-badge,.speed30-row-secret,.speed30-archive-badge').forEach(el => el.remove());
  return text(clone.textContent);
}

const ARCHIVE_BUTTON_ONLY_HINT = /^(?:決行歸檔註記|歸檔註記|點選.*註記|開啟.*歸檔)$/;

function extractDecisionValue(cell) {
  const own = cellOwnText(cell);
  if (own) return own;
  if (!cell?.querySelectorAll) return null;
  for (const el of cell.querySelectorAll('[title],[aria-label],[data-original-title],[data-title]')) {
    if (el.closest?.('.speed30-row-actions,.speed30-due-badge,.speed30-row-secret,.speed30-archive-badge')) continue;
    for (const attr of ['title', 'aria-label', 'data-original-title', 'data-title']) {
      const hint = text(el.getAttribute?.(attr));
      if (!hint || ARCHIVE_BUTTON_ONLY_HINT.test(hint)) continue;
      if (hasDecisionArchiveNote(hint) || hasDecisionWithoutNote(hint) || isDecisionPending(hint)) return hint;
    }
  }
  return null;
}

export function getGridRows(grid) {
  if (!grid) return [];
  const { bodyTables } = tableParts(grid);
  if (!bodyTables.length) return [];
  const primary = bodyTables[bodyTables.length - 1];
  const filterRow = r => !r.classList.contains('k-grouping-row') && !r.classList.contains('k-detail-row') && !r.classList.contains('k-no-data');
  const primaryRows = [...primary.querySelectorAll(':scope > tbody > tr')].filter(filterRow);
  if (bodyTables.length === 1) return primaryRows.map(tr => ({ row: tr, cells: [...tr.cells], lockedRow: null }));
  const lockedRows = [...bodyTables[0].querySelectorAll(':scope > tbody > tr')].filter(filterRow);
  return primaryRows.map((tr, i) => ({
    row: tr,
    lockedRow: lockedRows[i] || null,
    cells: [...(lockedRows[i]?.cells || []), ...tr.cells]
  }));
}

export function getGrid(root = document) {
  const candidates = [...new Set(SELECTORS.grid.flatMap(s => [...root.querySelectorAll(s)]))]
    .filter(g => !g.closest('[hidden]') && (g.getClientRects?.().length ?? 1) > 0);
  const scored = candidates.map(grid => {
    const cols = columns(grid);
    const hasSubject = cols.some(c => fields.subject.map(norm).includes(norm(c.field)) || labels.subject.some(x => norm(c.label).includes(norm(x))));
    const hasDocNum = cols.some(c => fields.number.map(norm).includes(norm(c.field)) || labels.number.some(x => norm(c.label).includes(norm(x))));
    const hasLink = !!grid.querySelector('a[data-speed-id="docNumber"], a[data-speed-action="HandleDocument"]');
    const visibleBonus = isVisible(grid) ? 1 : 0;
    const score = (hasSubject ? 4 : 0) + (hasDocNum ? 2 : 0) + (hasLink ? 2 : 0) + visibleBonus;
    return { grid, score, matched: hasSubject || hasLink };
  }).filter(x => x.matched).sort((a, b) => b.score - a.score);
  return scored[0]?.grid || null;
}

export function getGridColumnIndices(grid) {
  if (!grid) return null;
  const cols = columns(grid);
  return Object.fromEntries(Object.keys(fields).map(k => [k, indexFor(cols, k)]));
}

export function inspectGrid(root = document) {
  const grid = getGrid(root);
  if (!grid) {
    const fallbackGrids = [...new Set(SELECTORS.grid.flatMap(s => [...root.querySelectorAll(s)]))]
      .slice(0, 3)
      .map(g => ({
        id: (g.id || '').slice(0, 40),
        columns: columns(g).map(({ index, field, label, hidden }) => ({ index, field, label: label.slice(0, 50), hidden })),
        rows: getGridRows(g).length
      }));
    return { found: false, columns: [], rows: 0, candidates: fallbackGrids };
  }
  const cols = columns(grid);
  const matched = Object.fromEntries(Object.keys(fields).map(k => [k, indexFor(cols, k)]));
  return {
    found: true,
    matched,
    columns: cols.map(({ index, field, label, hidden }) => ({ index, field, label: label.slice(0, 50), hidden })),
    rows: getGridRows(grid).length
  };
}

export function readGrid(root = document) {
  const grid = getGrid(root);
  if (!grid) return null;
  const cols = columns(grid);
  const rows = getGridRows(grid);
  const idx = Object.fromEntries(Object.keys(fields).map(k => [k, indexFor(cols, k)]));
  const toolbarArchive = findToolbarArchiveAction(root);

  return rows.map(({ row, lockedRow, cells }, index) => {
    const value = key => {
      const i = idx[key];
      return i >= 0 && cells[i] ? cellOwnText(cells[i]) || null : null;
    };
    const docAnchor = row.querySelector('a[data-speed-id="docNumber"], a[data-speed-action="HandleDocument"]')
      || lockedRow?.querySelector('a[data-speed-id="docNumber"], a[data-speed-action="HandleDocument"]');
    const rawNumber = value('number') || text(docAnchor?.textContent) || null;
    const number = extractDocNumber(rawNumber);
    const subject = value('subject') || text(row.querySelector('a.page-slide-click')?.textContent) || null;
    const deadline = extractDate(value('deadline'));
    const rawStatus = value('status');
    const decisionCell = idx.decision >= 0 ? cells[idx.decision] : null;
    const decision = decisionCell ? extractDecisionValue(decisionCell) : null;
    const confCell = idx.confidential >= 0 ? cells[idx.confidential] : null;
    const confidential = value('confidential');
    const hasSecretIcon = !!(
      confCell?.querySelector?.('.gi-permission-secret')
      || row.querySelector('.gi-permission-secret')
      || lockedRow?.querySelector?.('.gi-permission-secret')
    );
    const restricted = hasSecretIcon || !!(confidential && /密|限閱|保密/.test(confidential) && !/非密|普通/.test(confidential));
    const catCell = idx.category >= 0 ? cells[idx.category] : null;
    const categoryFromIcon = catCell?.querySelector?.('.gi-doc-receipt') ? '收文'
      : catCell?.querySelector?.('.gi-doc-create') ? '創簽稿'
      : catCell?.querySelector?.('.gi-doc-unit-receipt') ? '單位收文'
      : catCell?.querySelector?.('.gi-doc-assign') ? '分文'
      : catCell?.querySelector?.('.gi-doc-dispatch') ? '發文'
      : null;
    const speedCell = idx.speed >= 0 ? cells[idx.speed] : null;
    const speedFromIcon = speedCell?.querySelector?.('.gi-urgency-most') ? '最速件'
      : speedCell?.querySelector?.('.gi-urgency-express') ? '速件'
      : speedCell?.querySelector?.('.gi-urgency-limited') ? '限期公文'
      : null;
    const merged = !!(row.querySelector('.gi-combine') || lockedRow?.querySelector?.('.gi-combine'));
    const decisionDone = hasDecisionArchiveNote(decision);
    const decisionPending = isDecisionPending(decision);
    const decisionOnly = hasDecisionWithoutNote(decision);
    const archiveReady = decisionDone || (!decisionPending && !decisionOnly && isArchiveStatusText(rawStatus));
    const hasRowCheckbox = !!(lockedRow?.querySelector?.('input[type="checkbox"]') || row.querySelector('input[type="checkbox"]'));
    const hasArchiveLink = !!(findArchiveAction(lockedRow) || findArchiveAction(row) || (toolbarArchive && hasRowCheckbox));
    const status = rawStatus || (decisionDone ? '決行存查' : decisionOnly ? '已決行待確認註記' : null);
    return {
      id: number || row.getAttribute('data-uid') || row.getAttribute('data-id') || String(index + 1),
      subject,
      agency: value('agency'),
      deadline,
      category: value('category') || categoryFromIcon,
      speed: value('speed') || speedFromIcon,
      restricted,
      merged,
      archiveReady,
      hasArchiveLink,
      status,
      decision: decision || null,
      number
    };
  }).filter(d => d.subject || d.number);
}
