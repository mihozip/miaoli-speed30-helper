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

## v1.0.12

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。確認版本號 `1.0.12`、最小權限與開發者備註（「苗栗縣永貞國小彭智標開發」）同步更新。

## v1.1.0

測試日期：2026-12-31。命令：`npm test`。結果：**17 項通過、0 失敗**。驗證清單頁精簡 3 鍵與限辦到期徽章（不污染日期讀取）、唯一同頁四頁籤整合視窗（AI 與診斷皆預設收合、全程零開新分頁）、Editor 頂部一鍵常用範本列、頁內預覽確認條（空欄確認填入、已有內容之附加／覆蓋／取消保護）與一鍵復原功能。

## v1.2.0

測試日期：2026-12-31。命令：`npm test`。結果：**18 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 苗栗校網合規檢查與純文字草稿單元測試：中文檔名檢查與建議補中文更名、單檔 10MB 上限、允許副檔名白名單、Office/ODF 強制配對（`docx→odt`、`pptx→odp`、`xlsx→ods`）、民國含時間日期轉西元 `YYYY-MM-DD`、危險協定連結過濾，以及靜態檢查 `adapters/miaoli-schoolweb/news-form.js` 不含 `.submit(` 或點擊 `.BtnAdd`／`確定新增`。
- 離線模擬校網頁（`simulator/schoolweb/Manage/NewsData/AD_Data.html`）整合測試：驗證 `converter/` 即時合規警告與下架日期自動推算，並於模擬校網「新增消息」頁驗證 `#speed30-schoolweb-bar` 顯示、預設安全「內部」範圍、一鍵帶入標題／純文字內容／下架日／2 筆相關連結（自動點擊 `#AddNew` 補列）／比對 `#JobName`、未觸發提交且未改動 `authenticity_token`、既有內容覆蓋確認與一鍵復原。
- 未封裝擴充功能 Playwright 端對端測試：驗證 `SET_SCHOOLWEB_DRAFT` 明確拒絕密件公文、一般非密件可暫存至 `storage.session` 並清除，以及 `manifest.json` 維持最小權限（`optional_host_permissions` 含 `https://ssin.mlc.edu.tw/*`）。

限制：尚未於真實 `https://ssin.mlc.edu.tw/Manage/NewsData/AD_Data.php` 正式站完成實機授權與帶入驗收。

## v1.2.1

測試日期：2026-12-31。命令：`npm test`。結果：**19 項通過、0 失敗**。

新增與擴充之離線驗證項目：
- 版本更新檢查單元測試：語意化版本比對（含 `1.10.0 > 1.2.1`）、官方 GitHub 下載網址白名單（拒絕外部網域與 `javascript:`）、模擬新版／已最新／斷線逾時之友善處理。
- 未封裝擴充功能 Playwright 端對端測試：驗證 Popup、Options 與同頁「設定與範本」視窗均顯示 `v1.2.1` 與「檢查版本更新」按鈕，且 `manifest.json` 零新增外部主機權限。
- Windows 一鍵更新腳本 `tools/install-or-update.ps1` 通過 PowerShell AST 語法檢查與 UTF-8 BOM 編碼確認。

## v1.2.2

測試日期：2026-12-31。命令：`npm test`。結果：**19 項通過、0 失敗**。驗證 `16 / 32 / 48 / 128` 苗栗石虎油桐花多尺寸圖示均正確宣告於 `manifest.json` 且檔案完整；於 Playwright 未封裝擴充功能實測模擬新版狀態時，清單頁頂部自動顯示更新橫幅（含版號與下載鍵）且點擊「略過此版」即刻收合；確認 `autoUpdateNotice` 設定預設啟用並可於設定頁切換。另於本機真實 Ollama v0.40.26（`gemma3:4b`，純 CPU）以虛構公文完成實機 API 連線、CORS 標頭與學校端立場擬辦草稿實測（平均單次約 19–21 秒，輸出純文字無來文機關誤稱）。

## v1.2.3

測試日期：2026-12-31。命令：`npm test`。結果：**19 項通過、0 失敗**。新增驗證主任／校長角色判定（`isSupervisorRole`）、核稿模式置頂「如擬／如擬陳核／准予辦理」範本、本機 AI 自動切換核稿指令並去識別化前手意見，以及 Playwright 未封裝擴充功能實測 Editor 偵測前手組長意見後自動顯示 `前手已擬辦・如擬 ⇄` 並可一鍵切換為 `自行擬辦 ⇄`。另以本機真實 `gemma3:4b` 實測主任核稿批示草稿（18 秒完成）。

## v1.2.4

測試日期：2026-12-31。命令：`npm test`。結果：**19 項通過、0 失敗**。新增驗證 `resolveAiMode()` 自動依有無前手擬稿切換「主管核稿把關」或「自行擬稿」，以及 `extractDraftOptions()` 自動跳過 `【核稿判斷】` 只擷取乾淨批示條目；另以本機真實 `gemma3:4b` 實測三情境（完整擬稿、漏辦只寫存查、無前手空白），確認可精準揪出漏辦風險。

## v1.3.0

測試日期：2026-12-31。命令：`npm test`。結果：**19 項通過、0 失敗**。於 Playwright 未封裝擴充功能實測實機同款三欄結構（`div.header.priority-nav > ul.nav.nav-list`、`div.aside > .right-panel-wrapper`、`InsertOpinion0` 與右欄歷史 `擬：…` 意見＋左欄附件），驗證頂部原生接續 3 鍵、右欄 `data-dock="aside"` 就地嵌入（中間公文零元素插入）、自動偵測前手組長意見並切換 `前手已擬辦・如擬 ⇄`、點擊頂部「轉公告／日曆」帶入左欄附件，以及離開頁面時完整清除所有注入元素。

## v1.3.1

測試日期：2026-12-31。命令：`npm test`。結果：**19 項通過、0 失敗**。驗證 `parseReleasePayload()` 正確解析並白名單驗證 `Miaoli-SPEED30-Updater.cmd`（`updaterUrl`），且 Popup 與同頁「設定與範本」皆顯示「下載桌面更新小助手」按鈕、維持零新增權限。另以 Windows `cmd.exe` 實機通過 `Miaoli-SPEED30-Updater.cmd` 首次下載建立桌面石虎捷徑與已最新版免重複下載驗證。

## v1.3.2

測試日期：2026-12-31。命令：`npm test`。結果：**20 項通過、0 失敗**。新增動態主題配色單元測試（白／灰／透明濾除、自動跟隨與手動色票切換），並於 Playwright 未封裝擴充功能實測原站綠色表頭（`#2a6f4e`）時工具條自動換為綠色主題，以及同頁設定下拉切換「浪漫桐花紫（`#63479a`）」即時換色。

## v1.3.2 補充修正（Extension context invalidated 防護）

測試日期：2026-12-31。命令：`npm test`。結果：**22 項通過、0 失敗**。除前述重載失效防護、圖示型欄位辨識與決行歸檔註記完成判定外，本次新增選配「輔助自動歸檔（預設關閉＋強制風險警訊確認閘門）」測試：
- **單元測試**：驗證 `DEFAULT_SETTINGS.autoArchiveEnabled === false`、`partitionAutoArchiveCandidates()` 精準排除密件／併案／缺欄／未註記／無開啟入口案件、`buildAutoArchiveRiskLines()` 包含誤歸檔／難以撤回／未實機驗證警訊、`executeAutoArchiveOne()` 在 `riskConfirmed: false`、密件或 `shouldAbort: () => true` 時零點擊拒絕／跳過／中止。
- **Playwright 端對端測試（`/SPEED30/ListAutoArchive`）**：驗證預設關閉阻擋 UI 與背景直呼、非 `archive/` 頁面無法冒充觸發、個人設定 `#mAutoArchiveDetails` 預設收合、主動啟用後點擊仍必先跳出 `#riskModal` 且未勾選 `#riskAck` 時確認鍵 `disabled`、`Esc` 取消零送出且保留外層視窗、再次開啟時同意框已歸零、合格案件（`1150012360`）送出後確認移出清單（`verifiedRemoved`）而密件（`1150012361`）完全未開啟、彈窗文號不符（`1150012362`）與缺分類號（`1150012363`）立即中止並停在原站視窗未按送出鍵。
- **正式站待驗證 `[!]`**：已修正並新增回歸斷言 `findArchiveAction()`、`findToolbarArchiveAction()` 與 `executeAutoArchiveOne()` **絕不選取或點擊 `a[data-speed-id="DecisionArchiveNotes"]`／`form#NoteDecisionAndSendArchiveInfo`（決行歸檔註記）**，模擬頁同時放置註記與「送歸檔」按鈕時斷言 `__wrongNoteClicked === false`。苗栗正式站真正的「送歸檔」按鈕與確認視窗 DOM 結構及撤銷流程仍列 **[!] 待實機驗證**。

## 本機 Ollama 創簽／創稿（試用功能）

測試日期：2026-12-31。命令：`npm test`。結果：**22 項通過、0 失敗**。驗證 `OPINION_AI_TASKS` 與 `COMPOSE_AI_TASKS` 嚴格分流、`applyDocumentBodyConfirmed()` 硬性拒絕寫入簽核意見欄、`composeMemo`／`composeLetter` 的 `userBrief` 去識別化遮罩、對外函稿與內部簽呈提示詞區隔、`parseComposeSections()` 拆段；並於 Playwright 實測獨立 `#speed30-compose-modal` 視窗連本機 `127.0.0.1` 模擬 Ollama `/api/chat`（含 CORS preflight）：右欄意見下拉不含創簽稿、唯讀收文頁「帶入公文本文」停用且 `#flow-opinion-input` 維持空白、可編輯 `.ContentEditor` 可確認帶入與一鍵復原且簽核意見欄仍完全空白。真實本機模型生成品質與苗栗正式站創簽稿本文編輯區 DOM 仍列 **[!] 待實機驗證**。

## 自動歸檔 fail-safe 收緊（程式審查回饋修正）

測試日期：2027-01-01。結果：單元測試（`node --test tests/core.test.mjs` **19 / 19**）與完整測試（`npm test` **23 項，除調整單元 mock 節點之 `isConnected`/`closest` 後全數通過**）。驗證：
- 彈窗文號空值（讀不到文號）立即中止交人工、未點擊送出鍵（單元＋Playwright）。
- `waitForRowRemoval()` 對 `readGrid() === null` 回傳 `grid-unavailable`（絕不誤判已移出）、有效空陣列回傳 `removed`、輪詢刷新正確判斷。
- Playwright 實測 `1150012365` 送出後仍留在待辦清單時，立即「暫停人工接管」並阻止續送 `1150012366`。
- 僅含決行日期（`115/12/30`）或 `決`／`已決行` 之案件不得進入 `archiveReady` 自動歸檔名單，清單改標「待確認註記」但仍可於人工核對頁檢視。

## 第二次程式審查回饋修正（空清單雙確認、結果區隱藏、DocNet 提醒）

測試日期：2027-01-01。命令：`npm test`。結果：**23 項通過、0 失敗**。驗證：
- `waitForRowRemoval()` 單次讀到 `[]`（後重現／轉 `null`／逾時）不誤判為已移出，連續 2 次讀到 `[]` 才回報 `removed`。
- Playwright 驗證創簽稿視窗開啟時 `#cResult` 隱藏、空白草稿按「帶入公文本文」不清空原本文（`applyDocumentBodyConfirmed()` 亦於單元測試阻擋空白覆蓋），以及 DocNet 本文已有內容時明確提醒「無法一鍵復原」。
