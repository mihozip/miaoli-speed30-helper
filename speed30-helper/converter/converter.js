import {readLocalPDF, readPDFBytes, extractFields} from '../modules/pdf/parse.js';
import {createDraft, lineText, emailDraft} from '../modules/announcement/draft.js';
import {
  SCHOOLWEB_PERMISSION_PATTERN, SCHOOLWEB_NEWS_URL,
  buildSchoolWebDraft, normalizeSchoolWebDate, suggestChineseFilename, validateSchoolWebFiles
} from '../modules/announcement/schoolweb.js';
import {makeICS, googleCalendarUrl} from '../modules/calendar/ics.js';
import {attachmentNames} from '../modules/attachments/naming.js';
import {unzipBuffer, classifyZipEntries} from '../modules/attachments/zip.js';
import {renderFilePreview, clearPreviewUrls} from '../modules/preview/viewer.js';
import {consumeConverterDraft, getSettings, getDetectedThemeHex} from '../shared/storage.js';
import {applyStoredTheme} from '../modules/theme/detect.js';

applyStoredTheme({ getSettings, getDetectedThemeHex }).catch(() => {});

const el = id => document.getElementById(id);
let draft = null;
let zipEntries = [];
let knownFileSizes = new Map();
let bridgeState = { enabled: false, hasPermission: false, registered: false };
let currentRole = '';

async function sendRuntime(msg) {
  if (!globalThis.chrome?.runtime?.sendMessage) return { ok: false };
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch {
    return { ok: false };
  }
}

function getAttachmentItems() {
  return el('attachments').value
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(name => ({ name, size: knownFileSizes.has(name) ? knownFileSizes.get(name) : null }));
}

function renderSchoolWebCompliance() {
  const box = el('swCompliance');
  if (!box) return;
  const items = getAttachmentItems();
  if (!items.length) {
    box.textContent = '附件合規檢查：目前尚未列出附件（若稍後於校網上傳檔案，檔名須含中文字、單檔 ≤ 10MB，且 Office 檔須附對應 ODF 格式）。';
    box.style.color = '#35516c';
    return;
  }
  const report = validateSchoolWebFiles(items, { fallbackPrefix: el('title').value.trim().slice(0, 12) || '公告附件' });
  if (report.ok) {
    const warnText = report.warnings.length ? `（提示：${report.warnings.join(' ')}）` : '';
    box.textContent = `附件合規檢查通過：共 ${report.total} 份附件皆符合苗栗校網命名、大小與 ODF 配對規則。${warnText}`;
    box.style.color = '#1e4620';
    return;
  }
  box.textContent = `校網附件退件風險（${report.errors.length} 項）：${report.errors.join(' ')}`;
  box.style.color = '#9b1c1c';
}

function syncSuggestedOffDate(force = false) {
  const offInput = el('swOffDate');
  if (!offInput) return;
  if (!force && offInput.value.trim()) return;
  const candidate = normalizeSchoolWebDate(el('deadline').value) || normalizeSchoolWebDate(el('eventDate').value);
  if (candidate) offInput.value = candidate;
}

function applyExtracted(data) {
  for (const [key, id] of Object.entries({
    subject: 'title',
    speed: 'speed',
    agency: 'agency',
    number: 'number',
    issuedDate: 'issuedDate',
    deadline: 'deadline',
    eventDate: 'eventDate',
    eventPlace: 'eventPlace',
    body: 'body'
  })) {
    if (data[key]) el(id).value = data[key];
  }
  if (Array.isArray(data.links) && data.links.length) {
    el('links').value = data.links.join('\n');
  }
  syncSuggestedOffDate(true);
  renderSchoolWebCompliance();
}

function buildCurrentDraft() {
  draft = createDraft({
    title: el('title').value,
    speed: el('speed').value,
    agency: el('agency').value,
    number: el('number').value,
    body: el('body').value,
    department: el('department').value,
    eventDate: el('eventDate').value,
    eventPlace: el('eventPlace').value,
    registrationDeadline: el('deadline').value,
    links: el('links').value.split(/\r?\n/).filter(Boolean).map(url => ({ url, label: url })),
    attachments: el('attachments').value.split(/\r?\n/).filter(Boolean)
  });
  return draft;
}

function buildCurrentSchoolWebDraft() {
  const current = buildCurrentDraft();
  return buildSchoolWebDraft({
    ...current,
    range: el('swRange')?.value === '外' ? '外' : '內',
    offDate: el('swOffDate')?.value || '',
    attachments: getAttachmentItems(),
    jobName: currentRole
  });
}

async function refreshBridgeStatus() {
  const btn = el('toggleSchoolWebBridge');
  const statusEl = el('swBridgeStatus');
  if (!btn || !statusEl) return;
  const res = await sendRuntime({ type: 'GET_SCHOOLWEB_BRIDGE_STATUS' });
  if (res?.ok && res.result) {
    bridgeState = res.result;
  }
  if (bridgeState.registered) {
    btn.textContent = '停用校網自動帶入';
    statusEl.textContent = '校網自動帶入狀態：已授權並啟用（進入 ssin.mlc.edu.tw 新增消息頁時自動顯示草稿帶入條，絕不自動送出）。';
  } else if (bridgeState.hasPermission) {
    btn.textContent = '啟用校網自動帶入';
    statusEl.textContent = '校網自動帶入狀態：已授權網域但目前停用；點擊按鈕即可啟用。';
  } else {
    btn.textContent = '啟用校網自動帶入授權';
    statusEl.textContent = '校網自動帶入狀態：尚未授權 ssin.mlc.edu.tw（選配，按需授權後才會在校網新增消息頁顯示帶入條）。';
  }
}

async function ensureSchoolWebBridge({ interactive = true } = {}) {
  if (!globalThis.chrome?.permissions?.request) return false;
  let granted = false;
  try {
    granted = await chrome.permissions.contains({ origins: [SCHOOLWEB_PERMISSION_PATTERN] });
    if (!granted && interactive) {
      granted = await chrome.permissions.request({ origins: [SCHOOLWEB_PERMISSION_PATTERN] });
    }
  } catch {
    return false;
  }
  if (!granted) return false;
  const synced = await sendRuntime({ type: 'SYNC_SCHOOLWEB_BRIDGE', enabled: true });
  if (synced?.ok && synced.result) bridgeState = synced.result;
  await refreshBridgeStatus();
  return Boolean(bridgeState.registered);
}

async function openPreview({ name, bytes, mimeType = '' }) {
  el('previewCard').hidden = false;
  try {
    await renderFilePreview(el('filePreviewBox'), { name, bytes, mimeType });
    el('previewCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    el('filePreviewBox').textContent = `預覽失敗：${e.message || e}`;
  }
}

el('closePreview').onclick = () => {
  clearPreviewUrls();
  el('filePreviewBox').replaceChildren();
  el('previewCard').hidden = true;
};

async function hydrateSessionDraft() {
  if (globalThis.chrome?.storage?.local) {
    try {
      const settings = await getSettings();
      currentRole = settings.role || '';
    } catch {}
  }
  if (globalThis.chrome?.storage?.session) {
    try {
      const incoming = await consumeConverterDraft();
      if (incoming) {
        if (incoming.subject && !el('title').value) el('title').value = incoming.subject;
        if (incoming.agency && !el('agency').value) el('agency').value = incoming.agency;
        if (incoming.number && !el('number').value) el('number').value = incoming.number;
        if (incoming.issuedDate && !el('issuedDate').value) el('issuedDate').value = incoming.issuedDate;
        if (incoming.deadline && !el('deadline').value) el('deadline').value = incoming.deadline;
        if (Array.isArray(incoming.attachments) && incoming.attachments.length && !el('attachments').value) {
          el('attachments').value = incoming.attachments.join('\n');
        }
        syncSuggestedOffDate(true);
        el('message').textContent = '已帶入本次 Editor 可見摘要欄位並清除暫存；請人工核對與補充。';
      }
    } catch {}
  }
  renderSchoolWebCompliance();
  await refreshBridgeStatus();
}

el('parse').onclick = async () => {
  const file = el('pdf').files?.[0]; if (!file) return;
  el('parseStatus').textContent = '解析中…';
  try {
    const raw = await readLocalPDF(file), data = extractFields(raw);
    applyExtracted(data);
    el('parseStatus').textContent = raw.trim() ? '擷取完成；請逐欄核對。' : 'PDF 沒有可擷取文字，可能為掃描影像。';
  } catch (e) { el('parseStatus').textContent = String(e); }
};

el('parseZip').onclick = async () => {
  const file = el('zipFile').files?.[0]; if (!file) return;
  el('parseStatus').textContent = '解壓縮與分析 ZIP 中…';
  const host = el('zipFilesList');
  host.replaceChildren();
  try {
    const entries = await unzipBuffer(await file.arrayBuffer());
    const { mainPdf, attachments, skipped } = classifyZipEntries(entries);
    zipEntries = [mainPdf, ...attachments].filter(Boolean);
    knownFileSizes = new Map(zipEntries.map(e => [e.name, e.data.byteLength]));

    if (mainPdf) {
      try {
        const raw = await readPDFBytes(mainPdf.data);
        if (raw.trim()) applyExtracted(extractFields(raw));
      } catch {}
    }
    if (attachments.length) {
      el('attachments').value = attachments.map(a => a.name).join('\n');
    }
    renderSchoolWebCompliance();

    const format = el('namingFormat').value;
    const renamed = attachmentNames(zipEntries.map(e => e.name), {
      date: el('issuedDate').value,
      agency: el('agency').value,
      number: el('number').value,
      subject: el('title').value
    }, format);

    zipEntries.forEach((entry, i) => {
      const row = document.createElement('div');
      row.className = 'doc';
      const label = document.createElement('strong');
      const roleTag = entry === mainPdf ? '[本文] ' : '[附件] ';
      const dlName = format === 'flat'
        ? suggestChineseFilename(renamed[i], el('title').value.trim().slice(0, 12) || '公告附件')
        : suggestChineseFilename(entry.name, el('title').value.trim().slice(0, 12) || '公告附件');
      label.textContent = `${roleTag}${entry.name}（建議名：${dlName}）`;
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'secondary';
      prevBtn.textContent = '頁內預覽';
      prevBtn.onclick = () => openPreview({ name: entry.name, bytes: entry.data });
      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'secondary';
      dlBtn.textContent = '下載校網合規更名副本';
      dlBtn.onclick = () => {
        const url = URL.createObjectURL(new Blob([entry.data]));
        const a = document.createElement('a');
        a.href = url;
        a.download = dlName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      row.append(label, prevBtn, dlBtn);
      host.append(row);
    });

    el('parseStatus').textContent = `ZIP 解壓完成：${mainPdf ? '已辨識本文 1 份，' : ''}附件 ${attachments.length} 份${skipped.length ? `（已濾除 ${skipped.length} 個系統或重複檔）` : ''}；請人工核對各欄與校網合規提示。`;
  } catch (e) {
    el('parseStatus').textContent = `ZIP 解析失敗：${e.message || e}`;
  }
};

el('parseText').onclick = () => {
  const raw = el('rawText').value;
  if (!raw.trim()) { el('parseStatus').textContent = '請先貼上公文純文字。'; return; }
  const data = extractFields(raw);
  applyExtracted(data);
  el('parseStatus').textContent = '純文字擷取完成；請逐欄核對。';
};

el('copySchoolWeb').onclick = async () => {
  const sw = buildCurrentSchoolWebDraft();
  const text = [
    `標題：${sw.title}`,
    sw.offDate ? `建議下架日：${sw.offDate}` : '',
    '',
    sw.content,
    sw.links.length ? `\n相關連結：\n${sw.links.map(l => `${l.title}：${l.url}`).join('\n')}` : ''
  ].filter(Boolean).join('\n');
  await navigator.clipboard.writeText(text);
  el('message').textContent = '已複製苗栗校網純文字草稿（無 HTML 標籤）；請於校網新增消息頁貼上核對。';
};

el('toggleSchoolWebBridge').onclick = async () => {
  if (bridgeState.registered) {
    const res = await sendRuntime({ type: 'SYNC_SCHOOLWEB_BRIDGE', enabled: false });
    if (res?.ok && res.result) bridgeState = res.result;
    await refreshBridgeStatus();
    el('message').textContent = '已停用苗栗校網自動帶入提示條。';
    return;
  }
  const ok = await ensureSchoolWebBridge({ interactive: true });
  el('message').textContent = ok
    ? '已授權並啟用苗栗校網（ssin.mlc.edu.tw）自動帶入提示條！'
    : '未取得 ssin.mlc.edu.tw 網域授權，仍可使用「複製校網純文字」手動貼上。';
};

el('sendSchoolWeb').onclick = async () => {
  const sw = buildCurrentSchoolWebDraft();
  if (!sw.title && !sw.content) {
    el('message').textContent = '請先填寫公告標題或內容後再暫存草稿。';
    return;
  }
  if (!bridgeState.registered && globalThis.chrome?.permissions?.request) {
    await ensureSchoolWebBridge({ interactive: true });
  }
  const saved = await sendRuntime({ type: 'SET_SCHOOLWEB_DRAFT', draft: sw });
  if (!saved?.ok) {
    el('message').textContent = saved?.error || '暫存校網草稿失敗。';
    return;
  }
  const opened = await sendRuntime({ type: 'OPEN_SCHOOLWEB_NEWS' });
  if (!opened?.ok) {
    window.open(SCHOOLWEB_NEWS_URL, '_blank', 'noopener,noreferrer');
  }
  el('message').textContent = bridgeState.registered
    ? '已暫存苗栗校網草稿並開啟校網！請自行登入並進入「最新消息 → 新增消息」，點頁頂「帶入公告草稿」即可填入（不自動送出）。'
    : '已暫存草稿並開啟苗栗校網；因尚未授權自動帶入，可先點「啟用校網自動帶入授權」或使用「複製校網純文字」。';
};

el('preview').onclick = () => {
  const current = buildCurrentDraft();
  el('html').textContent = current.html;
  const preview = el('rendered'); preview.replaceChildren();
  const frame = document.createElement('iframe');
  frame.title = '公告預覽'; frame.sandbox = ''; frame.srcdoc = current.html;
  frame.style.cssText = 'width:100%;min-height:200px;border:1px solid #ccd';
  preview.append(frame);
  el('message').textContent = '僅產生草稿；未發布至校網。';
};

el('copy').onclick = async () => {
  const current = buildCurrentDraft();
  el('html').textContent = current.html;
  await navigator.clipboard.writeText(`${current.title}\n${current.body}`);
  el('message').textContent = '公告文字已複製。';
};

el('copyHtml').onclick = async () => {
  const current = buildCurrentDraft();
  el('html').textContent = current.html;
  await navigator.clipboard.writeText(current.html);
  el('message').textContent = '無障礙 HTML 已複製。';
};

el('copyLine').onclick = async () => {
  const current = buildCurrentDraft();
  await navigator.clipboard.writeText(lineText(current));
  el('message').textContent = 'LINE 通知草稿已複製。';
};

el('copyEmail').onclick = async () => {
  const current = buildCurrentDraft();
  const mail = emailDraft(current, { recipients: el('emailRecipients').value });
  await navigator.clipboard.writeText(mail.text);
  el('message').textContent = `Email 轉寄草稿已複製${mail.to.length ? `（收件人 ${mail.to.length} 位）` : ''}；請於郵件軟體人工確認後再寄出。`;
};

el('openMailto').onclick = () => {
  const current = buildCurrentDraft();
  const mail = emailDraft(current, { recipients: el('emailRecipients').value });
  const a = document.createElement('a');
  a.href = mail.mailtoUrl;
  a.click();
  el('message').textContent = '已開啟預設郵件程式草稿（未自動寄出）；附件請手動夾帶。';
};

el('openGcal').onclick = () => {
  try {
    const url = googleCalendarUrl({
      title: el('title').value,
      date: el('eventDate').value || el('deadline').value,
      location: el('eventPlace').value,
      description: el('body').value
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    el('message').textContent = '已開啟 Google 日曆草稿頁；請於 Google 日曆確認後自行儲存。';
  } catch (e) {
    el('message').textContent = `無法建立 Google 日曆連結：${e.message || e}`;
  }
};

el('ics').onclick = () => {
  try {
    const content = makeICS({
      title: el('title').value,
      date: el('eventDate').value || el('deadline').value,
      location: el('eventPlace').value,
      description: el('body').value
    });
    const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' })), a = document.createElement('a');
    a.href = url; a.download = 'school-event.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) { el('message').textContent = String(e); }
};

let suggested = [];
el('rename').onclick = () => {
  const files = [...el('localFiles').files], format = el('namingFormat').value;
  for (const f of files) knownFileSizes.set(f.name, f.size);
  if (files.length && !el('attachments').value.trim()) {
    el('attachments').value = files.map(f => f.name).join('\n');
  }
  renderSchoolWebCompliance();
  suggested = attachmentNames(files, { date: el('issuedDate').value, agency: el('agency').value, number: el('number').value, subject: el('title').value }, format);
  const host = el('renameResults'); host.replaceChildren();
  files.forEach((file, i) => {
    const row = document.createElement('div'); row.className = 'doc';
    const dlName = suggestChineseFilename(suggested[i], el('title').value.trim().slice(0, 12) || '公告附件');
    const name = document.createElement('strong'); name.textContent = dlName; row.append(name);
    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'secondary';
    previewBtn.textContent = '頁內預覽';
    previewBtn.onclick = async () => openPreview({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type });
    row.append(previewBtn);
    if (format === 'flat') {
      const button = document.createElement('button'); button.className = 'secondary'; button.textContent = '下載校網合規更名副本';
      button.onclick = () => {
        const url = URL.createObjectURL(file), a = document.createElement('a');
        a.href = url; a.download = dlName; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      row.append(button);
    }
    host.append(row);
  });
};
el('copyNames').onclick = () => navigator.clipboard.writeText(suggested.join('\n'));
for (const id of ['attachments', 'title']) {
  el(id).addEventListener('input', renderSchoolWebCompliance);
}
for (const id of ['deadline', 'eventDate']) {
  el(id).addEventListener('change', () => syncSuggestedOffDate(false));
}
hydrateSessionDraft();
