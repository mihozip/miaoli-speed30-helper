# 架構

`speed30-helper/` 為可直接載入的 MV3 擴充功能。`background/` 保留舊版提醒及手動待辦查詢；`shared/` 提供儲存、日期及資料處理；`adapters/miaoli-speed30/` 集中所有原站 selector 與操作；`content/` 監看 SPA 變化並以 Shadow DOM 放置低干擾工具列；`modules/` 是與原站分離的範本、PDF、附件、公告、日曆、無障礙及 AI 介面。Popup、設定、轉換及歸檔核對各為獨立頁。

資料流：已授權原站頁 → content Adapter 擷取**清單中可見的摘要欄位** → `chrome.storage.session` 暫存 → Popup／歸檔核對頁。登出時清除暫存。檢查紀錄及使用者自訂範本存 `chrome.storage.local`；不持久化全文、附件、帳密、Cookie 或 PIN。背景待辦數量查詢只在使用者點擊時進行，並限制同源 `/SPEED30/` 端點。

任何填入都僅作用於目前欄位，先檢查既有內容再預覽；正式儲存、傳送、決行、歸檔及公告發布保留人工操作。PDF 以本機 PDF.js 解析；公告 HTML 僅由逃逸文字和經驗證的 HTTP(S) 連結組合。
