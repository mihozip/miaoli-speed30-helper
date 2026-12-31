# 資安說明

權限限制在苗栗 SPEED30 網域，不申請 `debugger`、`all_urls`、`nativeMessaging` 或外部 AI 網域；本機 AI 擴充預設完全關閉，僅以 `optional_host_permissions` 按需請求 `127.0.0.1`／`localhost` 權限，並於程式碼層拒絕任何非本機端點。不讀取憑證 PIN、帳密或 Cookie；不繞過登入；不背景週期性讀取原站資料。內容腳本只擷取目前可見清單的摘要欄位，暫存於 `chrome.storage.session`，登出時清除；選填本機 AI Token 亦僅暫存於 `chrome.storage.session` 不落盤。檢查紀錄、個人設定及範本存於本機 `chrome.storage.local`。

PDF 以本機 PDF.js 處理，不外送。公告 HTML 逃逸不可信文字，連結僅接受 HTTP(S)。範本匯入執行型別及長度驗證。擬辦欄位已有內容時，取消後不得寫入；填入後不執行正式儲存或傳送。歸檔、簽核、決行、發文及公告發布一律交人工。

限制：正式站 DOM 與所有行政流程尚待授權環境驗證；若原站介面變動，Adapter 可能無法讀取或填入。請於正式使用前由機關依作業規範驗收。疑似資安問題應停止使用並在受控環境保留去識別化重現步驟。
