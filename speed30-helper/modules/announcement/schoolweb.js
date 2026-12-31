import {dateKey, parseDate, safeFilename} from '../../shared/utils.js';

export const SCHOOLWEB_ORIGIN = 'https://ssin.mlc.edu.tw';
export const SCHOOLWEB_PERMISSION_PATTERN = 'https://ssin.mlc.edu.tw/*';
export const SCHOOLWEB_NEWS_URL = 'https://ssin.mlc.edu.tw/Manage/NewsData/AD_Data.php';
export const SCHOOLWEB_HOME_URL = 'https://ssin.mlc.edu.tw/';
export const SCHOOLWEB_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const SCHOOLWEB_ALLOWED_EXTS = new Set([
  'jpg', 'jpeg', 'png',
  'doc', 'docx', 'pdf', 'pptx', 'ppt', 'xls', 'xlsx',
  'odt', 'odb', 'odf', 'odg', 'odp', 'ods'
]);
export const ODF_PAIR_RULES = [
  { office: ['doc', 'docx'], odf: 'odt', message: '上傳 doc / docx 檔案時，苗栗校網強制要求同時上傳對應的 odt 開放格式。' },
  { office: ['ppt', 'pptx'], odf: 'odp', message: '上傳 ppt / pptx 檔案時，苗栗校網強制要求同時上傳對應的 odp 開放格式。' },
  { office: ['xls', 'xlsx'], odf: 'ods', message: '上傳 xls / xlsx 檔案時，苗栗校網強制要求同時上傳對應的 ods 開放格式。' }
];

export function hasChineseChar(name) {
  return /[\u4e00-\u9fff]/.test(String(name || ''));
}

export function fileExt(name) {
  const m = String(name || '').trim().toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

export function suggestChineseFilename(name, fallbackPrefix = '公告附件') {
  const raw = String(name || '').trim();
  if (!raw) return '';
  if (hasChineseChar(raw)) return safeFilename(raw);
  const cleanPrefix = safeFilename(String(fallbackPrefix || '公告附件').trim()).slice(0, 16) || '公告附件';
  const prefix = hasChineseChar(cleanPrefix) ? cleanPrefix : '公告附件';
  return safeFilename(`${prefix}_${raw}`);
}

export function validateSchoolWebFiles(files = [], { fallbackPrefix = '公告附件' } = {}) {
  const list = (Array.isArray(files) ? files : [])
    .map(item => (typeof item === 'string'
      ? { name: item.trim(), size: null }
      : { name: String(item?.name || '').trim(), size: typeof item?.size === 'number' ? item.size : null }))
    .filter(item => item.name);

  const errors = [];
  const warnings = [];
  const exts = new Set();
  const items = [];

  for (const file of list) {
    const ext = fileExt(file.name);
    if (ext) exts.add(ext);
    const issues = [];
    const chineseOk = hasChineseChar(file.name);
    const extOk = !ext || SCHOOLWEB_ALLOWED_EXTS.has(ext);
    const sizeOk = file.size == null || file.size <= SCHOOLWEB_MAX_FILE_BYTES;
    const suggestedName = chineseOk ? file.name : suggestChineseFilename(file.name, fallbackPrefix);

    if (!chineseOk) {
      issues.push(`檔名不含中文字，校網將退件；建議更名為「${suggestedName}」`);
      errors.push(`「${file.name}」檔名不含中文字（校網會退件），建議改為「${suggestedName}」。`);
    }
    if (!extOk) {
      issues.push(`副檔名 .${ext} 不在苗栗校網允許清單內`);
      errors.push(`「${file.name}」副檔名 .${ext} 不受校網支援（僅允許 jpg/png/pdf/doc/docx/xls/xlsx/ppt/pptx/odt/ods/odp 等）。`);
    }
    if (!sizeOk) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      issues.push(`檔案大小 ${mb} MB 超過校網單檔 10 MB 上限`);
      errors.push(`「${file.name}」（${mb} MB）超過校網單檔 10 MB 上限。`);
    }
    items.push({
      name: file.name,
      ext,
      size: file.size,
      chineseOk,
      extOk,
      sizeOk,
      suggestedName,
      issues
    });
  }

  const missingOdf = [];
  for (const rule of ODF_PAIR_RULES) {
    const hasOffice = rule.office.some(e => exts.has(e));
    if (hasOffice && !exts.has(rule.odf)) {
      missingOdf.push(rule.odf);
      errors.push(rule.message);
    }
  }
  if (exts.has('pdf')) {
    warnings.push('若上傳 PDF，校網要求保留文字屬性（避免純掃描圖片檔無可選取文字）。');
  }

  return {
    ok: errors.length === 0,
    total: items.length,
    errors,
    warnings,
    missingOdf,
    items
  };
}

export function normalizeSchoolWebDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = parseDate(s);
    return d ? dateKey(d) : '';
  }
  const direct = parseDate(s);
  if (direct) return dateKey(direct);
  const m = s.match(/(\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}|\d{2,3}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日?|\d{2,3}[\/.-]\d{1,2}[\/.-]\d{1,2})/);
  if (!m) return '';
  const extracted = parseDate(m[1].replace(/\s+/g, ''));
  return extracted ? dateKey(extracted) : '';
}

export function safeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
  } catch {
    return '';
  }
}

export function inferLinkTitle(url, index = 0) {
  try {
    const u = new URL(url);
    return `相關連結 ${index + 1}（${u.hostname}）`;
  } catch {
    return `相關連結 ${index + 1}`;
  }
}

export function buildSchoolWebPlainContent(draft) {
  const lines = [];
  const body = String(draft?.body || '').trim();
  if (body) lines.push(body);

  const meta = [];
  if (draft?.eventDate) meta.push(`活動／開會時間：${String(draft.eventDate).trim()}`);
  if (draft?.eventPlace) meta.push(`活動／開會地點：${String(draft.eventPlace).trim()}`);
  if (draft?.registrationDeadline || draft?.deadline) {
    meta.push(`辦理／報名期限：${String(draft.registrationDeadline || draft.deadline).trim()}`);
  }
  if (draft?.agency) meta.push(`來文機關：${String(draft.agency).trim()}`);
  if (draft?.number) meta.push(`發文字號：${String(draft.number).trim()}`);
  if (draft?.department) meta.push(`發布處室：${String(draft.department).trim()}`);

  if (meta.length) {
    if (lines.length) lines.push('');
    lines.push(...meta);
  }
  return lines.join('\n').trim();
}

export function buildSchoolWebDraft(data = {}, options = {}) {
  const titleBase = String(data.title || data.subject || '').trim();
  const speed = String(data.speed || '').trim();
  const includeSpeedPrefix = options.includeSpeedPrefix !== false && /^(最速件|速件)$/.test(speed) && !titleBase.startsWith('【');
  const title = `${includeSpeedPrefix ? `【${speed}】` : ''}${titleBase}`.trim().slice(0, 200);
  const content = buildSchoolWebPlainContent(data).slice(0, 8000);
  const range = data.range === '外' ? '外' : '內';
  const offDate = normalizeSchoolWebDate(data.offDate ?? data.registrationDeadline ?? data.deadline ?? '');
  const topDate = normalizeSchoolWebDate(data.topDate ?? '');
  const rawLinks = Array.isArray(data.links) ? data.links : [];
  const links = [];
  for (const item of rawLinks) {
    const url = safeHttpUrl(typeof item === 'string' ? item : item?.url);
    if (!url || links.some(x => x.url === url)) continue;
    const rawLabel = typeof item === 'object' ? String(item?.title || item?.label || '').trim() : '';
    const linkTitle = (rawLabel && rawLabel !== url) ? rawLabel.slice(0, 60) : inferLinkTitle(url, links.length);
    links.push({ title: linkTitle, url });
    if (links.length >= 10) break;
  }
  const attachments = (Array.isArray(data.attachments) ? data.attachments : [])
    .map(item => (typeof item === 'string' ? { name: item.trim(), size: null } : { name: String(item?.name || '').trim(), size: typeof item?.size === 'number' ? item.size : null }))
    .filter(item => item.name)
    .slice(0, 30);
  const compliance = validateSchoolWebFiles(attachments, { fallbackPrefix: titleBase.slice(0, 12) || '公告附件' });

  return {
    title,
    content,
    range,
    offDate,
    topDate,
    links,
    jobName: String(data.jobName || options.jobName || '').trim().slice(0, 40),
    attachments: attachments.map(a => a.name),
    compliance
  };
}
