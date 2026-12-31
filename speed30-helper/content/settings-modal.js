import {ROLES, loadTemplates, saveTemplates, importTemplates, exportTemplates} from '../modules/templates/templates.js';
import {assertLocalEndpoint} from '../modules/ai/provider.js';
import {UPDATER_DOWNLOAD_URL} from '../modules/update/checker.js';
import {THEME_PRESETS, detectHostThemeColor, resolveThemePalette, applyPaletteVars} from '../modules/theme/detect.js';
import {collectDiagnostics} from '../adapters/miaoli-speed30/diagnostics.js';
import {isEditorPage, pageState} from './page-detector.js';
import {getSettings, setSettings, getDetectedThemeHex, setDetectedThemeHex, isContextInvalidatedError, isExtensionContextInvalidated} from '../shared/storage.js';

const MODAL_ID = 'speed30-settings-modal';
const RELOAD_HINT = '擴充功能剛剛更新或重新載入，請先按 F5 重新整理此公文分頁後再操作。';

function isContextInvalidated(err) {
  return err ? isContextInvalidatedError(err) : isExtensionContextInvalidated();
}

function formatError(err, prefix = '') {
  if (isContextInvalidated(err)) return RELOAD_HINT;
  const msg = String(err?.message || err || '發生未知錯誤');
  if (/HTTP 403/i.test(msg)) {
    return `${prefix}${msg}（若使用 Ollama，請先設定環境變數 OLLAMA_ORIGINS=chrome-extension://* 並重新啟動 Ollama）`;
  }
  return `${prefix}${msg}`;
}

async function sendRuntime(msg) {
  if (isContextInvalidated()) {
    return { ok: false, invalidated: true, error: RELOAD_HINT };
  }
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch (e) {
    return { ok: false, invalidated: isContextInvalidated(e), error: formatError(e) };
  }
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export function closeSettingsModal() {
  document.getElementById(MODAL_ID)?.remove();
}

export function isSettingsModalOpen() {
  return !!document.getElementById(MODAL_ID);
}

function ensureEscapeBinding() {
  if (globalThis.__speed30ModalEscBound) return;
  globalThis.__speed30ModalEscBound = true;
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isSettingsModalOpen()) {
      closeSettingsModal();
    }
  });
}

export async function openWorkspaceModal({ tab = 'general', draft = null, onSaved } = {}) {
  closeSettingsModal();
  ensureEscapeBinding();

  if (tab === 'converter' && draft) {
    await sendRuntime({ type: 'SET_CONVERTER_DRAFT', draft });
  }

  const host = document.createElement('div');
  host.id = MODAL_ID;
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483645';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{--s30-primary:#2c4f85;--s30-primary-hover:#223f6b;--s30-soft:#edf4fc;--s30-soft2:#e3eef9;--s30-border:#cddceb;--s30-border-strong:#bfd2e6;--s30-text:#244476;--s30-on-primary:#ffffff;font-family:'Microsoft JhengHei','Noto Sans TC',system-ui,sans-serif;color:#14283b}
    *{box-sizing:border-box}
    .backdrop{position:fixed;inset:0;background:rgba(15,35,60,.48);display:flex;align-items:center;justify-content:center;padding:16px}
    .dialog{width:min(960px,95vw);height:min(86vh,780px);background:#f4f7fb;border:1px solid var(--s30-border);border-radius:12px;box-shadow:0 16px 48px rgba(15,35,60,.34);display:flex;flex-direction:column;overflow:hidden}
    .header{background:var(--s30-primary);color:var(--s30-on-primary);padding:11px 16px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none}
    .header h2{margin:0;font-size:15.5px}
    .close-btn{background:rgba(255,255,255,.18);color:var(--s30-on-primary);border:1px solid rgba(255,255,255,.32);border-radius:6px;padding:4px 10px;font:600 13px/1.2 inherit;cursor:pointer}
    .close-btn:hover{background:rgba(255,255,255,.3)}
    .tabs{display:flex;flex-wrap:wrap;gap:6px;padding:8px 16px;background:var(--s30-soft);border-bottom:1px solid var(--s30-border);flex:none}
    .tab{border:0;border-radius:999px;padding:6px 14px;background:transparent;color:var(--s30-text);font:600 13px/1.2 inherit;cursor:pointer}
    .tab.active{background:var(--s30-primary);color:var(--s30-on-primary)}
    .content{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px;min-height:0}
    .content.frame-mode{padding:0;overflow:hidden}
    .pane{display:flex;flex-direction:column;gap:10px}
    .pane.frame-pane{flex:1;height:100%;gap:0}
    .pane[hidden]{display:none}
    .embed-frame{width:100%;height:100%;border:0;background:#fff;flex:1}
    .card{background:#fff;border:1px solid var(--s30-border);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}
    .card h3{margin:0;font-size:14px;color:var(--s30-primary)}
    .notice{margin:0;font-size:12px;line-height:1.5;color:var(--s30-text);background:var(--s30-soft);border:1px solid var(--s30-border);border-radius:6px;padding:8px 10px}
    .grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .tpl-layout{display:grid;grid-template-columns:230px 1fr;gap:12px;align-items:start}
    @media(max-width:680px){.grid2,.tpl-layout{grid-template-columns:1fr}}
    .field{display:flex;flex-direction:column;gap:4px;font-size:12.5px}
    .field label{font-weight:600;color:var(--s30-text)}
    .check-row{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--s30-text);cursor:pointer}
    input[type="text"],input[type="password"],input[type="number"],select,textarea{width:100%;padding:7px 9px;border:1px solid var(--s30-border-strong);border-radius:6px;font:inherit;font-size:13px;background:#fff;color:#14283b}
    textarea{min-height:84px;resize:vertical}
    #tplList{min-height:290px}
    .toolbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    button.primary{border:1px solid var(--s30-primary);border-radius:5px;padding:7px 13px;background:var(--s30-primary);color:var(--s30-on-primary);font:600 13px/1.2 inherit;cursor:pointer}
    button.primary:hover{background:var(--s30-primary-hover)}
    button.secondary,label.file-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--s30-border);border-radius:5px;padding:7px 12px;background:#fff;color:var(--s30-primary);font:600 13px/1.2 inherit;cursor:pointer}
    button.secondary:hover,label.file-btn:hover{background:var(--s30-soft);border-color:var(--s30-primary)}
    button[hidden]{display:none}
    button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #edaa38;outline-offset:1px}
    .status{margin:0;font-size:12.5px;color:var(--s30-text);min-height:18px;white-space:pre-wrap}
    .status.ok{background:#ecfdf5;border:1px solid #86efac;color:#065f46;padding:7px 10px;border-radius:6px;font-weight:600}
    .status.err{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;padding:7px 10px;border-radius:6px;font-weight:600}
    details.advanced{background:#fff;border:1px solid var(--s30-border);border-radius:8px;padding:10px 14px}
    details.advanced > summary{cursor:pointer;font-size:13.5px;font-weight:700;color:var(--s30-primary);list-style:none;display:flex;align-items:center;justify-content:space-between;user-select:none}
    details.advanced > summary::-webkit-details-marker{display:none}
    details.advanced > summary::after{content:'展開 ▾';font-size:12px;font-weight:600;color:#5a7490}
    details.advanced[open] > summary::after{content:'收合 ▴'}
    details.advanced .adv-body{margin-top:10px;display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid #e4edf6}
    @media(prefers-color-scheme:dark){
      .dialog{background:#141f2b;border-color:#354d66;color:#eef4f8}
      .tabs{background:#1b2a3a;border-color:#354d66}
      .tab{color:#b9d0e8}
      .tab.active{background:#2f5d9f;color:#fff}
      .card,details.advanced{background:#1c2b3b;border-color:#354d66}
      .card h3,.field label,.check-row,.status,details.advanced > summary{color:#d5e6f8}
      details.advanced > summary::after{color:#9ab2ca}
      details.advanced .adv-body{border-top-color:#354d66}
      .notice{background:#153047;border-color:#2d5678;color:#d5e6f8}
      input[type="text"],input[type="password"],input[type="number"],select,textarea{background:#101923;color:#eef4f8;border-color:#445e78}
      button.secondary,label.file-btn{background:#233548;color:#dce9f7;border-color:#445e78}
    }
  </style>
  <div class="backdrop" id="backdrop">
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
      <div class="header">
        <h2 id="modalTitle">公文小助手｜同頁整合視窗</h2>
        <button type="button" class="close-btn" id="closeModal" aria-label="關閉視窗">✕ 關閉</button>
      </div>
      <div class="tabs" role="tablist">
        <button type="button" class="tab" data-tab="general" role="tab" aria-selected="false">個人設定</button>
        <button type="button" class="tab" data-tab="templates" role="tab" aria-selected="false">簽辦範本</button>
        <button type="button" class="tab" data-tab="converter" role="tab" aria-selected="false">轉公告／整理ZIP</button>
        <button type="button" class="tab" data-tab="archive" role="tab" aria-selected="false">待歸檔核對</button>
      </div>
      <div class="content" id="modalContent">
        <section class="pane" data-pane="general" hidden>
          <div class="card">
            <h3>基本設定</h3>
            <div class="grid2">
              <div class="field"><label for="mRole">您的職務（自動推薦適合範本與主管核稿模式）</label><select id="mRole"></select></div>
              <div class="field"><label for="mTheme">視窗主題顏色（預設自動跟隨公文系統主題色）</label><select id="mTheme"></select></div>
            </div>
            <div class="toolbar">
              <button type="button" class="primary" id="mSaveSettings">儲存設定並套用</button>
              <button type="button" class="secondary" id="mReloadPage" hidden>重新整理此頁</button>
            </div>
            <p class="status" id="mAiStatus" role="status"></p>
          </div>

          <div class="card">
            <h3>苗栗校網公告輔助填入（ssin.mlc.edu.tw，選配）</h3>
            <p class="notice" id="mSchoolWebStatus">檢查校網授權狀態中…</p>
            <div class="toolbar">
              <button type="button" class="secondary" id="mGoSchoolWeb">前往「轉公告／整理ZIP」管理校網授權</button>
            </div>
          </div>

          <div class="card">
            <h3 id="mVersionTitle">版本與更新</h3>
            <label class="check-row"><input id="mAutoUpdate" type="checkbox"> 自動提醒新版本（每日最多檢查一次 GitHub 公開版本號，不傳送公文資料）</label>
            <div class="toolbar">
              <button type="button" class="secondary" id="mCheckUpdate">檢查版本更新</button>
              <button type="button" class="primary" id="mDownloadUpdater">下載桌面更新小助手（建石虎捷徑）</button>
              <button type="button" class="secondary" id="mDownloadUpdate" hidden>下載新版 ZIP</button>
              <button type="button" class="secondary" id="mOpenRelease" hidden>開啟更新頁面</button>
            </div>
            <p class="status" id="mUpdateStatus" role="status">下載桌面更新小助手並點兩下執行，可自動更新並於桌面建立苗栗石虎圖示捷徑。</p>
          </div>

          <details class="advanced" id="mAutoArchiveDetails">
            <summary>進階選配：輔助自動歸檔（預設關閉，高風險操作）</summary>
            <div class="adv-body">
              <p class="notice">⚠️ 自動歸檔會直接點擊原站歸檔視窗之最終送出／確認按鈕，實際變更正式公文狀態，誤歸檔可能難以撤回。即使啟用本選項，<strong>每次執行前仍會跳出明確風險警訊與名單，須由您勾選同意並確認後才會執行</strong>；密件／限閱、併案、缺欄、文號不符或欄位未帶入一律跳過或立即中止交由人工接管。正式站送歸檔彈窗結構尚未實機驗證 [!]。</p>
              <label class="check-row"><input id="mAutoArchiveEnabled" type="checkbox"> 啟用「輔助自動歸檔」入口（預設關閉，每次執行前仍須風險確認）</label>
              <div class="toolbar">
                <button type="button" class="primary" id="mSaveAutoArchive">儲存自動歸檔設定</button>
              </div>
              <p class="status" id="mAutoArchiveStatus" role="status"></p>
            </div>
          </details>

          <details class="advanced" id="mAiDetails">
            <summary>進階選配：本機 AI 模型擴充（預設關閉，有需要再展開）</summary>
            <div class="adv-body">
              <p class="notice">一般使用不需設定 AI。依專案資安規範僅支援本機模型端點（127.0.0.1／localhost，如 Ollama、LM Studio），禁止將真實公文傳送至外部雲端 AI（ChatGPT／Gemini）。本機 Token 僅暫存本次瀏覽器工作階段不落盤。</p>
              <label class="check-row"><input id="mAiEnabled" type="checkbox"> 啟用本機 AI 輔助草稿</label>
              <div class="grid2">
                <div class="field"><label for="mAiProtocol">本機 API 協定</label><select id="mAiProtocol"><option value="ollama">Ollama 原生（/api/chat）</option><option value="openai-local">OpenAI 相容本機 API（/v1/chat/completions）</option></select></div>
                <div class="field"><label for="mAiModel">模型名稱</label><input id="mAiModel" type="text" placeholder="gemma3:4b"></div>
              </div>
              <div class="grid2">
                <div class="field"><label for="mAiEndpoint">本機端點網址（限 localhost / 127.0.0.1）</label><input id="mAiEndpoint" type="text" placeholder="http://127.0.0.1:11434"></div>
                <div class="field"><label for="mAiToken">本機驗證 Token（選填）</label><input id="mAiToken" type="password" autocomplete="off" placeholder="未設驗證時請留空"></div>
              </div>
              <div class="toolbar">
                <button type="button" class="secondary" id="mTestAi">測試本機模型連線</button>
                <button type="button" class="primary" id="mSaveAi">儲存並套用本機 AI</button>
              </div>
              <p class="status" id="mAiTestStatus" role="status"></p>
            </div>
          </details>

          <details class="advanced" id="mDiagDetails">
            <summary>問題回報與除錯：複製欄位診斷（僅供回報欄位不相容時使用）</summary>
            <div class="adv-body">
              <p class="notice">僅複製目前畫面的表頭代碼、框架結構與控制項數量，自動遮蔽長數字，不包含公文主旨、本文、檔名或個人姓名。提供前仍請先檢視確認。</p>
              <div class="toolbar">
                <button type="button" class="secondary" id="mCopyDiag">複製目前頁面欄位診斷</button>
              </div>
              <p class="status" id="mDiagStatus" role="status"></p>
            </div>
          </details>
        </section>

        <section class="pane" data-pane="templates" hidden>
          <div class="card">
            <div class="toolbar">
              <button type="button" class="primary" id="mNewTpl">新增範本</button>
              <button type="button" class="secondary" id="mExportTpl">匯出 JSON</button>
              <label class="file-btn">匯入 JSON <input id="mImportTpl" type="file" accept="application/json,.json" hidden></label>
            </div>
            <div class="tpl-layout">
              <select id="tplList" size="12" aria-label="簽辦範本清單"></select>
              <div style="display:flex;flex-direction:column;gap:8px">
                <div class="grid2">
                  <div class="field"><label for="tName">範本名稱</label><input id="tName" type="text"></div>
                  <div class="field"><label for="tDept">適用處室</label><input id="tDept" type="text"></div>
                </div>
                <div class="field"><label for="tKeywords">關鍵字（逗號分隔）</label><input id="tKeywords" type="text"></div>
                <div class="field"><label for="tContent">擬辦內容</label><textarea id="tContent"></textarea></div>
                <div class="grid2">
                  <div class="field"><label for="tCls">建議分類號</label><input id="tCls" type="text"></div>
                  <div class="field"><label for="tCase">建議案次號</label><input id="tCase" type="text"></div>
                </div>
                <div class="grid2">
                  <div class="field"><label for="tLevel">建議決行層級</label><input id="tLevel" type="text"></div>
                  <div class="field"><label for="tCounter">建議會辦單位（逗號分隔）</label><input id="tCounter" type="text"></div>
                </div>
                <div class="grid2">
                  <label class="check-row"><input id="tFav" type="checkbox"> 加入常用（會直接出現在編輯頁頂部按鈕列）</label>
                  <div class="field"><label for="tOrder">排序</label><input id="tOrder" type="number"></div>
                </div>
                <div class="toolbar">
                  <button type="button" class="primary" id="mSaveTpl">儲存此範本</button>
                  <button type="button" class="secondary" id="mDelTpl">刪除此範本</button>
                </div>
              </div>
            </div>
            <p class="status" id="mTplStatus" role="status"></p>
          </div>
        </section>

        <section class="pane frame-pane" data-pane="converter" hidden>
          <iframe id="converterFrame" class="embed-frame" title="公文轉換與預覽"></iframe>
        </section>

        <section class="pane frame-pane" data-pane="archive" hidden>
          <iframe id="archiveFrame" class="embed-frame" title="待歸檔公文核對"></iframe>
        </section>
      </div>
    </div>
  </div>`;

  const $ = id => root.getElementById(id);
  let items = [];
  let activeId = '';

  const ensureFrame = name => {
    const frame = $(name === 'converter' ? 'converterFrame' : 'archiveFrame');
    if (frame && !frame.src) {
      try {
        frame.src = chrome.runtime.getURL(name === 'converter' ? 'converter/index.html' : 'archive/index.html');
      } catch (e) {
        if (isContextInvalidated(e)) {
          $('mAiStatus').textContent = RELOAD_HINT;
          $('mReloadPage').hidden = false;
        }
      }
    }
  };

  const switchTab = targetTab => {
    const resolved = ['general', 'templates', 'converter', 'archive'].includes(targetTab) ? targetTab : 'general';
    for (const b of root.querySelectorAll('.tab')) {
      const on = b.dataset.tab === resolved;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    }
    for (const p of root.querySelectorAll('.pane')) p.hidden = p.dataset.pane !== resolved;
    const isFrame = resolved === 'converter' || resolved === 'archive';
    $('modalContent').classList.toggle('frame-mode', isFrame);
    if (isFrame) ensureFrame(resolved);
  };
  for (const b of root.querySelectorAll('.tab')) b.onclick = () => switchTab(b.dataset.tab);

  const renderTemplates = () => {
    const list = $('tplList');
    list.replaceChildren(...items.map(t => new Option(`${t.favorite ? '★ ' : ''}${t.name}（${t.useCount || 0}次）`, t.id)));
    if (activeId) list.value = activeId;
  };
  const showTemplate = () => {
    const t = items.find(x => x.id === activeId);
    if (!t) return;
    $('tName').value = t.name || '';
    $('tDept').value = t.department || '';
    $('tKeywords').value = (t.keywords || []).join(',');
    $('tContent').value = t.content || '';
    $('tCls').value = t.classification || '';
    $('tCase').value = t.caseNumber || '';
    $('tLevel').value = t.approvalLevel || '';
    $('tCounter').value = (t.countersign || []).join(',');
    $('tFav').checked = !!t.favorite;
    $('tOrder').value = t.order ?? 0;
  };

  $('closeModal').onclick = closeSettingsModal;
  $('backdrop').onclick = e => { if (e.target === $('backdrop')) closeSettingsModal(); };
  $('mGoSchoolWeb').onclick = () => switchTab('converter');
  $('mReloadPage').onclick = () => location.reload();

  const manifestVer = (() => { try { return chrome.runtime.getManifest?.().version || ''; } catch { return ''; } })();
  if (manifestVer) {
    $('mVersionTitle').textContent = `版本與更新（目前 v${manifestVer}｜苗栗縣永貞國小彭智標開發）`;
  }
  let mLatestDownload = '';
  let mLatestRelease = '';
  let mLatestUpdater = UPDATER_DOWNLOAD_URL;
  $('mDownloadUpdater').onclick = () => {
    sendRuntime({ type: 'OPEN_RELEASE_URL', url: mLatestUpdater || UPDATER_DOWNLOAD_URL });
    $('mUpdateStatus').textContent = '已開始下載 Miaoli-SPEED30-Updater.cmd！下載後點兩下執行（若 Windows 提醒請點「其他資訊 → 仍要執行」），即可自動更新並在桌面建立苗栗石虎「更新苗栗公文小助手」捷徑。';
  };
  $('mCheckUpdate').onclick = async () => {
    const btn = $('mCheckUpdate');
    btn.disabled = true;
    $('mDownloadUpdate').hidden = true;
    $('mOpenRelease').hidden = true;
    $('mUpdateStatus').textContent = '檢查最新版本中…';
    try {
      const res = await sendRuntime({ type: 'CHECK_UPDATE' });
      const info = res?.result;
      if (!res?.ok || !info) throw Error(res?.error || '無法取得版本資訊');
      mLatestDownload = info.downloadUrl || '';
      mLatestRelease = info.releaseUrl || '';
      if (info.updaterUrl) mLatestUpdater = info.updaterUrl;
      if (!info.ok) {
        $('mUpdateStatus').textContent = info.error || '檢查更新失敗。';
        $('mOpenRelease').textContent = '手動前往更新頁';
        $('mOpenRelease').hidden = false;
        return;
      }
      if (info.hasUpdate) {
        $('mUpdateStatus').textContent = `發現新版本 v${info.latestVersion}（目前 v${info.currentVersion}）！\n最省力更新：點「下載桌面更新小助手」執行一次即自動更新並建桌面石虎捷徑（若已有桌面捷徑直接雙擊即可）→ 到擴充功能頁點「重新載入 ↻」→ 公文頁按 F5 完成。`;
        if (mLatestDownload) {
          $('mDownloadUpdate').textContent = `下載 v${info.latestVersion} ZIP`;
          $('mDownloadUpdate').hidden = false;
        }
        $('mOpenRelease').textContent = '查看更新說明';
        $('mOpenRelease').hidden = false;
      } else {
        $('mUpdateStatus').textContent = `目前已是最新版本（v${info.currentVersion}）；若尚未建立桌面石虎更新捷徑，可點「下載桌面更新小助手」。`;
        $('mOpenRelease').textContent = '查看版本紀錄';
        $('mOpenRelease').hidden = false;
      }
    } catch (e) {
      $('mUpdateStatus').textContent = `檢查失敗：${e.message || e}`;
      $('mOpenRelease').textContent = '手動前往更新頁';
      $('mOpenRelease').hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
  $('mDownloadUpdate').onclick = () => {
    if (mLatestDownload) sendRuntime({ type: 'OPEN_RELEASE_URL', url: mLatestDownload });
  };
  $('mOpenRelease').onclick = () => {
    sendRuntime({ type: 'OPEN_RELEASE_URL', url: mLatestRelease });
  };

  $('mCopyDiag').onclick = async () => {
    const diag = collectDiagnostics(document, { page: isEditorPage() ? 'editor' : pageState() });
    const copied = await copyText(JSON.stringify(diag, null, 2));
    $('mDiagStatus').textContent = copied
      ? '去識別化欄位診斷已複製（不含公文內容）。請先檢視確認後再回報。'
      : '無法存取剪貼簿；請改由瀏覽器右上角擴充功能圖示點「複製欄位診斷」。';
  };

  const setStatusBox = (el, text, kind = '') => {
    if (!el) return;
    el.textContent = text;
    el.className = kind ? `status ${kind}` : 'status';
  };

  const saveAllSettings = async (targetStatusEl) => {
    const aiEnabled = $('mAiEnabled').checked;
    const aiProtocol = $('mAiProtocol').value;
    const aiEndpoint = $('mAiEndpoint').value.trim() || 'http://127.0.0.1:11434';
    const aiModel = $('mAiModel').value.trim() || 'gemma3:4b';
    const themePreset = $('mTheme').value || 'auto';
    try {
      assertLocalEndpoint(aiEndpoint);
      await setSettings({
        role: $('mRole').value,
        themePreset,
        autoArchiveEnabled: $('mAutoArchiveEnabled').checked,
        autoUpdateNotice: $('mAutoUpdate').checked,
        aiEnabled,
        aiProtocol,
        aiEndpoint,
        aiModel
      });
      await sendRuntime({ type: 'SET_LOCAL_AI_TOKEN', token: $('mAiToken').value });
      $('mReloadPage').hidden = true;
      const msg = aiEnabled
        ? `✅ 設定已儲存並即時套用（已啟用本機 AI：${aiModel} @ ${aiEndpoint}）。`
        : '✅ 設定已儲存並即時套用。';
      setStatusBox($('mAiStatus'), msg, 'ok');
      if (targetStatusEl && targetStatusEl !== $('mAiStatus')) setStatusBox(targetStatusEl, msg, 'ok');
      onSaved?.();
    } catch (e) {
      const errMsg = formatError(e, '儲存失敗：');
      setStatusBox($('mAiStatus'), errMsg, 'err');
      if (targetStatusEl && targetStatusEl !== $('mAiStatus')) setStatusBox(targetStatusEl, errMsg, 'err');
      if (isContextInvalidated(e)) $('mReloadPage').hidden = false;
    }
  };

  $('mSaveSettings').onclick = () => saveAllSettings($('mAiStatus'));
  $('mSaveAutoArchive').onclick = () => saveAllSettings($('mAutoArchiveStatus'));
  $('mSaveAi').onclick = () => saveAllSettings($('mAiTestStatus'));

  $('mTestAi').onclick = async () => {
    const btn = $('mTestAi');
    const endpoint = $('mAiEndpoint').value.trim();
    const protocol = $('mAiProtocol').value;
    const model = $('mAiModel').value.trim();
    const token = $('mAiToken').value.trim();
    btn.disabled = true;
    btn.textContent = '測試連線中…';
    try {
      assertLocalEndpoint(endpoint);
      setStatusBox($('mAiTestStatus'), '測試本機模型連線中…');
      const res = await sendRuntime({ type: 'AI_TEST_LOCAL', endpoint, protocol, model, token });
      if (!res?.ok) throw Error(res?.error || '本機連線失敗');
      const models = res.result?.models?.length ? `可用模型：${res.result.models.slice(0, 6).join('、')}` : '端點回應正常';
      const okMsg = `✅ 本機連線成功（${res.result.protocol}）｜${models}`;
      setStatusBox($('mAiTestStatus'), okMsg, 'ok');
      setStatusBox($('mAiStatus'), okMsg, 'ok');
    } catch (e) {
      const errMsg = formatError(e, '連線失敗：');
      setStatusBox($('mAiTestStatus'), errMsg, 'err');
      setStatusBox($('mAiStatus'), errMsg, 'err');
      if (isContextInvalidated(e)) $('mReloadPage').hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = '測試本機模型連線';
    }
  };

  $('tplList').onchange = () => { activeId = $('tplList').value; showTemplate(); };
  $('mNewTpl').onclick = () => {
    activeId = crypto.randomUUID();
    for (const id of ['tName', 'tDept', 'tKeywords', 'tContent', 'tCls', 'tCase', 'tLevel', 'tCounter', 'tOrder']) $(id).value = '';
    $('tFav').checked = false;
    $('tName').focus();
  };
  $('mSaveTpl').onclick = async () => {
    const tpl = {
      id: activeId || crypto.randomUUID(),
      name: $('tName').value,
      department: $('tDept').value,
      keywords: $('tKeywords').value.split(',').map(x => x.trim()).filter(Boolean),
      content: $('tContent').value,
      classification: $('tCls').value,
      caseNumber: $('tCase').value,
      approvalLevel: $('tLevel').value,
      countersign: $('tCounter').value.split(',').map(x => x.trim()).filter(Boolean),
      favorite: $('tFav').checked,
      order: +$('tOrder').value || 0,
      useCount: items.find(x => x.id === activeId)?.useCount || 0,
      roles: ROLES
    };
    try {
      items = [...items.filter(x => x.id !== tpl.id), tpl];
      items = await saveTemplates(items);
      activeId = tpl.id;
      renderTemplates();
      $('mTplStatus').textContent = '範本已儲存並即時生效。';
      onSaved?.();
    } catch (e) {
      $('mTplStatus').textContent = formatError(e);
      if (isContextInvalidated(e)) $('mReloadPage').hidden = false;
    }
  };
  $('mDelTpl').onclick = async () => {
    if (!activeId || !confirm('確定刪除此範本？')) return;
    try {
      items = await saveTemplates(items.filter(x => x.id !== activeId));
      activeId = items[0]?.id || '';
      renderTemplates();
      showTemplate();
      $('mTplStatus').textContent = '已刪除範本。';
      onSaved?.();
    } catch (e) {
      $('mTplStatus').textContent = formatError(e);
      if (isContextInvalidated(e)) $('mReloadPage').hidden = false;
    }
  };
  $('mExportTpl').onclick = () => {
    const url = URL.createObjectURL(new Blob([exportTemplates(items)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'speed30-templates.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('mTplStatus').textContent = '已匯出範本 JSON。';
  };
  $('mImportTpl').onchange = async () => {
    const file = $('mImportTpl').files?.[0];
    if (!file) return;
    try {
      const incoming = importTemplates(await file.text());
      if (!confirm(`確認匯入 ${incoming.length} 筆範本並取代目前範本？`)) return;
      items = await saveTemplates(incoming);
      activeId = items[0]?.id || '';
      renderTemplates();
      showTemplate();
      $('mTplStatus').textContent = `已匯入 ${incoming.length} 筆範本並即時生效。`;
      onSaved?.();
    } catch (e) {
      $('mTplStatus').textContent = `匯入失敗：${e.message || e}`;
    }
  };

  document.body.append(host);
  switchTab(tab);

  if (isContextInvalidated()) {
    $('mAiStatus').textContent = RELOAD_HINT;
    $('mReloadPage').hidden = false;
    return;
  }

  let settings, tokenRes, loadedTemplates, swStatusRes, savedDetectedHex;
  try {
    [settings, tokenRes, loadedTemplates, swStatusRes, savedDetectedHex] = await Promise.all([
      getSettings(),
      sendRuntime({ type: 'GET_LOCAL_AI_TOKEN' }),
      loadTemplates(),
      sendRuntime({ type: 'GET_SCHOOLWEB_BRIDGE_STATUS' }),
      getDetectedThemeHex()
    ]);
  } catch (e) {
    $('mAiStatus').textContent = formatError(e);
    if (isContextInvalidated(e)) $('mReloadPage').hidden = false;
    return;
  }
  const liveHex = detectHostThemeColor(document) || savedDetectedHex || '';
  if (liveHex && liveHex !== savedDetectedHex) {
    setDetectedThemeHex(liveHex).catch(() => {});
  }
  const applyModalTheme = preset => {
    const pal = resolveThemePalette({ preset, detectedHex: liveHex });
    applyPaletteVars(host, pal);
    return pal;
  };
  $('mRole').replaceChildren(...ROLES.map(r => new Option(r, r)));
  $('mRole').value = settings.role || '文書人員';
  $('mTheme').replaceChildren(...Object.entries(THEME_PRESETS).map(([k, v]) => new Option(v.label, k)));
  $('mTheme').value = THEME_PRESETS[settings.themePreset] ? settings.themePreset : 'auto';
  applyModalTheme($('mTheme').value);
  $('mTheme').onchange = () => applyModalTheme($('mTheme').value);
  $('mAutoUpdate').checked = settings.autoUpdateNotice !== false;
  $('mAutoArchiveEnabled').checked = !!settings.autoArchiveEnabled;
  $('mAutoArchiveDetails').open = !!settings.autoArchiveEnabled;
  const sw = swStatusRes?.ok ? swStatusRes.result : null;
  $('mSchoolWebStatus').textContent = sw?.registered
    ? '目前狀態：已授權並啟用。進到苗栗校網「最新消息 → 新增消息」時會顯示草稿帶入條（不自動送出）。'
    : '目前狀態：未啟用（選配）。如需於苗栗校網一鍵帶入公文公告草稿，請點下方按鈕於同頁進行按需授權。';
  $('mAiEnabled').checked = !!settings.aiEnabled;
  $('mAiDetails').open = !!settings.aiEnabled;
  $('mAiProtocol').value = settings.aiProtocol || 'ollama';
  $('mAiEndpoint').value = settings.aiEndpoint || 'http://127.0.0.1:11434';
  $('mAiModel').value = settings.aiModel || 'gemma3:4b';
  $('mAiToken').value = tokenRes?.ok ? (tokenRes.token || '') : '';

  items = loadedTemplates;
  activeId = items[0]?.id || '';
  renderTemplates();
  showTemplate();
}

export function openSettingsModal(opts = {}) {
  return openWorkspaceModal({ ...opts, tab: opts.tab || 'general' });
}
