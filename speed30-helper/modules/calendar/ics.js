import {parseDate} from '../../shared/utils.js';

const escape = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const ymd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

function extractEventDate(value) {
  const direct = parseDate(value);
  if (direct) return direct;
  const matched = String(value || '').match(/\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?/)?.[0];
  return matched ? parseDate(matched) : null;
}

export function makeICS({ title, date, location = '', description = '' }) {
  const d = extractEventDate(date);
  if (!d) throw Error('日期格式不正確');
  const end = new Date(d);
  end.setDate(end.getDate() + 1);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SPEED30 Helper//Miaoli//ZH-TW',
    'BEGIN:VEVENT',
    `UID:${crypto.randomUUID()}@speed30-helper.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART;VALUE=DATE:${ymd(d)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    `SUMMARY:${escape(title)}`,
    location ? `LOCATION:${escape(location)}` : null,
    `DESCRIPTION:${escape(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].filter(v => v !== null).join('\r\n');
}

export function googleCalendarUrl({ title, date, location = '', description = '' }) {
  const d = extractEventDate(date);
  if (!d) throw Error('日期格式不正確');
  const end = new Date(d);
  end.setDate(end.getDate() + 1);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: String(title || '學校行政活動').slice(0, 200),
    dates: `${ymd(d)}/${ymd(end)}`,
    details: String(description || '').slice(0, 1500),
    location: String(location || '').slice(0, 200)
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
