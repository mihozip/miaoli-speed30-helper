# SPEED30 公文小助手｜苗栗縣學校版 v1.0.10

本專案提供 Chrome／Edge Manifest V3 擴充功能，服務苗栗縣學校行政同仁。擴充功能原始碼及可載入目錄在 `speed30-helper/`；原 v0.4 ZIP 與解壓後程式保留在根目錄及 `backups/`。本版離線測試通過，苗栗正式站介接項目列於 `docs/PENDING-VERIFICATION.md`。

主要功能：手動待辦數量檢查、上下午檢查紀錄及漏檢提醒；直接嵌入 SPEED30 介面的原廠藍白風工具條與公文列「預擬辦／讀明細」快捷鈕；可見公文清單、期限標示與篩選；可收合工作抽屜（清單預擬辦帶入 Editor、範本草稿、行政欄位對照卡與人工確認填入）；本機 PDF／公文 ZIP 解壓與頁內預覽（PDF／ODF／圖片）、純文字與開會通知單解析、公告／LINE／Email 草稿、Google 日曆與 ICS；人工歸檔核對；去識別化欄位診斷；選配且預設關閉之**本機 AI API 介接**（僅支援 Ollama／LM Studio 等本機端點，禁止外送外部雲端 AI）。正式儲存、簽核、決行、發文、歸檔及公告發布均由使用者在原系統操作。

安裝見 [INSTALL.md](INSTALL.md)，使用見 [USER-GUIDE.md](USER-GUIDE.md)，測試見 [docs/TEST-REPORT.md](docs/TEST-REPORT.md)。

開發測試：`npm ci --ignore-scripts`、`npx playwright install chromium`，再執行 `npm test`。離線站：`python -m http.server 8000 --directory simulator`，開啟 `http://localhost:8000/SPEED30/`。模擬站不會連接正式系統。
