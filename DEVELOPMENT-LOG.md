# 開發紀錄

## v1.3.3 正式打包與發佈（2027-01-01）

- 升版至 `1.3.3`，同步更新 `manifest.json`、`CHANGELOG.md`、`README.md`、`INSTALL.md`、`TODO.md`、`docs/STORE-SUBMISSION-GUIDE.md` 與版本斷言測試。
- 彙整本版更新：`Extension context invalidated` 重載失效防護、圖示型欄位與首頁登入偵測、決行歸檔註記與「送歸檔」拆離、選配「輔助自動歸檔（預設關閉＋風險警訊確認＋文號空值中止＋空清單連續兩次確認＋未確認移出暫停）」、以及本機 Ollama 創簽稿（公文本文・試用功能，與簽核意見欄嚴格分流）。
- 重新執行 `npm test` **23 項全部通過、0 失敗**；產出 `speed30-helper-miaoli-v1.3.3.zip`（869,473 bytes）、`store-assets/speed30-helper-miaoli-v1.3.3-store.zip`（830,246 bytes）及 `docs/SPEED30-Helper-Miaoli-Guide.pdf`，發佈 GitHub Release `v1.3.3`（隨附 `Miaoli-SPEED30-Updater.cmd`、`miaoli-helper.ico` 與 PDF 手冊）。

## 採納第二次程式審查 3 項建議（空清單雙重確認、創簽稿結果區隱藏與 DocNet 提醒）（2027-01-01）

依外部程式審查對 `ffcc87d` 之回饋修正：

1. **空清單須連續確認 2 次才算已移出**：`adapters/miaoli-speed30/workflow.js`（`waitForRowRemoval()`）讀到空陣列 `[]` 時須連續 `minEmptyHits`（預設 2 次）無遮罩且仍為空才回傳 `verifiedRemoved: true`；遇到遮罩、`null` 或目標文號再現立即歸零並依最後狀態精準回報 `grid-empty-unconfirmed`／`still-present`／`grid-unavailable`。`archive/archive.js` 補上 `grid-empty-unconfirmed` 提示文字。
2. **修正創簽稿 `#cResult` 隱藏與空白草稿覆蓋防護**：`content/compose-modal.js` 移除 `#cResult` 之 inline `style="display:flex;..."`，改至 CSS 並加 `#cResult[hidden]{display:none!important}`；`cFillBody` 與 `adapters/miaoli-speed30/editor.js`（`applyDocumentBodyConfirmed()`）同步阻擋空白草稿覆蓋原本文（僅「↩ 復原」傳入 `allowEmpty: true` 還原原本空白欄位）。
3. **DocNet 已有本文內容提醒**：`content/compose-modal.js` 當 `target.mode === 'jdoc' && existing.trim()` 時，於確認條明確提醒「目前已有內容、貼入將插在游標處且無法一鍵復原」。
- **測試結果**：`npm test` **23 項全部通過、0 失敗**。

## 自動歸檔 fail-safe 收緊（採納程式審查 4 項建議）（2027-01-01）

依外部程式審查對 `eb60762` 之回饋，於發佈前修正 4 項風險控管與文件一致性問題：

1. **彈窗讀不到文號一律中止**：`adapters/miaoli-speed30/workflow.js`（`executeAutoArchiveOne()`）改為 `!dialogDocNo || normDocNo(dialogDocNo) !== normDocNo(docMeta.number)`，空值／讀不到文號直接中止交由人工接管，不再跳過核對。
2. **清單讀不到不得誤判已移出＋未確認移出立即暫停**：`workflow.js` 新增 `waitForRowRemoval()`（輪詢最多 5 秒、避開遮罩，僅在 `readGrid()` 回傳有效陣列且已不含該文號時才回傳 `verifiedRemoved: true`；回傳 `null` 明確標示 `grid-unavailable`）；`content/runtime.js` 改呼叫此函式並移除 `readGrid() || []`；`archive/archive.js` 遇 `submitted && !verifiedRemoved` 立即暫停批次不再續送下一筆。
3. **決行欄嚴格分層判定**：`workflow.js` 收緊 `hasDecisionArchiveNote()` 僅接受明確歸檔註記完成／`決存`／`存查` 字樣；單純決行日期、`決`、`存`、`決行`、`已決行`、`決行歸檔` 拆為 `hasDecisionWithoutNote()`（`grid.js` 設 `archiveReady: false`、`inline-ui.js` 與 `popup/popup.js` 顯示「待確認註記」，仍可於待歸檔核對頁人工檢視但**禁止進入自動歸檔名單**）。
4. **同步 `README.md`**：更新人工確認原則與選配「輔助自動歸檔」說明（預設關閉、強制風險警訊與逐次確認、異常暫停、正式站彈窗待驗證），並同步測試數為 `23 項`。
- **測試結果**：`npm test` 全部通過（單元 19/19、離線模擬與 Playwright 端對端 4/4，合計 **23 項通過、0 失敗**）。

## 新增試用功能：本機 Ollama 創簽／創稿草稿產生與分段複製（2026-12-31）

依使用者需求，於既有本機 AI 面板新增兩項標示為「試用」之創簽稿任務（維持純本機端點、去識別化預覽、密件阻擋與零自動送出）：

- `speed30-helper/modules/ai/provider.js`：
  - 新增 `composeMemo`（「創簽草稿（試用：主旨／說明／擬辦）」）與 `composeLetter`（「創稿／函草稿（試用：主旨／說明／辦法）」）任務及對應提示詞（`composeLetter` 使用對外行文函稿立場；未提供之日期、金額、文號與法條要求以 `（請填寫）` 留白不得捏造）。
  - `buildPromptPayload()` 新增 `userBrief`（上限 600 字）並經 `redactWithReport()` 去識別化；新增 `parseComposeSections()` 解析 `主旨／說明／擬辦／辦法` 段落，`suggest()` 一併回傳 `sections`。
- `speed30-helper/background/service-worker.js`：`AI_SUGGEST` 轉傳 `userBrief`（限制長度 600 字）。
- `speed30-helper/content/inline-ui.js`：選擇 `composeMemo`／`composeLetter` 時顯示試用警示與 `#aiComposeBrief` 需求要點輸入框（即時更新去識別化預覽），結果區提供 `複製「主旨」`、`複製「說明」`、`複製「擬辦／辦法」`、`複製全文` 及既有 `帶入單欄預覽`；另順手補上 `unmountInlineUI()` 清除 `.speed30-archive-badge`。
- **重要修正（創簽稿專寫「公文本文」，徹底與右欄簽核意見欄拆離）**：
  - `modules/ai/provider.js`：拆出 `OPINION_AI_TASKS`（右欄簽核意見／核稿／摘要）與 `COMPOSE_AI_TASKS`（`composeMemo`／`composeLetter` 公文本文草稿）。
  - `adapters/miaoli-speed30/selectors.js`、`editor.js`：新增 `SELECTORS.documentBody`、`documentBodyCandidates()`、`getDocumentBodyText()` 與 `applyDocumentBodyConfirmed()`，僅偵測與寫入可編輯之「公文本文」區（DocNet `jdoc.htm`、可編輯 `.ContentEditor`、`Content`/`Body` 欄位），並**硬性拒絕** `#flow-opinion-input`、`#unit-opinion-input`、`#txtMemo`、`.comment-content`、`.aside` 等簽核意見欄。
  - `content/compose-modal.js`、`content/inline-ui.js`：將創簽稿獨立為 `#speed30-compose-modal` 專屬視窗（三欄版面入口置於頂部 `ul.nav.nav-list` 之 `AI 創簽稿(試用)`；右欄不再混入創簽稿選項）。無可編輯本文區時停用「帶入公文本文」改用分段複製；有可編輯本文區時僅帶入本文區並支援既有內容保護與一鍵復原。
- **測試結果**：`npm test` **22 項全部通過、0 失敗**（已驗證右欄下拉不含創簽稿、唯讀頁「帶入公文本文」停用且簽核意見欄維持空白、可編輯 `.ContentEditor` 帶入與復原時簽核意見欄仍完全空白）；真實 `gemma3:4b` 生成品質與苗栗正式站創簽稿本文編輯區 DOM 仍列 **[!] 待實機驗證**。

## 規範修訂：開放選配「輔助自動歸檔」（強制風險警訊與人工確認閘門）（2026-12-31）

依專案擁有者指示，修訂專案規定文件，將原先「一律禁止自動執行最終歸檔」調整為「**預設關閉，僅在跳出明確風險警訊並經使用者主動確認本次名單後，方得執行受控自動歸檔**」；其他正式行政行為（簽核、決行、發文、傳送會辦、校網公開公告）及資安底線（不讀 PIN／帳密／Cookie、不外送外部 AI、不使用 `debugger`/`all_urls`）維持不變。

- **風險控管條款（已統一寫入各規範）**：
  - 預設關閉，不得在未經同意情況下自動送出。
  - 每次執行前必須跳出明確風險警訊（提醒誤歸檔、難以撤回、影響正式公文狀態之風險，並列出本次筆數、文號、主旨與決行歸檔註記狀態），由使用者主動確認。
  - 僅限已完成「決行歸檔註記」且欄位完整之一般案件；密件／限閱、併案、缺欄、文號不符、表單欄位未完整帶入或驗證錯誤時，必須跳過或立即中止並交由人工接管。
  - 執行中須顯示進度並提供「立即中止」按鈕，執行後提供完成／跳過／失敗結果摘要。
- **已更新文件**：`AGENTS.md`、`REQUIREMENTS.md`、`REQUIREMENTS.md.txt`、`SECURITY.md`、`PRIVACY.md`、`TODO.md`、`docs/ARCHITECTURE.md`、`docs/PENDING-VERIFICATION.md`、`docs/02-reference-project-analysis.md`、`docs/STORE-SUBMISSION-GUIDE.md`。
- **現況與邊界**：已接續依新規範實作選配「輔助自動歸檔」模組並通過離線單元與 Playwright 模擬測試（`npm test` **22 項全部通過、0 失敗**）；苗栗正式站送歸檔彈窗 DOM 與實機撤銷機制仍列 `[!]` 待實機驗證，尚未重包新 ZIP 或發佈 Release。
  - **設定開關（預設關閉）**：`shared/storage.js`（`autoArchiveEnabled: false`）、`content/settings-modal.js`（`#mAutoArchiveDetails` 預設收合）、`options/index.html`、`options/options.js`（`#autoArchiveDetails` 預設收合）。
  - **風險名單分流與安全執行核心**：`adapters/miaoli-speed30/archive.js`（`partitionAutoArchiveCandidates()`、`buildAutoArchiveRiskLines()`、`normalizeAutoArchiveItem()`）、`adapters/miaoli-speed30/selectors.js`（`SELECTORS.archiveDialog` 候選選擇器，不含任何 test-only selector）、`adapters/miaoli-speed30/workflow.js`（`executeAutoArchiveOne()`：未通過確認直接拒絕；密件／併案／缺欄／未註記跳過；文號不符、必填欄位未帶入、驗證錯誤、遮罩逾時或收到中止立即停在原站視窗交由人工接管；不擅自猜測填寫未驗證的 Kendo 下拉值）。
  - **縱深防禦訊息通道**：`background/service-worker.js`（`EXECUTE_AUTO_ARCHIVE_ITEM`／`ABORT_AUTO_ARCHIVE` 嚴限 `archive/` 擴充功能內頁來源 `isArchivePageSender()`，並二次檢核 `settings.autoArchiveEnabled === true`、`riskConfirmed === true`、非密件、非併案、已完成註記）、`content/runtime.js`（即時重讀 live grid 二次核對文號與屬性，送出後核對是否自清單移出 `verifiedRemoved`，支援 `SPEED30_ABORT_AUTO_ARCHIVE`）。
  - **風險警訊確認視窗與批次 UI**：`archive/index.html`、`archive/archive.js`（純 DOM `textContent` 建構防 XSS；`#riskModal` 列出風險警訊、合格／跳過清單與強制同意核取方塊，未勾選不可送出且每次結束自動歸零，支援 `Esc` 取消、執行中進度條與「立即中止」及完整執行摘要）。
- **重要修正（區分「決行歸檔註記」與「送歸檔」）**：依使用者指正，原先將 `a[data-speed-id="DecisionArchiveNotes"]` 及 `form#NoteDecisionAndSendArchiveInfo`（「決行歸檔註記」前置步驟）誤當成「送歸檔」，已於 `selectors.js`、`workflow.js`、`archive.js` 與 `archive/archive.js` 全面拆離並加入 `DECISION_NOTE_ACTION_RE` 硬性排除；`findArchiveAction()`／`findToolbarArchiveAction()`／`executeAutoArchiveOne()` 現僅鎖定真正的「送歸檔」候選按鈕與表單（`SendToArchive`／`傳送歸檔`／`送至歸檔`），並以測試斷言 `__wrongNoteClicked === false`。苗栗正式站實際「送歸檔」按鈕與確認視窗 DOM 仍待實機提供去識別化結構 `[!]`。

## v1.3.2 補充修正：擴充功能重載失效（Extension context invalidated）全面防護（2026-12-31）

針對 Chrome 錯誤回報 `shared/storage.js:68`（`Uncaught (in promise) Error: Extension context invalidated.`）：

- **原因分析**：
  - 在 Chrome MV3 中，擴充功能重新載入或更新時，已開啟的舊 SPEED30／校網分頁內殘留舊版內容腳本，後續呼叫 `chrome.storage.*` 或 `chrome.runtime.*` 即拋出 `Extension context invalidated.`。
  - 在 `v1.0.11`（`2abe80f`）中 `shared/storage.js:68` 正是 `getSettings()` 內的 `chrome.storage.local.get(SETTINGS_KEY)`；Chrome 錯誤檢視器保留舊堆疊行號並讀取磁碟上最新檔案，因此目前 `v1.3.2` 畫面會對準 `getSchoolWebDraft()` 第 68 行。此外，現行 `v1.3.2` 之 `shared/storage.js` 亦尚未封裝失效防護。
- **修正內容**：
  - `speed30-helper/shared/storage.js`：統一匯出 `isContextInvalidatedError()` 與 `isExtensionContextInvalidated()`，並封裝 `safeStorageGet()`／`safeStorageSet()`／`safeStorageRemove()`。讀取類與 `setDetectedThemeHex()`／過期草稿清理遇到失效時安全回傳預設值（不產生未捕捉 Promise 拒絕）；`setSettings()`、`setTemplates()` 等使用者手動儲存函式則維持拋出失效錯誤，避免介面假報「儲存成功」；非失效之真實錯誤照常拋出。
  - `speed30-helper/content/runtime.js`：改共用上述判定函式，新增 `safeSendMessage()`（捕捉同步與非同步失效）與完整 `teardown()`（清除 `timer`、停止 `MutationObserver`、移除 `navigation`／`popstate`／`hashchange` 監聽並卸載 UI）。
  - `speed30-helper/content/inline-ui.js`、`speed30-helper/content/settings-modal.js`：改共用失效判定函式；`inline-ui.js` 於失效時停止掛載並以 `try/catch` 保護範本 `useCount` 更新；`settings-modal.js` 保護 `ensureFrame()` 的 `chrome.runtime.getURL()` 呼叫。
  - `speed30-helper/modules/theme/detect.js`：以 `try/catch` 保護 `chrome.storage.onChanged.addListener()` 註冊。
- **測試結果**：新增 `storage.js` 失效防護單元測試（涵蓋同步／非同步失效、過期草稿清理、假成功防護及真實錯誤透傳），`npm test` **21 項全部通過、0 失敗**。尚未重包 `v1.3.3` ZIP 與發佈 Release；正式站分頁重載實測待確認。

### 同步補強：圖示型密件／類別／速別／併案辨識與首頁登入偵測（2026-12-31）

依使用者提供之苗栗 SPEED30 首頁結構（僅取通用 CSS 類別與元件 ID，**未寫入任何真實帳號、姓名、學校代碼、Token 或雜湊網址**）：

- **資安邊界維持**：依 `AGENTS.md`／`REQUIREMENTS.md`，仍**不實作自動執行最終歸檔**，正式送歸檔維持人工確認。
- **已修正**：
  - `speed30-helper/adapters/miaoli-speed30/grid.js`：支援純圖示欄辨識（`.gi-permission-secret` 密件、`.gi-doc-*` 公文類別、`.gi-urgency-*` 速別、`.gi-combine` 併案），避免正式站無文字圖示造成密件漏標或公文類別缺漏。
  - `speed30-helper/adapters/miaoli-speed30/archive.js` 與 `speed30-helper/archive/archive.js`：`checkArchive()` 新增 `warnings`（密件／限閱、併案公文提醒）並顯示／複製於人工核對頁。
  - `speed30-helper/adapters/miaoli-speed30/selectors.js`：`SELECTORS.auth` 補上 `#HomeIndex`、`#WaitForSendToArchiveDetail`、`#ToDoCaseHandling`，讓進入首頁即正確記錄登入檢查時間（不注入多餘工具條）。
- **待補結構**：尚未取得「待歸檔清單頁（`WaitForSendToArchiveDetails`）」與「送歸檔確認彈窗」之去識別化 HTML，取得後可規劃半自動預檢與高亮停在最終確認鍵前之輔助流程。
- **測試結果**：`npm test` **21 項全部通過、0 失敗**。

### 同步補強：決行歸檔註記辨識與「開啟下一筆安全待歸檔」流程（2026-12-31）

依使用者說明「待辦區的公文只要決行歸檔註記完成之後都可以送歸檔」，並嚴格遵守 `AGENTS.md`／`REQUIREMENTS.md` **不自動執行最終歸檔**規範：

- `speed30-helper/adapters/miaoli-speed30/workflow.js`：新增 `hasDecisionArchiveNote()`（支援 `決`、`決存`、`存查`、`決行`、`已決行`、`待歸檔`、`送歸檔`、`註記完成` 及日期格式，並排除 `未決`／`退回`／`-`），與 `findArchiveAction()`／`openArchiveDialog()`（候選 `a[data-speed-id="DecisionArchiveNotes"]` 等開啟入口，且以正規表達式硬性排除 `確定`／`送出`／`儲存`／`Save`／`Submit`／`Confirm` 等最終確認按鈕）。
- `speed30-helper/adapters/miaoli-speed30/grid.js` 與 `archive.js`：新增 `archiveReady` 與 `hasArchiveLink` 判斷（不保存網址或 Token）。
- `speed30-helper/content/runtime.js`、`background/service-worker.js`：支援 `preferArchive: true` 優先開啟歸檔註記／送歸檔視窗（未偵測到時安全退回開啟公文畫面），並回傳 `action: 'archive-dialog' | 'document'`。
- `speed30-helper/archive/index.html`、`archive/archive.js`：新增「開啟下一筆安全待歸檔」按鈕，自動跳過缺欄、密件與併案案件，開啟後即停在原站視窗等待人工點擊最終確認鍵。
- **後續強化（同日）**：
  - `workflow.js`：擴充 `hasDecisionArchiveNote()` 完成態樣（`存`、`決行存查`、`決行歸檔`、`已存查`、`已註記`、`歸檔註記完成`、`決行歸檔註記完成`、`可送歸檔` 與 `(線)`/`(紙)` 註記等），新增 `isDecisionPending()`、`isArchiveStatusText()` 與統一判定 `isArchivableDoc()`，嚴格排除 `未決`、`尚未註記`、`未完成`、`免歸檔`、`不歸檔`、`待歸檔註記`、`待決行`、`陳核中`、`退回` 等未完成／否定語意；只要決行歸檔註記完成，待辦區公文不論原狀態（如 `辦理中`／`待辦`）一律歸類為可送歸檔。
  - `workflow.js`、`runtime.js`：新增 `findToolbarArchiveAction()`、`selectSingleGridRow()` 與 `openArchiveDialogAsync()`，除了列內連結外亦支援清單上方工具列 `a[data-speed-id="DecisionArchiveNotes"]`（自動單選該列、等待解除 `k-state-disabled`/`disabled` 後**僅點擊開啟視窗**，絕不觸發彈窗內表單填入或任何確定／送出／儲存按鈕）；`runtime.js` 非同步 `onMessage` 分支補上 `return true;`。
  - `grid.js`、`inline-ui.js`、`popup/popup.js`：純圖示 `決` 欄支援讀取 `title`/`aria-label`/`data-original-title` 並排除單純按鈕名稱（如「決行歸檔註記」）；待辦區清單列新增低干擾「可送歸檔」徽章（`.speed30-archive-badge`，且 `cellOwnText()` 過濾徽章不污染讀取）；工具條與 Popup 統計及清單副標同步顯示可送歸檔狀態。
  - `adapters/miaoli-speed30/archive.js`、`archive/index.html`、`archive/archive.js`：`checkArchive()` 新增檢查未確認決行歸檔註記風險；核對頁改用 `isArchivableDoc()` 篩選並區分「決行註記完成・可送歸檔／請留意風險／待確認決行註記」，「開啟下一筆安全待歸檔」支援優先從勾選項目挑選且避免重複開啟已開未核對案件，新增「重新讀取清單」按鈕與剪貼簿複製回饋。
- **測試結果**：`npm test` **21 項全部通過、0 失敗**（含驗證 `辦理中 + 決行歸檔註記完成` 納入可送歸檔、純圖示按鈕提示不誤判、工具列單選解除 `k-state-disabled` 開啟視窗且不觸發 `#mockFinalArchiveSave`）；苗栗正式站 `DecisionArchiveNotes` 實際屬性仍列 **[!] 待實機驗證**。

## v1.3.2 動態跟隨公文系統主題顏色與自選色票（2026-12-31）

依使用者回饋「在個人設定更換主題顏色時，小助手原本的視窗仍維持藍色不協調」，全面導入動態主題 CSS 變數：

1. **原站主題色自動偵測與調和配色（`modules/theme/detect.js`、`shared/storage.js`）**
   - 自動自 SPEED30 原站表頭、選中頁籤、主按鈕與 CSS 變數取樣有效主題色（自動濾除白／灰／透明），動態計算 `--s30-primary`、`--s30-primary-hover`、`--s30-soft`、`--s30-border`、`--s30-text`、`--s30-on-primary` 並確保對比可讀性。
2. **全介面同步換色與即時預覽（`content/inline-ui.js`、`content/settings-modal.js`、`assets/app.css`、`popup/`、`options/`、`converter/`、`archive/`）**
   - 個人設定新增「視窗主題顏色」（預設 `自動跟隨公文系統主題`，另提供 7 種手動色票），下拉切換立即預覽整頁換色，儲存後透過 `storage.onChanged` 同步套用至工具條、同頁整合視窗、內嵌 iframe 與 Popup。
3. **測試與發佈**
   - `npm test` **20 項全部通過、0 失敗**（新增主題色單元測試＋Playwright 驗證原站綠表頭自動跟隨與手動切換紫色即時換色）。
   - 重新產出 `v1.3.2` 圖文手冊 PDF、本機包與商店專用包，並發佈 GitHub Release `v1.3.2`。

## v1.3.1 前端版本更新一鍵下載桌面更新小助手（建立石虎捷徑）（2026-12-31）

依使用者回饋「程式中的版本更新是否也可建立桌面更新小助手」，在遵守 Chrome/Edge 瀏覽器安全沙盒（禁止擴充功能靜默寫入桌面並執行系統命令）的前提下，將前端更新體驗簡化至單次點擊下載：

1. **版本檢查與桌面更新小助手直連整合（`modules/update/checker.js`、`background/service-worker.js`）**
   - `parseReleasePayload` 同步解析並白名單驗證 Release Assets 中的 `Miaoli-SPEED30-Updater.cmd`（`updaterUrl`），零新增任何瀏覽器權限。
2. **前端四入口同步新增「下載桌面更新小助手」按鈕（`popup/`、`content/settings-modal.js`、`options/`、`content/inline-ui.js`）**
   - 老師無論在 Popup、同頁「設定與範本」、選項頁或清單頁新版綠色橫幅，皆可直接點 1 下下載 `Miaoli-SPEED30-Updater.cmd`，點兩下即自動更新並在桌面建立苗栗石虎油桐花 `.ico` 圖示捷徑「更新苗栗公文小助手」。
3. **測試、PDF 手冊與發佈**
   - `npm test` **19 項全過**；同步更新 8 頁圖文手冊 PDF（`v1.3.1`）、打包 `speed30-helper-miaoli-v1.3.1.zip` 與商店專用包 `store-assets/speed30-helper-miaoli-v1.3.1-store.zip`，發佈 GitHub Release `v1.3.1`（隨附 `Miaoli-SPEED30-Updater.cmd`、`miaoli-helper.ico` 與 `SPEED30-Helper-Miaoli-Guide.pdf`）。

## v1.3.0 公文編輯頁原廠原生風三欄無縫融合 UI 改版（2026-12-31）

依使用者提供之實機 `畫面3.png` 與去識別化 Editor 診斷結構（`div.header.priority-nav > ul.nav.nav-list`、`div.aside > .right-panel-wrapper`、`div[data-speed-action="InsertOpinion0..4"]`），徹底重構 Editor 畫面整合方式：

1. **零遮擋雙落點原生嵌入（`content/inline-ui.js`）**
   - 頂部原站功能列右側留白（`ul.nav.nav-list` 尾端）以原站同款 `li.sg-btn.sg-btn-default` 掛入 `轉公告／日曆`、`整理附件`、`小助手設定`，高度 33px 與樣式完全融合；離開或登出自動移除。
   - 右欄「發表意見」區偵測可見 `InsertOpinion0` 列（或 `.aside .comment-content`），將緊湊型 `#speed30-inline-bar[data-dock="aside"]` 直接嵌在意見框正下方，中間公文閱讀區 100% 零遮擋；若遇無三欄結構之頁面自動退回傳統頂部模式。
2. **右欄前手簽核與左欄附件讀取補強（`adapters/miaoli-speed30/document.js`）**
   - 新增掃描 `.aside .right-panel-wrapper` 歷史簽核卡片之 `擬：…` 意見（排除自身輸入框與密件），並補強左欄 `來文附件 / 參考附件` 清單擷取。
3. **Windows 單檔桌面一鍵安裝／更新工具與石虎 `.ico`（`tools/Miaoli-SPEED30-Updater.cmd`、`speed30-helper/assets/icon.ico`、`.gitattributes`）**
   - 建立純明文單檔 Polyglot `.cmd`（CRLF 換行、UTF-8 無 BOM），實機經 `cmd /c` 通過「全新下載安裝＋備份自身＋建立桌面石虎捷徑『更新苗栗公文小助手』」與「已最新版免重複下載」兩連測，並上架至 GitHub Release `v1.3.0` 納入 `README.md` 與 `INSTALL.md` 首選安裝方式。
4. **完整 8 頁圖文安裝與操作說明書 PDF（`docs/SPEED30-Helper-Miaoli-Guide.pdf`、`tools/capture-manual-screens.mjs`、`tools/build-user-manual-pdf.mjs`）**
   - 以離線虛構模擬畫面補拍設定視窗、Popup 與安裝步驟圖解，並用 Playwright Chromium 產出 8 頁 A4 完整圖文 PDF（含封面、目錄、6 章操作畫面說明與常見問題排除），經逐頁目視檢查排版無誤後推送至 GitHub 儲存庫並掛載至 Release `v1.3.0`。
5. **測試、商店截圖與發佈**
   - `tests/extension.test.mjs` 新增實機同款三欄融合版面測試，`npm test` **19 項全過**；同步以新三欄介面重拍 `store-assets/screenshot-2-editor-1280x800.png`，打包 `speed30-helper-miaoli-v1.3.0.zip` 與 `store-assets/speed30-helper-miaoli-v1.3.0-store.zip`，發佈 GitHub Release `v1.3.0`。

## v1.2.4 本機 AI 智慧自動判斷「自行擬稿／核稿把關」與單則批示帶入（2026-12-31）

依使用者回饋「核稿應先看組長擬稿內容再判斷如擬或補充，且本機 AI 應自動判斷切換自行擬稿或核稿批示」，完成以下升級：

1. **AI 智慧自動判定引擎（`modules/ai/provider.js`）**
   - 新增 `AI_TASKS.auto`（預設）與純函式 `resolveAiMode()`、`extractDraftOptions()`：主任／校長有前手擬稿時自動進入「主管核稿把關」，無前手擬稿時自動進入「自行擬稿」，無需手動切換。
   - 核稿把關強制兩段式輸出（`【核稿判斷】`＋`【建議批示】`），實測本機 `gemma3:4b` 可精準抓出「來文限期填報＋派員但組長僅寫存查」之漏辦風險，並校準務實判斷避免對完整擬稿過度吹毛求疵。
2. **組長擬稿可見／可編輯欄與單則批示一鍵帶入（`content/inline-ui.js`）**
   - 主管層級打開本機 AI 面板即顯示「前手／組長已擬辦內容」欄位（有偵測自動帶入，未偵測可手動貼上，輸入或清空時即時自動切換模式）。
   - 生成結果自動拆解為「帶入第 1 則／第 2 則／第 3 則」按鈕，點一下只將乾淨批示句送入頁內確認條。

**測試與發佈**
- `npm test` **19 項全部通過、0 失敗**；打包 `speed30-helper-miaoli-v1.2.4.zip` 與商店專用包 `store-assets/speed30-helper-miaoli-v1.2.4-store.zip`，發佈 GitHub Release `v1.2.4`。

## v1.2.3 主任／校長「如擬／補充」核稿模式與本機 AI 實機優化（2026-12-31）

依使用者實機回饋，完成以下行政體驗與本機 AI 深度優化：

1. **主任層級以上核稿／批示模式（`modules/templates/templates.js`、`adapters/miaoli-speed30/document.js`、`content/inline-ui.js`）**
   - 新增 `isSupervisorRole(role)` 與專屬 `SUPERVISOR_REVIEW_TEMPLATES`（主任：`如擬`、`如擬陳核`、`如擬並依限辦理`、`如擬請會辦`、`如擬並補充留意`；校長：`如擬`、`准予辦理`、`閱`、`發`）。
   - 新增唯讀 `readPriorOpinions()` 偵測頁面簽核歷程或前手組長擬辦文字（密件不讀取）；主任以上開啟 Editor 時若偵測到前手已擬辦即自動切入核稿模式，並提供工具條一鍵於「核稿／批示」與「自行擬辦」切換。
2. **本機 AI 核稿提示詞、純 CPU 提速與 UI 回饋修正（`modules/ai/provider.js`、`content/settings-modal.js`、`content/inline-ui.js`、`content/runtime.js`）**
   - 本機 AI 依角色動態切換主任／校長核稿指令（不重寫整段擬辦，以如擬與精要補充為主），並將前手意見一併去識別化帶入。
   - 依純 CPU 實機 `gemma3:4b` 測試結果調高超時至 120 秒、加入 `num_ctx: 2048` / `num_predict` / `keep_alive: 15m` 與即時等待讀秒；將連線測試結果框與「儲存並套用本機 AI」按鈕直接置於按鈕正下方；補上重載後舊分頁 `Extension context invalidated` 友善中文提示與重整鍵。

**測試與發佈**
- `npm test` **19 項全部通過、0 失敗**；打包 `speed30-helper-miaoli-v1.2.3.zip` 與商店專用包 `store-assets/speed30-helper-miaoli-v1.2.3-store.zip`，發佈 GitHub Release `v1.2.3`。

## v1.2.2 苗栗石虎油桐花專屬圖示與每日自動更新通知（2026-12-31）

依使用者回饋「已安裝舊版如何通知更新，並更換與苗栗相關之 ICON」，完成以下升級：

1. **苗栗專屬圖示全套換裝（`speed30-helper/assets/icon16|32|48|128.png`、`tools/build-icons.mjs`）**
   - 設計苗栗石虎抱公文紙、五瓣白油桐花與山城層巒意象之圓角扁平圖示，自動精準去白邊並輸出 `16/32/48/128/300/512` 透明底 PNG，同步更新 `manifest.json`（`icons` 與 `action.default_icon`）及 `store-assets/` 商店素材。
2. **低干擾每日自動更新提醒（`background/scheduler.js`、`background/service-worker.js`、`content/inline-ui.js`、`popup/popup.js`、`content/settings-modal.js`、`options/`）**
   - 新增每日一次（24 小時節流）唯讀 GitHub 公開版本檢查；有新版時顯示工具列綠色 `NEW` 角標、同版本僅發送一次桌面通知（點通知直開官方更新頁）、並於清單工具條下方顯示可略過之柔和更新橫幅；使用者可隨時於設定關閉自動提醒。
   - 同步更新 `PRIVACY.md`（清楚揭露每日公開版本檢查與關閉選項）與 `docs/STORE-SUBMISSION-GUIDE.md` 至 v1.2.2。

**測試與發佈**
- `npm test` **19 項全部通過、0 失敗**（新增多尺寸圖示檢核、模擬新版橫幅自動顯示與一鍵略過測試）。
- 於本機實際安裝 Ollama v0.40.26 與 **`gemma3:4b`** 模型並設定 `OLLAMA_ORIGINS=chrome-extension://*`，實機驗證本機連線、CORS 標頭與虛構公文推論；依實測結果強化 `modules/ai/provider.js` 為「受文學校端」立場提示詞（禁用「貴校／本府」來文機關口吻、設定低溫 `temperature: 0.25` 並自動去除 Markdown 粗體符號），重測兩份虛構公文皆產出乾淨道地之學校擬辦草稿。
- 重新打包 `speed30-helper-miaoli-v1.2.2.zip`（本機解壓用）與 `store-assets/speed30-helper-miaoli-v1.2.2-store.zip`（Edge／Chrome 商店專用），並更新 GitHub Release `v1.2.2`。

## v1.2.1 前端版本更新檢查按鈕與 Windows 一鍵下載更新工具（2026-12-31）

依使用者回饋「針對資訊能力較弱的老師提供更方便安裝方式，並於前端提供版本更新按鈕」，實作以下功能：

1. **唯讀版本更新檢查模組與服務（`modules/update/checker.js`、`background/service-worker.js`）**
   - 支援語意化版本比對、官方 GitHub 網址白名單（嚴格限定 `https://github.com/mihozip/miaoli-speed30-helper/`）與 8 秒逾時保護；以 `credentials: 'omit'` 查詢公開 Releases API，**不新增任何額外權限、不傳送任何公文或個人資料**。
2. **前端「檢查版本更新」按鈕（`popup/`、`content/settings-modal.js`、`options/`）**
   - 於 Popup、同頁整合視窗「個人設定」及選項頁皆提供「檢查版本更新」按鈕；發現新版時直接提供一鍵下載最新 ZIP 按鈕與 3 步驟白話更新指引（設定與範本保留）。
3. **Windows 免管理員一鍵安裝／更新腳本（`tools/install-or-update-windows.bat`、`tools/install-or-update.ps1`）**
   - 自動下載最新官方 ZIP、驗證含 `manifest.json` 後更新至固定目錄 `%LOCALAPPDATA%\SPEED30-Helper\speed30-helper`，自動複製路徑到剪貼簿並開啟資料夾。

**測試與發佈**
- `npm test` **19 項全部通過、0 失敗**。
- 打包 `speed30-helper-miaoli-v1.2.1.zip` 並發佈 GitHub Release `v1.2.1`。

## v1.2.0 苗栗縣學校集中化網站（ssin.mlc.edu.tw）公告草稿介接與合規檢查（2026-12-31）

依《苗栗縣學校集中化網站學校端操作手冊（1091221）》與使用者提供之去識別化「新增消息（`/Manage/NewsData/AD_Data.php`）」空白表單結構，完成苗栗校網公告整備與按需授權介接：

1. **校網合規檢查與純文字草稿模組（`modules/announcement/schoolweb.js`）**
   - 針對校網四大強制檢核實作即時檢查：檔名須含中文字（自動產生補中文建議檔名）、單檔上限 10MB、允許副檔名白名單、Office 檔案強制配對 ODF（`doc/docx -> odt`、`xls/xlsx -> ods`、`ppt/pptx -> odp`）。
   - 將民國／西元公文期限或含時間尾碼之活動日期（如 `115年12月31日 14:00`）安全轉為西元 `YYYY-MM-DD`，並輸出對齊 `#News_Content` 之純文字公告分段格式，過濾危險網址協定。
2. **苗栗校網 Adapter 與按需授權動態註冊（`adapters/miaoli-schoolweb/`、`background/service-worker.js`、`manifest.json`）**
   - `manifest.json` 採最小權限升級：新增 `scripting` 並於 `optional_host_permissions` 加入單一校網網域 `https://ssin.mlc.edu.tw/*`；未經使用者主動授權前完全不註冊校網腳本。
   - 背景服務新增 `SET_SCHOOLWEB_DRAFT`（密件強制拒絕、存 `storage.session` 30 分鐘自動失效並隨登出清空）、`GET_SCHOOLWEB_DRAFT`、`CLEAR_SCHOOLWEB_DRAFT`、`GET_SCHOOLWEB_BRIDGE_STATUS`、`SYNC_SCHOOLWEB_BRIDGE`、`OPEN_SCHOOLWEB_NEWS`。
   - 校網「新增消息」頁提示條（`#speed30-schoolweb-bar`，Shadow DOM 隔離）預設以安全「內部」範圍帶入，自動填入 `News_Title`、`#News_Content`、`#News_Range`、`#News_OffDate`、多筆相關連結（自動點擊 `#AddNew` 補列）與比對 `#JobName`，支援既有內容覆蓋確認條與「↩ 復原」，**絕不觸碰 `authenticity_token`、30 分鐘登出倒數與「確定新增（`.BtnAdd`）」按鈕**。
3. **整合轉換器、同頁設定、離線模擬校網頁與自動化測試**
   - 於 `converter/index.html`、`converter/converter.js` 整合校網整備卡片、即時合規檢查、同頁按需授權切換與「暫存草稿並開啟苗栗校網」；於 `content/settings-modal.js` 與 `options/` 同步顯示與管理校網授權狀態。
   - 建立純虛構、去識別化離線模擬校網頁 `simulator/schoolweb/Manage/NewsData/AD_Data.html`，並擴充單元測試、離線瀏覽器測試與未封裝擴充功能測試。

**測試與發佈**
- `npm test` **18 項全部通過、0 失敗**（其中修正了含時間尾碼之民國日期正規化問題）。
- 打包 `speed30-helper-miaoli-v1.2.0.zip` 並發佈 GitHub Release `v1.2.0`；實機校網 `ssin.mlc.edu.tw` 授權與表單帶入體驗列於 [docs/PENDING-VERIFICATION.md](docs/PENDING-VERIFICATION.md) 待實機驗證。

## v1.1.0 極簡直覺化介面大改版（2026-12-31）

依使用者回饋「目前使用不直覺，且開發者備註僅於版本資訊顯示即可」，徹底精簡並重構前端互動體驗：

1. **清單頁「零重複清單」＋ 原站到期徽章（`content/inline-ui.js`、`adapters/miaoli-speed30/grid.js`）**
   - 直接於原站「限辦日期」格內加上低干擾紅／橘／黃到期徽章（`已逾期`、`今日到期`、`三日內`），密件列標註唯讀 `密件`，且過濾徽章文字不污染欄位讀取。
   - 徹底移除重複的側邊／置中清單抽屜與外露的工程師 `欄位診斷` 按鈕；清單頁工具條只留 3 顆純人話按鈕：`轉公告／整理ZIP`、`待歸檔核對`、`設定與範本`。
2. **Editor 頂部「一鍵常用範本列」＋ 頁內預覽確認條與復原（`content/inline-ui.js`、`adapters/miaoli-speed30/editor.js`）**
   - 頂部直接攤開最推薦與常用的 4 顆範本按鈕（附 `更多範本 ▾`、`會辦`、`附件`、`轉公告／日曆`、`設定`；本機 AI 僅啟用時顯示；多意見欄時直接顯示目標下拉選單）。
   - 淘汰鎖定分頁的原生 `window.confirm()` 兩連跳，改以頁內預覽確認條處理：空欄顯示「確認填入／取消」，已有內容顯示黃色保護條「附加在後面／覆蓋原文／取消」，寫入後提供 **「↩ 復原」** 與範本檔號／決行對照提示。
3. **整併為唯一一套同頁整合視窗（`content/settings-modal.js`、`content/toolbar.js`、`content/runtime.js`）**
   - 合併為唯一一套四頁籤同頁視窗（`個人設定`、`簽辦範本`、`轉公告／整理ZIP`、`待歸檔核對`），全程零開新分頁；「本機 AI 擴充」與「問題回報／欄位診斷」均預設收合於設定頁折疊區。
   - 開發者署名（「苗栗縣永貞國小彭智標開發」）僅保留於有版本資訊之位置（`manifest.json`、Popup 版本標頭與公開文件）。

**測試與發佈**
- `npm test` **17 項全部通過、0 失敗**。
- 打包 `speed30-helper-miaoli-v1.1.0.zip` 並發佈 GitHub Release `v1.1.0`。
- 依使用者指示清理 GitHub 上 `v1.0.10`（含）以下之版本資料：刪除 GitHub Release 與遠端 Tag `v1.0.10`，並透過 `git rm --cached` 與 `.gitignore` 移除遠端版本庫中 `v0.4` 與 `v1.0.0`～`v1.0.10` 安裝包及備份追蹤；本機工作目錄內所有原始檔與歷次安裝包均完整保留未刪。

## v1.0.12 開發者版本備註（2026-12-31）

依使用者指示於版本資訊、介面頁尾／標題、`manifest.json`、`README.md`、`CHANGELOG.md`、`LICENSE` 及 GitHub Release 統一備註「苗栗縣永貞國小彭智標開發」。`npm test` 17 項全數通過，打包 `speed30-helper-miaoli-v1.0.12.zip` 並同步發佈 GitHub Release。

## v1.0.11 預設正中央左右雙欄大視窗與文號列快捷鈕（2026-12-31）

依使用者回饋「預擬辦畫面偏右、太窄不好辦理」，將工作面板預設位置改為畫面正中央寬敞左右雙欄大視窗（`980px × 84vh`，左欄公文清單、右欄主旨明細＋推薦範本＋擬辦草稿＋固定底部按鈕），點擊背景或按 `Esc` 可收合，仍保留一鍵於「置中大視窗／畫面右側／畫面左側」之間切換。另將公文列快捷鈕改置於「公文文號」右側留白處並解除儲存格截斷，避免被原站主旨單行省略號遮蔽。`npm test` 17 項全數通過，打包 `speed30-helper-miaoli-v1.0.11.zip` 並同步發佈 GitHub Release。

## v1.0.10 全功能單頁同頁整合視窗（零開新分頁）（2026-12-31）

依使用者回饋「所有的功能都在一頁中跳出，不要開新分頁」，將同頁彈窗升級為四合一整合視窗（`個人設定`、`簽辦範本`、`公文轉換／ZIP`、`歸檔核對`），包含內嵌工具條、工作抽屜（含轉公告／日曆）及瀏覽器 Popup 導覽連結皆優先於目前公文頁面內同頁跳出，不再另開新分頁。`manifest.json` 僅於限苗栗網域之 `web_accessible_resources` 增列 `converter/*`、`archive/*`、`assets/*`，零新增危險權限。`npm test` 17 項全數通過，打包為 `speed30-helper-miaoli-v1.0.10.zip`。

## v1.0.9 本機 AI 區塊預設收納並隱藏未啟用之 AI 按鈕（2026-12-31）

依使用者回饋「本機 AI 模型擴充（選配，預設關閉）預設收納，需要再展開以免造成老師困擾」，於同頁設定彈窗（`content/settings-modal.js`）與完整選項頁（`options/index.html`、`options/options.js`）皆將本機 AI 區塊改為預設收合之 `<details>` 折疊區（僅在已啟用或點擊時展開），並於 `aiEnabled === false` 時隱藏內嵌工具條與抽屜內的 AI 按鈕。`npm test` 17 項全數通過，打包為 `speed30-helper-miaoli-v1.0.9.zip`。

## v1.0.8 同頁跳出個人設定與範本管理彈窗（2026-12-31）

依使用者回饋「設定功能做成同頁跳出，不要另開新視窗」，新增 Shadow DOM 隔離之同頁設定 Modal，於公文頁面點選「設定與範本」或抽屜標頭「設定」皆直接在原頁中央跳出，儲存後即時套用免重新整理。

**本次完成事項**

1. **同頁設定與範本 Modal（`content/settings-modal.js`、`content/inline-ui.js`、`content/toolbar.js`、`background/service-worker.js`）**
   - 採 SPEED30 原廠藍白風設計，含「個人與本機 AI 設定」（職務、抽屜停靠側、本機 AI 開關／協定／端點／模型／session Token 與連線測試）及「簽辦範本管理」（新增、編輯、刪除、JSON 匯出與匯入）。
   - 支援按 `Esc`（優先關閉設定彈窗）與點擊遮罩關閉；登出或離開頁面時一併移除。保留既有 `options/index.html` 供瀏覽器擴充功能管理頁與初次本機權限授權使用。
   - 背景服務新增 `GET_LOCAL_AI_TOKEN`／`SET_LOCAL_AI_TOKEN`（僅限授權來源，存 `storage.session` 不落盤）。

**測試與打包**
- `npm test` **17 項全部通過、0 失敗**（新增驗證點擊內嵌工具條「設定與範本」不開新分頁、同頁跳出彈窗、儲存職務即時套用、阻擋外部 AI 端點、檢視 24 筆範本與 `Esc` 關閉）。
- 以 `python tools/build-package.py` 建立 `speed30-helper-miaoli-v1.0.8.zip`（保留 v0.4、v1.0.0～v1.0.7 安裝包）。

## v1.0.7 SPEED30 原生風內嵌工具條、公文列快捷鈕與苗栗表頭優先序修正（2026-12-31）

依使用者提供之苗栗 SPEED30（R3.0.32.0）待辦區介面版面結構與直覺化操作需求（去識別化結構參考，未將任何真實截圖寫入 Git 或安裝包），重構介面呈現方式為**直接嵌入公文頁面的原生風按鈕列**，並修正苗栗實機表頭欄位優先序。

**本次完成事項**

1. **SPEED30 原生風內嵌工具條與公文列快捷鈕（`content/inline-ui.js`、`content/toolbar.js`、`content/runtime.js`、`background/service-worker.js`）**
   - 新增 `#speed30-inline-bar`（Shadow DOM 樣式隔離），仿照苗栗 SPEED30 深藍膠囊（`#2c4f85`）與白底淡藍外框按鈕（`#cddceb`），自動嵌入於清單表格正上方或 Editor 頂部區，不再讓垂直書籤突兀貼附在右側捲軸。
   - 清單頁內嵌工具條提供：公文小助手抽屜開關、清單預擬辦（含即時筆數）、公文轉換／ZIP、歸檔核對、欄位診斷與設定與範本（透過 `OPEN_EXTENSION_PAGE` 白名單開啟）。Editor 頁提供：快速擬辦、常用範本、會辦核對、附件整理、轉公告／日曆、本機 AI 建議、欄位診斷與完整面板。
   - 在每筆公文列的主旨（或文號）儲存格內安全附加 `.speed30-row-actions`（不增減 `<td>`、不破壞 Kendo 索引、不污染主旨讀取），一般案件提供「預擬辦」與「讀明細」，密件列僅顯示「密件（不自動擷取）」。
   - 抽屜面板全面統一為 SPEED30 原廠藍白視覺；成功嵌入工具條時自動隱藏右側浮動書籤，登出或離開頁面時一併移除全部內嵌元素。
2. **苗栗 SPEED30 實機表頭欄位精度修正（`adapters/miaoli-speed30/grid.js`）**
   - 修正 `indexFor()` 為依候選優先順序比對並移除 `承辦單位`，避免左側「承辦單位」搶先覆蓋右側真正的「來文單位」。
   - 新增支援苗栗表頭短欄名：`文`（公文類別）、`速`（速別）、`密`（密等偵測 `restricted`）、`決`（決行歸類待歸檔）與排序符號 `↕` 清理。

**測試與打包**
- `npm test` **17 項全部通過、0 失敗**（新增苗栗 14 欄實機表頭測試與內嵌工具條／公文列按鈕端對端測試）。
- 以 `python tools/build-package.py` 建立 `speed30-helper-miaoli-v1.0.7.zip`（保留 v0.4、v1.0.0～v1.0.6 安裝包）。

## v1.0.6 本機 AI API 介接（Ollama／OpenAI 相容本機端點）與去識別化預覽（2026-12-31）

依使用者提出 AI API 介接需求，並嚴格遵守 `AGENTS.md`（不將真實公文傳送至外部 AI、最小權限原則）與 `REQUIREMENTS.md` 第九章，實作預設完全關閉之**本機 AI API 介接**，不對外部雲端 AI（如 OpenAI／Gemini）發起連線或儲存外部 API Key。

**本次完成事項**

1. **本機 AI Provider 與去識別化（`modules/ai/provider.js`）**
   - 支援 **Ollama 原生（`/api/chat`、`/api/tags`）** 與 **OpenAI 相容本機 API（`/v1/chat/completions`、`/v1/models`，適用 LM Studio／llama.cpp／vLLM，支援選填本機 Bearer Token）**。
   - `assertLocalEndpoint()` 嚴格鎖定 `localhost`／`127.0.0.1`／`[::1]`，主動拒絕任何外部雲端網域。
   - 強化 `redactWithReport()`：送出前自動遮罩身分證字號、手機、市話、電子郵件、10 碼文號與聯絡人姓名並回報遮罩數量。
   - 內建 6 種臺灣學校行政任務（擬辦意見、公文摘要、建議會辦、校網公告草稿、LINE 通知草稿、主管批示草稿），所有輸出皆固定標記 `isDraft: true` 與「AI 建議草稿」。
2. **可選本機權限、設定頁與側邊面板流程（`manifest.json`、`shared/storage.js`、`background/service-worker.js`、`options/`、`content/toolbar.js`）**
   - `manifest.json` 僅新增 `optional_host_permissions: ["http://127.0.0.1/*", "http://localhost/*"]`（平時零額外權限，僅使用者手動啟用本機 AI 時請求授權）；選填本機 Token 僅暫存於 `chrome.storage.session`，不落盤。
   - 設定頁新增本機 AI 開關、協定、端點、模型名稱與「測試本機模型連線」；側邊面板新增「AI 建議（本機）」，具備密件自動阻擋、送出前去識別化內容預覽與逐次確認，並保留填入擬辦欄前之既有內容保護與預覽確認。

**測試與打包**
- `npm test` **17 項全部通過、0 失敗**（含本機 HTTP 模擬 Ollama 與 OpenAI 相容 API 伺服器實測、個資去識別化驗證與外部網域阻擋測試）。
- 以 `python tools/build-package.py` 建立 `speed30-helper-miaoli-v1.0.6.zip`（保留 v0.4、v1.0.0～v1.0.5 安裝包）。

## v1.0.5 本機 ZIP／ODF 預覽、進階文字解析、Email／Google 日曆與範本對照卡（2026-12-31）

依使用者回饋持續補強與臺南版間可安全落地的實用功能；自動按下正式歸檔／自動傳送下一關／自動決行依現行 `AGENTS.md` 與 `REQUIREMENTS.md` 資安要求保留不實作，所有正式行政行為維持人工確認。

**本次完成事項**

1. **純原生本機 ZIP 解壓分揀（`modules/attachments/zip.js`）**
   - 使用瀏覽器內建 `DecompressionStream` 解壓 stored／deflate ZIP（零外部依賴，內建 200 MB 與 200 檔上限、UTF-8／Big5 檔名解碼、加密檔阻擋）。
   - 自動濾除 `.di`/`.sw` 電子交換檔與重複本文 PDF，區分本文與附件，並自動解析本文 PDF 欄位。
2. **本機頁內檔案安全預覽（`modules/preview/viewer.js`）**
   - 支援 PDF（以內建 PDF.js 逐頁 Canvas 渲染）、ODF（`.odt`／`.ods`／`.odp` 解壓 `content.xml` 以 DOM `textContent` 安全渲染，零 `innerHTML`）、以及常見圖片（ObjectURL 自動清理）。
3. **進階公文文字解析、Email 轉寄草稿與 Google 日曆（`modules/pdf/parse.js`、`modules/announcement/draft.js`、`modules/calendar/ics.js`、`converter/`）**
   - 支援「直接貼上公文純文字」、寬字距標籤（`主　旨：`、`開 會 事 由：`、`發 文 機 關：` 等）、開會通知單欄位與內文安全 HTTP(S) 網址自動擷取。
   - 新增純本機 Email 轉寄草稿（自動標註 `【最速件】`／`【速件】`、正規化全形逗號收件人、支援複製與 `mailto:` 草稿開啟，不自動寄出）。
   - 新增「開啟 Google 日曆」連結產生器（含活動地點與日期區間，由人工於 Google 日曆確認儲存）並強化 `.ics` 支援 `LOCATION:`。
4. **側邊工作面板「範本行政欄位對照卡」（`content/toolbar.js`）**
   - 套用含有分類號、案次號、決行層級或建議會辦單位的範本時，於面板顯示對照卡供承辦人人工核對輸入（不自動推定或送出）。

**測試與打包**
- `npm test` **16 項全部通過、0 失敗**。
- 以 `python tools/build-package.py` 建立 `speed30-helper-miaoli-v1.0.5.zip`（保留 v0.4、v1.0.0～v1.0.4 安裝包）。

## v1.0.4 側邊工作面板重構與清單頁預擬辦（2026-12-31）

依使用者回饋「右下角浮動面板視覺與操作不便、希望在清單列表（`https://od30.miaoli.gov.tw/SPEED30/#`）即可直接讀取公文內容並擬辦」，重構整個內嵌 UI 並打通清單預擬辦至 Editor 帶入流程。所有測試於離線模擬與 Playwright Chromium 未封裝載入環境通過（`npm test` 14 項通過、0 失敗），**苗栗正式站實機效果仍待驗證**。

**本次完成事項**

1. **全新可收合側邊工作面板（`content/toolbar.js`、`content/runtime.js`）**
   - 取代原右下角小方塊，改為視窗中上緣 40px 垂直書籤把手（預設收合不遮擋清單），展開後為 420px 寬、避開原站頂部 56px 導覽列的現代側邊工作抽屜卡。
   - 支援「靠右／靠左」一鍵切換（記憶於 `speed30Settings.panelSide`）、`Esc` 鍵快速收合、深色模式與清楚三頁籤分流（「清單預擬辦」、「簽辦輔助」、「附件與診斷」）。
2. **清單頁直接檢視明細與預擬辦帶入 Editor（`adapters/miaoli-speed30/document.js`、`workflow.js`、`selectors.js`、`shared/storage.js`、`background/service-worker.js`）**
   - 清單頁（含 `https://od30.miaoli.gov.tw/SPEED30/#`）即掛載預設收合之側邊書籤，展開可直接搜尋並點選可見頁公文卡片。
   - 支援「讀原站明細」（嘗試安全點擊原站 `a.page-slide-click` 並讀取可見滑出明細摘要，同時修正 `selectors.js` 避免 `[data-field=...]` 誤抓 Kendo 表頭 `<th>`）。
   - 支援在清單頁套用推薦範本並微調擬辦草稿，點「開啟公文並帶入草稿」將草稿暫存於 `chrome.storage.session`（30 分鐘有效、登出自動清除）並開啟原站公文；進入 Editor 後於面板頂部顯示核對橫幅，由使用者檢視原文後一鍵確認填入（維持不自動存檔／送出之資安底線）。若清單畫面已展開可見擬辦欄，亦提供「直接預覽填入」。

**測試與打包**
- `npm test` 14 項全數通過（新增清單預擬辦、原站明細讀取、Editor 帶入確認填入、左右停靠切換與 `Esc` 收合之未封裝擴充功能端對端驗證）。
- 以 `python tools/build-package.py` 建立 `speed30-helper-miaoli-v1.0.4.zip`（保留 v0.4、v1.0.0～v1.0.3 安裝包）。

## v1.0.3 苗栗 SPEED30 相容性強化（2026-12-31）

承接 v1.0.2（`eb8c6cf`）進度，優先強化苗栗 SPEED30 Editor 編輯畫面、DocNet 擬辦欄位、會辦、附件與待辦清單欄位辨識，並維持既有資安邊界與歷次安裝包備份。所有新增功能皆通過離線模擬與未封裝擴充功能測試（`npm test` 14 項通過、0 失敗），**苗栗正式站仍待授權帳號實機驗證**。

**本次完成事項**

1. **待辦清單欄位辨識（`adapters/miaoli-speed30/grid.js`、`workflow.js`、`popup/popup.js`、`archive/archive.js`）**
   - 支援 Kendo Grid 鎖定欄（`.k-grid-header-locked` / `.k-grid-content-locked`）與捲動欄分離雙表結構，並支援多列合併表頭（`rowspan`/`colspan`）葉表頭展開。
   - 擴充 `data-field` 代碼與中文表頭候選（涵蓋 `SubjectDisplay`、`SourceDepartment`、`Deadline`、`DecisionDate`、`CaseType`、`DocNumber` 等），支援 `a[data-speed-id="docNumber"]` 文號抽取與民國 7 碼／斜線日期解析。
   - 新增 `DecisionDate`（「決／決存」）歸類為待歸檔（`archive`），並共用 `getGridRows()` 讓「在原站開啟」與可見列索引完全對齊。
2. **Editor 原函資訊與附件辨識（`adapters/miaoli-speed30/document.js`、`selectors.js`、`content/page-detector.js`）**
   - 支援 SPEED30 `/Editor` 的 `.desktop-title`（公文文號與「公文已決行」偵測）、`.ContentEditor`（主旨／開會事由、發文機關、速別、辦理期限、說明與密件標記阻擋）以及 DocNet 同源框架（允許 `/SPEED30/`、`/file_system/`、`/docnet/` 同源路徑，並以 `try/catch` 隔離跨源 iframe）。
   - 支援多種附件結構讀取：SPEED30 `.doc-item-info .doc-sub-list`（區分來文附件／參考附件並過濾上傳中項目）、附件 Kendo Grid（`FileNameDisplay` / `Description`）、DocNet `td[name="附件檔案"]` 與通用清單。
   - 頁面偵測支援 `/SPEED30/SUPERDESK/SUPERDESK/Editor` 與 `/EIC`（含尾斜線與子路徑），確保清單頁持續隱藏浮動工具列且僅於頂層 Editor 掛載一次。
3. **DocNet 與 SPEED30 擬辦欄位辨識（`adapters/miaoli-speed30/editor.js`、`content/toolbar.js`）**
   - 涵蓋新版 SPEED30 `#flow-opinion-input[contenteditable="true"]`（個人意見）、`#unit-opinion-input[contenteditable="true"]`（單位意見）、`.comment-content .active textarea`、DocNet `CurrOpn.htm #txtMemo`、`jdoc.htm #input_elem`（貼上事件與回讀驗證）及一般 `textarea`/`contenteditable` 欄位。
   - 新增優先序與多欄位選擇器：當畫面同時出現個人意見與單位意見（或意見欄與本文擬辦區）時，不再無聲失敗，而是預設優先鎖定最高優先級欄位並於工具列提供目標欄位切換。
   - 強化安全防護：檢查欄位所在文件與頂層頁面的已決行、唯讀與遮罩／密碼框狀態；`contenteditable` 正確處理 `<br>` 與空白容器並於寫入後回讀驗證；維持既有內容保護、預覽確認，絕不觸發任何存檔或送出。
4. **會辦核對、內嵌範本選單、去識別化診斷與轉換暫存（`adapters/miaoli-speed30/workflow.js`、`diagnostics.js`、`content/toolbar.js`、`background/service-worker.js`、`converter/converter.js`）**
   - 新增 `inspectCountersign()` 唯讀偵測原站「會辦」入口與會辦名單表單（處室、已選對象、順會／並會），工具列【快速會辦】整合範本建議會辦處室與複製清單，保留 100% 人工操作。
   - 工具列【常用範本】改為 Shadow DOM 內嵌選單取代 `prompt()`；【轉成公告】【加入行事曆】於非密件時透過 `chrome.storage.session` 一次性暫傳摘要欄位給轉換頁，讀取後立即清除，登出時一併清除。
   - 新增 `diagnostics.js` 遞迴同源框架結構診斷，嚴格區分純 ASCII 屬性遮罩與表頭短名稱、遮蔽 3 碼以上數字，絕不輸出主旨、本文、檔名、文號或人名；Popup 與 Editor 工具列皆可一鍵複製。

**測試與打包**
- 執行 `npm test`：14 項全部通過、0 失敗（含未封裝擴充功能於 Playwright Chromium 實測）。
- 以 `python tools/build-package.py` 建立 `speed30-helper-miaoli-v1.0.3.zip`（保留 v0.4、v1.0.0、v1.0.1、v1.0.2 安裝包）。

**下一步工作**
1. 於獲授權的苗栗 SPEED30 正式站，在待辦清單頁與 Editor 頁各點擊一次「複製欄位診斷」，確認去識別化輸出中的實際 `data-field`、表頭、`frameTree` 與意見欄位 `candidates`。
2. 依正式站回傳結構微調 `adapters/miaoli-speed30/selectors.js`、`grid.js`、`editor.js` 或 `document.js`（特別是 DocNet 實際寫入與原站附件下載端點）。

## AGY 接手紀錄（2026-12-31）

目前停在 master 的 v1.0.2 程式提交 `3317b6b`。載入目錄為 `speed30-helper/`，安裝包為 `speed30-helper-miaoli-v1.0.2.zip`。v0.4 基準為 `966fad1`。此輪僅記錄交接，未變更程式或重建安裝包。

**現場回饋**　使用者只確認舊版能讀到待辦數量及主旨。其餘欄位、篩選、排序、關注及簽辦工具曾回報無效。尚未收到新版清單與編輯頁的去識別化診斷，v1.0.2 未完成正式站驗收。

**已做修正**　v1.0.1 加入 Kendo 欄位代碼候選與「複製欄位診斷」。v1.0.2 將浮動工具列限定於 `/SPEED30/SUPERDESK/SUPERDESK/Editor`。清單頁仍讀取待辦，沒有浮動按鈕屬預期行為。上次 `npm test` 13 項通過，Editor 測試使用 Playwright 攔截請求並回傳虛構頁面，詳見 docs/TEST-REPORT.md。

**接續順序**

1. 依 AGENTS.md 讀取專案文件，核對 Git 狀態。優先確認新版由清單進入 Editor 時是否出現工具列、返回後是否消失。分別核對兩頁的「複製欄位診斷」，只使用去識別化結構。
2. 工具列未顯示時先查 `content/page-detector.js` 與 `content/runtime.js`。若顯示但不能填寫，核對 `adapters/miaoli-speed30/editor.js` 與 `selectors.js` 的同源框架及唯一可編輯欄位。清單缺欄則查 `grid.js` 與 `popup/popup.js`。上述路徑均相對於載入目錄。
3. 快速會辦目前只有人工操作提示，附件整理提供命名建議，原站附件下載與 DocNet 回寫尚未確認。其餘項目見 TODO.md 與 docs/PENDING-VERIFICATION.md。用虛構資料補回歸案例，執行 `npm test` 後再以 `python tools/build-package.py` 打包。不得將真實公文放入 Git 或外送 AI，正式行政操作保留人工確認。

日期：2026-12-31。所有 `[x]` 為離線模擬及單元測試結果，苗栗正式站未登入或驗證。

## 基準與研究

檢查工作目錄時無 Git 倉庫，只有 `AGENTS.md`、`REQUIREMENTS.md.txt` 及 v0.4 ZIP。建立 `TODO.md`，複製原 ZIP 至 `backups/`，解出原始碼，建立 Git 基準提交 `966fad1`。五個指定倉庫下載至 `references/`，未執行其安裝腳本。研究文件：`docs/01-existing-project-analysis.md`、`02-reference-project-analysis.md`、`03-reference-common-features.md`、`03-speed30-compatibility.md`、`04-development-roadmap.md`。

## v0.5

建立 `speed30-helper/manifest.json`、`background/`、`content/`、`shared/`、`adapters/miaoli-speed30/`。保留原手動背景探測、上下午檢查及提醒。改用 session 暫存摘要、Shadow DOM 工具列與 MutationObserver。單元及模擬頁測試通過；苗栗登入標記／端點待驗。

## v0.6

新增 `popup/` 可見頁清單、期限顯示、篩選、關注及複製。缺少資料顯示「尚未支援」。模擬站清單及翻頁測試通過；正式站全分頁總數待驗。

## v0.7

新增 `modules/templates/`、`options/` 及擬辦欄位保護。24 筆預設範本可匯入匯出；取消覆蓋不寫入，填入後不按儲存／傳送。測試通過；DocNet 多框架及會辦欄位待驗。

## v0.8

新增 `modules/pdf/`、`attachments/`、`accessibility/`、`announcement/`、`calendar/` 與 `converter/`。真實合成 PDF 在 Chrome 瀏覽器測試通過。首次測試發現 PDF.js 文件物件無 `destroy()`，改為依可用介面清理後回歸通過。公告僅草稿；校網後台 Adapter 保留不支援狀態。

## v0.9 與 v1.0

新增人工歸檔核對頁、受限的逐筆開啟及中止摘要；加入停用 AI Provider 介面。模擬站 24 筆虛構公文，可測 Session 過期。資安審查修正了登出暫存清理、開啟連結白名單及網址路徑紀錄。最終 `npm test` 13 項通過，包含未封裝擴充功能在 Playwright Chromium 的實際載入；正式環境與本機模型介接待驗。安裝包見根目錄 ZIP。

下一步：依 `docs/PENDING-VERIFICATION.md` 在獲授權的苗栗正式站取得去識別化 DOM 與欄位證據，優先核對登入、Kendo 清單及 DocNet 擬辦欄；每次調整 Adapter 後重跑測試。

## v1.0.1 使用者回饋修正

使用者回報正式站可讀取待辦數量與主旨，但其餘欄位、篩選及工具功能無效。檢查發現原 Adapter 主要靠固定表頭文字，且 Popup 在缺少狀態時仍顯示零筆。調整 `grid.js` 的 Kendo `data-field` 候選、直接儲存格映射與可見網格選取；調整 `popup.js` 為主動重新讀取、缺欄位顯示「尚未支援」並加入本機欄位診斷；`manifest.json` 開啟同源框架注入；`editor.js` 避免選到隱藏擬辦欄。回歸測試 13 項通過。新版在苗栗正式站的效果仍待使用者複驗，尤其是擬辦、會辦及附件。

## v1.0.2

依使用者提供的 Editor 路徑調整 page-detector、runtime 與 editor。修正清單誤掛並支援延遲載入的同源擬辦欄。13 項離線測試通過，待正式站複驗。
