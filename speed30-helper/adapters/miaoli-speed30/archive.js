import {hasDecisionArchiveNote, isDecisionPending, isArchivableDoc} from './workflow.js';

export {isArchivableDoc};

export function checkArchive(doc) {
  const missing = [];
  const warnings = [];
  if (!doc.subject) missing.push('主旨');
  if (!doc.number) missing.push('文號');
  if (!doc.category) missing.push('公文類別');
  if (doc.restricted) warnings.push('密件／限閱，請特別人工確認');
  if (doc.merged) warnings.push('併案公文，請確認主併案與附件齊全');
  const noteUnconfirmed = doc.archiveReady === false
    || (doc.decision && isDecisionPending(doc.decision))
    || (doc.decision && !hasDecisionArchiveNote(doc.decision));
  if (noteUnconfirmed) warnings.push('尚未確認完成決行歸檔註記，請先於原站確認');
  return { ready: missing.length === 0 && warnings.length === 0, missing, warnings };
}

export function archiveChecklist(docs) {
  return docs.map(doc => ({
    id: doc.id,
    number: doc.number || '',
    subject: doc.subject,
    category: doc.category || '',
    status: doc.status || null,
    decision: doc.decision || null,
    archiveReady: !!doc.archiveReady,
    hasArchiveLink: !!doc.hasArchiveLink,
    restricted: !!doc.restricted,
    merged: !!doc.merged,
    check: checkArchive(doc),
    handled: false,
    opened: false
  }));
}

export function partitionAutoArchiveCandidates(rows = []) {
  const eligible = [];
  const skipped = [];
  for (const row of rows) {
    const reasons = [];
    if (row.handled) reasons.push('已人工核對');
    if (row.restricted) reasons.push('密件／限閱（須人工處理）');
    if (row.merged) reasons.push('併案公文（須人工處理）');
    if (!row.archiveReady || !isArchivableDoc(row)) reasons.push('尚未確認完成決行歸檔註記');
    if (row.check?.missing?.length) reasons.push(`缺少欄位：${row.check.missing.join('、')}`);
    const extraWarnings = (row.check?.warnings || []).filter(w =>
      !w.includes('密件／限閱') && !w.includes('併案公文') && !w.includes('決行歸檔註記')
    );
    if (extraWarnings.length) reasons.push(...extraWarnings);
    if (!row.hasArchiveLink) reasons.push('尚未偵測到「送歸檔」按鈕入口（已排除「決行歸檔註記」按鈕）');
    if (reasons.length) skipped.push({ row, reasons });
    else eligible.push(row);
  }
  return { eligible, skipped };
}

export function buildAutoArchiveRiskLines(eligible = [], skipped = []) {
  return [
    '自動歸檔僅執行已完成「決行歸檔註記」後的「送歸檔」動作（不會誤觸「決行歸檔註記」表單），但會直接點擊原站確認送出鍵，實際變更正式公文系統案件狀態。',
    '若發生誤歸檔，通常難以撤回或需另行申請抽回；請務必逐筆核對本次名單的文號、主旨與決行歸檔註記狀態。',
    '遇有密件／限閱、併案、缺欄、文號不符、必填欄位未帶入或驗證錯誤時，系統將跳過或立即中止並交由人工接管。',
    '苗栗正式站「送歸檔」按鈕與確認視窗結構尚未實機驗證 [!]；若畫面行為與預期不符，請立即點擊「立即中止」。',
    `本次符合條件：${eligible.length} 筆｜將自動跳過交由人工：${skipped.length} 筆。`
  ];
}

export function normalizeAutoArchiveItem(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const pick = (v, max = 300) => String(v || '').trim().slice(0, max);
  const id = pick(doc.id, 100);
  if (!id) return null;
  return {
    id,
    number: pick(doc.number, 80),
    subject: pick(doc.subject, 300),
    category: pick(doc.category, 80),
    restricted: !!doc.restricted,
    merged: !!doc.merged,
    archiveReady: !!doc.archiveReady
  };
}
