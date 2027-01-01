import {ensureAlarms, notifyIfMissed} from './scheduler.js';
import {backgroundTodoProbe} from './probe.js';
import {
  recordCheck, todayStatus, setDocuments, getDocuments, getSettings, setSettings, getLocalAiToken, setLocalAiToken,
  setConverterDraft, setPendingOpinionDraft, getPendingOpinionDraft, clearPendingOpinionDraft,
  setSchoolWebDraft, getSchoolWebDraft, clearSchoolWebDraft, clearDocuments, getUpdateState, setUpdateState
} from '../shared/storage.js';
import {createProvider, LocalProvider} from '../modules/ai/provider.js';
import {BASE, SCHOOLWEB_BASE} from '../shared/constants.js';
import {SCHOOLWEB_PERMISSION_PATTERN, SCHOOLWEB_NEWS_URL, safeHttpUrl} from '../modules/announcement/schoolweb.js';
import {checkLatestRelease, compareVersions, isAllowedReleaseUrl, RELEASES_PAGE_URL, UPDATER_DOWNLOAD_URL} from '../modules/update/checker.js';
import {normalizeAutoArchiveItem} from '../adapters/miaoli-speed30/archive.js';

const SCHOOLWEB_SCRIPT_ID = 'miaoli-schoolweb-news';
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

async function applyUpdateBadge(state, currentVersion) {
  if (!chrome.action?.setBadgeText) return;
  const hasActiveUpdate = Boolean(
    state?.hasUpdate
    && state.latestVersion
    && compareVersions(state.latestVersion, currentVersion) > 0
    && state.dismissedVersion !== state.latestVersion
  );
  try {
    await chrome.action.setBadgeText({ text: hasActiveUpdate ? 'NEW' : '' });
    if (hasActiveUpdate) await chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
  } catch {}
}

async function runUpdateCheck({ force = false, notify = false } = {}) {
  const currentVersion = chrome.runtime.getManifest?.().version || '0.0.0';
  const [settings, prev] = await Promise.all([getSettings(), getUpdateState()]);
  if (!force && settings.autoUpdateNotice === false) {
    await applyUpdateBadge({ ...prev, hasUpdate: false }, currentVersion);
    return { ok: true, skipped: true, currentVersion, ...prev, hasUpdate: false };
  }
  if (!force && prev.checkedAt && Date.now() - prev.checkedAt < UPDATE_CHECK_INTERVAL_MS) {
    const stillHasUpdate = Boolean(prev.latestVersion && compareVersions(prev.latestVersion, currentVersion) > 0);
    const cached = { ...prev, currentVersion, hasUpdate: stillHasUpdate, ok: true };
    await applyUpdateBadge(cached, currentVersion);
    return cached;
  }
  const result = await checkLatestRelease({ currentVersion });
  if (!result.ok) {
    if (!force) await setUpdateState({ checkedAt: Date.now() });
    return result;
  }
  const next = await setUpdateState({
    checkedAt: Date.now(),
    latestVersion: result.latestVersion,
    hasUpdate: result.hasUpdate,
    downloadUrl: result.downloadUrl || '',
    updaterUrl: result.updaterUrl || UPDATER_DOWNLOAD_URL,
    releaseUrl: result.releaseUrl || RELEASES_PAGE_URL,
    downloadName: result.downloadName || '',
    title: result.title || ''
  });
  await applyUpdateBadge(next, currentVersion);
  if (
    notify
    && settings.autoUpdateNotice !== false
    && result.hasUpdate
    && result.latestVersion !== prev.notifiedVersion
    && result.latestVersion !== prev.dismissedVersion
  ) {
    await setUpdateState({ notifiedVersion: result.latestVersion });
    chrome.notifications?.create(`speed30-update-${result.latestVersion}`, {
      type: 'basic',
      iconUrl: 'assets/icon128.png',
      title: `公文小助手有新版本 v${result.latestVersion}`,
      message: `目前為 v${currentVersion}。點擊此通知前往下載新版安裝包（設定與自訂範本都會保留）。`,
      priority: 1
    }).catch(() => {});
  }
  return { ...result, dismissedVersion: next.dismissedVersion || '' };
}

async function hasSchoolWebPermission() {
  if (!chrome.permissions?.contains) return false;
  try {
    return await chrome.permissions.contains({ origins: [SCHOOLWEB_PERMISSION_PATTERN] });
  } catch {
    return false;
  }
}

async function syncSchoolWebScriptRegistration() {
  const settings = await getSettings();
  const hasPermission = await hasSchoolWebPermission();
  const shouldRegister = Boolean(settings.schoolWebEnabled && hasPermission);
  if (!chrome.scripting?.registerContentScripts) {
    return { enabled: Boolean(settings.schoolWebEnabled), hasPermission, registered: false };
  }
  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SCHOOLWEB_SCRIPT_ID] });
    if (shouldRegister) {
      const def = {
        id: SCHOOLWEB_SCRIPT_ID,
        matches: [`${SCHOOLWEB_BASE}/Manage/NewsData/*`],
        js: ['adapters/miaoli-schoolweb/bootstrap.js'],
        runAt: 'document_idle'
      };
      if (existing.length) await chrome.scripting.updateContentScripts([def]);
      else await chrome.scripting.registerContentScripts([def]);
      return { enabled: true, hasPermission: true, registered: true };
    }
    if (existing.length) {
      await chrome.scripting.unregisterContentScripts({ ids: [SCHOOLWEB_SCRIPT_ID] });
    }
    return { enabled: Boolean(settings.schoolWebEnabled), hasPermission, registered: false };
  } catch {
    return { enabled: Boolean(settings.schoolWebEnabled), hasPermission, registered: false };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureAlarms();
  await syncSchoolWebScriptRegistration();
  const currentVersion = chrome.runtime.getManifest?.().version || '0.0.0';
  await applyUpdateBadge(await getUpdateState(), currentVersion);
});
chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarms();
  await syncSchoolWebScriptRegistration();
  runUpdateCheck({ force: false, notify: true }).catch(() => {});
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  if (m >= 720) await notifyIfMissed('morning', now);
  if (m >= 960) await notifyIfMissed('afternoon', now);
});
chrome.permissions?.onAdded?.addListener(() => { syncSchoolWebScriptRegistration().catch(() => {}); });
chrome.permissions?.onRemoved?.addListener(() => { syncSchoolWebScriptRegistration().catch(() => {}); });
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'speed30-morning-reminder') notifyIfMissed('morning');
  if (a.name === 'speed30-afternoon-reminder') notifyIfMissed('afternoon');
  if (a.name === 'speed30-update-check') runUpdateCheck({ force: false, notify: true }).catch(() => {});
});
chrome.notifications.onClicked.addListener(async id => {
  if (String(id || '').startsWith('speed30-update-')) {
    const state = await getUpdateState();
    const target = isAllowedReleaseUrl(state.releaseUrl) ? state.releaseUrl : RELEASES_PAGE_URL;
    await chrome.tabs.create({ url: target });
    return;
  }
  await chrome.tabs.create({ url: `${BASE}/SPEED30/` });
});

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

function isArchivePageSender(sender) {
  return String(sender.url || '').startsWith(chrome.runtime.getURL('archive/'));
}

function isSchoolWebSender(sender) {
  const url = String(sender.tab?.url || sender.url || '');
  return url.startsWith(`${SCHOOLWEB_BASE}/`) || url.startsWith(chrome.runtime.getURL(''));
}

function sanitizeSchoolWebDraft(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.restricted) return null;
  const pick = (v, max = 300) => String(v || '').trim().slice(0, max);
  const title = pick(raw.title, 200);
  const content = String(raw.content || '').trim().slice(0, 8000);
  if (!title && !content) return null;
  const range = raw.range === '外' ? '外' : '內';
  const offDate = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.offDate || '').trim()) ? String(raw.offDate).trim() : '';
  const topDate = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.topDate || '').trim()) ? String(raw.topDate).trim() : '';
  const links = Array.isArray(raw.links)
    ? raw.links
      .map(item => ({ title: pick(item?.title, 60), url: safeHttpUrl(item?.url) }))
      .filter(item => item.url)
      .slice(0, 10)
    : [];
  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments.map(x => pick(x, 120)).filter(Boolean).slice(0, 30)
    : [];
  const complianceErrors = Array.isArray(raw.compliance?.errors)
    ? raw.compliance.errors.map(x => pick(x, 160)).filter(Boolean).slice(0, 10)
    : [];
  return {
    title,
    content,
    range,
    offDate,
    topDate,
    links,
    jobName: pick(raw.jobName, 40),
    attachments,
    compliance: { errors: complianceErrors }
  };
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
      case 'SET_SCHOOLWEB_DRAFT': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        if (msg.draft?.restricted) return { ok: false, error: '密件或限閱公文禁止暫存為校網公告草稿。' };
        const draft = sanitizeSchoolWebDraft(msg.draft);
        if (!draft) return { ok: false, error: '公告標題與內容不可同時為空。' };
        await setSchoolWebDraft(draft);
        return { ok: true };
      }
      case 'GET_SCHOOLWEB_DRAFT': {
        if (!isSchoolWebSender(sender)) return { ok: false, result: null };
        return { ok: true, result: await getSchoolWebDraft() };
      }
      case 'CLEAR_SCHOOLWEB_DRAFT': {
        if (!isAllowedAiSender(sender) && !isSchoolWebSender(sender)) throw Error('來源不符');
        await clearSchoolWebDraft();
        return { ok: true };
      }
      case 'GET_SCHOOLWEB_BRIDGE_STATUS': {
        if (!isAllowedAiSender(sender) && !isSchoolWebSender(sender)) throw Error('來源不符');
        return { ok: true, result: await syncSchoolWebScriptRegistration() };
      }
      case 'SYNC_SCHOOLWEB_BRIDGE': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        if (typeof msg.enabled === 'boolean') {
          await setSettings({ schoolWebEnabled: msg.enabled });
        }
        return { ok: true, result: await syncSchoolWebScriptRegistration() };
      }
      case 'OPEN_SCHOOLWEB_NEWS': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        await chrome.tabs.create({ url: SCHOOLWEB_NEWS_URL });
        return { ok: true };
      }
      case 'CHECK_UPDATE': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        const result = await runUpdateCheck({ force: true, notify: false });
        return { ok: true, result };
      }
      case 'GET_UPDATE_STATUS': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        const currentVersion = chrome.runtime.getManifest?.().version || '0.0.0';
        const [settings, state] = await Promise.all([getSettings(), getUpdateState()]);
        const hasUpdate = Boolean(
          settings.autoUpdateNotice !== false
          && state.latestVersion
          && compareVersions(state.latestVersion, currentVersion) > 0
          && state.dismissedVersion !== state.latestVersion
        );
        await applyUpdateBadge({ ...state, hasUpdate }, currentVersion);
        return { ok: true, result: { ...state, updaterUrl: state.updaterUrl || UPDATER_DOWNLOAD_URL, currentVersion, hasUpdate, autoUpdateNotice: settings.autoUpdateNotice !== false } };
      }
      case 'DISMISS_UPDATE_NOTICE': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        const ver = String(msg.version || '').trim().slice(0, 30);
        if (ver) await setUpdateState({ dismissedVersion: ver });
        const currentVersion = chrome.runtime.getManifest?.().version || '0.0.0';
        await applyUpdateBadge(await getUpdateState(), currentVersion);
        return { ok: true };
      }
      case 'OPEN_RELEASE_URL': {
        if (!isAllowedAiSender(sender)) throw Error('來源不符');
        const target = isAllowedReleaseUrl(msg.url) ? msg.url : RELEASES_PAGE_URL;
        await chrome.tabs.create({ url: target });
        return { ok: true };
      }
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
          task: msg.task || 'auto',
          role: settings.role,
          subject: msg.subject,
          agency: msg.agency,
          deadline: msg.deadline,
          body: msg.body,
          userBrief: String(msg.userBrief || '').trim().slice(0, 600),
          priorOpinions: Array.isArray(msg.priorOpinions) ? msg.priorOpinions.slice(0, 5) : []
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
      case 'ABORT_AUTO_ARCHIVE': {
        if (!isArchivePageSender(sender)) throw Error('來源不符');
        const tabs = await chrome.tabs.query({ url: `${BASE}/SPEED30/*` });
        for (const tab of tabs) {
          try { await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_ABORT_AUTO_ARCHIVE' }, { frameId: 0 }); } catch {}
        }
        return { ok: true };
      }
      case 'EXECUTE_AUTO_ARCHIVE_ITEM': {
        if (!isArchivePageSender(sender)) throw Error('來源不符');
        const settings = await getSettings();
        if (!settings.autoArchiveEnabled) {
          return { ok: false, status: 'aborted', reason: '「輔助自動歸檔」尚未在個人設定中啟用（預設關閉）。' };
        }
        if (msg.riskConfirmed !== true) {
          return { ok: false, status: 'aborted', reason: '尚未通過風險警訊確認，拒絕執行自動歸檔。' };
        }
        const item = normalizeAutoArchiveItem(msg.item);
        if (!item) return { ok: false, status: 'skipped', reason: '公文識別資訊不完整。' };
        if (item.restricted) return { ok: false, status: 'skipped', reason: '密件／限閱公文禁止自動歸檔。' };
        if (item.merged) return { ok: false, status: 'skipped', reason: '併案公文禁止自動歸檔。' };
        if (!item.archiveReady) return { ok: false, status: 'skipped', reason: '尚未確認完成決行歸檔註記。' };
        const tabs = (await chrome.tabs.query({ url: `${BASE}/SPEED30/*` })).sort((a, b) => Number(b.active) - Number(a.active));
        for (const tab of tabs) {
          try {
            const r = await chrome.tabs.sendMessage(tab.id, {
              type: 'SPEED30_EXECUTE_AUTO_ARCHIVE',
              item,
              riskConfirmed: true
            }, { frameId: 0 });
            if (r) return r;
          } catch {}
        }
        return { ok: false, status: 'aborted', reason: '找不到目前開啟之公文待辦頁面；已中止作業。' };
      }
      case 'OPEN_ARCHIVE_ITEM': {
        const id = String(msg.id || '');
        if (!id || id.length > 100) throw Error('公文識別碼不正確');
        const tabs = await chrome.tabs.query({ url: `${BASE}/SPEED30/*` });
        for (const tab of tabs) {
          try {
            const r = await chrome.tabs.sendMessage(tab.id, { type: 'SPEED30_OPEN_VISIBLE_ITEM', id, preferArchive: !!msg.preferArchive });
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
