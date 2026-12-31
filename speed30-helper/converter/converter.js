import {readLocalPDF, readPDFBytes, extractFields} from '../modules/pdf/parse.js';
import {createDraft, lineText, emailDraft} from '../modules/announcement/draft.js';
import {makeICS, googleCalendarUrl} from '../modules/calendar/ics.js';
import {attachmentNames} from '../modules/attachments/naming.js';
import {unzipBuffer, classifyZipEntries} from '../modules/attachments/zip.js';
import {renderFilePreview, clearPreviewUrls} from '../modules/preview/viewer.js';
import {consumeConverterDraft} from '../shared/storage.js';

const el = id => document.getElementById(id);
let draft = null;
let zipEntries = [];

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
  if (!globalThis.chrome?.storage?.session) return;
  try {
    const incoming = await consumeConverterDraft();
    if (!incoming) return;
    if (incoming.subject && !el('title').value) el('title').value = incoming.subject;
    if (incoming.agency && !el('agency').value) el('agency').value = incoming.agency;
    if (incoming.number && !el('number').value) el('number').value = incoming.number;
    if (incoming.issuedDate && !el('issuedDate').value) el('issuedDate').value = incoming.issuedDate;
    if (incoming.deadline && !el('deadline').value) el('deadline').value = incoming.deadline;
    if (Array.isArray(incoming.attachments) && incoming.attachments.length && !el('attachments').value) {
      el('attachments').value = incoming.attachments.join('\n');
    }
    el('message').textContent = '已帶入本次 Editor 可見摘要欄位並清除暫存；請人工核對與補充。';
  } catch {}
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

    if (mainPdf) {
      try {
        const raw = await readPDFBytes(mainPdf.data);
        if (raw.trim()) applyExtracted(extractFields(raw));
      } catch {}
    }
    if (attachments.length) {
      el('attachments').value = attachments.map(a => a.name).join('\n');
    }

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
      label.textContent = `${roleTag}${entry.name}（建議名：${renamed[i]}）`;
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'secondary';
      prevBtn.textContent = '頁內預覽';
      prevBtn.onclick = () => openPreview({ name: entry.name, bytes: entry.data });
      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'secondary';
      dlBtn.textContent = '下載更名副本';
      dlBtn.onclick = () => {
        const url = URL.createObjectURL(new Blob([entry.data]));
        const a = document.createElement('a');
        a.href = url;
        a.download = format === 'flat' ? renamed[i] : entry.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      row.append(label, prevBtn, dlBtn);
      host.append(row);
    });

    el('parseStatus').textContent = `ZIP 解壓完成：${mainPdf ? '已辨識本文 1 份，' : ''}附件 ${attachments.length} 份${skipped.length ? `（已濾除 ${skipped.length} 個系統或重複檔）` : ''}；請人工核對各欄。`;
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
  suggested = attachmentNames(files, { date: el('issuedDate').value, agency: el('agency').value, number: el('number').value, subject: el('title').value }, format);
  const host = el('renameResults'); host.replaceChildren();
  files.forEach((file, i) => {
    const row = document.createElement('div'); row.className = 'doc';
    const name = document.createElement('strong'); name.textContent = suggested[i]; row.append(name);
    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'secondary';
    previewBtn.textContent = '頁內預覽';
    previewBtn.onclick = async () => openPreview({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), mimeType: file.type });
    row.append(previewBtn);
    if (format === 'flat') {
      const button = document.createElement('button'); button.className = 'secondary'; button.textContent = '下載更名副本';
      button.onclick = () => {
        const url = URL.createObjectURL(file), a = document.createElement('a');
        a.href = url; a.download = suggested[i]; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      row.append(button);
    }
    host.append(row);
  });
};
el('copyNames').onclick = () => navigator.clipboard.writeText(suggested.join('\n'));
hydrateSessionDraft();
