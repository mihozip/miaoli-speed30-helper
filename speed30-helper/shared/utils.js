export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const minuteOfDay = (d = new Date()) => d.getHours()*60+d.getMinutes();
export const isWeekday = (d = new Date()) => d.getDay() >= 1 && d.getDay() <= 5;
export const periodOf = (d = new Date()) => { const m=minuteOfDay(d); return m>=480&&m<720?'morning':m>=720&&m<960?'afternoon':'other'; };
export function rocToDate(s) {
  const m=String(s||'').trim().match(/^(\d{2,3})[年/.\-](\d{1,2})[月/.\-](\d{1,2})日?$/);
  if (!m) return null;
  const y=Number(m[1])+1911, mo=Number(m[2]), day=Number(m[3]);
  const d=new Date(y,mo-1,day);
  return d.getFullYear()===y&&d.getMonth()===mo-1&&d.getDate()===day?d:null;
}
export function parseDate(s) {
  if (!s) return null;
  const roc=rocToDate(s); if (roc) return roc;
  const m=String(s).trim().match(/^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})$/);
  if (!m) return null;
  const d=new Date(+m[1],+m[2]-1,+m[3]);
  return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?d:null;
}
export function deadlineStatus(value, today=new Date()) {
  const d=parseDate(value); if(!d) return {code:'none',label:'無明確期限',days:null};
  const days=Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(today.getFullYear(),today.getMonth(),today.getDate()))/86400000);
  return {code:days<0?'overdue':days===0?'today':days<=3?'soon':'normal',label:days<0?'已逾期':days===0?'今日到期':days<=3?'三日內到期':'期限正常',days};
}
export function text(s) { return String(s??'').replace(/\s+/g,' ').trim(); }
export function safeFilename(s,max=80) { const result=text(s).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,max)||'未命名';return /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(result)?`_${result}`:result; }
export function uniqueNames(names) { const used=new Map(); return names.map(n=>{const i=n.lastIndexOf('.'); const base=i>0?n.slice(0,i):n, ext=i>0?n.slice(i):''; const key=n.toLocaleLowerCase(); const count=used.get(key)||0; used.set(key,count+1); return count?`${base}_${count+1}${ext}`:n;}); }
