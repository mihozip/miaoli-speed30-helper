# 桃園與臺中參考專案：共用功能及苗栗版取捨

研究日期：2026-12-31。僅依下列 Git 原始碼與文件作靜態檢視；未執行安裝腳本、未登入任何正式系統。桃園 `main`：`37e1889c4f73cdbe549327c850405310680cbe7d`；臺中 `taichung`：`83f236af2722ecaf25b3c6ea0a5e5ea1323e41ca`。來源：[桃園](https://github.com/cagoooo/tw-school-gongwen-autofill/tree/main)、[臺中](https://github.com/jung915st/tw-school-gongwen-autofill/tree/taichung)。

## 來源、授權與相依套件

- 兩份倉庫的 `LICENSE` 均載明 MIT，原作者著作權為「阿凱老師（桃園市龍潭區石門國民小學 / cagoooo）」。臺中 `taichung/README.md` 也註明改作自桃園版。若重用實質程式碼，發布包及第三方聲明須保留原 MIT 著作權與授權全文；臺中新增部分宜另列來源與 commit。此處僅完成研究，未複製程式到苗栗版。
- 兩份 `package.json` 相同：`pdfjs-dist` 鎖定 `6.5.438`，開發相依 `axe-core ^4.10.2`、`jsdom ^29.1.1`；`package-lock.json` 應作版本依據。`extension/vendor/pdf.min.js`、`pdf.worker.min.js` 為隨擴充功能發佈的 PDF.js 產物，`pdfjs-LICENSE.txt` 是 Apache-2.0；`tools/vendor-pdfjs.js` 說明由 pdfjs-dist 產生並檢查，重用時應保留授權、版本與來源說明。間接相依另有 MIT、BSD、ISC、CC0、BlueOak 等授權，正式引入前需逐項核對實際打包內容及 notices。此次未執行 `npm ci`、`tools/vendor-pdfjs.js` 或 `extension/native/install-converter.*`。
- 桃園 `extension/manifest.json` 為 MV3，申請 `storage`、`downloads`、`debugger`、`nativeMessaging`，網域限桃園 ODIS／EDMS 與校網。`extension/native/` 有選用 PowerShell／LibreOffice 轉檔元件。這兩個權限及 Native Messaging 不符合苗栗專案要求，不能照搬。臺中 `taichung/manifest.json` 只申請 `storage`、`downloads`，AI 服務為選用網域權限；仍需依苗栗最小權限原則重新審核。

## 桃園改造手冊：已完整閱讀的接點與限制

[桃園 `docs/ADAPTATION-GUIDE.md`](https://github.com/cagoooo/tw-school-gongwen-autofill/blob/main/docs/ADAPTATION-GUIDE.md) 全文分為模組盤點、四步改造、AI 輔助改造提示、商店上架及回饋。核心接點是「清單頁、編輯器、校網表單」；手冊所稱「超過 60% 通用」與「1 小時上線」是來源作者的估計，不是苗栗實測結果。

1. **網址與框架**：先盤點清單、編輯器、校網真正網址及巢狀 iframe，再設 `host_permissions`、`content_scripts.matches`。苗栗只能以 `https://od30.miaoli.gov.tw/SPEED30/*` 等經實機確認的最窄範圍開始，不推定桃園 `/USER/*`、`/LIB/*`、`DocEditorHome` 可用。
2. **清單 adapter**：核對分頁名稱及選中 class、各分頁表頭、開啟編輯器與下載本文／附件的方式、限辦日期、巢狀表格。手冊特別要求在分頁只改 class 時觀察 `attributes`，且僅從同表直屬標題列取欄位、排除包含子表的外層列。批示「如擬」必須看整句，帶條件或否定文字交人工判斷。
3. **編輯器 adapter**：核對新增便簽、檔號、決行層級、擬辦編輯器、會辦單位及流程按鈕。桃園 `edms.js`／`edms-main.js` 用隔離世界與 MAIN world 對接 ASP.NET Telerik，另提及 CKEditor 事件觸發。這是桃園技術選型，苗栗 SPEED30／DocNet／Kendo 元件需另行取證。跨網域交接的文號、時間限制及用後刪除可作設計參考，但不應持久化完整公文。
4. **校網 adapter**：桃園 `panel.js`、`nss.js`、`school-news-fab.js` 分別服務 XOOPS／NSS；手冊要求核對公告標題、編輯器、發布者、分類、下架日、附件欄位，並讓使用者自己按儲存／發布。XOOPS `page_id` 不能猜。苗栗校網後台尚無欄位證據，先做可複製的公告草稿與預覽，介接另設 adapter。
5. **安全邊界**：手冊有使用 `chrome.debugger` 模擬簽章確認點擊的教學，與本專案「不使用 debugger、不自動簽核／歸檔」直接衝突；不得採用。手冊的批次歸檔「預設不勾選、沒有成功回報就待確認、不重送」可借鏡核對清單與異常狀態，但不實作自動逐筆正式送出。其 AI 章是「用 AI 協助寫改造程式」的提示詞，並非桃園擴充功能會把公文送 AI。

## 功能與實際程式位置

| 主題 | 桃園程式與資料流 | 臺中分支的差異 | 苗栗版結論 |
|---|---|---|---|
| 個人設定、範本 | `options.html/js`、`edition.js`、`sign-templates.js`：職務預設、分類號／案次號、範本、會辦意見、匯入匯出；`GW_RECOMMEND_TEMPLATE` 依主旨關鍵字推薦；`chrome.storage.local` 保存設定。 | `taichung/options.js`、`edition.js` 提供臺中預設及設定；便簽已有內容先詢問，會辦意見對已有內容會停手。 | 範本資料模型、推薦規則可抽成無 DOM 的共用模組；正式檔號、案次號、決行層級只能取承辦人設定並預覽確認，不能預設桃園／臺中值。 |
| PDF 與日期 | `parser.js` 的 `readPdf`、`parseGongwen`、`buildHtml`、`extractAttachmentTitle`、`sanitizeFileName` 等處理函、開會通知單、附件與活動日期；PDF.js 在本機解析。 | `taichung/courses.js` 擷取研習場次與期限；`compose.js` 讀本文與併辦公文，讀不到或掃描件另列提醒。 | 可優先抽離純解析邏輯，須以虛構 PDF 測試民國年、掃描件、欄位缺漏；解析結果都標示待核對，不因來源稱「全台通用」就認定苗栗適用。 |
| 附件與命名 | `background.js` 下載與短暫交接、`parser.js` 取得語意附件名稱並處理非法字元／重複名稱；`panel.js`／`nss.js` 選取附件到公告表單。 | `taichung/news.js` 以 PDF 前兩頁補辨標題，產生唯一名稱；預設不把可能含承辦人姓名與電話的本文當公告附件。 | 重用命名與去重概念，另做苗栗指定兩種格式、長度限制、權限與檔案型態檢查；不保存完整本文或附件。 |
| 公告 | 桃園 `panel.js`／`nss.js` 經 `background.js` 把本文與附件帶入 XOOPS／NSS 草稿；`buildHtml` 產無障礙 HTML；最後發布交人。 | `taichung/news.js`、`news-main.js` 填 `school.tc.edu.tw` 訊息管理表單；分類、公開／內部、上傳、儲存交承辦人；交接逾 30 分鐘失效。 | 先提供無障礙 HTML、公告文字、附件清單、預覽及複製；苗栗校網欄位與公開流程待實機驗證。HTML 輸出需安全清理及無障礙測試。 |
| 簽辦、歸檔與人工確認 | 桃園 `odis.js`、`edms.js`、`edms-main.js` 含可選自動傳送、單筆及批次歸檔，`background.js` 有 `chrome.debugger` 可信點擊；批次核對視窗預設不勾選。 | `tools/build_taichung.py` 保留原 `extension/`，以固定次數補丁改寫並合併 `taichung/`；`edition.js` 設 `autoSend:false`、`batchArchive:false`，簽辦只填便簽，歸檔停在傳送歸檔視窗讓承辦人按確定，公告不自動發布。 | 借鏡臺中「停在人工確認」及補丁出錯即中止的原則；苗栗應以獨立 adapter 實作，避免對桃園大型檔案做脆弱字串補丁。批次功能限核對、逐筆開啟與結果紀錄，不代按最終歸檔。 |
| AI | 桃園核心不接外部 AI。 | `taichung/ai.js`、`options.js`、`compose.js`：預設關閉，使用者選 Gemini／Claude／GPT、授權選用網域、金鑰存 `chrome.storage.local`，每次預覽遮罩文字後由承辦人按送出；`fetch` 會將公文文字送外部服務，草稿只在視窗供核對。遮罩自稱不能保證完整。 | 不沿用外部 AI 發送路徑。苗栗核心無 AI／無金鑰仍須可用；先定義可關閉的 Provider 介面及本機處理方案，任何外送須另依機關規範與逐次授權評估，不能把遮罩視為已去識別化。 |

## 具體採用順序與待驗證

1. 先抽象出 `DocumentMeta`、`AttachmentMeta`、`Template` 與 `AnnouncementDraft` 的純資料層，分開 PDF／範本／命名／HTML 共用邏輯與苗栗 SPEED30、校網 adapter；只移植經授權核對且有測試的必要程式。
2. 離線用虛構公文驗證 PDF 解析、範本推薦、附件唯一命名、公告 HTML 清理、已有簽辦內容時停止及人工取消；再以真實環境去識別化 DOM 確認清單表頭、Kendo Grid、DocNet、iframe、下載路徑與校網欄位。離線通過不等於正式環境可用。
3. 正式環境待驗證：苗栗 SPEED30 的各分頁及權限、本文與附件下載方式、簽辦與會辦欄位、限辦日期格式、決行存查判定、檔管人員路由、校網公告後台、PDF 版面差異。未確認前不把這些標成已實作或已實測。

本次範圍僅研究及建立此文件；未安裝依賴、未執行參考專案測試、未修改主專案程式。
