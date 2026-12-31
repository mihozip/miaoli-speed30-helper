import {readLocalPDF, extractFields} from '../modules/pdf/parse.js';
import {createDraft, lineText} from '../modules/announcement/draft.js';
import {makeICS} from '../modules/calendar/ics.js';
import {attachmentNames} from '../modules/attachments/naming.js';
import {consumeConverterDraft} from '../shared/storage.js';

const el = id => document.getElementById(id);
let draft = null;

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
    for (const [key, id] of Object.entries({ subject: 'title', agency: 'agency', number: 'number', issuedDate: 'issuedDate', deadline: 'deadline', eventDate: 'eventDate', eventPlace: 'eventPlace' })) {
      if (data[key]) el(id).value = data[key];
    }
    el('parseStatus').textContent = raw.trim() ? '擷取完成；請逐欄核對。' : 'PDF 沒有可擷取文字，可能為掃描影像。';
  } catch (e) { el('parseStatus').textContent = String(e); }
};

el('preview').onclick = () => {
  draft = createDraft({
    title: el('title').value,
    body: el('body').value,
    department: el('department').value,
    eventDate: el('eventDate').value,
    registrationDeadline: el('deadline').value,
    links: el('links').value.split(/\r?\n/).filter(Boolean).map(url => ({ url, label: url })),
    attachments: el('attachments').value.split(/\r?\n/).filter(Boolean)
  });
  el('html').textContent = draft.html;
  const preview = el('rendered'); preview.replaceChildren();
  const frame = document.createElement('iframe');
  frame.title = '公告預覽'; frame.sandbox = ''; frame.srcdoc = draft.html;
  frame.style.cssText = 'width:100%;min-height:200px;border:1px solid #ccd';
  preview.append(frame);
  el('message').textContent = '僅產生草稿；未發布至校網。';
};

el('copy').onclick = async () => { if (!draft) el('preview').click(); await navigator.clipboard.writeText(`${draft.title}\n${draft.body}`); el('message').textContent = '公告文字已複製。'; };
el('copyHtml').onclick = async () => { if (!draft) el('preview').click(); await navigator.clipboard.writeText(draft.html); el('message').textContent = 'HTML 已複製。'; };
el('copyLine').onclick = async () => { if (!draft) el('preview').click(); await navigator.clipboard.writeText(lineText(draft)); el('message').textContent = 'LINE 通知草稿已複製。'; };
el('ics').onclick = () => {
  try {
    const content = makeICS({ title: el('title').value, date: el('eventDate').value, description: el('body').value });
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
