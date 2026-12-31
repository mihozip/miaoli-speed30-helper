# SPEED30 公文小助手｜苗栗縣學校版 — Windows 一鍵下載／更新工具
# 僅連線至 GitHub 官方發佈頁下載最新 ZIP，免系統管理員權限，不讀取公文或個資。

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'mihozip/miaoli-speed30-helper'
$ApiUrl = "https://api.github.com/repos/$Repo/releases/latest"
$AllowedPrefix = "https://github.com/$Repo/"
$InstallRoot = Join-Path $env:LOCALAPPDATA 'SPEED30-Helper'
$TargetDir = Join-Path $InstallRoot 'speed30-helper'

Write-Host '======================================================' -ForegroundColor Cyan
Write-Host '  SPEED30 公文小助手｜苗栗縣學校版 — 一鍵安裝與更新' -ForegroundColor Cyan
Write-Host '  開發者：苗栗縣永貞國小彭智標開發' -ForegroundColor Gray
Write-Host '======================================================' -ForegroundColor Cyan
Write-Host ''

try {
    Write-Host '[1/3] 正在查詢 GitHub 最新版本...' -ForegroundColor Yellow
    $Headers = @{ 'User-Agent' = 'Miaoli-SPEED30-Helper-Updater'; 'Accept' = 'application/vnd.github+json' }
    $Release = Invoke-RestMethod -Uri $ApiUrl -Headers $Headers -TimeoutSec 20
    $Tag = [string]$Release.tag_name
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

    Write-Host "[2/3] 正在下載最新版 $Tag ($FileName)..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $DownloadUrl -OutFile $ZipPath -Headers $Headers -TimeoutSec 60

    Write-Host '[3/3] 正在解壓並更新至固定資料夾...' -ForegroundColor Yellow
    Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

    $SourceExtDir = Join-Path $ExtractDir 'speed30-helper'
    if (-not (Test-Path (Join-Path $SourceExtDir 'manifest.json'))) {
        if (Test-Path (Join-Path $ExtractDir 'manifest.json')) {
            $SourceExtDir = $ExtractDir
        } else {
            throw '下載的壓縮包內找不到 manifest.json，已中止覆蓋以保護原有版本。'
        }
    }

    New-Item -ItemType Directory -Path $InstallRoot -Force | Out-Null
    $IsUpdate = Test-Path (Join-Path $TargetDir 'manifest.json')
    if (Test-Path $TargetDir) {
        Remove-Item -Path $TargetDir -Recurse -Force
    }
    Copy-Item -Path $SourceExtDir -Destination $TargetDir -Recurse -Force
    Remove-Item -Path $TempRoot -Recurse -Force -ErrorAction SilentlyContinue

    try { Set-Clipboard -Value $TargetDir } catch {}

    Write-Host ''
    Write-Host "完成！已安裝／更新至版本：$Tag" -ForegroundColor Green
    Write-Host "固定資料夾位置：$TargetDir" -ForegroundColor Green
    Write-Host '（已自動複製此資料夾路徑到剪貼簿，選擇資料夾時按 Ctrl+V 即可貼上）' -ForegroundColor Gray
    Write-Host ''
    if ($IsUpdate) {
        Write-Host '【舊版更新最後一步】' -ForegroundColor Cyan
        Write-Host '1. 在 Chrome 開啟 chrome://extensions/（或在 Edge 開啟 edge://extensions/）'
        Write-Host '2. 找到「SPEED30 公文小助手」，點一下「重新載入（↻）」即完成更新！'
        Write-Host '   （您原本設定的職務、自訂範本與校網授權都會完整保留）'
    } else {
        Write-Host '【第一次安裝 3 步驟】' -ForegroundColor Cyan
        Write-Host '1. 在 Chrome 開啟 chrome://extensions/（或在 Edge 開啟 edge://extensions/）'
        Write-Host '2. 開啟右上角「開發人員模式」'
        Write-Host '3. 點「載入未封裝項目」，貼上剛複製的路徑（Ctrl+V）並選取「speed30-helper」資料夾即可！'
        Write-Host '   （日後要更新，只要再點兩下這個工具，再到擴充功能頁點「重新載入 ↻」就好）'
    }
    Write-Host ''
    Start-Process explorer.exe -ArgumentList "`"$TargetDir`""
} catch {
    Write-Host ''
    Write-Host "執行失敗：$($_.Exception.Message)" -ForegroundColor Red
    Write-Host "請改以瀏覽器開啟：https://github.com/$Repo/releases/latest 手動下載 ZIP。" -ForegroundColor Yellow
    exit 1
}
