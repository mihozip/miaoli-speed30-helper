@echo off
chcp 65001 >nul
title SPEED30 Miaoli Helper - One-Click Installer and Updater
set "UPDATER_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = [IO.File]::ReadAllText($env:UPDATER_SELF, [Text.Encoding]::UTF8); $m = [char]10 + '#__PS_START__'; $i = $c.IndexOf($m); if ($i -lt 0) { throw 'Invalid updater file' }; Invoke-Expression $c.Substring($i + 1)"
echo.
if not defined UPDATER_NO_PAUSE pause
exit /b
#__PS_START__
# ==============================================================================
# SPEED30 公文小助手｜苗栗縣學校版 — 單檔一鍵安裝與桌面更新工具
# 開發者：苗栗縣永貞國小彭智標開發
# 安全說明：
#   - 100% 純明文開源，僅連線至 GitHub 官方發佈頁下載最新安裝包。
#   - 免系統管理員權限，固定安裝於 %LOCALAPPDATA%\SPEED30-Helper\speed30-helper。
#   - 不讀取任何公文、帳號、密碼、Cookie 或憑證資訊。
# ==============================================================================

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'mihozip/miaoli-speed30-helper'
$ApiUrl = "https://api.github.com/repos/$Repo/releases/latest"
$AllowedPrefix = "https://github.com/$Repo/"
$InstallRoot = if ($env:UPDATER_INSTALL_ROOT) { $env:UPDATER_INSTALL_ROOT } else { Join-Path $env:LOCALAPPDATA 'SPEED30-Helper' }
$TargetDir = Join-Path $InstallRoot 'speed30-helper'
$SavedUpdater = Join-Path $InstallRoot 'Miaoli-SPEED30-Updater.cmd'
$SavedIcon = Join-Path $InstallRoot 'miaoli-helper.ico'
$IconDownloadUrl = "https://github.com/$Repo/releases/latest/download/miaoli-helper.ico"
$DesktopDir = if ($env:UPDATER_DESKTOP_DIR) { $env:UPDATER_DESKTOP_DIR } else { [Environment]::GetFolderPath('Desktop') }
$ShortcutPath = Join-Path $DesktopDir '更新苗栗公文小助手.lnk'

function Ensure-ShortcutIcon {
    $ExtIcon = Join-Path $TargetDir 'assets\icon.ico'
    if (Test-Path $ExtIcon) {
        Copy-Item -Path $ExtIcon -Destination $SavedIcon -Force
    } elseif (-not (Test-Path $SavedIcon)) {
        try {
            $Headers = @{ 'User-Agent' = 'Miaoli-SPEED30-Helper-Updater' }
            Invoke-WebRequest -Uri $IconDownloadUrl -OutFile $SavedIcon -Headers $Headers -TimeoutSec 15
        } catch {}
    }
    if (Test-Path $SavedIcon) { return $SavedIcon }
    return $null
}

function Refresh-DesktopIcons {
    try {
        $sig = '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int wEventId, int uFlags, IntPtr dwItem1, IntPtr dwItem2);'
        $t = Add-Type -MemberDefinition $sig -Name 'ShellNotifyHelper' -Namespace 'Win32' -PassThru -ErrorAction SilentlyContinue
        if ($t) { $t::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero) }
    } catch {}
}

function Create-DesktopShortcut {
    param([string]$IconFile)
    try {
        $WshShell = New-Object -ComObject WScript.Shell
        $Shortcut = $WshShell.CreateShortcut($ShortcutPath)
        $Shortcut.TargetPath = $SavedUpdater
        $Shortcut.WorkingDirectory = $InstallRoot
        $Shortcut.Description = '一鍵更新 SPEED30 公文小助手（苗栗縣學校版）'
        if ($IconFile -and (Test-Path $IconFile)) {
            $Shortcut.IconLocation = "$IconFile,0"
        }
        $Shortcut.Save()
        Refresh-DesktopIcons
        return $true
    } catch {
        return $false
    }
}

Write-Host '==============================================================' -ForegroundColor Cyan
Write-Host '  SPEED30 公文小助手｜苗栗縣學校版 — 一鍵安裝與更新工具' -ForegroundColor Cyan
Write-Host '  開發者：苗栗縣永貞國小彭智標開發' -ForegroundColor Gray
Write-Host '==============================================================' -ForegroundColor Cyan
Write-Host ''

try {
    New-Item -ItemType Directory -Path $InstallRoot -Force | Out-Null

    # 將本更新工具自身備份至固定資料夾，避免老師清空「下載」資料夾後桌面捷徑失效
    $CurrentCmd = $env:UPDATER_SELF
    if ($CurrentCmd -and (Test-Path $CurrentCmd)) {
        $ResolvedCurrent = (Resolve-Path $CurrentCmd).Path
        $ResolvedSaved = if (Test-Path $SavedUpdater) { (Resolve-Path $SavedUpdater).Path } else { $SavedUpdater }
        if ($ResolvedCurrent -ne $ResolvedSaved) {
            Copy-Item -Path $ResolvedCurrent -Destination $SavedUpdater -Force
        }
    }

    # 檢查本機已安裝版本
    $LocalManifest = Join-Path $TargetDir 'manifest.json'
    $CurrentVersion = ''
    $WasInstalled = Test-Path $LocalManifest
    if ($WasInstalled) {
        try {
            $CurrentVersion = [string](Get-Content -Path $LocalManifest -Raw -Encoding UTF8 | ConvertFrom-Json).version
        } catch {}
    }

    Write-Host '[1/4] 正在查詢 GitHub 官方最新版本...' -ForegroundColor Yellow
    $Headers = @{ 'User-Agent' = 'Miaoli-SPEED30-Helper-Updater'; 'Accept' = 'application/vnd.github+json' }
    $Release = Invoke-RestMethod -Uri $ApiUrl -Headers $Headers -TimeoutSec 20
    $LatestTag = [string]$Release.tag_name
    $LatestVer = $LatestTag.TrimStart('v', 'V')

    if ($WasInstalled -and $CurrentVersion -and ($CurrentVersion -eq $LatestVer)) {
        Write-Host ''
        Write-Host "目前已是最新版本：v$CurrentVersion，無需重複下載！" -ForegroundColor Green
        $IconPath = Ensure-ShortcutIcon
        if (Test-Path $SavedUpdater) {
            if (Create-DesktopShortcut -IconFile $IconPath) {
                Write-Host "已確認桌面石虎圖示更新捷徑：$ShortcutPath" -ForegroundColor Gray
            }
        }
        if (-not $env:UPDATER_SKIP_EXPLORER) {
            try { Set-Clipboard -Value $TargetDir } catch {}
        }
        Write-Host "安裝資料夾位置：$TargetDir" -ForegroundColor Gray
        return
    }

    $Asset = $Release.assets | Where-Object { $_.name -match '^speed30-helper-miaoli-v.*\.zip$' } | Select-Object -First 1
    if (-not $Asset) {
        $Asset = $Release.assets | Where-Object { $_.name -match '\.zip$' } | Select-Object -First 1
    }
    if (-not $Asset -or -not ([string]$Asset.browser_download_url).StartsWith($AllowedPrefix)) {
        throw '找不到合法的官方安裝包下載連結，請改至 GitHub Releases 手動下載。'
    }

    $DownloadUrl = [string]$Asset.browser_download_url
    $FileName = [string]$Asset.name
    $TempRoot = Join-Path $env:TEMP ("speed30-update-" + [guid]::NewGuid().ToString('N'))
    $ZipPath = Join-Path $TempRoot $FileName
    $ExtractDir = Join-Path $TempRoot 'extracted'
    New-Item -ItemType Directory -Path $ExtractDir -Force | Out-Null

    Write-Host "[2/4] 正在下載最新版本 $LatestTag ($FileName)..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $DownloadUrl -OutFile $ZipPath -Headers $Headers -TimeoutSec 60

    Write-Host '[3/4] 正在解壓縮並安全更新至固定資料夾...' -ForegroundColor Yellow
    Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

    $SourceExtDir = Join-Path $ExtractDir 'speed30-helper'
    if (-not (Test-Path (Join-Path $SourceExtDir 'manifest.json'))) {
        if (Test-Path (Join-Path $ExtractDir 'manifest.json')) {
            $SourceExtDir = $ExtractDir
        } else {
            throw '下載的壓縮包內找不到 manifest.json，已中止更新以保護原有版本。'
        }
    }

    if (Test-Path $TargetDir) {
        Remove-Item -Path $TargetDir -Recurse -Force
    }
    Copy-Item -Path $SourceExtDir -Destination $TargetDir -Recurse -Force
    Remove-Item -Path $TempRoot -Recurse -Force -ErrorAction SilentlyContinue

    Write-Host '[4/4] 正在建立桌面一鍵更新捷徑...' -ForegroundColor Yellow
    $IconPath = Ensure-ShortcutIcon
    $ShortcutOk = $false
    if (Test-Path $SavedUpdater) {
        $ShortcutOk = Create-DesktopShortcut -IconFile $IconPath
    }
    if (-not $env:UPDATER_SKIP_EXPLORER) {
        try { Set-Clipboard -Value $TargetDir } catch {}
    }

    Write-Host ''
    if ($WasInstalled) {
        Write-Host "更新完成！已從 v$CurrentVersion 升級至 $LatestTag" -ForegroundColor Green
    } else {
        Write-Host "下載安裝完成！版本：$LatestTag" -ForegroundColor Green
    }
    Write-Host "固定資料夾位置：$TargetDir" -ForegroundColor Green
    if ($ShortcutOk) {
        Write-Host "已在桌面建立「更新苗栗公文小助手」石虎圖示捷徑：$ShortcutPath" -ForegroundColor Green
    }
    Write-Host '（已自動複製安裝資料夾路徑到剪貼簿，選資料夾時按 Ctrl+V 即可貼上）' -ForegroundColor Gray
    Write-Host ''

    if ($WasInstalled) {
        Write-Host '【完成更新最後一步】' -ForegroundColor Cyan
        Write-Host '1. 在瀏覽器開啟 chrome://extensions/（或 Edge：edge://extensions/）'
        Write-Host '2. 找到「SPEED30 公文小助手」，點一下「重新載入（↻）」即完成！'
        Write-Host '3. 回到苗栗公文分頁按 F5 重新整理（原本職務、自訂範本與設定全數保留）。'
    } else {
        Write-Host '【第一次安裝 3 步驟】' -ForegroundColor Cyan
        Write-Host '1. 在瀏覽器開啟 chrome://extensions/（或 Edge：edge://extensions/）'
        Write-Host '2. 開啟右上角「開發人員模式」'
        Write-Host '3. 點「載入未封裝項目」，在路徑列按 Ctrl+V 貼上並選取 speed30-helper 資料夾即可！'
        Write-Host ''
        Write-Host '日後要更新時，免下載也免解壓：只要點兩下桌面「更新苗栗公文小助手」再按「重新載入 ↻」就好！' -ForegroundColor Yellow
        if (-not $env:UPDATER_SKIP_EXPLORER) {
            Start-Process explorer.exe -ArgumentList "`"$TargetDir`""
        }
    }
} catch {
    Write-Host ''
    Write-Host "執行失敗：$($_.Exception.Message)" -ForegroundColor Red
    Write-Host "若受學校防火牆限制，請改用瀏覽器開啟：https://github.com/$Repo/releases/latest 手動下載 ZIP。" -ForegroundColor Yellow
    exit 1
}
