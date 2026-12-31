# 開發紀錄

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
