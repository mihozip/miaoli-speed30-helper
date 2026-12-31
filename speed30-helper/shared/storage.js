import {
  LOG_KEY, CACHE_KEY, CONVERTER_DRAFT_KEY, PENDING_DRAFT_KEY,
  SCHOOLWEB_DRAFT_KEY, UPDATE_STATE_KEY, DETECTED_THEME_KEY, LOCAL_AI_TOKEN_KEY, SETTINGS_KEY, TEMPLATE_KEY
} from './constants.js';
import {dateKey, periodOf, isWeekday} from './utils.js';

const PENDING_DRAFT_TTL_MS = 30 * 60 * 1000;
const INVALIDATED_RE = /Extension context invalidated/i;

export function isContextInvalidatedError(err) {
  return INVALIDATED_RE.test(String(err?.message || err || ''));
}

export function isExtensionContextInvalidated() {
  if (!globalThis.chrome?.runtime) return false;
  try {
    if (typeof chrome.runtime.getURL === 'function') chrome.runtime.getURL('');
    return typeof chrome.runtime.getManifest === 'function' && !chrome.runtime.id;
  } catch {
    return true;
  }
}

function createInvalidatedError() {
  return new Error('Extension context invalidated.');
}

async function safeStorageGet(area, keys) {
  const store = globalThis.chrome?.storage?.[area];
  if (isExtensionContextInvalidated() || !store?.get) return undefined;
  try {
    return await store.get(keys);
  } catch (err) {
    if (isContextInvalidatedError(err)) return undefined;
    throw err;
  }
}

async function safeStorageSet(area, value, { ignoreInvalidated = false } = {}) {
  const store = globalThis.chrome?.storage?.[area];
  if (isExtensionContextInvalidated() || !store?.set) {
    if (ignoreInvalidated) return false;
    throw createInvalidatedError();
  }
  try {
    await store.set(value);
    return true;
  } catch (err) {
    if (ignoreInvalidated && isContextInvalidatedError(err)) return false;
    throw err;
  }
}

async function safeStorageRemove(area, keys, { ignoreInvalidated = false } = {}) {
  const store = globalThis.chrome?.storage?.[area];
  if (isExtensionContextInvalidated() || !store?.remove) {
    if (ignoreInvalidated) return false;
    throw createInvalidatedError();
  }
  try {
    await store.remove(keys);
    return true;
  } catch (err) {
    if (ignoreInvalidated && isContextInvalidatedError(err)) return false;
    throw err;
  }
}

export const DEFAULT_SETTINGS = {
  role: '文書人員',
  panelSide: 'center',
  themePreset: 'auto',
  schoolWebEnabled: false,
  autoArchiveEnabled: false,
  autoUpdateNotice: true,
  aiEnabled: false,
  aiProtocol: 'ollama',
  aiEndpoint: 'http://127.0.0.1:11434',
  aiModel: 'gemma3:4b'
};

export async function recordCheck(source, extra = {}, now = new Date()) {
  if (isExtensionContextInvalidated()) throw createInvalidatedError();
  const o = await safeStorageGet('local', LOG_KEY), log = o?.[LOG_KEY] || {}, key = dateKey(now);
  const day = log[key] || { events: [] };
  day.events.push({ at: now.toISOString(), localTime: now.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }), period: periodOf(now), source, ...extra });
  day.events = day.events.slice(-50); log[key] = day;
  const keys = Object.keys(log).sort(); while (keys.length > 30) delete log[keys.shift()];
  await safeStorageSet('local', { [LOG_KEY]: log });
}
export async function todayStatus(now = new Date()) {
  const o = await safeStorageGet('local', LOG_KEY), ev = o?.[LOG_KEY]?.[dateKey(now)]?.events || [];
  const period = (name) => { const a = ev.filter(e => e.period === name); return { checked: a.length > 0, lastTime: a.at(-1)?.localTime || null }; };
  return { weekday: isWeekday(now), morning: period('morning'), afternoon: period('afternoon'), events: ev.slice(-10).reverse() };
}
export async function setDocuments(docs) { await safeStorageSet('session', { [CACHE_KEY]: { at: Date.now(), items: docs } }); }
export async function getDocuments() { const o = await safeStorageGet('session', CACHE_KEY); return o?.[CACHE_KEY] || { at: null, items: [] }; }
export async function setConverterDraft(draft) { await safeStorageSet('session', { [CONVERTER_DRAFT_KEY]: { at: Date.now(), ...draft } }); }
export async function consumeConverterDraft() {
  const o = await safeStorageGet('session', CONVERTER_DRAFT_KEY);
  if (o?.[CONVERTER_DRAFT_KEY]) await safeStorageRemove('session', CONVERTER_DRAFT_KEY, { ignoreInvalidated: true });
  return o?.[CONVERTER_DRAFT_KEY] || null;
}
export async function setPendingOpinionDraft(draft) {
  await safeStorageSet('session', { [PENDING_DRAFT_KEY]: { at: Date.now(), ...draft } });
}
export async function getPendingOpinionDraft() {
  const o = await safeStorageGet('session', PENDING_DRAFT_KEY);
  const draft = o?.[PENDING_DRAFT_KEY];
  if (!draft) return null;
  if (!draft.at || Date.now() - draft.at > PENDING_DRAFT_TTL_MS) {
    await safeStorageRemove('session', PENDING_DRAFT_KEY, { ignoreInvalidated: true });
    return null;
  }
  return draft;
}
export async function clearPendingOpinionDraft() {
  await safeStorageRemove('session', PENDING_DRAFT_KEY);
}
export async function setSchoolWebDraft(draft) {
  await safeStorageSet('session', { [SCHOOLWEB_DRAFT_KEY]: { at: Date.now(), ...draft } });
}
export async function getSchoolWebDraft() {
  const o = await safeStorageGet('session', SCHOOLWEB_DRAFT_KEY);
  const draft = o?.[SCHOOLWEB_DRAFT_KEY];
  if (!draft) return null;
  if (!draft.at || Date.now() - draft.at > PENDING_DRAFT_TTL_MS) {
    await safeStorageRemove('session', SCHOOLWEB_DRAFT_KEY, { ignoreInvalidated: true });
    return null;
  }
  return draft;
}
export async function clearSchoolWebDraft() {
  await safeStorageRemove('session', SCHOOLWEB_DRAFT_KEY);
}
export async function clearDocuments() {
  await safeStorageRemove('session', [CACHE_KEY, 'speed30Marks', CONVERTER_DRAFT_KEY, PENDING_DRAFT_KEY, SCHOOLWEB_DRAFT_KEY]);
}
export async function getLocalAiToken() {
  const o = await safeStorageGet('session', LOCAL_AI_TOKEN_KEY);
  return String(o?.[LOCAL_AI_TOKEN_KEY] || '');
}
export async function setLocalAiToken(token) {
  const cleaned = String(token || '').trim().slice(0, 300);
  if (!cleaned) await safeStorageRemove('session', LOCAL_AI_TOKEN_KEY);
  else await safeStorageSet('session', { [LOCAL_AI_TOKEN_KEY]: cleaned });
}
export async function getSettings() {
  const o = await safeStorageGet('local', SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(o?.[SETTINGS_KEY] || {}) };
}
export async function getUpdateState() {
  const o = await safeStorageGet('local', UPDATE_STATE_KEY);
  return o?.[UPDATE_STATE_KEY] || { checkedAt: 0, latestVersion: '', hasUpdate: false, downloadUrl: '', releaseUrl: '', notifiedVersion: '', dismissedVersion: '' };
}
export async function setUpdateState(patch) {
  if (isExtensionContextInvalidated()) throw createInvalidatedError();
  const current = await getUpdateState();
  const next = { ...current, ...patch };
  await safeStorageSet('local', { [UPDATE_STATE_KEY]: next });
  return next;
}
export async function getDetectedThemeHex() {
  const o = await safeStorageGet('local', DETECTED_THEME_KEY);
  return String(o?.[DETECTED_THEME_KEY] || '');
}
export async function setDetectedThemeHex(hex) {
  const cleaned = /^#[0-9a-f]{6}$/i.test(String(hex || '').trim()) ? String(hex).trim().toLowerCase() : '';
  if (!cleaned) return safeStorageRemove('local', DETECTED_THEME_KEY, { ignoreInvalidated: true });
  return safeStorageSet('local', { [DETECTED_THEME_KEY]: cleaned }, { ignoreInvalidated: true });
}
export async function setSettings(value) {
  if (isExtensionContextInvalidated()) throw createInvalidatedError();
  const current = await getSettings();
  const next = { ...current, ...value };
  next.themePreset = String(next.themePreset || 'auto').trim() || 'auto';
  next.schoolWebEnabled = !!next.schoolWebEnabled;
  next.autoArchiveEnabled = !!next.autoArchiveEnabled;
  next.autoUpdateNotice = next.autoUpdateNotice !== false;
  next.aiEnabled = !!next.aiEnabled;
  next.aiProtocol = next.aiProtocol === 'openai-local' ? 'openai-local' : 'ollama';
  next.aiEndpoint = String(next.aiEndpoint || DEFAULT_SETTINGS.aiEndpoint).trim().slice(0, 200);
  next.aiModel = String(next.aiModel || DEFAULT_SETTINGS.aiModel).trim().slice(0, 120);
  await safeStorageSet('local', { [SETTINGS_KEY]: next });
}
export async function getTemplates() { const o = await safeStorageGet('local', TEMPLATE_KEY); return o?.[TEMPLATE_KEY]; }
export async function setTemplates(value) { await safeStorageSet('local', { [TEMPLATE_KEY]: value }); }
