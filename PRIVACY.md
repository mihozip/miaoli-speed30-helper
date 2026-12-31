# 隱私權政策 / Privacy Policy

**擴充功能名稱**：SPEED30 公文小助手｜苗栗縣學校版（SPEED30 Helper - Miaoli School Edition）  
**開發者**：苗栗縣永貞國小彭智標開發  
**專案原始碼**：https://github.com/mihozip/miaoli-speed30-helper  
**最後更新日期**：2026-12-31

---

## 一、繁體中文聲明

### 1. 不收集、不追蹤、不外傳資料
本擴充功能**沒有任何後端伺服器、分析工具（Analytics）、廣告或使用者行為追蹤機制**。我們不會收集、儲存於遠端、販售或向任何第三方分享您的個人資料、帳號密碼、自然人憑證 PIN、Session Cookie 或公文內容。

### 2. 本機資料儲存範圍
所有資料皆僅存於您自己的瀏覽器內：
- **`chrome.storage.local`（本機設定）**：僅儲存您的職務設定、自訂簽辦範本、每日上下午檢查時間紀錄（不含公文主旨或內文）、以及選配功能開關狀態。您隨時可在瀏覽器擴充功能設定中清除或匯出／刪除。
- **`chrome.storage.session`（暫存記憶體，登出或關閉瀏覽器即清除）**：僅暫存目前可見公文清單摘要、轉公告／苗栗校網暫存草稿（30 分鐘自動失效，帶入後即清除）、以及選配本機 AI 驗證 Token。完整公文本文、密件內容與附件絕不持久化落盤。

### 3. 密件與行政安全保護
- 偵測到「密件」或「限閱」公文時，本擴充功能立即停止擷取，並禁止暫存為公告草稿或送交任何本機 AI 模型。
- 本擴充功能**不自動執行**正式簽核、決行、傳送會辦或校網對外公開（確定新增）。**自動歸檔預設關閉**（原始碼現已實作選配入口並於離線環境測試，正式站彈窗仍待實機驗證）；主動啟用後，每次執行前仍須跳出明確風險警訊（提醒誤歸檔與難以撤回風險）並經使用者勾選確認本次名單，且強制排除密件／限閱、併案、缺欄或異常案件改由人工接管。

### 4. 網路連線透明揭露
本擴充功能僅在下列明確且受限的情境下與外部或指定網站通訊：
1. **苗栗縣 SPEED30 公文系統（`https://od30.miaoli.gov.tw/SPEED30/*`）**：提供清單到期標註、Editor 擬辦草稿填入與同頁輔助工具。
2. **苗栗縣學校集中化網站（`https://ssin.mlc.edu.tw/*`，預設關閉，選配按需授權）**：僅在使用者主動授權後，於「新增消息」頁協助帶入暫存公告草稿，不碰登入、驗證碼或送出按鈕。
3. **本機 AI 端點（`http://127.0.0.1/*`、`http://localhost/*`，預設關閉，選配按需授權）**：僅限使用者本機電腦執行的模型服務（如 Ollama／LM Studio），嚴格封鎖外部雲端 AI 網域；送出前先執行本機去識別化遮罩並經人工確認。
4. **公開版本更新檢查（`https://api.github.com/repos/mihozip/miaoli-speed30-helper/releases/latest`）**：於使用者點擊「檢查版本更新」或開啟「自動提醒新版本（預設開啟，每日最多檢查一次，可隨時於設定關閉）」時，僅發送唯讀 `GET`（不帶 Cookie、不附帶任何公文或個人資料），以確認是否有新版。

### 5. 本機檔案處理
在「轉公告／整理 ZIP」功能中匯入的 PDF、公文 ZIP 壓縮包、ODT/ODS/ODP 與圖片，皆於您電腦的瀏覽器記憶體內純本機解壓與預覽，**絕不上傳至任何外部伺服器**，關閉視窗即釋放記憶體。

### 6. 聯絡方式
若對本隱私權政策有任何疑問或建議，請透過 GitHub Issues 聯繫：  
https://github.com/mihozip/miaoli-speed30-helper/issues

---

## II. Privacy Policy (English Summary for Store Reviewers)

- **Zero Data Collection & No Telemetry**: This extension has no backend servers, no analytics, no advertisements, and no third-party tracking. It never collects, transmits, sells, or shares personal data, user credentials, smart-card PINs, session cookies, or official document contents.
- **Local-Only Processing & Storage**:
  - User preferences, custom drafting templates, and check-in timestamps (without document content) are stored locally in `chrome.storage.local`.
  - Temporary visible list summaries and non-confidential announcement drafts are held strictly in `chrome.storage.session` (cleared on logout/browser close, or automatically within 30 minutes).
  - Local PDF/ZIP/ODF parsing and previews run 100% locally in browser memory.
- **Restricted Host Scope & Optional Permissions**:
  - Required host permission is strictly limited to `https://od30.miaoli.gov.tw/SPEED30/*` (Miaoli County Government official document portal for public schools).
  - Optional host permissions (`https://ssin.mlc.edu.tw/*`, `http://127.0.0.1/*`, `http://localhost/*`) are disabled by default and requested only when explicitly enabled by the user.
  - Optional daily / manual update check sends an unauthenticated, cookie-free read-only `GET` request (at most once per 24 hours, toggleable in Settings) to the public GitHub Releases API to detect new versions.
- **Human-in-the-Loop**: The extension never bypasses login/CAPTCHA and never auto-submits approvals, countersigns, or public school website announcements. Auto-archiving is opt-in and disabled by default (implemented and verified offline; real-portal dialog DOM remains pending verification); every execution displays an explicit risk warning, requires active confirmation for the exact batch, and skips/halts confidential, merged, incomplete, or mismatched items for manual handling.
- **Contact / Source Code**: https://github.com/mihozip/miaoli-speed30-helper
