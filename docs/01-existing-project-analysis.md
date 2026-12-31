# v0.4 原始碼盤點

基準：`speed30-helper-v0.4.zip`，SHA-256 `E6E39526871252B9DA7B302673FEC0A3FAA6A731A372CC1B60B0A6426050D47B`。原 ZIP 與 `backups/speed30-helper-v0.4-original.zip` 保留；Git 基準提交 `966fad1`。原專案無 Git 紀錄。

| 檔案 | 原有職責 | v1.0 對應 |
|---|---|---|
| `background.js` | 每日上下午提醒、手動背景待辦數量探測、檢查紀錄、訊息服務 | `background/` 與 `shared/` |
| `content.js` | 以已登入頁面標記辨識 SPEED30，記錄進入時間 | `content/page-detector.js`、`runtime.js` |
| `popup.html/js` | 待辦數量、上午／下午紀錄、手動查詢、測試通知 | `popup/` |
| `manifest.json` | MV3；僅苗栗 SPEED30 網域與 storage/alarms/notifications | v1.0 同一權限範圍 |

原版的背景待辦探測需使用者按鈕觸發，沒有週期性打原站 API；此行為保留。原版以 `innerHTML` 關鍵字探測登入，會掃描整份頁面；新版採集中 selector，降低讀取範圍。原版 Popup 以 `innerHTML` 拼接紀錄，存在 HTML 注入風險；新版以 `textContent` 建立節點。原版待辦數量端點由首頁 HTML 擷取，苗栗正式端點仍需實機核對。

回歸重點：手動查詢成功才寫檢查紀錄、上下午時段判斷、平日 12:00／16:00 漏檢提醒、通知點擊回原站、登入失效清除暫存。單元及模擬瀏覽器測試見 `TEST-REPORT.md`；不能據此宣稱苗栗正式站已通過。
