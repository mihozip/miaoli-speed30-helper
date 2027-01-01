import {deadlineStatus, parseDate} from '../shared/utils.js';
import {classifyStatus, isArchivableDoc} from '../adapters/miaoli-speed30/workflow.js';
import {UPDATER_DOWNLOAD_URL} from '../modules/update/checker.js';
import {applyStoredTheme} from '../modules/theme/detect.js';
import {getSettings, getDetectedThemeHex} from '../shared/storage.js';

applyStoredTheme({ getSettings, getDetectedThemeHex }).catch(() => {});

const el = id => document.getElementById(id);
let items = [], filtered = [];
async function message(type) { return chrome.runtime.sendMessage({ type }); }
function stat(name, value) { const div = document.createElement('div'); div.textContent = `${name}：${value ?? '尚未支援'}`; return div; }

function render() {
  const q = el('search').value.trim(), agency = el('agency').value.trim(), category = el('category').value;
  filtered = items.filter(d => (!q || d.subject?.includes(q) || d.number?.includes(q)) && (!agency || d.agency?.includes(agency)) && (!category || d.category === category));
  if (el('sort').value === 'deadline') filtered.sort((a, b) => (parseDate(a.deadline)?.getTime() ?? Infinity) - (parseDate(b.deadline)?.getTime() ?? Infinity));
  const list = el('documents'); list.replaceChildren();
  if (!filtered.length) { list.textContent = '目前沒有可顯示的公文。'; return; }
  for (const d of filtered.slice(0, 100)) {
    const row = document.createElement('div'); row.className = 'doc';
    const mark = document.createElement('button');
    mark.className = 'mark secondary';
    mark.textContent = d.marked ? '★ 關注' : '☆ 關注';
    mark.setAttribute('aria-label', `${d.subject} 關注標記`);
    mark.onclick = async () => {
      d.marked = !d.marked;
      mark.textContent = d.marked ? '★ 關注' : '☆ 關注';
      await chrome.storage.session.set({ speed30Marks: Object.fromEntries(items.filter(x => x.marked).map(x => [x.id, true])) });
    };
    const title = document.createElement('strong');
    title.textContent = d.subject || '未提供主旨';
    const sub = document.createElement('small');
    const status = deadlineStatus(d.deadline);
    const archiveTag = d.archiveReady ? '｜可送歸檔' : isArchivableDoc(d) ? '｜待確認註記' : '';
    sub.textContent = `${d.agency || '機關未提供'}｜${d.deadline || '無期限'}｜${status.label}${archiveTag}`;
    sub.className = `status ${status.code}`;
    row.append(title, sub, mark);
    list.append(row);
  }
}

async function refresh() {
  const [s, d, marks] = await Promise.all([message('GET_TODAY_STATUS'), message('GET_DOCUMENTS'), chrome.storage.session.get('speed30Marks')]);
  if (s?.ok) {
    el('morning').textContent = s.result.morning.checked ? `已檢查 ${s.result.morning.lastTime}` : '尚未檢查';
    el('afternoon').textContent = s.result.afternoon.checked ? `已檢查 ${s.result.afternoon.lastTime}` : '尚未檢查';
    el('log').textContent = s.result.events.map(x => `${x.localTime} ${x.source === 'page_visit' ? '進入公文系統' : '背景檢查成功'}`).join('｜') || '尚無紀錄';
  }
  items = d?.result?.items || [];
  for (const item of items) item.marked = !!marks.speed30Marks?.[item.id];
  const hasList = !!d?.result?.at;
  el('todoCount').textContent = hasList ? String(items.length) : '尚未支援';
  el('lastUpdate').textContent = d?.result?.at
    ? `目前可見頁 ${items.length} 筆；最後更新：${new Date(d.result.at).toLocaleString('zh-TW')}`
    : '尚無清單資料；可手動背景讀取待辦數量。';
  const counts = { todo: 0, countersign: 0, approval: 0, archive: 0 };
  for (const item of items) {
    const cls = isArchivableDoc(item) ? 'archive' : classifyStatus(item.status, item.decision);
    if (cls) counts[cls]++;
  }
  const knownStatus = hasList && (items.length === 0 || items.some(x => isArchivableDoc(x) || classifyStatus(x.status, x.decision)));
  const knownDeadline = hasList && (items.length === 0 || items.some(x => x.deadline));
  const stats = el('stats'); stats.replaceChildren();
  for (const [name, value] of [
    ['未處理', knownStatus ? counts.todo : null],
    ['待會辦', knownStatus ? counts.countersign : null],
    ['待決行', knownStatus ? counts.approval : null],
    ['待歸檔', knownStatus ? counts.archive : null],
    ['即將到期', knownDeadline ? items.filter(x => deadlineStatus(x.deadline).code === 'soon').length : null],
    ['已逾期', knownDeadline ? items.filter(x => deadlineStatus(x.deadline).code === 'overdue').length : null]
  ]) stats.append(stat(name, value));

  const select = el('category');
  select.replaceChildren(new Option('全部類別', ''), ...[...new Set(items.map(x => x.category).filter(Boolean))].map(x => new Option(x, x)));
  el('agency').disabled = !items.some(x => x.agency);
  el('agency').placeholder = el('agency').disabled ? '來文機關尚未支援' : '篩選來文機關';
  el('category').disabled = select.options.length === 1;
  el('sort').disabled = !items.some(x => x.deadline);
  render();
}

el('probe').onclick = async () => {
  el('probe').disabled = true;
  try {
    const r = await message('BACKGROUND_TODO_PROBE'), x = r?.result || {};
    el('probeStatus').textContent = x.sessionAlive === false
      ? 'Session 已失效，請重新登入。'
      : x.countParsed
        ? `目前待辦數量：${x.count}`
        : x.success
          ? '背景連線成功，數量尚未支援。'
          : '背景查詢未成功；請於原站確認。';
    await refresh();
    if (x.countParsed) el('todoCount').textContent = String(x.count);
  } catch (e) {
    el('probeStatus').textContent = String(e);
  } finally {
    el('probe').disabled = false;
  }
};

el('refresh').onclick = async () => {
  const result = await message('REFRESH_DOCUMENTS');
  el('probeStatus').textContent = result?.ok ? `已重新讀取目前可見頁 ${result.count} 筆。` : result?.error || '無法更新目前畫面。';
  await refresh();
};

const diagnostic = document.createElement('button');
diagnostic.className = 'secondary';
diagnostic.textContent = '複製欄位診斷';
diagnostic.title = '僅複製表頭名稱、欄位代碼、框架結構及筆數，不包含公文內容。';
el('refresh').after(diagnostic);
diagnostic.onclick = async () => {
  const result = await message('GET_PAGE_DIAGNOSTICS');
  if (!result?.ok) {
    el('probeStatus').textContent = result?.error || '無法取得欄位結構。';
    return;
  }
  const { ok: _ok, ...payload } = result;
  await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
  el('probeStatus').textContent = '去識別化欄位診斷已複製。請先檢查並遮蔽可能的個資，再提供給開發者。';
};

el('test').onclick = () => message('TEST_REMINDER');
el('copy').onclick = () => navigator.clipboard.writeText(filtered.map(d => `${d.subject || ''}\t${d.agency || ''}\t${d.deadline || ''}`).join('\n'));

const ver = chrome.runtime.getManifest?.().version;
if (ver && el('versionLine')) {
  el('versionLine').textContent = `苗栗縣學校版 v${ver}｜苗栗縣永貞國小彭智標開發｜僅顯示目前可讀資料`;
}
let latestDownloadUrl = '';
let latestReleaseUrl = '';
let latestUpdaterUrl = UPDATER_DOWNLOAD_URL;
function renderUpdateInfo(info, { silent = false } = {}) {
  const dlBtn = el('downloadUpdate');
  const relBtn = el('openRelease');
  const statusEl = el('updateStatus');
  if (!info || !statusEl) return;
  latestReleaseUrl = info.releaseUrl || '';
  latestDownloadUrl = info.downloadUrl || '';
  if (info.updaterUrl) latestUpdaterUrl = info.updaterUrl;
  if (info.hasUpdate && info.latestVersion) {
    statusEl.textContent = `發現新版本 v${info.latestVersion}（目前 v${info.currentVersion}）。點「下載桌面更新小助手」執行一次即自動更新並於桌面建立石虎捷徑（之後直接點桌面捷徑即可，設定與範本全保留）。`;
    if (latestDownloadUrl) {
      dlBtn.textContent = `下載 v${info.latestVersion} ZIP`;
      dlBtn.hidden = false;
    }
    relBtn.textContent = '查看更新說明';
    relBtn.hidden = false;
  } else if (!silent) {
    statusEl.textContent = `目前已是最新版本（v${info.currentVersion}）；如需於桌面建立石虎一鍵更新捷徑，可點「下載桌面更新小助手」。`;
    relBtn.textContent = '查看版本紀錄';
    relBtn.hidden = false;
  }
}
message('GET_UPDATE_STATUS').then(res => {
  if (res?.ok && res.result?.hasUpdate) renderUpdateInfo(res.result, { silent: true });
}).catch(() => {});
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
    const res = await message('CHECK_UPDATE');
    const info = res?.result;
    if (!res?.ok || !info) throw Error(res?.error || '無法取得版本資訊');
    if (!info.ok) {
      latestReleaseUrl = info.releaseUrl || '';
      statusEl.textContent = info.error || '檢查更新失敗。';
      relBtn.textContent = '手動前往更新頁';
      relBtn.hidden = false;
      return;
    }
    renderUpdateInfo(info, { silent: false });
  } catch (e) {
    statusEl.textContent = `檢查失敗：${e.message || e}`;
    relBtn.textContent = '手動前往更新頁';
    relBtn.hidden = false;
  } finally {
    btn.disabled = false;
  }
});
el('downloadUpdater')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_RELEASE_URL', url: latestUpdaterUrl || UPDATER_DOWNLOAD_URL }).catch(() => {});
  if (el('updateStatus')) {
    el('updateStatus').textContent = '已開始下載 Miaoli-SPEED30-Updater.cmd；下載完成後點兩下執行，就會自動更新並於桌面建立石虎圖示「更新苗栗公文小助手」捷徑！';
  }
});
el('downloadUpdate')?.addEventListener('click', () => {
  if (latestDownloadUrl) chrome.runtime.sendMessage({ type: 'OPEN_RELEASE_URL', url: latestDownloadUrl }).catch(() => {});
});
el('openRelease')?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_RELEASE_URL', url: latestReleaseUrl }).catch(() => {});
});
for (const link of document.querySelectorAll('nav a')) {
  link.addEventListener('click', async e => {
    const href = link.getAttribute('href') || '';
    const tab = href.includes('converter') ? 'converter' : href.includes('archive') ? 'archive' : 'general';
    e.preventDefault();
    const res = await chrome.runtime.sendMessage({ type: 'OPEN_WORKSPACE_MODAL', tab }).catch(() => null);
    if (res?.ok) { window.close(); return; }
    chrome.tabs.create({ url: new URL(href, location.href).href });
  });
}
for (const id of ['search', 'agency', 'category', 'sort']) el(id).addEventListener(id === 'sort' || id === 'category' ? 'change' : 'input', render);
refresh();
