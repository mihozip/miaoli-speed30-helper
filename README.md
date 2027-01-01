# SPEED30 公文小助手｜苗栗縣學校版（v1.3.3）

> 開發者：**苗栗縣永貞國小彭智標開發**

專為苗栗縣各級學校行政人員設計的 **Chrome / Microsoft Edge（Manifest V3）** 瀏覽器擴充功能，適用苗栗縣 SPEED30 公文管理整合系統（`https://od30.miaoli.gov.tw/SPEED30/*`），並支援選配介接苗栗縣學校集中化網站（`https://ssin.mlc.edu.tw`）公告草稿帶入。

> **重要說明**：目前所有自動化測試（23 項）皆於離線模擬站與 Playwright 環境通過；部分苗栗正式站欄位、DocNet 回寫、原站附件下載端點、實際簽辦流程、「送歸檔」確認彈窗、創簽稿本文編輯區及苗栗校網實機授權帶入流程仍列於 [docs/PENDING-VERIFICATION.md](docs/PENDING-VERIFICATION.md) **待實機驗證**。除經風險警訊與使用者逐次勾選確認之選配「輔助自動歸檔」（預設關閉）外，所有正式存檔、簽核、會辦送出、決行與校網公告發布（確定新增），一律保留承辦人於原系統人工確認。

---

## 快速安裝（3 分鐘完成）

> **圖文操作手冊 PDF（8 頁完整畫面步驟）**：**[點此下載 SPEED30-Helper-Miaoli-Guide.pdf](https://github.com/mihozip/miaoli-speed30-helper/releases/latest/download/SPEED30-Helper-Miaoli-Guide.pdf)**（或線上檢視 [docs/SPEED30-Helper-Miaoli-Guide.pdf](docs/SPEED30-Helper-Miaoli-Guide.pdf)）

### 方式一：Windows 桌面一鍵安裝與更新（最推薦給一般老師，免解壓、日後雙擊桌面圖示 3 秒更新）
1. 直接下載單一工具檔：**[Miaoli-SPEED30-Updater.cmd](https://github.com/mihozip/miaoli-speed30-helper/releases/latest/download/Miaoli-SPEED30-Updater.cmd)**（純明文開源，僅下載 GitHub 官方安裝包，免系統管理員權限）。
2. 點兩下執行 `Miaoli-SPEED30-Updater.cmd`（若 Windows 跳出「Windows 已保護您的電腦」，點 **「其他資訊」→「仍要執行」** 即可）：
   - 自動下載最新版並安裝至固定資料夾 `%LOCALAPPDATA%\SPEED30-Helper\speed30-helper`。
   - 自動在您的桌面建立一顆石虎油桐花圖示捷徑 **「更新苗栗公文小助手」**（即使之後清空「下載」資料夾，桌面捷徑也不會失效）。
   - 自動把安裝資料夾路徑複製到剪貼簿。
3. 開啟瀏覽器擴充功能頁（Chrome：`chrome://extensions/`／Edge：`edge://extensions/`）：
   - **第一次安裝**：開啟右上角「開發人員模式」→ 點「載入未封裝項目」→ 按 `Ctrl+V` 貼上路徑並選取 `speed30-helper` 資料夾即完成。
   - **日後更新（免下載 ZIP、免解壓、免覆蓋）**：看到有新版本通知時，直接 **點兩下桌面的「更新苗栗公文小助手」**（3 秒自動更新完成）→ 到瀏覽器擴充功能頁點一下 **「重新載入（↻）」** → 公文頁按 `F5` 即完成，原本的職務、自訂範本與設定全數保留！

### 方式二：手動下載安裝包（免用 Git）
1. 前往本專案 **[Releases 頁面](https://github.com/mihozip/miaoli-speed30-helper/releases/latest)**，下載最新版的 **`speed30-helper-miaoli-v1.3.3.zip`**。
2. 將 ZIP 解壓縮到電腦中固定的資料夾（例如 `D:\speed30-helper-miaoli`，**之後請勿刪除或移動該資料夾**）。
3. 開啟瀏覽器擴充功能管理頁：
   - **Chrome**：網址列輸入 `chrome://extensions/`
   - **Edge**：網址列輸入 `edge://extensions/`
4. 開啟 **「開發人員模式」**。
5. 點擊 **「載入未封裝項目」**，選擇解壓縮後的 **`speed30-helper`** 資料夾（內含 `manifest.json` 那一層）。
6. 將「SPEED30 公文小助手」釘選在瀏覽器工具列上，重新整理苗栗公文系統即可開始使用。

> **自動與手動版本更新提醒**：v1.2.2 起預設啟用「每日最多檢查一次公開版本號」（可於設定關閉，不傳送任何公文資料）。發現新版時，工具列圖示會顯示綠色 `NEW`、跳出一次桌面通知並於公文清單頂部顯示柔和下載提示條（可略過此版）；亦可隨時點選 Popup 或設定頁的 **「檢查版本更新」**。

### 方式三：開發者使用 Git
```bash
git clone https://github.com/mihozip/miaoli-speed30-helper.git
cd miaoli-speed30-helper
```
在擴充功能管理頁選擇 `speed30-helper/` 目錄載入。

---

## 日常使用指南

### 1. 初次設定（全部同頁跳出，不開新分頁）
- 登入苗栗 SPEED30（`https://od30.miaoli.gov.tw/SPEED30/#`）後，公文表格正上方會出現與原站風格一致的藍白 **「公文小助手」工具條**。
- 點選 **「設定與範本」**，會在目前頁面中央跳出設定視窗：
  - 在 **「個人設定」** 選擇您的職務（內建校長、各處室主任、各組長、文書人員等 14 種職務）與抽屜停靠側（左／右），點 **「儲存設定並套用」**。
  - 在 **「簽辦範本」** 可管理 24 筆預設範本，自訂關鍵字、擬辦文字、建議分類號／案次號／決行層級／會辦單位，並支援 **JSON 匯出／匯入** 與校內同仁分享。
  - 按 `Esc` 或點擊背景即可關閉，立即回到公文畫面。

### 2. 待辦清單頁：一眼看急件、零干擾 3 顆按鈕
- 原站表格的 **「限辦日期」** 會自動加上到期徽章（紅：已逾期、橘：今日到期、黃：三日內），密件列標註唯讀「密件」，登入一眼即可分辨輕重緩急。
- 表格正上方只放 3 顆純人話按鈕：**「轉公告／整理ZIP」**、**「待歸檔核對」**、**「設定與範本」**，點擊皆於同頁單一整合視窗開啟，不開新分頁。

### 3. 公文編輯頁（Editor）：原廠原生風三欄無縫融入（零遮擋公文）
- 進入 `/SPEED30/SUPERDESK/SUPERDESK/Editor` 後，完全不壓縮中間公文閱讀區：
  - **頂部原站功能列右側留白**：自然接續 3 顆與原站同款外觀按鈕：**「轉公告／日曆」**、**「整理附件」**、**「小助手設定」**。
  - **右欄「發表意見」輸入框正下方**（緊貼原站 `[可][閱][發][如擬][同意]`）：就地融合精簡擬辦快選晶片（主任／校長自動偵測右欄前手組長「擬：」意見並切入核稿模式）、頁內預覽確認條與「↩ 復原」，以及選配的「本機 AI 擬辦／核稿」原地展開區，邊看中間公文邊在右欄操作零折返。

### 4. 同頁「轉公告／整理ZIP」、苗栗校網介接與「待歸檔核對」
- 點選工具條的 **「轉公告／整理ZIP」**（不開新分頁）：
  - **匯入本機 PDF／公文 ZIP 壓縮包**：純本機解壓 ZIP、自動濾除 `.di`/`.sw` 與重複本文 PDF、自動解析欄位與建議檔名。
  - **頁內安全預覽**：免先下載開外部軟體，直接在視窗內預覽 **PDF、ODT、ODS、ODP 與圖片**。
  - **直接貼上純文字**：支援寬字距標籤、開會通知單與內文網址自動擷取。
  - **苗栗縣學校集中化網站（`ssin.mlc.edu.tw`）公告整備與一鍵帶入（選配按需授權）**：
    - 自動檢查附件是否符合校網四大硬性規定：**檔名含中文字（附自動補中文建議更名）**、**單檔 ≤ 10MB**、**允許副檔名**，以及 **Office 檔強制配對對應 ODF（`doc/docx→odt`、`xls/xlsx→ods`、`ppt/pptx→odp`）**。
    - 依公文期限／活動日自動推算建議 **下架日期（`YYYY-MM-DD`）**，發布範圍預設為安全 **「內部」**（防原站預設「外部」誤對外公開）。
    - 點選 **「暫存草稿並開啟苗栗校網」**（初次可於同頁同意授權 `ssin.mlc.edu.tw`），登入校網並進入 **「最新消息 → 新增消息」** 後，頁頂會自動出現精簡提示條，點 1 下 **「帶入公告草稿」** 即自動填妥標題、純文字內容、發布範圍、下架日期、多筆相關連結與職稱（支援一鍵復原與既有內容保護）；**絕不自動點擊「確定新增」**，請人工選取分類、核對發布範圍並手動上傳附件後自行送出。
  - **多元草稿輸出**：同時支援無障礙 HTML 公告預覽、LINE 通知草稿、Email 轉寄草稿（含速別標註）、Google 日曆連結與 `.ics` 檔。
- 點選 **「待歸檔核對」**：在同頁檢視待歸檔案件、核對欄位完整性、逐筆在原站開啟並標記人工核對（預設不自動送出）。如確有需求，可至「個人設定 → 進階選配：輔助自動歸檔」主動開啟（**預設關閉**）；啟用後每次執行前仍會跳出明確風險警訊與名單，須勾選同意才執行，遇到密件／併案／缺欄／文號讀不到或不符／未確認自清單移出即跳過或暫停交由人工接管（苗栗正式站「送歸檔」彈窗尚待實機驗證）。

### 5. 每日漏檢提醒（工具列圖示 Popup）
- 點瀏覽器右上角擴充功能圖示可查看 **上午（08:00–12:00）／下午（12:00–16:00）公文檢查紀錄**，亦可手動點 **「背景讀取待辦」**。
- 週一至週五 12:00 與 16:00 若當日對應時段未檢查公文，將跳出桌面提醒通知，點擊通知可直接開啟公文系統。

### 6. 選配進階：本機 AI 輔助草稿（預設關閉與收納）
- 一般使用完全不需設定 AI；設定視窗中預設為收合狀態，未啟用時工具條亦隱藏 AI 按鈕。
- 有需要時可展開 **「進階選配：本機 AI 模型擴充」**，介接個人電腦本機執行的 **Ollama** 或 **LM Studio（OpenAI 相容本機 API）**，送出前會自動去識別化（遮罩身分證、手機、市話、Email、10 碼文號與聯絡人姓名）並經逐次預覽確認；依資安原則禁止外送至外部雲端 AI。

---

## 資安與隱私承諾

- **最小權限**：預設僅要求 `storage`、`alarms`、`notifications`、`scripting` 與苗栗 SPEED30 單一網域（`https://od30.miaoli.gov.tw/SPEED30/*`）；苗栗校網（`https://ssin.mlc.edu.tw/*`）與本機 AI 端點（`127.0.0.1`/`localhost`）均採 `optional_host_permissions` 按需授權，未啟用前不觸碰。絕不使用 `debugger`、`all_urls`、`cookies`、`nativeMessaging` 或任何外部 AI 網域。
- **不碰憑證與帳密**：絕不讀取自然人憑證 PIN、帳號密碼或 Session Cookie，不繞過登入或刻意延長 Session。
- **密件保護與不落盤**：偵測到密件／限閱即停止擷取；公文摘要與暫存草稿僅放 `chrome.storage.session`，登出即清除。
- **人工確認原則**：不自動存檔、不自動簽核、不自動傳送會辦、不自動決行、不自動公開校網公告。選配「輔助自動歸檔」預設關閉，啟用後每次執行前皆須閱讀風險警訊並勾選確認本次名單，異常立即暫停交由人工接管。
- 詳見 [SECURITY.md](SECURITY.md) 與 [PRIVACY.md](PRIVACY.md)。

---

## 苗栗正式站欄位診斷回報

若在苗栗正式站遇到某些欄位無法辨識，可點 **「設定與範本」→ 展開最下方「問題回報與除錯：複製欄位診斷」**（或於瀏覽器右上角 Popup 點「複製欄位診斷」）。診斷內容**只包含表頭名稱、欄位代碼、框架結構與控制項數量**，會自動遮蔽 3 碼以上數字，絕不含公文主旨、本文、檔名或個人姓名；提供前請先自行檢視確認無個資。

---

## 開發測試與離線模擬站

```bash
npm ci --ignore-scripts
npx playwright install chromium
npm test
```

啟動 24 筆虛構公文離線模擬站：
```bash
python -m http.server 8000 --directory simulator
# 瀏覽器開啟 http://localhost:8000/SPEED30/
```

---

## 相關文件與授權

- 圖文安裝與操作手冊 PDF：[docs/SPEED30-Helper-Miaoli-Guide.pdf](docs/SPEED30-Helper-Miaoli-Guide.pdf)
- 安裝說明：[INSTALL.md](INSTALL.md)
- 上架商店指南（Edge 免費／Chrome）：[docs/STORE-SUBMISSION-GUIDE.md](docs/STORE-SUBMISSION-GUIDE.md)
- 隱私權政策：[PRIVACY.md](PRIVACY.md)
- 操作手冊：[USER-GUIDE.md](USER-GUIDE.md)
- 版本紀錄：[CHANGELOG.md](CHANGELOG.md)
- 測試報告：[docs/TEST-REPORT.md](docs/TEST-REPORT.md)
- 待實機驗證項目：[docs/PENDING-VERIFICATION.md](docs/PENDING-VERIFICATION.md)
- 第三方程式與開源致謝：[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)
- 授權條款：本專案採 [MIT License](LICENSE)；隨附之 PDF.js（`assets/vendor/pdf.min.js`）依 Apache License 2.0 授權。
