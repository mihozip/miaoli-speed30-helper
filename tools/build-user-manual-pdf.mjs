import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const root = resolve('.');
const manifest = JSON.parse(await readFile(resolve(root, 'speed30-helper/manifest.json'), 'utf8'));
const version = manifest.version;

async function imgDataUri(relPath) {
  const buf = await readFile(resolve(root, relPath));
  return `data:image/png;base64,${buf.toString('base64')}`;
}

const imgs = {
  icon: await imgDataUri('store-assets/icon-300.png'),
  install: await imgDataUri('store-assets/manual-install-diagram.png'),
  list: await imgDataUri('store-assets/screenshot-1-list-1280x800.png'),
  editor: await imgDataUri('store-assets/screenshot-2-editor-1280x800.png'),
  settings: await imgDataUri('store-assets/manual-settings-1280x800.png'),
  converter: await imgDataUri('store-assets/screenshot-3-converter-1280x800.png'),
  schoolweb: await imgDataUri('store-assets/screenshot-4-schoolweb-1280x800.png'),
  popup: await imgDataUri('store-assets/manual-popup-460x680.png')
};

const html = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<title>SPEED30 公文小助手｜苗栗縣學校版 安裝與操作使用手冊 v${version}</title>
<style>
  @page {
    size: A4;
    margin: 16mm 15mm 18mm 15mm;
  }
  @page :first {
    margin: 0;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Microsoft JhengHei', 'Noto Sans TC', system-ui, sans-serif;
    color: #18293b;
    font-size: 9.8pt;
    line-height: 1.56;
    background: #fff;
  }
  /* 封面頁 */
  .cover {
    width: 210mm;
    height: 297mm;
    background: linear-gradient(155deg, #1b3664 0%, #2c5292 52%, #3b82f6 100%);
    color: #fff;
    padding: 26mm 22mm 22mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    page-break-after: always;
  }
  .cover-top { display: flex; align-items: center; gap: 18px; }
  .cover-icon {
    width: 106px; height: 106px; border-radius: 24px;
    box-shadow: 0 12px 32px rgba(0,0,0,.32);
    background: rgba(255,255,255,.1);
  }
  .cover-badge {
    display: inline-block;
    background: #f59e0b; color: #14283b;
    font-weight: 800; font-size: 11pt;
    padding: 4px 14px; border-radius: 999px;
    margin-bottom: 10px;
  }
  .cover h1 { margin: 0; font-size: 27pt; line-height: 1.25; letter-spacing: .5px; }
  .cover h2 { margin: 10px 0 0; font-size: 15pt; font-weight: 500; opacity: .94; }
  .cover-box {
    background: rgba(255,255,255,.12);
    border: 1px solid rgba(255,255,255,.28);
    border-radius: 14px;
    padding: 18px 22px;
    margin-top: 22px;
  }
  .cover-box h3 { margin: 0 0 10px; font-size: 12pt; color: #fde68a; }
  .cover-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; font-size: 10pt; }
  .cover-meta {
    border-top: 1px solid rgba(255,255,255,.28);
    padding-top: 16px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    font-size: 10pt;
    opacity: .94;
  }
  .cover-meta strong { font-size: 11.5pt; display: block; margin-bottom: 4px; }

  /* 內文排版 */
  .section { page-break-before: always; }
  .section.first-section { page-break-before: auto; }
  h2.chap {
    margin: 0 0 10px;
    font-size: 15.5pt;
    color: #1e3a6d;
    border-left: 5px solid #2c4f85;
    padding: 2px 0 2px 10px;
    background: #f0f6fc;
    border-radius: 0 6px 6px 0;
  }
  h3 {
    margin: 12px 0 6px;
    font-size: 11.5pt;
    color: #244476;
  }
  p { margin: 0 0 7px; }
  ul, ol { margin: 0 0 8px; padding-left: 20px; }
  li { margin-bottom: 4px; }
  code {
    background: #edf3fa;
    color: #1e3a6d;
    padding: 1px 5px;
    border-radius: 4px;
    font-family: Consolas, 'Courier New', monospace;
    font-size: 9.2pt;
    word-break: break-all;
  }
  .card {
    background: #f8fbff;
    border: 1px solid #d4e2f0;
    border-radius: 8px;
    padding: 10px 13px;
    margin: 8px 0 10px;
    break-inside: avoid;
  }
  .warn-box {
    background: #fffbeb;
    border: 1px solid #f5c969;
    border-left: 4px solid #d97706;
    border-radius: 6px;
    padding: 8px 12px;
    margin: 8px 0 10px;
    font-size: 9.6pt;
    color: #5c3a00;
    break-inside: avoid;
  }
  .ok-box {
    background: #ecfdf5;
    border: 1px solid #86efac;
    border-left: 4px solid #16a34a;
    border-radius: 6px;
    padding: 8px 12px;
    margin: 8px 0 10px;
    font-size: 9.6pt;
    color: #065f46;
    break-inside: avoid;
  }
  figure {
    margin: 8px 0 10px;
    padding: 8px;
    border: 1px solid #d4e2f0;
    border-radius: 8px;
    background: #fff;
    text-align: center;
    break-inside: avoid;
  }
  figure img {
    max-width: 100%;
    height: auto;
    border-radius: 4px;
    border: 1px solid #e2e8f0;
    display: block;
    margin: 0 auto;
  }
  figcaption {
    margin-top: 6px;
    font-size: 9pt;
    color: #475569;
    text-align: left;
    line-height: 1.45;
  }
  .two-col {
    display: grid;
    grid-template-columns: 1fr 195px;
    gap: 12px;
    align-items: start;
  }
  .keep-together { break-inside: avoid; }
  table.spec {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 10px;
    font-size: 9.4pt;
    break-inside: avoid;
  }
  table.spec th, table.spec td {
    border: 1px solid #d4e2f0;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  table.spec th {
    background: #edf4fc;
    color: #1e3a6d;
    font-weight: 700;
  }
  .toc {
    list-style: none;
    padding: 0;
    margin: 8px 0 12px;
  }
  .toc li {
    display: flex;
    justify-content: space-between;
    padding: 3.5px 8px;
    border-bottom: 1px dashed #cbd5e1;
    font-size: 9.8pt;
  }
  .toc li strong { color: #1e3a6d; }
</style>
</head>
<body>

<!-- 封面 -->
<section class="cover">
  <div>
    <div class="cover-top">
      <img class="cover-icon" src="${imgs.icon}" alt="苗栗石虎油桐花公文小助手圖示">
      <div>
        <span class="cover-badge">苗栗縣各級學校專用｜免費開源（v${version}）</span>
        <h1>SPEED30 公文小助手</h1>
        <h2>苗栗縣學校版｜安裝與圖文操作使用手冊</h2>
      </div>
    </div>

    <div class="cover-box">
      <h3>適用系統與核心特色</h3>
      <div class="cover-grid">
        <div><strong>適用公文系統：</strong><br>苗栗縣 SPEED30（od30.miaoli.gov.tw）</div>
        <div><strong>支援校網介接：</strong><br>苗栗縣學校集中化網站（ssin.mlc.edu.tw）</div>
        <div><strong>支援瀏覽器：</strong><br>Google Chrome / Microsoft Edge（MV3）</div>
        <div><strong>核心操作原則：</strong><br>全程同頁完成、人工確認送出</div>
      </div>
    </div>

    <div class="cover-box">
      <h3>資安與隱私四大承諾</h3>
      <ul style="margin:0;padding-left:18px;font-size:10pt;line-height:1.7">
        <li>絕不讀取或儲存自然人憑證 PIN、OpenID 帳號密碼與登入 Cookie。</li>
        <li>絕不自動點擊正式存檔、簽核、決行、會辦送出、歸檔或校網對外公開（確定新增）。</li>
        <li>偵測到「密件／限閱」公文立即停止擷取，禁止轉公告或送交任何模型。</li>
        <li>零後端、零追蹤、零廣告；所有本機 PDF／ZIP／ODF 皆於瀏覽器記憶體純本機處理。</li>
      </ul>
    </div>
  </div>

  <div class="cover-meta">
    <div>
      <strong>開發者：苗栗縣永貞國小彭智標開發</strong>
      專案原始碼與最新版下載：https://github.com/mihozip/miaoli-speed30-helper
    </div>
    <div style="text-align:right;white-space:nowrap">
      <strong>手冊版本：v${version}</strong>
      離線虛構範例版（不含真實公文）
    </div>
  </div>
</section>

<!-- 第 1 章：目錄與快速安裝 -->
<section class="section first-section">
  <h2 class="chap">目錄與手冊導覽</h2>
  <ul class="toc">
    <li><span><strong>第 1 章</strong>　快速安裝與日後一鍵免解壓更新</span><span>桌面工具＋瀏覽器載入</span></li>
    <li><span><strong>第 2 章</strong>　初次個人設定與 24 筆簽辦範本管理</span><span>同頁設定不開新分頁</span></li>
    <li><span><strong>第 3 章</strong>　待辦清單頁：急件紅橘徽章與密件防護</span><span>登入一眼分辨輕重緩急</span></li>
    <li><span><strong>第 4 章</strong>　公文編輯頁：三欄原生融合與主任「如擬」核稿模式</span><span>零遮擋中間公文閱讀區</span></li>
    <li><span><strong>第 5 章</strong>　轉公告／整理公文 ZIP 與苗栗校網（ssin.mlc.edu.tw）介接</span><span>中文檔名／ODF／一鍵帶入</span></li>
    <li><span><strong>第 6 章</strong>　每日漏檢提醒、選配本機 AI（Ollama）與常見問題排除</span><span>Popup＋智慧核稿把關</span></li>
  </ul>

  <h2 class="chap" style="margin-top:10px">第 1 章　快速安裝與日後一鍵更新</h2>

  <h3>1.1 最省力安裝：Windows 桌面一鍵工具（推薦給一般老師）</h3>
  <ol>
    <li>點擊下載單一檔案（免解壓、免系統管理員權限）：<br>
      <code>https://github.com/mihozip/miaoli-speed30-helper/releases/latest/download/Miaoli-SPEED30-Updater.cmd</code>
    </li>
    <li>點兩下執行 <code>Miaoli-SPEED30-Updater.cmd</code>（若 Windows 跳出「Windows 已保護您的電腦」，點<strong>「其他資訊」→「仍要執行」</strong>即可）。</li>
    <li>工具會自動完成 3 件事：下載最新版安裝至固定位置 <code>%LOCALAPPDATA%\SPEED30-Helper\speed30-helper</code>、將路徑自動複製到剪貼簿，並在桌面建立苗栗石虎圖示捷徑<strong>「更新苗栗公文小助手」</strong>。</li>
    <li>打開 Chrome（<code>chrome://extensions/</code>）或 Edge（<code>edge://extensions/</code>），照下圖完成步驟 1 與步驟 2（按 <code>Ctrl+V</code> 貼上路徑選取 <code>speed30-helper</code> 資料夾）即完成安裝！</li>
  </ol>

  <figure style="margin:6px 0 7px;padding:6px">
    <img src="${imgs.install}" style="max-height:215px;width:auto" alt="瀏覽器載入未封裝項目與日後重新載入步驟圖解">
    <figcaption><strong>圖 1-1：瀏覽器安裝與更新 3 步驟</strong> — 首次安裝完成「1 開啟開發人員模式」與「2 載入未封裝項目」；日後有新版時，只需雙擊桌面石虎捷徑「更新苗栗公文小助手」，再點「3 ↻ 重新載入」即可，原有職務與自訂範本全數保留。</figcaption>
  </figure>

  <div class="ok-box">
    <strong>自動版本更新提醒：</strong>安裝 v1.2.2 以上版本後，擴充功能每日最多檢查 1 次 GitHub 公開版本號（不傳送公文資料）。發現新版時，工具列圖示會出現綠色 <code>NEW</code>、跳出一次桌面通知，並於公文清單頂部顯示柔和更新提示條。
  </div>

  <h3>1.2 手動安裝方式（備選）</h3>
  <p>亦可前往 <code>https://github.com/mihozip/miaoli-speed30-helper/releases/latest</code> 下載 <code>speed30-helper-miaoli-v${version}.zip</code> 解壓縮至固定資料夾（<strong>日後請勿刪除或移動該資料夾</strong>），再依圖 1-1 載入內層的 <code>speed30-helper</code> 資料夾即可。</p>
</section>

<!-- 第 2 章：初次個人設定與簽辦範本 -->
<section class="section">
  <h2 class="chap">第 2 章　初次個人設定與簽辦範本管理</h2>
  <p>所有設定、簽辦範本、轉公告與待歸檔核對皆整合在<strong>同一頁置中視窗</strong>中，操作時不會另開新分頁，按 <code>Esc</code> 鍵或點擊灰色背景即可立即返回公文畫面。</p>

  <figure>
    <img src="${imgs.settings}" alt="同頁整合視窗個人設定與範本管理畫面">
    <figcaption><strong>圖 2-1：同頁整合視窗（個人設定分頁）</strong> — 頂部四頁籤可於「個人設定」「簽辦範本」「轉公告／整理ZIP」「待歸檔核對」之間一鍵切換；進階的「本機 AI 擴充」與「欄位診斷」預設收合，不干擾日常使用。</figcaption>
  </figure>

  <div class="card">
    <h3 style="margin-top:0">初次使用建議設定（1 分鐘）</h3>
    <ol style="margin-bottom:0">
      <li><strong>選擇您的職務</strong>：內建校長、6 位處室主任、5 位組長與文書人員共 14 種職務。系統會依職務自動調整推薦範本；<strong>選擇「主任」或「校長」時，公文編輯頁還會自動開啟「如擬／補充」核稿模式</strong>。</li>
      <li><strong>管理簽辦範本</strong>：切至「簽辦範本」分頁，可編輯 24 筆預設範本、設定關鍵字、建議分類號／案次號／決行層級／會辦單位，並勾選「加入常用」讓它直接出現在公文編輯頁的快捷按鈕上。</li>
      <li><strong>校內同仁分享範本</strong>：善用「匯出 JSON」與「匯入 JSON」，組長交接或處室共用常用語句只需 10 秒鐘。</li>
      <li><strong>版本與更新開關</strong>：預設勾選「自動提醒新版本」，亦可隨時手動點「檢查版本更新」確認最新版號。</li>
    </ol>
  </div>
</section>

<!-- 第 3 章：待辦清單頁 -->
<section class="section">
  <h2 class="chap">第 3 章　待辦清單頁：急件標示與密件防護</h2>
  <p>登入苗栗縣 SPEED30 公文系統（<code>https://od30.miaoli.gov.tw/SPEED30/#</code>）後，小助手會在待辦清單表格正上方自然嵌入精簡的 3 顆純人話工具按鈕，並自動標註每筆公文的到期狀態。</p>

  <figure>
    <img src="${imgs.list}" alt="待辦清單頁到期徽章與三顆極簡工具按鈕畫面">
    <figcaption><strong>圖 3-1：待辦清單頁實作畫面（虛構公文範例）</strong> — 原站表格「限辦日期」旁自動加上低干擾紅／橘／黃到期徽章；密件列於文號旁標示灰色唯讀「密件」並自動保護不擷取；表格上方僅保留 3 顆常用按鈕。</figcaption>
  </figure>

  <table class="spec">
    <thead>
      <tr><th style="width:24%">畫面元素</th><th>功能與使用說明</th></tr>
    </thead>
    <tbody>
      <tr><td><strong>紅／橘／黃到期徽章</strong></td><td>自動比對民國或西元「限辦日期」：<strong>已逾期（紅）</strong>、<strong>今日到期（橘）</strong>、<strong>三日內（黃）</strong>，登入一眼即可優先處理急件。</td></tr>
      <tr><td><strong>密件自動保護</strong></td><td>表格「密」欄標記為密件／限閱時，僅顯示灰色唯讀「密件」標籤，禁止擷取內容、轉公告或送交本機 AI。</td></tr>
      <tr><td><strong>轉公告／整理ZIP</strong></td><td>於同頁開啟公文轉換器，支援匯入本機 PDF／公文 ZIP、頁內預覽與苗栗校網公告整備。</td></tr>
      <tr><td><strong>待歸檔核對（附筆數）</strong></td><td>自動辨識原站「決／決存」案件並於同頁檢視待歸檔清單，可逐筆開啟原站核對並人工標記（不自動按下正式歸檔）。</td></tr>
      <tr><td><strong>設定與範本</strong></td><td>於同頁調整職務、管理範本、檢視校網授權與檢查版本更新。</td></tr>
    </tbody>
  </table>
</section>

<!-- 第 4 章：公文編輯頁（三欄原廠融合） -->
<section class="section">
  <h2 class="chap">第 4 章　公文編輯頁：三欄原生融合與主任核稿模式</h2>
  <p>進入公文編輯頁（<code>/SPEED30/SUPERDESK/SUPERDESK/Editor</code>）後，v1.3.0 採<strong>「原廠原生風三欄無縫融合」</strong>設計，完全不遮擋中間公文閱讀區，讓您邊看公文邊在右欄完成擬辦或核稿。</p>

  <figure>
    <img src="${imgs.editor}" alt="公文編輯頁原廠三欄無縫融合畫面">
    <figcaption><strong>圖 4-1：公文編輯頁三欄無縫融合畫面（虛構範例）</strong> — 頂部原站「關閉視窗」右側無縫接續同款 3 鍵（轉公告／日曆、整理附件、小助手設定）；右欄「發表意見」緊貼原站 <code>[可][閱][發][如擬][同意]</code> 下方嵌入精簡快選晶片與頁內預覽確認條，中間公文 100% 零遮擋。</figcaption>
  </figure>

  <h3>4.1 一鍵填入、已有文字保護與「↩ 復原」</h3>
  <ul>
    <li><strong>點擊任一範本晶片</strong>：意見框下方立即出現清爽的頁內預覽確認條（不再跳出鎖住瀏覽器的原生彈窗）。</li>
    <li><strong>空欄時</strong>：按「確認填入」直接寫入原站個人意見欄（若有多個意見欄，可於右側下拉切換寫入目標）。</li>
    <li><strong>已有文字時</strong>：自動出現黃色保護條，提供<strong>「附加在後面」「覆蓋原文」「取消」</strong>三種選擇，絕不誤刪您已打好的文字；填入後還可隨時點<strong>「↩ 復原」</strong>還原。</li>
    <li><strong>安全人工確認</strong>：小助手填入草稿後即停止，後續「存檔」「傳送」「決行傳送」全由您親自點擊。</li>
  </ul>

  <h3>4.2 主任／校長專屬「核稿／批示模式（如擬或補充）」</h3>
  <div class="card">
    <p style="margin-bottom:4px">當個人設定職務為<strong>各處室主任或校長</strong>時：</p>
    <ul style="margin-bottom:0">
      <li><strong>自動偵測組長已擬辦</strong>：自動偵測右欄「簽核意見」歷史區中的前手 <code>擬：…</code> 紀錄，自動切入核稿模式，快選晶片直接優先顯示<strong>「如擬」「如擬陳核」「如擬並依限辦理」「如擬請會辦」</strong>（校長另提供<strong>「准予辦理」「閱」「發」</strong>）。</li>
      <li><strong>一鍵切換自行擬辦</strong>：若該公文為主任自行初擬，點最左側切換鈕即可在<code>核稿／批示 ⇄</code>與<code>自行擬辦 ⇄</code>間秒切換。</li>
    </ul>
  </div>
</section>

<!-- 第 5 章：轉公告、整理 ZIP 與苗栗校網介接 -->
<section class="section">
  <h2 class="chap">第 5 章　轉公告、整理 ZIP 與苗栗校網一鍵帶入</h2>
  <p>在清單頁點「轉公告／整理ZIP」或在公文編輯頁頂部點「轉公告／日曆」（自動暫帶非密件主旨、機關、期限與附件清單），即可於同頁完成附件整理、安全預覽與苗栗校網公告整備。</p>

  <figure>
    <img src="${imgs.converter}" alt="同頁轉公告整理ZIP與苗栗校網合規檢查畫面">
    <figcaption><strong>圖 5-1：同頁「轉公告／整理ZIP」與苗栗校網合規檢查</strong> — 匯入本機 PDF／ZIP 或貼上純文字即可自動解析欄位，並針對苗栗縣學校集中化網站四大硬性退件規定即時提醒（如紅字提示檔名缺中文字或 Office 檔缺對應 ODF）。</figcaption>
  </figure>

  <h3>5.1 苗栗校網（<code>ssin.mlc.edu.tw</code>）四大退件防呆檢查</h3>
  <ul>
    <li><strong>檔名須含中文字</strong>：全英數檔名（如 <code>attach01.docx</code>）會被校網退件；小助手自動標紅提醒並於「下載校網合規更名副本」時自動補上中文簡稱。</li>
    <li><strong>Office 檔強制配對 ODF</strong>：偵測到 <code>doc/docx</code> 缺 <code>odt</code>、<code>xls/xlsx</code> 缺 <code>ods</code>、<code>ppt/pptx</code> 缺 <code>odp</code> 時立刻發出提醒，避免進校網傳到一半卡關。</li>
    <li><strong>單檔 10MB 上限與副檔名白名單</strong>：即時檢查並標示超標或不受支援之檔案。</li>
    <li><strong>純文字內容與西元下架日</strong>：自動將民國期限轉為西元 <code>YYYY-MM-DD</code>，並輸出貼進校網 <code>#News_Content</code> 不會出現 HTML 標籤亂碼的乾淨純文字。</li>
  </ul>

  <figure>
    <img src="${imgs.schoolweb}" alt="苗栗縣學校集中化網站新增消息一鍵帶入草稿畫面">
    <figcaption><strong>圖 5-2：苗栗校網「新增消息」一鍵帶入草稿（離線模擬站）</strong> — 點選「暫存草稿並開啟苗栗校網」並自行 OpenID 登入後，進入「最新消息 → 新增消息」即顯示藍白提示條，點 1 下帶入標題、純文字內容、下架日、多筆相關連結與職稱，絕不自動點「確定新增」。</figcaption>
  </figure>

  <div class="warn-box">
    <strong>防誤公開安全設計：</strong>苗栗校網原站預設發布範圍為「外部」；小助手帶入時預設改為<strong>「內部」</strong>並高亮提醒，請您核對分類、確認發布範圍（內部／外部）並手動上傳合規附件後，再自行點擊底部「確定新增」。首次使用前可於轉換頁點擊「啟用校網自動帶入授權」同意授權 <code>https://ssin.mlc.edu.tw/*</code> 單一網域（選配，可隨時停用）。
  </div>
</section>

<!-- 第 6 章：每日漏檢提醒、選配本機 AI 與常見問題 -->
<section class="section">
  <h2 class="chap">第 6 章　每日漏檢提醒、選配本機 AI 與常見問題</h2>

  <div class="two-col">
    <div>
      <h3>6.1 每日上下午漏檢提醒（Popup）</h3>
      <p>點擊瀏覽器右上角<strong>苗栗石虎油桐花圖示</strong>即可開啟 Popup 儀表板：</p>
      <ul>
        <li><strong>自動記錄登入檢查</strong>：週一至週五 12:00（上午 08:00–12:00）與 16:00（下午 12:00–16:00）若當日該時段未偵測到登入或成功背景查詢，會跳出桌面提醒通知，點通知直開苗栗公文系統。</li>
        <li><strong>即時篩選與統計</strong>：檢視目前可見頁待辦筆數、待歸檔／即將到期／逾期統計、搜尋主旨或複製清單。</li>
        <li><strong>一鍵檢查版本更新</strong>：點「檢查版本更新」確認 GitHub 最新版號，有新版可直接下載或雙擊桌面捷徑更新。</li>
      </ul>

      <h3>6.2 選配進階：本機 AI（Ollama）智慧擬辦與核稿把關</h3>
      <p>一般使用完全不需設定 AI（預設關閉並收合）。若有需要，可安裝個人電腦本機執行的 <strong>Ollama</strong> 搭配輕量模型 <strong><code>gemma3:4b</code></strong>（純 CPU 文書機即可順暢運作）：</p>
      <ol>
        <li>下載模型：<code>ollama pull gemma3:4b</code></li>
        <li>開放擴充功能連線（Windows PowerShell 執行一次後重開 Ollama）：<br>
          <code>[Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS","chrome-extension://*","User")</code>
        </li>
        <li>於「設定與範本 → 進階選配：本機 AI 模型擴充」點「測試本機模型連線」看到綠框成功後，勾選啟用並點「儲存並套用本機 AI」。</li>
      </ol>
      <p><strong>智慧自動判斷</strong>：主任／校長開啟本機 AI 面板時，預設為「智慧判斷」— 有前手組長擬稿時自動進入<strong>核稿把關</strong>（先比對來文與組長擬辦，抓出「限期填報卻只寫存查」等漏辦風險，再給出第 1／2／3 則單句批示一鍵帶入）；無前手擬稿時自動切為<strong>自行擬稿</strong>。所有內容送出前均自動遮罩個資且絕不外傳至外部雲端 AI。</p>
    </div>
    <div>
      <figure style="margin-top:0">
        <img src="${imgs.popup}" alt="Popup 每日檢查紀錄與版本更新畫面">
        <figcaption><strong>圖 6-1：工具列 Popup</strong> — 查看今日上午／下午檢查紀錄、可見待辦篩選與手動檢查版本更新。</figcaption>
      </figure>
    </div>
  </div>

  <div class="keep-together">
  <h3>6.3 常見問題快速排除</h3>
  <table class="spec">
    <thead>
      <tr><th style="width:32%">常見狀況</th><th>快速解決方式</th></tr>
    </thead>
    <tbody>
      <tr><td>儲存設定出現「請先按 F5 重新整理」或 <code>Extension context invalidated</code></td><td>因剛在擴充功能頁點了「重新載入 ↻」，請回到原本開著的公文分頁按一下 <strong><code>F5</code> 重新整理</strong>即可恢復。</td></tr>
      <tr><td>執行 <code>Miaoli-SPEED30-Updater.cmd</code> 時 Windows 跳出藍底保護視窗</td><td>因免費開源工具未購買商業程式碼憑證，請點「<strong>其他資訊</strong>」→「<strong>仍要執行</strong>」；您亦可用記事本開啟完整檢視純明文程式碼。</td></tr>
      <tr><td>本機 AI 測試出現 <code>HTTP 403</code> 或連不到</td><td>請確認右下角系統匣 Ollama 已啟動，並已執行上述 <code>OLLAMA_ORIGINS=chrome-extension://*</code> 設定且重新啟動 Ollama。</td></tr>
      <tr><td>苗栗正式站有部分欄位或歷程未辨識</td><td>點「設定與範本 → 展開最下方『問題回報與除錯』→ 複製目前頁面欄位診斷」（不含任何公文內容與個資），提供給開發者協助精準對接。</td></tr>
    </tbody>
  </table>
  </div>
</section>

</body>
</html>`;

const outPdf = resolve(root, 'docs/SPEED30-Helper-Miaoli-Guide.pdf');
const browser = await chromium.launch({ headless: true, channel: 'chromium' });
try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({
    path: outPdf,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `<div style="width:100%;font-size:8.5px;color:#64748b;font-family:'Microsoft JhengHei',sans-serif;padding:0 15mm;display:flex;justify-content:space-between">
      <span>SPEED30 公文小助手｜苗栗縣學校版 v${version} 使用手冊（苗栗縣永貞國小彭智標開發）</span>
      <span>第 <span class="pageNumber"></span> / <span class="totalPages"></span> 頁</span>
    </div>`
  });
  console.log(`Generated PDF: ${outPdf}`);
} finally {
  await browser.close();
}
