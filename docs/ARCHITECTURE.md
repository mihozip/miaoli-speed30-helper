# 架構

`speed30-helper/` 為可直接載入的 MV3 擴充功能。`background/` 保留舊版提醒及手動待辦查詢；`shared/` 提供儲存、日期及資料處理；`adapters/miaoli-speed30/` 集中所有原站 selector 與操作；`content/` 監看 SPA 變化並以 Shadow DOM 放置低干擾工具列；`modules/` 是與原站分離的範本、PDF、附件、公告、日曆、無障礙及 AI 介面。Popup、設定、轉換及歸檔核對各為獨立頁。

資料流：已授權原站頁 → content Adapter 擷取**清單中可見的摘要欄位** → `chrome.storage.session` 暫存 → Popup／歸檔核對頁。登出時清除暫存。檢查紀錄及使用者自訂範本存 `chrome.storage.local`；不持久化全文、附件、帳密、Cookie 或 PIN。背景待辦數量查詢只在使用者點擊時進行，並限制同源 `/SPEED30/` 端點。

v1.0.1 的「重新整理」由 Popup 透過背景服務向已開啟的 SPEED30 頁面要求重新解析可見網格；「欄位診斷」只回傳表頭代碼、標題、列數及編輯控制項數量，不回傳公文內容。同源框架也會注入內容腳本，供編輯器畫面候選偵測。

任何填入都僅作用於目前欄位，先檢查既有內容再預覽；正式儲存、傳送、決行及公告發布保留人工操作。自動歸檔預設關閉（`autoArchiveEnabled: false`）；啟用後仍須通過 `archive/index.html` 的頁內風險警訊確認視窗與 `service-worker.js` 專屬來源（`isArchivePageSender()`）雙重檢查，執行前與彈窗內皆二次核對 live grid、文號、驗證錯誤與必填欄位，遇密件／限閱、併案、缺欄、文號不符、欄位未帶入或異常立即跳過或中止交由人工接管（正式站彈窗 DOM 待實機驗證 `[!]`）。PDF 以本機 PDF.js 解析；公告 HTML 僅由逃逸文字和經驗證的 HTTP(S) 連結組合。

## v1.0.2

工具列依 pathname 判定，與登入紀錄分開處理。僅找到唯一可見、可編輯的候選擬辦欄位時才允許預覽填入。

## v1.0.3

- `adapters/miaoli-speed30/selectors.js` 新增安全同源框架走訪（支援 `/SPEED30/`、`/file_system/`、`/docnet/` 並隔離跨源錯誤）。
- `grid.js` 支援 Kendo 鎖定欄與捲動欄合併、多列合併表頭與 `DecisionDate`（「決／決存」）辨識，並提供 `getGridRows()` 供開啟案件對齊列索引。
- `document.js` 支援 SPEED30 `.ContentEditor`、`.desktop-title`（含密件與已決行偵測）、DocNet 框架及 `.doc-sub-list`／附件 Grid／DocNet 附件讀取。
- `editor.js` 支援優先序與多候選意見欄（`#flow-opinion-input`、`#txtMemo`、`.comment-content .active textarea`、`#input_elem`、`#unit-opinion-input`），寫入前檢查欄位與頂層頁面的已決行／唯讀／遮罩狀態，不執行存檔或送出。
- 新增 `diagnostics.js` 提供遞迴框架去識別化結構診斷；Editor 轉公告／行事曆改由 `chrome.storage.session` 一次性暫存基本摘要並於轉換頁讀取後立即清除，登出同步清理。

## v1.0.4

- `content/toolbar.js` 改建為可收合之側邊抽屜工作面板（`top: 56px` 避開原站頂部列、支援左右側停靠與 `Esc` 收合），於清單頁與 Editor 頁依頁面狀態自動切換「清單預擬辦」與「簽辦輔助」分頁。
- 新增 `speed30PendingOpinionDraft`（僅存 `chrome.storage.session`、30 分鐘過期、登出清除），支援從清單頁預選擬辦草稿並於開啟 Editor 後人工核對確認填入；原站明細讀取僅採可見 DOM（`readSlideDetail`），不存取未驗證後端 API，並排除 Kendo 表頭 `<th>` 誤判。

## v1.0.5

- 新增 `modules/attachments/zip.js`（純原生 `DecompressionStream` 解壓與 `.di`/`.sw` 濾除）與 `modules/preview/viewer.js`（PDF Canvas、ODF XML 安全 DOM 渲染與受管 ObjectURL 圖片預覽）。
- 擴充 `modules/pdf/parse.js`（`readPDFBytes`、寬字距與開會通知單欄位、安全網址擷取）、`modules/announcement/draft.js`（`emailDraft` 與收件人正規化）及 `modules/calendar/ics.js`（`LOCATION` 與 `googleCalendarUrl`）。
- 側邊面板套用範本後若有分類號／案次號／決行層級／會辦設定，顯示唯讀對照卡供人工輸入核對。

## v1.0.6

- `modules/ai/provider.js` 實作 `LocalProvider`（僅允許 `localhost`/`127.0.0.1`/`[::1]`，支援 Ollama `/api/chat` 與 OpenAI 相容本機 `/v1/chat/completions`）與 `redactWithReport()` 去識別化遮罩報告。
- `manifest.json` 僅增設 `optional_host_permissions`（`http://127.0.0.1/*`、`http://localhost/*`），不申請任何外部 AI 網域；背景服務提供 `AI_TEST_LOCAL` 與 `AI_SUGGEST` 代理並拒絕密件與外部網域。
- 側邊面板「AI 建議（本機）」與設定頁完整支援本機連線測試、去識別化預覽、逐次人工確認及標示「AI 建議草稿」。

## v1.0.7

- 新增 `content/inline-ui.js`，將 Shadow DOM 樣式隔離的 SPEED30 原生風工具條直接嵌入清單表格上方／Editor 頂部，並於每筆資料列主旨格內安全附加不影響 Kendo 索引的「預擬辦／讀明細」按鈕（密件列僅顯示唯讀標記）。
- `grid.js` 改以候選優先序比對表頭並過濾 `.speed30-row-actions` 文字，新增 `文`、`速`、`密` 欄位辨識與「來文單位」優先配對。

## v1.0.8

- 新增 `content/settings-modal.js` 提供 Shadow DOM 隔離之同頁設定與範本管理 Modal，於 SPEED30 頁面內點擊「設定與範本」直接置中跳出並透過 `onSaved` 即時更新面板狀態，不另開新分頁；保留 `options/index.html` 供擴充功能管理頁使用。

## v1.0.10

- `content/settings-modal.js` 擴充 `openWorkspaceModal()`，整合「個人設定」、「簽辦範本」、「公文轉換／ZIP（內嵌 `converter/index.html`）」、「歸檔核對（內嵌 `archive/index.html`）」四頁籤於單一同頁彈窗；`popup/popup.js` 與工具條／抽屜皆改為優先觸發同頁彈窗，開啟歸檔案件時自動關閉彈窗。

## v1.1.0

- 廢除重複的側邊／置中抽屜（`#speed30-helper-host`），改由 `content/inline-ui.js`（清單到期徽章＋3 鍵列；Editor 直接攤開推薦範本＋頁內預覽確認條與復原＋輕量下方動作區）搭配唯一同頁視窗 `content/settings-modal.js`（4 頁籤，進階 AI 與欄位診斷皆收合於 `<details>`）。
- `adapters/miaoli-speed30/editor.js` 新增 `applyOpinionConfirmed()` 支援 `replace`／`append` 並回傳 `previous` 供一鍵復原，維持零自動送出。
