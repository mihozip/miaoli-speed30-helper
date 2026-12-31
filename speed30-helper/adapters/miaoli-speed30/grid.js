import {SELECTORS, isVisible} from './selectors.js';
import {text} from '../../shared/utils.js';

// 欄位代碼與表頭文字僅作候選；苗栗正式站仍須以去識別化表頭結構核對。
const fields = {
  subject: ['SubjectDisplay', 'Subject', 'CaseSubject', 'DocSubject', 'Title', 'Summary'],
  agency: ['SourceDepartment', 'Sender', 'SenderName', 'SendOrgan', 'FromOrg', 'SendUnit', 'FromUnit', 'Originator', 'OrgName', 'UnitName', 'SourceUnit'],
  deadline: ['Deadline', 'DeadlineDate', 'DueDate', 'LimitDate', 'ExpireDate', 'ProcessLimitDate', 'HandleLimitDate'],
  category: ['CaseType', 'DocType', 'DocumentType', 'Category', 'DocCategory', 'DocKind', 'CaseKind', 'DocumentKind', 'SpeedType'],
  status: ['Status', 'CaseStatus', 'FlowStatus', 'ProcessStatus', 'HandleStatus', 'CaseState', 'StepName', 'NodeName', 'CurrentStep', 'SignStatus'],
  decision: ['DecisionDate', 'Decision', 'DecisionStatus', 'ArchiveStatus', 'CloseoutDate'],
  number: ['DocNumber', 'DocumentNumber', 'DocNo', 'CaseNumber', 'OfficialDocNo', 'ReceiveNumber', 'Number']
};

const labels = {
  subject: ['公文主旨', '主旨', '案由', '開會事由'],
  agency: ['來文機關', '發文機關', '來文單位', '發文單位', '來源機關', '來源單位', '承辦單位', '機關', '單位'],
  deadline: ['辦理期限', '限辦日期', '處理期限', '限辦日', '到期日', '期限'],
  category: ['公文類別', '案件類別', '公文文別', '文別', '類別', '速別'],
  status: ['辦理狀態', '流程狀態', '處理狀態', '案件狀態', '簽核狀態', '作業狀態', '狀態'],
  decision: ['決行歸檔', '決行狀態', '決行', '決', '結'],
  number: ['公文文號', '收文文號', '收文號', '發文字號', '文號']
};

const norm = s => text(s).toLowerCase().replace(/[▲▼↑↓\s_\-:：()（）]/g, '');

function headerLabel(cell) {
  const raw = cell.getAttribute('data-title')
    || cell.querySelector?.('.k-link')?.textContent
    || cell.getAttribute('aria-label')
    || cell.textContent;
  return text(raw).replace(/[▲▼↑↓]/g, '').trim();
}

// 展開 thead 多列合併表頭（rowspan/colspan），回傳每個資料欄最終對應的葉表頭儲存格。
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
  const lastRow = matrix[matrix.length - 1] || [];
  return lastRow.filter(Boolean);
}

function tableParts(grid) {
  if (grid.matches('table')) {
    return { headTables: [grid], bodyTables: [grid] };
  }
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

function indexFor(cols, key) {
  const codes = fields[key].map(norm);
  const names = labels[key].map(norm);
  let found = cols.find(c => c.field && codes.includes(norm(c.field)));
  if (!found) found = cols.find(c => c.label && names.includes(norm(c.label)));
  if (!found) found = cols.find(c => c.label && names.some(n => n.length >= 2 && norm(c.label).includes(n)));
  return found?.index ?? -1;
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

  return rows.map(({ row, lockedRow, cells }, index) => {
    const value = key => {
      const i = idx[key];
      return i >= 0 && cells[i] ? text(cells[i].textContent) : null;
    };
    const docAnchor = row.querySelector('a[data-speed-id="docNumber"], a[data-speed-action="HandleDocument"]')
      || lockedRow?.querySelector('a[data-speed-id="docNumber"], a[data-speed-action="HandleDocument"]');
    const rawNumber = value('number') || text(docAnchor?.textContent) || null;
    const number = extractDocNumber(rawNumber);
    const subject = value('subject') || text(row.querySelector('a.page-slide-click')?.textContent) || null;
    const deadline = extractDate(value('deadline'));
    const decision = value('decision');
    const rawStatus = value('status');
    const status = rawStatus || (/^(決|決存)$/.test(text(decision)) ? '決行存查' : null);
    return {
      id: number || row.getAttribute('data-uid') || row.getAttribute('data-id') || String(index + 1),
      subject,
      agency: value('agency'),
      deadline,
      category: value('category'),
      status,
      decision: decision || null,
      number
    };
  }).filter(d => d.subject || d.number);
}
