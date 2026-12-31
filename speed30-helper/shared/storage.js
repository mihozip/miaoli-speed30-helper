import {
  LOG_KEY, CACHE_KEY, CONVERTER_DRAFT_KEY, PENDING_DRAFT_KEY,
  SCHOOLWEB_DRAFT_KEY, UPDATE_STATE_KEY, DETECTED_THEME_KEY, LOCAL_AI_TOKEN_KEY, SETTINGS_KEY, TEMPLATE_KEY
} from './constants.js';
import {dateKey, periodOf, isWeekday} from './utils.js';

const PENDING_DRAFT_TTL_MS = 30 * 60 * 1000;

export const DEFAULT_SETTINGS = {
  role: '文書人員',
  panelSide: 'center',
  themePreset: 'auto',
  schoolWebEnabled: false,
  autoUpdateNotice: true,
  aiEnabled: false,
  aiProtocol: 'ollama',
  aiEndpoint: 'http://127.0.0.1:11434',
  aiModel: 'gemma3:4b'
};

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
export async function setPendingOpinionDraft(draft) {
  await chrome.storage.session.set({ [PENDING_DRAFT_KEY]: { at: Date.now(), ...draft } });
}
export async function getPendingOpinionDraft() {
  const o = await chrome.storage.session.get(PENDING_DRAFT_KEY);
  const draft = o[PENDING_DRAFT_KEY];
  if (!draft) return null;
  if (!draft.at || Date.now() - draft.at > PENDING_DRAFT_TTL_MS) {
    await chrome.storage.session.remove(PENDING_DRAFT_KEY);
    return null;
  }
  return draft;
}
export async function clearPendingOpinionDraft() {
  await chrome.storage.session.remove(PENDING_DRAFT_KEY);
}
export async function setSchoolWebDraft(draft) {
  await chrome.storage.session.set({ [SCHOOLWEB_DRAFT_KEY]: { at: Date.now(), ...draft } });
}
export async function getSchoolWebDraft() {
  const o = await chrome.storage.session.get(SCHOOLWEB_DRAFT_KEY);
  const draft = o[SCHOOLWEB_DRAFT_KEY];
  if (!draft) return null;
  if (!draft.at || Date.now() - draft.at > PENDING_DRAFT_TTL_MS) {
    await chrome.storage.session.remove(SCHOOLWEB_DRAFT_KEY);
    return null;
  }
  return draft;
}
export async function clearSchoolWebDraft() {
  await chrome.storage.session.remove(SCHOOLWEB_DRAFT_KEY);
}
export async function clearDocuments() {
  await chrome.storage.session.remove([CACHE_KEY, 'speed30Marks', CONVERTER_DRAFT_KEY, PENDING_DRAFT_KEY, SCHOOLWEB_DRAFT_KEY]);
}
export async function getLocalAiToken() {
  const o = await chrome.storage.session.get(LOCAL_AI_TOKEN_KEY);
  return String(o[LOCAL_AI_TOKEN_KEY] || '');
}
export async function setLocalAiToken(token) {
  const cleaned = String(token || '').trim().slice(0, 300);
  if (!cleaned) await chrome.storage.session.remove(LOCAL_AI_TOKEN_KEY);
  else await chrome.storage.session.set({ [LOCAL_AI_TOKEN_KEY]: cleaned });
}
export async function getSettings() {
  const o = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(o[SETTINGS_KEY] || {}) };
}
export async function getUpdateState() {
  const o = await chrome.storage.local.get(UPDATE_STATE_KEY);
  return o[UPDATE_STATE_KEY] || { checkedAt: 0, latestVersion: '', hasUpdate: false, downloadUrl: '', releaseUrl: '', notifiedVersion: '', dismissedVersion: '' };
}
export async function setUpdateState(patch) {
  const current = await getUpdateState();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [UPDATE_STATE_KEY]: next });
  return next;
}
export async function getDetectedThemeHex() {
  const o = await chrome.storage.local.get(DETECTED_THEME_KEY);
  return String(o[DETECTED_THEME_KEY] || '');
}
export async function setDetectedThemeHex(hex) {
  const cleaned = /^#[0-9a-f]{6}$/i.test(String(hex || '').trim()) ? String(hex).trim().toLowerCase() : '';
  if (!cleaned) await chrome.storage.local.remove(DETECTED_THEME_KEY);
  else await chrome.storage.local.set({ [DETECTED_THEME_KEY]: cleaned });
}
export async function setSettings(value) {
  const current = await getSettings();
  const next = { ...current, ...value };
  next.themePreset = String(next.themePreset || 'auto').trim() || 'auto';
  next.schoolWebEnabled = !!next.schoolWebEnabled;
  next.autoUpdateNotice = next.autoUpdateNotice !== false;
  next.aiEnabled = !!next.aiEnabled;
  next.aiProtocol = next.aiProtocol === 'openai-local' ? 'openai-local' : 'ollama';
  next.aiEndpoint = String(next.aiEndpoint || DEFAULT_SETTINGS.aiEndpoint).trim().slice(0, 200);
  next.aiModel = String(next.aiModel || DEFAULT_SETTINGS.aiModel).trim().slice(0, 120);
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
}
export async function getTemplates() { const o = await chrome.storage.local.get(TEMPLATE_KEY); return o[TEMPLATE_KEY]; }
export async function setTemplates(value) { await chrome.storage.local.set({ [TEMPLATE_KEY]: value }); }
