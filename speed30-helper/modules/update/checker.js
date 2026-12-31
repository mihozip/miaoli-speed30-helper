export const GITHUB_REPO = 'mihozip/miaoli-speed30-helper';
export const RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const UPDATER_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/Miaoli-SPEED30-Updater.cmd`;
export const ALLOWED_RELEASE_PREFIX = `https://github.com/${GITHUB_REPO}/`;

export function normalizeVersion(raw) {
  const m = String(raw || '').trim().replace(/^v/i, '').match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)];
}

export function compareVersions(a, b) {
  const va = normalizeVersion(a);
  const vb = normalizeVersion(b);
  if (!va || !vb) return 0;
  for (let i = 0; i < 3; i++) {
    if (va[i] !== vb[i]) return va[i] > vb[i] ? 1 : -1;
  }
  return 0;
}

export function isAllowedReleaseUrl(url) {
  const s = String(url || '').trim();
  if (!s.startsWith(ALLOWED_RELEASE_PREFIX)) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.hostname === 'github.com' && u.pathname.startsWith(`/${GITHUB_REPO}/`);
  } catch {
    return false;
  }
}

export function parseReleasePayload(payload, currentVersion) {
  if (!payload || typeof payload !== 'object') {
    throw Error('版本資訊格式不正確');
  }
  const latestRaw = String(payload.tag_name || payload.name || '').trim();
  const normLatest = normalizeVersion(latestRaw);
  if (!normLatest) throw Error('無法辨識最新版本號');
  const latestVersion = normLatest.join('.');
  const normCurrent = normalizeVersion(currentVersion);
  const currentClean = normCurrent ? normCurrent.join('.') : String(currentVersion || '');
  const hasUpdate = normCurrent ? compareVersions(latestVersion, currentClean) > 0 : false;

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const zipAsset = assets.find(a => /^speed30-helper-miaoli-v.*\.zip$/i.test(String(a?.name || '')))
    || assets.find(a => /\.zip$/i.test(String(a?.name || '')));
  const updaterAsset = assets.find(a => /^Miaoli-SPEED30-Updater\.cmd$/i.test(String(a?.name || '')))
    || assets.find(a => /\.cmd$/i.test(String(a?.name || '')));
  const rawReleaseUrl = String(payload.html_url || RELEASES_PAGE_URL);
  const releaseUrl = isAllowedReleaseUrl(rawReleaseUrl) ? rawReleaseUrl : RELEASES_PAGE_URL;
  const rawDownloadUrl = String(zipAsset?.browser_download_url || '');
  const downloadUrl = isAllowedReleaseUrl(rawDownloadUrl) ? rawDownloadUrl : '';
  const rawUpdaterUrl = String(updaterAsset?.browser_download_url || UPDATER_DOWNLOAD_URL);
  const updaterUrl = isAllowedReleaseUrl(rawUpdaterUrl) ? rawUpdaterUrl : UPDATER_DOWNLOAD_URL;

  const notes = String(payload.body || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, 6)
    .join('\n')
    .slice(0, 420);

  return {
    ok: true,
    currentVersion: currentClean,
    latestVersion,
    hasUpdate,
    title: String(payload.name || `v${latestVersion}`).slice(0, 120),
    releaseUrl,
    downloadUrl,
    updaterUrl,
    downloadName: String(zipAsset?.name || `speed30-helper-miaoli-v${latestVersion}.zip`).slice(0, 80),
    publishedAt: String(payload.published_at || ''),
    notes
  };
}

export async function checkLatestRelease({
  currentVersion = '0.0.0',
  apiUrl = RELEASES_API_URL,
  fetchImpl = fetch,
  timeoutMs = 8000
} = {}) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(apiUrl, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller?.signal
    });
    if (!res.ok) {
      return {
        ok: false,
        currentVersion,
        releaseUrl: RELEASES_PAGE_URL,
        error: `無法讀取 GitHub 版本資訊（HTTP ${res.status}）；請點下方連結手動查看。`
      };
    }
    const payload = await res.json();
    return parseReleasePayload(payload, currentVersion);
  } catch (e) {
    return {
      ok: false,
      currentVersion,
      releaseUrl: RELEASES_PAGE_URL,
      error: e?.name === 'AbortError'
        ? '檢查更新逾時（可能受學校網路防火牆限制）；請改點下方連結手動查看。'
        : '無法連線至 GitHub 檢查更新；請確認網路狀態或改點下方連結手動查看。'
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
