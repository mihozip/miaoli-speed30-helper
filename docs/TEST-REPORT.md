# 測試報告

測試日期：2026-12-31。環境：Windows、Node.js 24.20.0、Chrome 本機執行檔、Playwright Chromium、Playwright 1.66.1。命令：`npm ci --ignore-scripts`、`npx playwright install chromium`、`npm test`。

結果：**13 項通過、0 項失敗**。涵蓋 Manifest V3 與最小權限、v0.4 漏檢提醒回歸、民國年日期與期限、24 筆虛構公文完整性、模擬站畫面流程、擴充功能與模擬頁整合、動態翻頁與工具列防重複注入、Session 失效、擬辦既有內容／取消保護、範本匯入匯出與關鍵字推薦、實際合成 PDF 文字解析、欄位擷取、Kendo 分離表頭、HTML 安全清理、附件命名與 ICS。Playwright Chromium 另實際載入未封裝擴充功能，確認 Service Worker、Popup 與設定頁可用。

測試過程發現並修正：附件檔名預期值筆誤；PDF.js 6.5.438 文件物件沒有 `destroy()`；清單空頁應顯示 0；Session 失效時需清除關注標記；原站開啟連結須限定為明確檢視動作。

v1.0.1 回歸：新增 Kendo `SubjectDisplay`／`SourceDepartment`／`Deadline` 欄位代碼與結構診斷測試；測缺少狀態／期限時 Popup 顯示「尚未支援」、停用無資料控制項、重新整理無可讀頁面的訊息，以及以清單識別碼逐筆開啟模擬案件。`npm test` 仍為 13 項通過。這些測試使用虛構資料，正式站修正效果待複驗。

限制：整合測試使用本機模擬站與 Chrome 頁面注入模組，**尚未**以苗栗正式站及其授權帳號測試；也未完成 Edge 實機驗收。DocNet 巢狀框架、跨頁總數、原站附件、會辦、正式歸檔與校網後台仍列 `[!]`。模擬站通過不能視為正式行政流程驗收。

## v1.0.2

npm test 共 13 項通過。清單翻頁維持待辦讀取且無工具列。Chromium 載入未封裝擴充功能，以 Playwright 攔截 SPEED30 路徑回傳虛構頁面，驗證 Editor 顯示、同源框架草稿填入及返回首頁移除工具列。未登入正式站。

## v1.0.3

測試日期：2026-12-31。命令：`npm test`。結果：**14 項通過、0 項失敗**。

新增與擴充之離線驗證項目：
- Kendo Grid 鎖定欄（`.k-grid-header-locked` / `.k-grid-content-locked`）+ 捲動欄分離表頭、`DecisionDate`（「決存」）歸入待歸檔與民國 7 碼日期解析。
- SPEED30 `/Editor` 頁面（`.desktop-title`、`.ContentEditor`、`#flow-opinion-input`、`#unit-opinion-input`、`.doc-sub-list` 附件與上傳中過濾、會辦按鈕與表單唯讀偵測、已決行阻擋、密件偵測阻擋）。
- DocNet 同源框架（`/file_system/docnet/frame/CurrOpn.htm #txtMemo` 與 `/file_system/docnet/jdocs2/jdoc.htm #input_elem` 貼上回讀驗證）及頂層頁面已決行對子框架之寫入保護。
- 嚴格去識別化欄位診斷測試：確認主旨、機關名、10 碼文號、附件檔名與人名皆不出現在輸出 JSON 中。
- Playwright Chromium 載入未封裝擴充功能，驗證雙意見欄切換、內嵌常用範本點選填入、會辦偵測、一次性 session 暫存交接至轉換預覽頁並立即清除、離開 Editor 移除工具列。

限制：所有測試皆於離線模擬站與 Playwright 請求攔截環境完成，**尚未**以苗栗正式站授權帳號實機驗證，亦未完成 Edge 正式站驗收。

## v1.0.4

測試日期：2026-12-31。命令：`npm test`。結果：**14 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 清單頁（`/SPEED30/List#`）側邊面板預設收合不遮擋原站，展開可搜尋公文、切換停靠左側／右側、`Esc` 鍵收合。
- 清單頁點擊「讀原站明細」觸發 `a.page-slide-click` 並正確讀取可見滑出明細（同時驗證不再誤把 Kendo 表頭 `<th>` 讀成公文文號）。
- 清單頁編輯預擬辦草稿後點「開啟公文並帶入草稿」，進入 Editor 後自動顯示核對橫幅並一鍵確認填入 `#flow-opinion-input`，填入後即清除暫存。
- 驗證側邊面板保留上方 56px 空間不遮擋原站頂部按鈕（模擬站「切換 Session 過期」可直接點擊，Session 過期後即移除面板）。

限制：尚未於苗栗正式站授權帳號實機驗證。

## v1.0.5

測試日期：2026-12-31。命令：`npm test`。結果：**16 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 純原生 ZIP 解壓與公文分揀（測試本文 PDF 識別、重複本文去重與 `.di` 濾除）。
- 檔案 Magic Bytes 辨識、ODT XML 安全文字抽取與瀏覽器內實際解壓公文 ZIP 後進行 ODT 頁內預覽與關閉清理。
- 寬字距開會通知單純文字擷取（速別、開會事由、時間、地點與網址）並於轉換預覽頁端對端驗證。
- Email 轉寄草稿（`【最速件】` 標註、全形逗號收件人正規化、`mailto:` 格式）與 Google 日曆連結／含 `LOCATION` 之 `.ics` 驗證。

限制：尚未於苗栗正式站授權帳號實機驗證。

## v1.0.6

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 驗證 `manifest.json` 維持最小權限且 `optional_host_permissions` 僅限 `127.0.0.1`／`localhost`。
- 驗證 `assertLocalEndpoint`／`LocalProvider` 與設定頁均直接拒絕外部雲端端點（如 `api.openai.com`、`generativelanguage.googleapis.com`）。
- 驗證 `redactWithReport` 完整遮罩聯絡人姓名、10 碼文號、身分證字號、手機與電子郵件。
- 建立本機模擬 HTTP API 伺服器，實測 Ollama（`/api/tags`、`/api/chat`）與 OpenAI 相容本機端點（`/v1/models`、`/v1/chat/completions` + Bearer Token），確認送出內容已完成去識別化且回應標記為 `AI 建議草稿`。

限制：尚未於安裝真實 Ollama／LM Studio 模型之環境與苗栗正式站實機驗證。

## v1.0.7

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 苗栗 SPEED30 14 欄實機表頭（`文`、`速`、`密`、`併`、`列管`、`決`、`公文文號`、`主旨`、`承辦單位`、`承辦人員`、`來文單位`、`限辦日期`）測試：確認正確擷取「來文單位」不誤抓「承辦單位」，並正確標記密件列。
- 內嵌原生風工具條（`#speed30-inline-bar`）於清單頁與 Editor 頁正確掛載、自動隱藏右側書籤、公文列快捷鈕防重複注入且不污染主旨文字、密件列顯示唯讀標記、點擊列上「預擬辦」直達該案、以及登出／離開頁面完整清理。

限制：尚未於苗栗正式站有待辦公文時完成實機驗收。

## v1.0.8

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 於 Playwright Chromium 未封裝擴充功能中，實測點擊清單頁內嵌工具條「設定與範本」後分頁數維持不變（不開新視窗）、同頁跳出 `#speed30-settings-modal`、修改職務並儲存、阻擋外部 AI 端點、檢視 24 筆範本並以 `Esc` 關閉彈窗。

限制：尚未於苗栗正式站完成實機驗收。

## v1.0.9

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。驗證同頁設定彈窗與選項頁之本機 AI `<details>` 區塊預設收合，展開後方可調整；未啟用 AI 時 Editor 內嵌工具條與抽屜均隱藏 AI 按鈕。

## v1.0.10

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。於 Playwright Chromium 實測清單頁點選設定、公文轉換／ZIP、歸檔核對與 Editor 點選轉成公告（自動帶入主旨與機關至內嵌轉換頁）皆於同頁跳出，全程分頁數不變（零開新分頁）。

## v1.0.11

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。驗證點擊文號列「預擬辦」後預設以正中央雙欄大視窗（`data-side="center"`）開啟，並可依序切換右側／左側／置中與 `Esc` 收合。
