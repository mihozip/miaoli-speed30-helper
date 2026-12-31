# 參考專案研究：臺南兩版與新北版

研究日期：2026-12-31。範圍僅限以下三個倉庫的下載快照與靜態程式檢查；未執行安裝腳本、擴充功能或正式站操作。文中的「已實作」指上游原始碼有相應路徑，**不代表苗栗正式環境已驗證**。本文件未涵蓋桃園與臺中倉庫的獨立查核。

## 來源、版本與授權

| 倉庫／本機目錄 | 快照 HEAD | manifest 版號 | 授權檢查 |
| --- | --- | --- | --- |
| [imshikar/tn-school-gongwen-autofill](https://github.com/imshikar/tn-school-gongwen-autofill)；`references/imshikar` | `addca5c40b4cb8a879f4b96926a6cbafc964ffd1` | 1.0.3 | 根目錄 `LICENSE` 為 MIT，著作權文字為「Copyright (c) 2026 阿凱老師（桃園市龍潭區石門國民小學 / cagoooo）」；README 說明由桃園版 fork。 |
| [mickey811teaching/tainan-gongwen](https://github.com/mickey811teaching/tainan-gongwen)；`references/mickey811teaching` | `8240433708803171d46f44bf8993f2910c32fd48` | 1.9.1 | 根目錄 `LICENSE` 同為 MIT 且同列桃園原作者；README 另標明改作自桃園版與 imshikar 臺南初稿。 |
| [waibaba-fifi/ntpc-gongwen-autofill](https://github.com/waibaba-fifi/ntpc-gongwen-autofill)；`references/waibaba-fifi` | `7daf3aba20e2dce22a6701ef3048aeb93d3e853d` | 1.9.63.164 | 根目錄 `LICENSE` 同為 MIT 且同列桃園原作者；README 標明改編自桃園版。 |

三份 MIT 授權允許重用與修改，但複製原始碼或實質部分時，須隨交付保留相應著作權與 MIT 全文；改作脈絡亦應在第三方聲明中註明。三個 `extension/vendor/pdfjs-LICENSE.txt` 為 **Apache License 2.0**，PDF.js 程式與其授權不可視為 MIT；若納入苗栗版，須再核對實際納入的 vendor 檔案、版本、上游 NOTICE 與散布義務。`package.json` 皆列 `axe-core ^4.10.2`、`jsdom ^25.0.1`、`pdfjs-dist 3.11.174` 為開發相依（新北測試腳本不同）；套件授權仍須逐一盤點，不能僅憑根目錄 MIT 推定。原生轉檔腳本涉及 LibreOffice 與 Native Messaging，**未執行**，也不屬本次可直接採用範圍。資料夾內的圖片、PDF 範例及其他素材亦須個別確認來源及授權，勿直接打包。

## 系統介接與實作比較

| 主題 | imshikar 臺南版 | mickey811teaching 臺南版 | waibaba-fifi 新北版 | 苗栗可重用性 |
| --- | --- | --- | --- | --- |
| 站點與注入 | MV3；清單為 `odm.tn.edu.tw/*`，編輯器為 `/SPEED30/SUPERDESK/SUPERDESK/EIC*`；`ISOLATED` 與 `MAIN` 世界分流，清單及編輯區用 `all_frames`（`extension/manifest.json`）。 | 同網域與 `/EIC*`；多了 `probe.js` 及 EIC 專用 `tainan-fill.js`；另對臺南教育公告站 `bulletin.tn.edu.tw` 注入（`extension/manifest.json`）。 | 主清單為 `/NTPC_SOD20/OD40/OD4000040_2.ASPX` 等 ASPX；編輯器為 `/SPEED30/SUPERDESK/SUPERDESK/Editor`，還有會辦、主管、報表、附件入口（`extension/manifest.json`）。 | **架構可借鑑、路徑不可照搬**。苗栗應集中由 adapter 判斷 URL、頁面角色及框架。 |
| 清單／Kendo | `odis.js` 依 `.k-grid-header th[data-field]` 對應資料格，讀 `a[data-speed-id="docNumber"]`；`odis-main.js` 在 MAIN 世界取得 `kendoGrid` 與 `kendoDropDownList`。`MutationObserver` 重掃重繪列（`odis.js` 約 1651、1785 行）。 | 同樣以 `data-field`、`data-speed-id` 找欄位；保留重繪監看與歸檔選取流程（`odis.js` 約 1610、1738 行）。`odis-main.js` 較精簡，主要處理歸檔彈窗。 | 主清單先依 `NTPC_SOD20` 路徑、頁籤與資料證據判斷；`ntpc-list-tools.js`、`ntpc-menu.js` 等拆成模組；編輯器流程中也見 Kendo 遮罩處理（`speed-flow.js`）。 | **可借用表頭／資料列分離的讀法、動態重掃及一次注入策略**；須實測苗栗欄名、列模型與分頁。 |
| DocNet／擬辦 | `edms-main.js` 進入同源多層 EIC／DocNet／`paraeditx.htm`／`jdoc.htm`，以 `TreeEditor`、`g_edit` 核心插入文字；`docs/TAINAN-SPEED30-GUIDE.md` 詳列 `td[name="本文"]`、`span[type="span_editable"]`。`edms.js` 掛載內嵌工具列並監看模式。 | `tainan-fill.js` 遞迴找可見的 `CurrOpn.htm #txtMemo` 或 `jdoc.htm #input_elem`；找 `擬辦：`／`說明：` 後用貼上事件、輸入事件填入，回讀結果並拒絕覆蓋已有文字；另能填檔號。`probe.js` 僅列結構標籤、欄位與少量關鍵字供探查。 | `speed-reader.js`、`speed-opinion.js`、`speed-flow.js` 分開讀取、意見與流程；入口是新北 `/Editor`，意見欄及控制項不同。 | **可借用「尋找可見框架→核對文號→檢查舊值→填入→回讀」流程**；DocNet 核心 API 與貼上事件都要在苗栗實機驗證。 |
| 簽辦、會辦與傳送 | `edms-main.js` 有新增便簽、檔號、決行層級、會辦單位、傳送下一關等流程；`edms.js` 可在條件下觸發自動傳送。 | `tainan-fill.js` 有「準備傳送」與特定範本自動傳送路徑；`edms-main.js` 尚有舊的會辦流程碼。README 表格又稱「決行層級、會辦尚未對接」，**文件與程式碼有落差**，不能據此宣稱完整可用。 | `ntpc-broker.js` 用同案文號、分頁／文件 ID、一次性 nonce、180 秒期限協調新開流程窗；`speed-flow.js` 核對收件者及原站回條，`ntpc-co.js`／`ntpc-route.js` 處理會辦與陳核。 | **借用流程狀態機、同案識別與失敗即停設計**。不得移植上游自動按正式送出／簽核的動作；苗栗版應停在人工確認。 |
| 歸檔 | `odis.js` 以 `DecisionDate` 的「決／決存」辨識候選，點 `a[data-speed-id="DecisionArchiveNotes"]`；`odis-main.js` 在 `form#NoteDecisionAndSendArchiveInfo` 對 Kendo `#DecisionType` 選存查並按 Save。`edms-main.js` 另有編輯區傳送歸檔路徑。兩者均可能完成正式歸檔。 | 相同清單歸檔架構，`odis-main.js` 僅保留彈窗欄位與送出；EIC 中仍有歸檔自動化。 | `ntpc-archive.js`、`ntpc-archive-ui.js`、`ntpc-archive-worker.js` 拆成單案／批次，核對文號、分類、案次、年限與回條；流程仍可能進行正式歸檔。 | **可借用候選清單、逐筆核對、欄位檢查、回條驗證與異常中止設計**；依本專案修訂後規範，不得無警訊靜默代送。自動歸檔須預設關閉，每次執行前跳出明確風險警訊並經使用者主動確認本次清單，且排除密件／併案／缺欄與異常案件。 |
| 附件與公告 | `file-viewer-hook.js` 攔截附件下載入口，`file-viewer.js` 對 `/SPEED30/ODManagerFileIO/Download/` 等端點讀取與預覽，`unzip.js` 處理壓縮包；`parser.js` 解析 PDF，`panel.js` 對接 XOOPS。 | 移除 `file-viewer.js`／`file-viewer-hook.js`／`unzip.js`；加 `bulletin.js` 從臺南教育公告頁擷取資料，含 ASP.NET `__doPostBack` 附件讀取；`panel.js` 有拖入 PDF／ZIP、貼文等入口。README 明言清單直接取臺南電子檔仍未對接。 | `ntpc-files.js`、`ntpc-downloads.js`、`ntpc-local-files.js` 區分站內附件、下載與本機另存；附件 URL 明確限同源及 `/SPEED30/`，核對文號／檔名／回應；另有 RPage 校網與 Gmail 模組。 | **PDF 解析、檔名清理、同案附件核對可抽成共用模組**；下載 URL、ZIP 結構、公告後台均須另做苗栗 adapter。預設只產生公告草稿。 |

`imshikar/docs/TAINAN-SPEED30-GUIDE.md` 對臺南 Kendo 雙表、`DocNumber`／`SubjectDisplay`／`Deadline`／`DecisionDate`、DocNet 巢狀 iframe 有具體紀錄，但這是**臺南站證據**。其指南末段將附件端點列為待研究；本次快照已有 `file-viewer.js` 實作，應以原始碼與實際環境再核對，不應把指南的待辦或 README 宣稱直接當成當前驗證結果。兩個臺南版的共同程式很多，差異應優先看 `tainan-fill.js`、`probe.js`、`bulletin.js` 與 imshikar 的附件預覽模組。

## 移植判斷與資安界線

- **可優先抽象重用**：頁面識別與 iframe 探索、Kendo 表頭對應、`MutationObserver` 防重複掛載、範本資料模型與匯入匯出、PDF 文字解析與無障礙 HTML 草稿、附件檔名正規化、任務的文號與期限核對。重用前仍需測試、授權聲明與處理不可信公文內容。
- **須改寫為苗栗 adapter**：`odm.tn.edu.tw`／`doc2-4.ntpc.gov.tw` 網址、`/EIC*`／`/Editor`、所有 `data-field`、`data-speed-id`、DocNet 物件、會辦人員選單、分類號／案次號、附件端點、XOOPS／RPage 表單。無法由共同使用 SPEED30 推定苗栗相同。
- **不得直接移植**：自動傳送下一關、決行／簽核、未經風險警訊與人工確認之靜默自動歸檔、校網正式發布、憑證視窗點擊、登入或 Session 操作。兩個臺南 manifest 均要求 `debugger`、`nativeMessaging` 且允許臺南校網網域；新北版有 `scripting`、`downloads`、`alarms` 與非苗栗網域。苗栗版按功能逐項申請最小權限，不使用 `debugger`、`all_urls`，不讀存 PIN、帳密或 Cookie。
- **訊息通道風險**：臺南程式多處以 `window.postMessage(..., '*')` 交接填入／歸檔命令；苗栗若確需 MAIN 世界橋接，應限制來源與 `origin`、對照文號及動作白名單，避免頁面上的其他腳本觸發高權限操作。
- **資料界線**：PDF、附件及草稿僅在本機按需處理；不將真實公文放入 Git、測試資料或外部 AI；登出或切換公文時清除記憶體暫存。正式行政行為一律由承辦人核對並親自操作。

## 苗栗待實機驗證清單

| 項目 | 要取得的證據／驗證方法 |
| --- | --- |
| 頁面與角色 | 於授權帳號下記錄苗栗清單、明細、編輯器、會辦、已決待歸頁的實際 URL、iframe 層次、同源限制及角色差異；只記結構與去識別化截圖。 |
| 清單 Kendo | 確認是否為 Kendo Grid、表頭與資料是否分表、實際 `data-field`／`data-speed-id`、排序與換頁後節點是否重建、文號與限辦日格式；測空清單及 Session 逾時。 |
| DocNet 與簽辦欄 | 核對有無 `EIC`、`DocNet`、`paraeditx.htm`、`jdoc.htm`、`g_edit`；區分文稿「擬辦」與個人簽核意見欄，測既有文字保護、儲存後回讀、取消與多框架情形。只在可撤銷的測試案件試填，不做正式送出。 |
| 檔號與會辦 | 查實分類號、案次號、保存年限、決行層級、會辦對象與流程狀態的來源及可見權限；避免推定值或以臺南／新北選項碼套用。 |
| 附件與 PDF | 確認可見附件的下載端點、HTTP 回應類型與權限、ZIP 內容、重名與中文檔名、主文 PDF 版面；不以公開樣本代替苗栗公文格式驗證。 |
| 歸檔及公告 | 僅觀察待歸檔標記與原站確認畫面，建立人工核對清單；苗栗校網後台另案確認，公告僅供草稿與預覽，不自動發布。 |

## 後續離線測試建議

以虛構公文建立清單雙表、重繪／換頁、同源多層 iframe、兩種擬辦位置、已有內容、附件成功／權限不足、Session 失效等情境；測試 adapter 的文號一致性、只填使用者確認的草稿、取消後零寫入、重複注入防護與絕不觸發最終送出。離線測試合格只能標為「模擬環境通過」，本節所有苗栗 DOM／流程仍標記 **[!] 待實機驗證**。
