# 安裝與更新說明（v1.3.0）

> 開發者：**苗栗縣永貞國小彭智標開發**  
> 完整圖文操作手冊 PDF（含 7 張操作畫面說明）：https://github.com/mihozip/miaoli-speed30-helper/releases/latest/download/SPEED30-Helper-Miaoli-Guide.pdf

## 方式一：Windows 桌面一鍵安裝與更新工具（推薦，免手動解壓覆蓋）

1. 下載單檔工具：**`Miaoli-SPEED30-Updater.cmd`**  
   直連下載：https://github.com/mihozip/miaoli-speed30-helper/releases/latest/download/Miaoli-SPEED30-Updater.cmd
2. 點兩下執行（免系統管理員權限；若 Windows SmartScreen 提示，點「其他資訊 → 仍要執行」）。工具會自動：
   - 下載 GitHub 最新官方安裝包並解壓至 `%LOCALAPPDATA%\SPEED30-Helper\speed30-helper`
   - 在桌面建立石虎圖示捷徑 **「更新苗栗公文小助手」**
   - 將資料夾路徑自動複製到剪貼簿
3. **初次安裝**：於 Chrome 開啟 `chrome://extensions/`（或 Edge：`edge://extensions/`）→ 開啟「開發人員模式」→ 點「載入未封裝項目」→ 按 `Ctrl+V` 貼上並選擇 `speed30-helper` 資料夾。
4. **日後更新**：免手動下載 ZIP 與解壓！直接點兩下桌面的 **「更新苗栗公文小助手」**，完成後到擴充功能管理頁點一下 **「重新載入（↻）」**、公文頁按 `F5` 即完成，原有設定與自訂範本全數保留。

## 方式二：手動下載 ZIP 安裝

1. 前往 https://github.com/mihozip/miaoli-speed30-helper/releases/latest 下載 `speed30-helper-miaoli-v1.3.0.zip` 並解壓至固定資料夾（取得內含 `manifest.json` 的 `speed30-helper/` 目錄）。
2. 於 Chrome 開啟 `chrome://extensions/`（Edge：`edge://extensions/`），啟用「開發人員模式」。
3. 點「載入未封裝項目」，選擇 **`speed30-helper`** 目錄。
4. 釘選「公文小助手」至瀏覽器工具列，在已授權登入的苗栗 SPEED30 頁面使用。

## 權限與驗證說明
本版預設只要求 `storage`、`alarms`、`notifications`、`scripting` 與苗栗 SPEED30 單一網域（`https://od30.miaoli.gov.tw/SPEED30/*`）；苗栗校網（`https://ssin.mlc.edu.tw/*`）與本機 AI（`127.0.0.1`/`localhost`）均採 `optional_host_permissions` 按需授權。待實機驗證項目請參閱 [docs/PENDING-VERIFICATION.md](docs/PENDING-VERIFICATION.md)。
