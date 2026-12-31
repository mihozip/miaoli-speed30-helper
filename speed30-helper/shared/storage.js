import {LOG_KEY, CACHE_KEY, CONVERTER_DRAFT_KEY, SETTINGS_KEY, TEMPLATE_KEY} from './constants.js';
import {dateKey, periodOf, isWeekday} from './utils.js';

export async function recordCheck(source, extra = {}, now = new Date()) {
  const o = await chrome.storage.local.get(LOG_KEY), log = o[LOG_KEY] || {}, key = dateKey(now);
  const day = log[key] || { events: [] };
  day.events.push({ at: now.toISOString(), localTime: now.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }), period: periodOf(now), source, ...extra });
  day.events = day.events.slice(-50); log[key] = day;
  const keys = Object.keys(log).sort(); while (keys.length > 30) delete log[keys.shift()];
  await chrome.storage.local.set({ [LOG_KEY]: log });
}
export async function todayStatus(now = new Date()) {
  const o = await chrome.storage.local.get(LOG_KEY), ev = o[LOG_KEY]?.[dateKey(now)]?.events || [];
  const period = (name) => { const a = ev.filter(e => e.period === name); return { checked: a.length > 0, lastTime: a.at(-1)?.localTime || null }; };
  return { weekday: isWeekday(now), morning: period('morning'), afternoon: period('afternoon'), events: ev.slice(-10).reverse() };
}
export async function setDocuments(docs) { await chrome.storage.session.set({ [CACHE_KEY]: { at: Date.now(), items: docs } }); }
export async function getDocuments() { const o = await chrome.storage.session.get(CACHE_KEY); return o[CACHE_KEY] || { at: null, items: [] }; }
export async function setConverterDraft(draft) { await chrome.storage.session.set({ [CONVERTER_DRAFT_KEY]: { at: Date.now(), ...draft } }); }
export async function consumeConverterDraft() {
  const o = await chrome.storage.session.get(CONVERTER_DRAFT_KEY);
  if (o[CONVERTER_DRAFT_KEY]) await chrome.storage.session.remove(CONVERTER_DRAFT_KEY);
  return o[CONVERTER_DRAFT_KEY] || null;
}
export async function clearDocuments() { await chrome.storage.session.remove([CACHE_KEY, 'speed30Marks', CONVERTER_DRAFT_KEY]); }
export async function getSettings() { const o = await chrome.storage.local.get(SETTINGS_KEY); return o[SETTINGS_KEY] || { role: '文書人員', aiEnabled: false }; }
export async function setSettings(value) { await chrome.storage.local.set({ [SETTINGS_KEY]: value }); }
export async function getTemplates() { const o = await chrome.storage.local.get(TEMPLATE_KEY); return o[TEMPLATE_KEY]; }
export async function setTemplates(value) { await chrome.storage.local.set({ [TEMPLATE_KEY]: value }); }
