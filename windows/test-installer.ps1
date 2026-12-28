<#
.SYNOPSIS
  在真正的 Windows 上安裝、開啟、更新、解除安裝知萃，確認每一步都正常。由 CI 執行。

.DESCRIPTION
  先執行 windows\build.ps1，再執行這支。它會使用這台電腦的 %LOCALAPPDATA%\Synaplex，
  所以只在裡面還沒有影片庫時才會執行，不會碰到你自己的資料。
  畫面存在 dist\windows-screenshots.html，用瀏覽器打開就能看出版面有沒有問題。
#>
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Root = Split-Path $PSScriptRoot -Parent
$Version = (Get-Content (Join-Path $Root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$Setup = Join-Path $Root "dist\Synaplex-Setup-$Version-x64.exe"
$Target = Join-Path $env:LOCALAPPDATA 'Programs\Synaplex 安裝測試' # 不用 TEMP：它可能是短檔名，比對程序位置時會對不上
$Library = Join-Path $env:LOCALAPPDATA 'Synaplex\data'
$Shots = Join-Path $Root 'dist\windows-screenshots.html'
$Menu = Join-Path ([Environment]::GetFolderPath('Programs')) '知萃\知萃 Synaplex.lnk'
if (Test-Path $Library) { throw "這台電腦已經有影片庫（$Library），為了不動到它，不執行測試。" }
New-Item -ItemType Directory -Force $Library | Out-Null
Set-Content $Shots "<!doctype html><meta charset=`"utf-8`"><title>Synaplex $Version on Windows</title><style>img{max-width:100%;border:1px solid #999}</style>" -Encoding utf8
Set-Content (Join-Path $Library 'keep.txt') 'keep me'

function Assert($Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Wait-Until([scriptblock]$Test, [string]$Message, [int]$Seconds = 60) {
    foreach ($i in 1..($Seconds * 4)) { if (& $Test) { return }; Start-Sleep -Milliseconds 250 }
    throw $Message
}
function Get-State { try { Invoke-RestMethod 'http://127.0.0.1:4711/api/state' -TimeoutSec 5 } catch { $null } }
function Get-Running { Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Target) } }
function Open-App([string]$Shot) {
    Start-Process (Join-Path $Target 'Synaplex.exe')
    Wait-Until { (Get-State).version -eq $Version } '知萃沒有啟動'
    # 首頁由 App 的視窗打開後，伺服器才會決定語言；標題換成網頁的標題，表示畫面已經載入。
    Wait-Until { (Get-Process Synaplex).MainWindowTitle -match 'Synaplex|知萃' } '視窗沒有出現'
    Start-Sleep -Seconds 6
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $image = New-Object System.Drawing.Bitmap $area.Width, $area.Height
    [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
    $png = New-Object System.IO.MemoryStream
    $image.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
    Add-Content $Shots "<h2>$Shot</h2><img src=`"data:image/png;base64,$([Convert]::ToBase64String($png.ToArray()))`">" -Encoding utf8
    Write-Host "  視窗標題：$((Get-Process Synaplex).MainWindowTitle)"
}

Write-Host '1. 安裝'
Start-Process $Setup -ArgumentList '/S', "/D=$Target" -Wait
foreach ($file in 'Synaplex.exe', 'WebView2Loader.dll', 'runtime\node.exe', 'runtime\ffmpeg.exe', 'runtime\ffprobe.exe', 'server\index.mjs', 'public\index.html', 'licenses\ffmpeg-LICENSE.txt', 'Uninstall.exe') {
    Assert (Test-Path (Join-Path $Target $file)) "安裝後缺少 $file"
}
Assert (Test-Path $Menu) '開始功能表的捷徑名稱不對（可能是編碼問題）'
Assert ((Get-Item (Join-Path $Target 'Synaplex.exe')).VersionInfo.ProductVersion -eq $Version) 'App 的版本號不對'

Write-Host '2. 開啟，正常關閉後背後的程式也要結束'
Open-App '1-first-run'
Assert (Test-Path (Join-Path $Library 'synaplex.db')) '影片庫沒有放在 %LOCALAPPDATA%'
Assert ($null -eq (Get-State).mcp.data) '影片庫在預設位置時，MCP 指令不必帶位置'
(Get-Process Synaplex).CloseMainWindow() | Out-Null
Wait-Until { -not (Get-Running) } '關閉視窗後程式沒有結束' 15

Write-Host '3. 換成中文再開一次，開著的時候更新'
$node = Join-Path $Target 'runtime\node.exe'
& $node --input-type=module -e "import { DatabaseSync } from 'node:sqlite'; new DatabaseSync(process.argv[1]).exec(`"INSERT OR REPLACE INTO settings VALUES ('lang', 'zh')`")" (Join-Path $Library 'synaplex.db')
Assert ($LASTEXITCODE -eq 0) '無法設定語言'
Open-App '2-chinese'
$mcp = Start-Process $node -ArgumentList '-e', '"setInterval(() => {}, 1000)"' -PassThru -WindowStyle Hidden # 假裝 AI 助理正在使用
Set-Content (Join-Path $Target 'server\old-file.mjs') 'old'
Start-Process $Setup -ArgumentList '/S', '/UPDATE' -Wait
Assert (-not (Get-Process Synaplex -ErrorAction SilentlyContinue)) '更新時沒有關閉知萃'
Assert (Test-Path $node) '更新後缺少 node.exe'
Assert (-not (Test-Path (Join-Path $Target 'server\old-file.mjs'))) '舊版的檔案沒有清掉'
Stop-Process -Id $mcp.Id
Open-App '3-after-update'
(Get-Process Synaplex).CloseMainWindow() | Out-Null
Wait-Until { -not (Get-Running) } '更新後，關閉視窗時程式沒有結束' 15

Write-Host '4. 解除安裝：只刪知萃自己的檔案'
Set-Content (Join-Path $Target '我的檔案.txt') 'mine'
Start-Process (Join-Path $Target 'Uninstall.exe') -ArgumentList '/S' -Wait
Wait-Until { -not (Test-Path (Join-Path $Target 'Synaplex.exe')) } '解除安裝後程式仍在' 30
Wait-Until { -not (Test-Path (Join-Path $Target 'Uninstall.exe')) } '解除安裝程式沒有刪掉自己' 30
Assert (Test-Path (Join-Path $Target '我的檔案.txt')) '解除安裝刪掉了使用者的檔案'
Assert (-not (Test-Path (Join-Path $Target 'server'))) '解除安裝後還有知萃的檔案'
Assert (-not (Test-Path $Menu)) '開始功能表的捷徑還在'
Assert (Test-Path (Join-Path $Library 'keep.txt')) '解除安裝不應刪除影片庫'
Assert (Test-Path (Join-Path $Library 'synaplex.db')) '解除安裝不應刪除影片庫'
Remove-Item (Split-Path $Library), $Target -Recurse -Force # 都是這次測試建立的
Write-Host '全部通過'
