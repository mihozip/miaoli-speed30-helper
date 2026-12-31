import {ROLES, loadTemplates, saveTemplates, importTemplates, exportTemplates} from '../modules/templates/templates.js';
import {assertLocalEndpoint} from '../modules/ai/provider.js';
import {SCHOOLWEB_PERMISSION_PATTERN} from '../modules/announcement/schoolweb.js';
import {UPDATER_DOWNLOAD_URL} from '../modules/update/checker.js';
import {THEME_PRESETS, resolveThemePalette, applyPaletteVars, applyStoredTheme} from '../modules/theme/detect.js';
import {getSettings, setSettings, getLocalAiToken, setLocalAiToken, getDetectedThemeHex} from '../shared/storage.js';

const el = id => document.getElementById(id);
let items = [], active = '';

function render() {
  const list = el('templateList');
  list.replaceChildren(...items.map(t => new Option(`${t.favorite ? '★ ' : ''}${t.name}（使用 ${t.useCount || 0} 次）`, t.id)));
  if (active) list.value = active;
}

function show() {
  const t = items.find(x => x.id === active); if (!t) return;
  for (const id of ['name', 'department', 'content', 'classification', 'caseNumber', 'approvalLevel', 'order']) el(id).value = t[id] ?? '';
  el('keywords').value = (t.keywords || []).join(',');
  el('countersign').value = (t.countersign || []).join(',');
  el('favorite').checked = !!t.favorite;
}

async function requestLocalPermission(endpoint) {
  if (!chrome.permissions?.request) return true;
  const parsed = assertLocalEndpoint(endpoint);
  const pattern = parsed.hostname === 'localhost' ? 'http://localhost/*' : 'http://127.0.0.1/*';
  try {
    return await chrome.permissions.request({ origins: [pattern] });
  } catch {
    return true;
  }
}

async function requestSchoolWebPermission() {
  if (!chrome.permissions?.request) return true;
  try {
    return await chrome.permissions.request({ origins: [SCHOOLWEB_PERMISSION_PATTERN] });
  } catch {
    return false;
  }
}

async function init() {
  const [s, token, detectedHex] = await Promise.all([getSettings(), getLocalAiToken(), getDetectedThemeHex()]);
  el('role').replaceChildren(...ROLES.map(r => new Option(r, r)));
  el('role').value = s.role;
  if (el('themePreset')) {
    el('themePreset').replaceChildren(...Object.entries(THEME_PRESETS).map(([k, v]) => new Option(v.label, k)));
    el('themePreset').value = THEME_PRESETS[s.themePreset] ? s.themePreset : 'auto';
    el('themePreset').onchange = () => {
      const pal = resolveThemePalette({ preset: el('themePreset').value, detectedHex });
      applyPaletteVars(document.documentElement, pal);
    };
  }
  await applyStoredTheme({ getSettings, getDetectedThemeHex });
  if (el('schoolWebEnabled')) el('schoolWebEnabled').checked = !!s.schoolWebEnabled;
  if (el('autoArchiveEnabled')) el('autoArchiveEnabled').checked = !!s.autoArchiveEnabled;
  if (el('autoArchiveDetails')) el('autoArchiveDetails').open = !!s.autoArchiveEnabled;
  if (el('autoUpdateNotice')) el('autoUpdateNotice').checked = s.autoUpdateNotice !== false;
  el('aiEnabled').checked = !!s.aiEnabled;
  if (el('aiDetails')) el('aiDetails').open = !!s.aiEnabled;
  el('aiProtocol').value = s.aiProtocol || 'ollama';
  el('aiEndpoint').value = s.aiEndpoint || 'http://127.0.0.1:11434';
  el('aiModel').value = s.aiModel || 'gemma3:4b';
  el('aiToken').value = token || '';
  const ver = chrome.runtime.getManifest?.().version;
  if (ver && el('versionHeading')) {
    el('versionHeading').textContent = `版本與更新（目前 v${ver}｜苗栗縣永貞國小彭智標開發）`;
  }
  items = await loadTemplates();
  active = items[0]?.id || '';
  render();
  show();
}

let optDownloadUrl = '';
let optReleaseUrl = '';
let optUpdaterUrl = UPDATER_DOWNLOAD_URL;
el('downloadUpdater')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_RELEASE_URL', url: optUpdaterUrl || UPDATER_DOWNLOAD_URL }).catch(() => {});
  if (el('updateStatus')) {
    el('updateStatus').textContent = '已開始下載 Miaoli-SPEED30-Updater.cmd；下載後點兩下執行即可自動更新並在桌面建立苗栗石虎「更新苗栗公文小助手」捷徑！';
  }
});
el('checkUpdate')?.addEventListener('click', async () => {
  const btn = el('checkUpdate');
  const dlBtn = el('downloadUpdate');
  const relBtn = el('openRelease');
  const statusEl = el('updateStatus');
  btn.disabled = true;
  dlBtn.hidden = true;
  relBtn.hidden = true;
  statusEl.textContent = '檢查最新版本中…';
  try {
    const res = await chrome.runtime.sendMessage({ type: 'CHECK_UPDATE' });
    const info = res?.result;
    if (!res?.ok || !info) throw Error(res?.error || '無法取得版本資訊');
    optDownloadUrl = info.downloadUrl || '';
    optReleaseUrl = info.releaseUrl || '';
    if (info.updaterUrl) optUpdaterUrl = info.updaterUrl;
    if (!info.ok) {
      statusEl.textContent = info.error || '檢查更新失敗。';
      relBtn.textContent = '手動前往更新頁';
      relBtn.hidden = false;
      return;
    }
    if (info.hasUpdate) {
      statusEl.textContent = `發現新版本 v${info.latestVersion}（目前 v${info.currentVersion}）！點「下載桌面更新小助手」執行一次即自動更新並建桌面石虎捷徑，再到擴充功能頁點「重新載入 ↻」即完成。`;
      if (optDownloadUrl) {
        dlBtn.textContent = `下載 v${info.latestVersion} ZIP`;
        dlBtn.hidden = false;
      }
      relBtn.textContent = '查看更新說明';
      relBtn.hidden = false;
    } else {
      statusEl.textContent = `目前已是最新版本（v${info.currentVersion}）；若尚未建立桌面石虎更新捷徑，可點「下載桌面更新小助手」。`;
      relBtn.textContent = '查看版本紀錄';
      relBtn.hidden = false;
    }
  } catch (e) {
    statusEl.textContent = `檢查失敗：${e.message || e}`;
    relBtn.textContent = '手動前往更新頁';
    relBtn.hidden = false;
  } finally {
    btn.disabled = false;
  }
});
el('downloadUpdate')?.addEventListener('click', () => {
  if (optDownloadUrl) chrome.runtime.sendMessage({ type: 'OPEN_RELEASE_URL', url: optDownloadUrl }).catch(() => {});
});
el('openRelease')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_RELEASE_URL', url: optReleaseUrl }).catch(() => {});
});

el('saveSettings').onclick = async () => {
  let schoolWebEnabled = !!el('schoolWebEnabled')?.checked;
  const autoArchiveEnabled = !!el('autoArchiveEnabled')?.checked;
  const themePreset = el('themePreset')?.value || 'auto';
  const autoUpdateNotice = el('autoUpdateNotice') ? el('autoUpdateNotice').checked : true;
  const aiEnabled = el('aiEnabled').checked;
  const aiProtocol = el('aiProtocol').value;
  const aiEndpoint = el('aiEndpoint').value.trim() || 'http://127.0.0.1:11434';
  const aiModel = el('aiModel').value.trim() || 'gemma3:4b';
  try {
    assertLocalEndpoint(aiEndpoint);
    if (schoolWebEnabled) {
      const swGranted = await requestSchoolWebPermission();
      if (!swGranted) {
        schoolWebEnabled = false;
        if (el('schoolWebEnabled')) el('schoolWebEnabled').checked = false;
      }
    }
    if (aiEnabled) {
      const granted = await requestLocalPermission(aiEndpoint);
      if (!granted) {
        el('aiStatus').textContent = '未授權本機端點連線權限，本機 AI 維持關閉。';
        el('aiEnabled').checked = false;
        await setSettings({ role: el('role').value, themePreset, schoolWebEnabled, autoArchiveEnabled, autoUpdateNotice, aiEnabled: false, aiProtocol, aiEndpoint, aiModel });
        await chrome.runtime.sendMessage({ type: 'SYNC_SCHOOLWEB_BRIDGE', enabled: schoolWebEnabled }).catch(() => {});
        return;
      }
    }
    await setSettings({ role: el('role').value, themePreset, schoolWebEnabled, autoArchiveEnabled, autoUpdateNotice, aiEnabled, aiProtocol, aiEndpoint, aiModel });
    await chrome.runtime.sendMessage({ type: 'SYNC_SCHOOLWEB_BRIDGE', enabled: schoolWebEnabled }).catch(() => {});
    await setLocalAiToken(el('aiToken').value);
    el('aiStatus').textContent = aiEnabled ? `設定已儲存（已啟用本機 AI：${aiEndpoint}）。` : '設定已儲存（AI 維持關閉）。';
    el('message').textContent = '設定已儲存。';
  } catch (e) {
    el('aiStatus').textContent = `儲存失敗：${e.message || e}`;
    el('message').textContent = String(e.message || e);
  }
};

el('testAi').onclick = async () => {
  const btn = el('testAi');
  const box = el('aiTestStatus') || el('aiStatus');
  const endpoint = el('aiEndpoint').value.trim();
  const protocol = el('aiProtocol').value;
  const model = el('aiModel').value.trim();
  const token = el('aiToken').value.trim();
  btn.disabled = true;
  btn.textContent = '測試連線中…';
  try {
    assertLocalEndpoint(endpoint);
    await requestLocalPermission(endpoint);
    box.textContent = '測試本機模型連線中…';
    el('aiStatus').textContent = '測試本機模型連線中…';
    const res = await chrome.runtime.sendMessage({ type: 'AI_TEST_LOCAL', endpoint, protocol, model, token });
    if (!res?.ok) throw Error(res?.error || '本機連線失敗');
    const list = res.result?.models?.length ? `可用模型：${res.result.models.slice(0, 6).join('、')}` : '端點回應正常';
    const msg = `✅ 本機連線成功（${res.result.protocol}）｜${list}`;
    box.textContent = msg;
    el('aiStatus').textContent = msg;
  } catch (e) {
    const msg = `連線失敗：${e.message || e}`;
    box.textContent = msg;
    el('aiStatus').textContent = msg;
  } finally {
    btn.disabled = false;
    btn.textContent = '測試本機模型連線';
  }
};

el('templateList').onchange = () => { active = el('templateList').value; show(); };
el('new').onclick = () => {
  active = crypto.randomUUID();
  for (const id of ['name', 'department', 'keywords', 'content', 'classification', 'caseNumber', 'approvalLevel', 'countersign', 'order']) el(id).value = '';
  el('favorite').checked = false;
  el('name').focus();
};
el('saveTemplate').onclick = async () => {
  const t = {
    id: active, name: el('name').value, department: el('department').value,
    keywords: el('keywords').value.split(',').map(x => x.trim()).filter(Boolean),
    content: el('content').value, classification: el('classification').value,
    caseNumber: el('caseNumber').value, approvalLevel: el('approvalLevel').value,
    countersign: el('countersign').value.split(',').map(x => x.trim()).filter(Boolean),
    favorite: el('favorite').checked, order: +el('order').value || 0,
    useCount: items.find(x => x.id === active)?.useCount || 0, roles: ROLES
  };
  try {
    items = [...items.filter(x => x.id !== active), t];
    items = await saveTemplates(items);
    render();
    el('message').textContent = '範本已儲存。';
  } catch (e) { el('message').textContent = String(e); }
};
el('delete').onclick = async () => {
  if (!confirm('確定刪除此範本？')) return;
  items = await saveTemplates(items.filter(x => x.id !== active));
  active = items[0]?.id || '';
  render();
  show();
};
el('export').onclick = () => {
  const blob = new Blob([exportTemplates(items)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'speed30-templates.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
el('import').onchange = async () => {
  const file = el('import').files?.[0]; if (!file) return;
  try {
    const incoming = importTemplates(await file.text());
    if (!confirm(`確認匯入 ${incoming.length} 筆範本並取代目前範本？`)) return;
    items = await saveTemplates(incoming);
    active = items[0]?.id || '';
    render();
    show();
    el('message').textContent = '匯入完成。';
  } catch (e) { el('message').textContent = String(e); }
};
init();
