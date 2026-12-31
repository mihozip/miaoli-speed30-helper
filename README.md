# SPEED30 公文小助手｜苗栗縣學校版 v1.0.3

本專案提供 Chrome／Edge Manifest V3 擴充功能，服務苗栗縣學校行政同仁。擴充功能原始碼及可載入目錄在 `speed30-helper/`；原 v0.4 ZIP 與解壓後程式保留在根目錄及 `backups/`。本版離線測試通過，苗栗正式站介接項目列於 `docs/PENDING-VERIFICATION.md`。

主要功能：手動待辦數量檢查、上下午檢查紀錄及漏檢提醒；可見公文清單、期限標示與篩選；範本草稿與人工確認填入；本機 PDF 文字解析、公告／LINE／ICS 草稿；人工歸檔核對。v1.0.3 強化 SPEED30 Editor 原函與雙意見欄、DocNet 同源框架、Kendo 鎖定欄與 `DecisionDate`、會辦與附件偵測，以及遞迴去識別化欄位診斷，供苗栗正式站介接驗證。AI 預設關閉。正式儲存、簽核、決行、發文、歸檔及公告發布均由使用者在原系統操作。

安裝見 [INSTALL.md](INSTALL.md)，使用見 [USER-GUIDE.md](USER-GUIDE.md)，測試見 [docs/TEST-REPORT.md](docs/TEST-REPORT.md)。

開發測試：`npm ci --ignore-scripts`、`npx playwright install chromium`，再執行 `npm test`。離線站：`python -m http.server 8000 --directory simulator`，開啟 `http://localhost:8000/SPEED30/`。模擬站不會連接正式系統。
