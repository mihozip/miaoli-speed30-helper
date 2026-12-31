import {accessibleAnnouncement} from '../accessibility/html.js';

export function createDraft(data) {
  const draft = {
    title: String(data.title || data.subject || ''),
    body: String(data.body || ''),
    agency: String(data.agency || ''),
    number: String(data.number || ''),
    speed: String(data.speed || ''),
    department: String(data.department || ''),
    eventDate: String(data.eventDate || ''),
    eventPlace: String(data.eventPlace || ''),
    registrationDeadline: String(data.registrationDeadline || ''),
    links: Array.isArray(data.links) ? data.links : [],
    attachments: Array.isArray(data.attachments) ? data.attachments : []
  };
  return { ...draft, html: accessibleAnnouncement({ title: draft.title, body: draft.body, links: draft.links }) };
}

export function lineText(draft) {
  const prefix = draft.speed && /^(最速件|速件)$/.test(draft.speed) ? `【${draft.speed}】` : '';
  return [
    `${prefix}${draft.title}`.trim(),
    draft.body,
    draft.eventDate && `活動時間：${draft.eventDate}`,
    draft.eventPlace && `活動地點：${draft.eventPlace}`,
    draft.registrationDeadline && `辦理／報名期限：${draft.registrationDeadline}`,
    draft.links?.length ? `相關連結：\n${draft.links.map(l => l.url || l).join('\n')}` : ''
  ].filter(Boolean).join('\n');
}

export function parseRecipients(raw) {
  return [...new Set(
    String(raw || '')
      .replace(/[，、；;]/g, ',')
      .split(',')
      .map(s => s.trim())
      .filter(s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
  )];
}

export function emailDraft(draft, { recipients = '' } = {}) {
  const prefix = draft.speed && /^(最速件|速件)$/.test(draft.speed) ? `【${draft.speed}】` : '';
  const subject = `${prefix}${draft.title || '公文轉寄'}`.trim();
  const lines = [
    '各位同仁您好，轉知以下公文資訊：',
    '',
    draft.agency && `來文機關：${draft.agency}`,
    draft.number && `發文字號：${draft.number}`,
    `主旨：${draft.title || ''}`,
    draft.registrationDeadline && `辦理／報名期限：${draft.registrationDeadline}`,
    draft.eventDate && `活動時間：${draft.eventDate}`,
    draft.eventPlace && `活動地點：${draft.eventPlace}`,
    draft.body && `\n說明：\n${draft.body}`,
    draft.links?.length ? `\n相關連結：\n${draft.links.map(l => l.url || l).join('\n')}` : '',
    draft.attachments?.length ? `\n附件清單（請於寄信前手動夾帶）：\n${draft.attachments.map((a, i) => `${i + 1}. ${a}`).join('\n')}` : '',
    draft.department && `\n${draft.department} 敬上`
  ].filter(Boolean);
  const body = lines.join('\n');
  const toList = Array.isArray(recipients) ? recipients.filter(Boolean) : parseRecipients(recipients);
  const params = new URLSearchParams({ subject, body });
  const mailtoUrl = `mailto:${toList.map(encodeURIComponent).join(',')}?${params.toString().replace(/\+/g, '%20')}`;
  return { to: toList, subject, body, text: `主旨：${subject}\n\n${body}`, mailtoUrl };
}
