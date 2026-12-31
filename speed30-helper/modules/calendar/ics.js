import {parseDate} from '../../shared/utils.js';
const escape=s=>String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const ymd=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
export function makeICS({title,date,description=''}){
  const d=parseDate(date);if(!d)throw Error('日期格式不正確');const end=new Date(d);end.setDate(end.getDate()+1);
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SPEED30 Helper//Miaoli//ZH-TW','BEGIN:VEVENT',`UID:${crypto.randomUUID()}@speed30-helper.local`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}`,`DTSTART;VALUE=DATE:${ymd(d)}`,`DTEND;VALUE=DATE:${ymd(end)}`,`SUMMARY:${escape(title)}`,`DESCRIPTION:${escape(description)}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
