import {ensureAlarms, notifyIfMissed} from './scheduler.js';
import {backgroundTodoProbe} from './probe.js';
import {
  recordCheck, todayStatus, setDocuments, getDocuments, getSettings, getLocalAiToken, setLocalAiToken,
  setConverterDraft, setPendingOpinionDraft, getPendingOpinionDraft, clearPendingOpinionDraft, clearDocuments
} from '../shared/storage.js';
import {createProvider, LocalProvider} from '../modules/ai/provider.js';
import {BASE} from '../shared/constants.js';

chrome.runtime.onInstalled.addListener(ensureAlarms);
chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarms();
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  if (m >= 720) await notifyIfMissed('morning', now);
  if (m >= 960) await notifyIfMissed('afternoon', now);
});
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'speed30-morning-reminder') notifyIfMissed('morning');
  if (a.name === 'speed30-afternoon-reminder') notifyIfMissed('afternoon');
});
chrome.notifications.onClicked.addListener(() => chrome.tabs.create({ url: `${BASE}/SPEED30/` }));

function sanitizeDraft(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pick = (v, max = 300) => String(v || '').trim().slice(0, max);
  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments.map(x => pick(x, 120)).filter(Boolean).slice(0, 30)
    : [];
  const draft = {
    subject: pick(raw.subject, 300),
    agency: pick(raw.agency, 120),
    number: pick(raw.number, 80),
    issuedDate: pick(raw.issuedDate, 40),
    deadline: pick(raw.deadline, 40),
    attachments
  };
  return Object.values(draft).some(v => (Array.isArray(v) ? v.length : v)) ? draft : null;
}

function sanitizePendingOpinion(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const content = String(raw.content || '').trim().slice(0, 4000);
  if (!content) return null;
  return {
    id: String(raw.id || '').trim().slice(0, 100),
    number: String(raw.number || '').trim().slice(0, 80),
    subject: String(raw.subject || '').trim().slice(0, 300),
    content
  };
}

function isAllowedAiSender(sender) {
  const url = String(sender.tab?.url || sender.url || '');
  return url.startsWith(`${BASE}/SPEED30/`) || url.startsWith(chrome.runtime.getURL(''));
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  (async () => {
    switch (msg?.type) {
      case 'SPEED30_AUTH_VISIT':
        if (sender.tab?.url?.startsWith(`${BASE}/SPEED30/`)) await recordCheck('page_visit');
        return { ok: true };
      case 'SPEED30_DOCUMENTS':
        if (!sender.tab?.url?.startsWith(`${BASE}/SPEED30/`)) throw Error('來源不符');
        await setDocuments(Array.isArray(msg.items) ? msg.items.slice(0, 500) : []);
        return { ok: true };
      case 'SPEED30_LOGOUT':
        await clearDocuments();
        return { ok: true };
      case 'GET_DOCUMENTS':
        return { ok: true, result: await getDocuments() };
      case 'SET_PENDING_OPINION_DRAFT': {
        if (!sender.tab?.url?.startsWith(`${BASE}/SPEED30/`)) throw Error('來源不符');
        const pending = sanitizePendingOpinion(msg.draft);
        if (!pending) return { ok: false, error: '草稿內容不可空白' };
        await setPendingOpinionDraft(pending);
        return { ok: true };
      }
      case 'GET_PENDING_OPINION_DRAFT': {
        if (!sender.tab?.url?.startsWith(`${BASE}/SPEED30/`)) return { ok: false, result: null };
        return { ok: true, result: await getPendingOpinionDraft() };
      }
      case 'CLEAR_PENDING_OPINION_DRAFT':
        await clearPendingOpinionDraft();
        return { ok: true };
      case 'GET_LOCAL_AI_TOKEN': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        return { ok: true, token: await getLocalAiToken() };
      }
      case 'SET_LOCAL_AI_TOKEN': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        await setLocalAiToken(msg.token);
        return { ok: true };
      }
      case 'AI_TEST_LOCAL': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        const provider = new LocalProvider(msg.endpoint, {
          protocol: msg.protocol,
          model: msg.model,
          token: msg.token || await getLocalAiToken()
        });
        return { ok: true, result: await provider.testConnection() };
      }
      case 'AI_SUGGEST': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        if (msg.restricted) return { ok: false, error: '密件或限閱公文不送交任何 AI 模型。' };
        const settings = await getSettings();
        if (!settings.aiEnabled) return { ok: false, error: '本機 AI 功能尚未啟用；請先至「個人設定」手動開啟並授權本機端點。' };
        const provider = createProvider(settings, await getLocalAiToken());
        const result = await provider.suggest({
          task: msg.task || 'opinion',
          role: settings.role,
          subject: msg.subject,
          agency: msg.agency,
          deadline: msg.deadline,
          body: msg.body
        });
        return { ok: true, result };
      }
      case 'REFRESH_DOCUMENTS': {
        const tabs = (await chrome.tabs.query({ url: `${BASE}/SPEED30/*` })).sort((a, b) => Number(b.active) - Number(a.active));
        for (const tab of tabs) {
          try {
            const result = await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_READ_VISIBLE_GRID' });
            if (result?.ok) {
              await setDocuments(result.items);
              return { ok: true, count: result.items.length };
            }
          } catch {}
        }
        return { ok: false, error: '找不到目前可讀取的公文清單畫面。' };
      }
      case 'GET_PAGE_DIAGNOSTICS': {
        const tabs = (await chrome.tabs.query({ url: `${BASE}/SPEED30/*` })).sort((a, b) => Number(b.active) - Number(a.active));
        for (const tab of tabs) {
          try {
            const topResult = await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_DIAGNOSTICS' }, { frameId: 0 });
            if (topResult?.ok) return topResult;
          } catch {}
          try {
            const result = await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_DIAGNOSTICS' });
            if (result?.ok) return result;
          } catch {}
        }
        return { ok: false, error: '找不到可診斷的公文畫面。' };
      }
      case 'GET_TODAY_STATUS':
        return { ok: true, result: await todayStatus() };
      case 'BACKGROUND_TODO_PROBE':
        return { ok: true, result: await backgroundTodoProbe() };
      case 'TEST_REMINDER':
        await chrome.notifications.create(`speed30-test-${Date.now()}`, {
          type: 'basic',
          iconUrl: 'assets/icon128.png',
          title: 'SPEED30 公文小助手測試',
          message: '提醒功能正常。',
          priority: 1
        });
        return { ok: true };
      case 'SET_CONVERTER_DRAFT': {
        if (sender.tab?.url?.startsWith(`${BASE}/SPEED30/`)) {
          const draft = sanitizeDraft(msg.draft);
          if (draft) await setConverterDraft(draft);
        }
        return { ok: true };
      }
      case 'OPEN_WORKSPACE_MODAL': {
        const allowedTabs = new Set(['general', 'templates', 'converter', 'archive']);
        const tabName = allowedTabs.has(msg.tab) ? msg.tab : 'general';
        const tabs = (await chrome.tabs.query({ url: `${BASE}/SPEED30/*` })).sort((a, b) => Number(b.active) - Number(a.active));
        for (const tab of tabs) {
          try {
            const r = await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_OPEN_MODAL', tab: tabName }, { frameId: 0 });
            if (r?.ok) {
              await chrome.tabs.update(tab.id, { active: true });
              return { ok: true, inPage: true };
            }
          } catch {}
        }
        return { ok: false, inPage: false };
      }
      case 'OPEN_CONVERTER': {
        if (sender.tab?.url?.startsWith(`${BASE}/SPEED30/`)) {
          const draft = sanitizeDraft(msg.draft);
          if (draft) await setConverterDraft(draft);
        }
        await chrome.tabs.create({ url: chrome.runtime.getURL('converter/index.html') });
        return { ok: true };
      }
      case 'OPEN_EXTENSION_PAGE': {
        const allowed = new Set(['options/index.html', 'converter/index.html', 'archive/index.html']);
        if (!allowed.has(msg.page)) throw Error('不允許開啟該頁面');
        await chrome.tabs.create({ url: chrome.runtime.getURL(msg.page) });
        return { ok: true };
      }
      case 'OPEN_ARCHIVE_ITEM': {
        const id = String(msg.id || '');
        if (!id || id.length > 100) throw Error('公文識別碼不正確');
        const tabs = await chrome.tabs.query({ url: `${BASE}/SPEED30/*` });
        for (const tab of tabs) {
          try {
            const r = await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_OPEN_VISIBLE_ITEM', id });
            if (r?.ok) {
              await chrome.tabs.update(tab.id, { active: true });
              return r;
            }
          } catch {}
        }
        return { ok: false, error: '目前頁面找不到這筆公文；請在原站換頁後重試。' };
      }
      default:
        return { ok: false, error: '未知操作' };
    }
  })().then(respond).catch(e => respond({ ok: false, error: String(e.message || e) }));
  return true;
});
