# Microsoft Edge Add-ons（免費）與 Chrome Web Store 上架攻略

> 適用版本：**v1.3.3**｜開發者：**苗栗縣永貞國小彭智標開發**  
> 上架後老師只需**點擊一個網址 → 按「取得／加到 Chrome」**即可完成安裝，**完全免開開發人員模式、免解壓縮，且日後新版本會自動背景更新**。

---

## 一、已備妥的上架素材（全部位於 `store-assets/`）

> **⚠️ 最重要提醒**：商店上傳必須使用 **`store-assets/speed30-helper-miaoli-v1.3.3-store.zip`**（`manifest.json` 位於壓縮包最頂層）；**不可**上傳根目錄給本機解壓用的 `speed30-helper-miaoli-v1.3.3.zip`。

| 檔案路徑 | 規格 | 用途 |
| --- | --- | --- |
| `store-assets/speed30-helper-miaoli-v1.3.3-store.zip` | Manifest V3 ZIP（根目錄含 `manifest.json`） | Edge Add-ons 與 Chrome Web Store 上傳套件 |
| `store-assets/icon-128.png` | `128 × 128` PNG | Chrome Web Store 圖示 |
| `store-assets/icon-300.png` | `300 × 300` PNG | Microsoft Edge Add-ons 商店 Logo（必填） |
| `store-assets/promo-small-440x280.png` | `440 × 280` PNG | Edge 與 Chrome 小型宣傳圖塊 |
| `store-assets/screenshot-1-list-1280x800.png` | `1280 × 800` PNG | 截圖 1：待辦清單到期徽章與 3 鍵極簡工具條 |
| `store-assets/screenshot-2-editor-1280x800.png` | `1280 × 800` PNG | 截圖 2：Editor 一鍵常用範本列與頁內預覽確認條 |
| `store-assets/screenshot-3-converter-1280x800.png` | `1280 × 800` PNG | 截圖 3：同頁「轉公告／整理ZIP」與苗栗校網合規檢查 |
| `store-assets/screenshot-4-schoolweb-1280x800.png` | `1280 × 800` PNG | 截圖 4：苗栗校網新增消息頁一鍵帶入草稿提示條 |

未來改版時，只需依序執行兩行指令即可重新產出新版商店 ZIP 與截圖：
```bash
python tools/build-store-package.py
node tools/generate-store-assets.mjs
```

---

## 二、步驟 A：上架 Microsoft Edge Add-ons（完全免費，最優先推薦）

苗栗縣學校電腦幾乎全數內建 Edge，且微軟開發者帳號**免費註冊（0 元）**，一般審核約 3–7 個工作天：

1. 前往微軟合作夥伴中心註冊免費擴充功能開發者帳號：  
   `https://partner.microsoft.com/dashboard/microsoftedge/overview`（使用一般 Microsoft 個人帳號即可，選「Individual / 個人開發者」）。
2. 點選 **「Create new extension（建立新擴充功能）」**。
3. 在 **Packages（套件）** 上傳 **`store-assets/speed30-helper-miaoli-v1.3.3-store.zip`**。
4. 在 **Availability（可用性）** 選擇：
   - **Public（公開）**：全縣老師都能搜尋或點連結直接安裝（推薦）。
   - 或 **Hidden（隱藏）**：只有拿到商店網址的老師才能安裝。
5. 在 **Properties（屬性）** 選擇分類 **Productivity（生產力工具）**，填入下方的隱私權政策網址與官網網址。
6. 在 **Store listings（商店清單）** 新增語言 **繁體中文（zh-TW）**（可加英文），貼上下方表單文案並上傳 `icon-300.png`、`promo-small-440x280.png` 與 4 張 `1280×800` 截圖。
7. 在 **Notes for certification（給審核員的備註）** 貼上下方第四節的英文測試說明 → 點 **Publish（發佈）** 送審！

---

## 三、步驟 B：上架 Chrome Web Store（一次性美金 $5）

若希望使用 Chrome 的老師也能 1 鍵安裝與自動更新：

1. 前往 Chrome Web Store 開發者後台：  
   `https://chrome.google.com/webstore/devconsole`（首次使用 Google 帳號需繳交一次性註冊費 USD $5，約台幣 160 元）。
2. 點選 **「新增項目（New Item）」**，上傳 **`store-assets/speed30-helper-miaoli-v1.3.3-store.zip`**。
3. 在 **商店資訊（Store listing）** 填入下方文案、分類選 **「生產力工具（Productivity）」**，上傳 `icon-128.png`、`promo-small-440x280.png` 與 4 張 `1280×800` 截圖。
4. 在 **隱私權實務（Privacy practices）** 逐欄貼上下方「單一用途說明」「權限用途理由」「Remote Code 選 No」「資料使用全不收集」與隱私權政策 URL。
5. 在 **發佈設定（Distribution）** 可選 **「公開（Public）」** 或 **「不公開（Unlisted，僅限持有網址的人安裝）」**。
6. 點選 **「提交審查（Submit for review）」**，通常 1–3 個工作天通過。

---

## 四、可直接複製貼上的審查表單文案

### 1. 基本連結與欄位
- **擴充功能名稱**：`SPEED30 公文小助手｜苗栗縣學校版`
- **簡短說明（≤ 132 字元）**：
  `專為苗栗縣各級學校設計的 SPEED30 公文輔助工具：到期紅橘標示、一鍵擬辦範本、本機 ZIP/ODF 預覽與苗栗校網公告草稿整備，全程人工確認。`
- **隱私權政策網址（Privacy Policy URL）**：  
  `https://github.com/mihozip/miaoli-speed30-helper/blob/master/PRIVACY.md`
- **官方網站／支援網址（Website / Support URL）**：  
  `https://github.com/mihozip/miaoli-speed30-helper`
- **問題回報網址（Support Issues）**：  
  `https://github.com/mihozip/miaoli-speed30-helper/issues`

### 2. 詳細說明（繁體中文，可直接貼到 Store Description）
```text
SPEED30 公文小助手｜苗栗縣學校版（苗栗縣永貞國小彭智標開發）

專為苗栗縣各級學校行政人員設計的免費開源瀏覽器擴充功能，適用苗栗縣 SPEED30 公文管理整合系統（od30.miaoli.gov.tw/SPEED30）。協助老師更快辨識急件、減少重複打字，並堅持「所有正式簽核、歸檔與對外公告皆由承辦人人工確認」的資安原則。

【核心功能】
1. 待辦清單一眼看急件
   - 直接於原站「限辦日期」標註已逾期（紅）、今日到期（橘）、三日內（黃）徽章。
   - 密件列自動標示唯讀「密件」並停止擷取保護機敏資訊。
2. 公文編輯頁一鍵常用範本與復原
   - 內建 24 筆學校行政與 14 種職務簽辦範本（支援自訂與 JSON 分享）。
   - 點選範本即出現頁內預覽確認條，已有文字時提供「附加／覆蓋／取消」保護，填入後支援「↩ 復原」。
3. 同頁「轉公告／整理 ZIP」與本機檔案安全預覽
   - 純本機解壓公文 ZIP 壓縮包，自動濾除 .di/.sw 與重複本文檔，可在頁內直接預覽 PDF、ODT、ODS、ODP 與圖片。
   - 一鍵產出無障礙公告、LINE 通知、Email 轉寄草稿、Google 日曆與 .ics 行事曆檔。
4. 苗栗縣學校集中化網站（ssin.mlc.edu.tw）公告整備與一鍵帶入（選配按需授權）
   - 自動檢查校網四大退件條件：檔名須含中文字（附自動補中文建議更名）、單檔 ≤ 10MB、允許副檔名、Office 檔強制配對對應 ODF（odt/ods/odp）。
   - 授權後於校網「新增消息」頁可一鍵帶入標題、純文字內容、下架日、多筆相關連結與職稱；發布範圍預設「內部」防誤公開，絕不自動點擊「確定新增」。
5. 每日上下午漏檢桌面提醒與歸檔人工核對清單
   - 週一至週五 12:00 與 16:00 若當日對應時段未檢查公文，跳出桌面提醒通知。

【資安與隱私承諾】
- 零後端、零追蹤、零廣告，不收集任何帳號密碼、自然人憑證 PIN 或 Cookie。
- 絕不自動簽核、決行、傳送會辦或發布校網公告；「輔助自動歸檔」預設關閉，啟用後每次執行前皆跳出明確風險警訊與名單並須由使用者勾選確認，密件／併案／缺欄／異常一律跳過或中止交由人工接管（正式站彈窗尚待實機驗證）。
- 完整原始碼公開於 GitHub：https://github.com/mihozip/miaoli-speed30-helper
```

### 3. 單一用途說明（Single Purpose Description — Chrome Web Store 必填）
```text
Assist administrative staff in Miaoli County public schools (Taiwan) with daily official document workflow on the Miaoli SPEED30 portal (od30.miaoli.gov.tw/SPEED30): highlighting deadlines, inserting user-confirmed drafting templates, locally previewing/organizing document attachments, reminding missed daily checks, and optionally transferring non-confidential announcement drafts to the Miaoli School Website backend (ssin.mlc.edu.tw) for manual review and submission.
```

### 4. 逐項權限審查理由（Permission Justifications — 直接對應貼上）

| 權限項目 | 審查理由（英文，審查員最易通過） |
| --- | --- |
| **`storage`** | Used to store user preferences (job role, custom drafting templates, check-in timestamps) locally in `chrome.storage.local`, and temporary visible list summaries / non-confidential announcement drafts strictly in `chrome.storage.session` (cleared on logout or within 30 minutes). |
| **`alarms`** | Used to schedule weekday morning (12:00) and afternoon (16:00) local checks so school staff are reminded if they have not checked official documents during that period. |
| **`notifications`** | Used to display local desktop notifications when a weekday morning or afternoon document check has been missed, or when the user clicks "Test Notification". |
| **`scripting`** | Used solely with user-approved `optional_host_permissions` (`https://ssin.mlc.edu.tw/*`) to dynamically register/unregister the school website draft-fill helper script on `/Manage/NewsData/*` only when the user explicitly opts in. Never executes remote code. |
| **Host permission: `https://od30.miaoli.gov.tw/SPEED30/*`** | Required to read visible document list rows for deadline badges, display the in-page toolbar and settings modal, and insert user-confirmed opinion drafts on the Miaoli County SPEED30 official document portal. |
| **Optional host permissions: `https://ssin.mlc.edu.tw/*`, `http://127.0.0.1/*`, `http://localhost/*`** | All optional and disabled by default. `https://ssin.mlc.edu.tw/*` is requested only if the user enables the Miaoli School Website announcement draft helper. `127.0.0.1` and `localhost` are requested only if the user enables an optional local-only AI model (e.g., Ollama / LM Studio) running on their own machine. |
| **Are you using remote code?** | **No.** All JavaScript (including vendored Apache-2.0 PDF.js) is bundled locally inside the extension package. No remote scripts are downloaded or evaluated. |

### 5. 隱私權資料揭露勾選（Data Usage / Privacy Disclosures）
- **是否收集任何使用者資料？**：全部 **不勾選（No, does not collect any user data）**。
- **三大認證聲明（Certify the following）**：全部 **打勾確認**（不販售資料、不將資料用於與核心功能無關之用途、不將資料用於信用評等或放貸）。

### 6. 給審核員的測試說明（Notes for Reviewers / Certification — 務必填寫！）
```text
Important Note for Reviewers:

This extension is built specifically for Miaoli County public school administrative staff in Taiwan using the government intranet/portal:
1. Official Document System: https://od30.miaoli.gov.tw/SPEED30/*
2. Optional Miaoli School Website Backend: https://ssin.mlc.edu.tw/Manage/NewsData/*

Both systems require official Taiwan civil servant OpenID credentials / Citizen Digital Certificate (MOICA smart card) and CAPTCHA, so test credentials cannot be issued to external reviewers.

How reviewers can verify the extension safely without government credentials:
1. Popup, Options, and Converter/Archive pages can be tested directly after loading the extension:
   - Open the extension Popup to verify check-in logs, test notification, and manual update check.
   - Open Options / Converter to verify local template management (24 presets), local PDF/ZIP/ODF parsing & preview, Miaoli school website filename/ODF compliance checks, and ICS/Email/LINE draft generation.
2. Full open-source code, offline mock sites (with 100% synthetic test data for both SPEED30 and ssin.mlc.edu.tw), and 19 automated Playwright/unit tests are publicly available for audit at:
   https://github.com/mihozip/miaoli-speed30-helper
   Run locally with: npm ci --ignore-scripts && npm test

Security guarantees:
- No remote code execution; no backend server; no analytics/tracking.
- Never reads smart-card PINs, passwords, or session cookies; never bypasses login/CAPTCHA.
- Never auto-submits approvals, archives, or public school announcements; all official submissions remain strictly manual.
```
