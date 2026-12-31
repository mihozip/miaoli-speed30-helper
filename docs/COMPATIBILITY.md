# 瀏覽器與系統相容性

- Chrome／Edge Manifest V3，原生 JavaScript，無外部 CDN 或後端。
- 僅宣告 `https://od30.miaoli.gov.tw/SPEED30/*`。瀏覽器擴充功能可載入；正式站 DOM、權限角色與實際行政流程皆待實機驗證。
- 離線模擬站提供 24 筆虛構案件；測試通過代表共用邏輯及模擬介面運作，**不代表**苗栗正式系統相容。
- Kendo Grid 對表頭和資料分表有候選支援；若為 iframe、虛擬捲動或不同欄名需再擴充 Adapter。
- PDF.js 只解析文字型 PDF；掃描影像需人工閱讀，本版不做 OCR。
- 使用者回報正式站待辦數量與主旨可讀，其餘欄位與工具功能尚未正常；v1.0.1 的候選修正及欄位診斷需在正式站複驗。

## v1.0.2

使用者提供 /SPEED30/SUPERDESK/SUPERDESK/Editor 路徑，支援尾斜線與查詢參數。限同源 SPEED30 框架。

## v1.0.3

- Editor 頁面偵測擴充支援 `/SPEED30/SUPERDESK/SUPERDESK/Editor` 與 `/EIC`（含尾斜線與子路徑），且僅於頂層視窗掛載工具列；清單頁維持不掛載浮動工具列。
- 強化同源框架支援範圍（`/SPEED30/`、`/file_system/`、`/docnet/`），以涵蓋 SPEED30 新版 Editor 與 DocNet 巢狀 iframe（`CurrOpn.htm`、`jdoc.htm`）。
- 支援 Kendo Grid 鎖定欄、多層表頭與 `DecisionDate` 欄，並新增 SPEED30 `.doc-sub-list`／附件 Grid 與會辦表單唯讀偵測。所有苗栗正式站實際 DOM 結構與流程仍標記為 `[!]` 待實機驗證。

## v1.0.4

- 清單頁（含 `https://od30.miaoli.gov.tw/SPEED30/#`）與 Editor 頁皆支援預設收合之側邊工作面板（支援左右側切換），不遮擋原站頂部列與右下角功能鍵。
- 清單頁提供「讀原站明細」與「開啟公文並帶入草稿」流程；原站是否提供清單滑出明細（`a.page-slide-click`）與實際開啟行為仍須於苗栗正式站實機確認 `[!]`。基於資安原則，清單頁不直接對未驗證 API 送出正式擬辦寫入。
