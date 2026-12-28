<#
.SYNOPSIS
  建置知萃 Windows 安裝版：桌面 App + 內含 Node.js / ffmpeg + NSIS 安裝程式。

.DESCRIPTION
  在 Windows 上執行（PowerShell 5.1 以上）：
    powershell -ExecutionPolicy Bypass -File windows\build.ps1

  產出：
    dist\Synaplex\                        安裝內容（可直接執行 Synaplex.exe 檢查）
    dist\Synaplex-Setup-<版本>-x64.exe    安裝程式
    dist\SHA256SUMS.txt

  需要 .NET SDK 10（編譯 App 用；App 本身跑在 Windows 內建的 .NET Framework 4.8）。
  Node.js、ffmpeg、NSIS、WebView2 安裝程式會下載到 windows\.cache 並驗證雜湊。
#>
[CmdletBinding()]
param(
    [switch]$SkipInstaller
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # PowerShell 5.1 顯示下載進度時會慢很多
$WindowsDir = $PSScriptRoot
$Root = Split-Path $WindowsDir -Parent
$Cache = Join-Path $WindowsDir '.cache'
$Dist = Join-Path $Root 'dist'
$Stage = Join-Path $Dist 'Synaplex'
New-Item -ItemType Directory -Force $Cache, $Dist | Out-Null
# 版本號只寫在 package.json，App 和安裝程式都從那裡取得。
$Version = (Get-Content (Join-Path $Root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version

# 釘住的第三方版本；升級時連同 SHA256 一起改（見 windows/README.md）。
$NodeVersion = '24.24.0'
$NodeUrl = "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip"
$NodeSha256 = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
$FfmpegVersion = '9.1'
# gyan.dev 只保留最近的版本，同一份檔案在作者的 GitHub 會一直留著。
$FfmpegUrl = "https://github.com/GyanD/codexffmpeg/releases/download/$FfmpegVersion/ffmpeg-$FfmpegVersion-essentials_build.zip"
$FfmpegSha256 = 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd'
$NsisVersion = '3.10'
$NsisUrl = "https://downloads.sourceforge.net/project/nsis/NSIS%203/$NsisVersion/nsis-$NsisVersion.zip"
$NsisSha256 = 'fcdce3229717a2a148e7cda0ab5bdb667f39d8fb33ede1da8dabc336bd5ad110'
$WebView2BootstrapperUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703'

function Get-PinnedFile([string]$Url, [string]$Name, [string]$Sha256) {
    $path = Join-Path $Cache $Name
    if (-not (Test-Path $path) -or (Get-FileHash $path -Algorithm SHA256).Hash -ne $Sha256) {
        Write-Host "下載 $Name"
        # PowerShell 預設自稱瀏覽器，SourceForge 會因此改送網頁而不是檔案
        Invoke-WebRequest -Uri $Url -OutFile $path -UseBasicParsing -UserAgent 'Synaplex-build'
    }
    $actual = (Get-FileHash $path -Algorithm SHA256).Hash
    if ($actual -ne $Sha256) {
        throw "$Name 的 SHA256 不符：預期 $Sha256，實際 $actual。不要繼續建置。"
    }
    return $path
}

function Expand-To([string]$Zip, [string]$Destination) {
    if (Test-Path $Destination) { Remove-Item $Destination -Recurse -Force }
    Expand-Archive -Path $Zip -DestinationPath $Destination -Force
}

# ---------- 1. 編譯桌面 App ----------
Write-Host '編譯 Windows App…'
$appOut = Join-Path $Cache 'app-out'
& dotnet build (Join-Path $WindowsDir 'Synaplex.Windows.csproj') -c Release -o $appOut --nologo -v q
if ($LASTEXITCODE -ne 0) { throw 'App 編譯失敗' }

# ---------- 2. 準備內含的 Node.js 與 ffmpeg ----------
$nodeZip = Get-PinnedFile $NodeUrl "node-v$NodeVersion-win-x64.zip" $NodeSha256
$nodeExtract = Join-Path $Cache 'node'
Expand-To $nodeZip $nodeExtract
$nodeHome = Join-Path $nodeExtract "node-v$NodeVersion-win-x64"

$ffmpegZip = Get-PinnedFile $FfmpegUrl "ffmpeg-$FfmpegVersion-essentials_build.zip" $FfmpegSha256
$ffmpegExtract = Join-Path $Cache 'ffmpeg'
Expand-To $ffmpegZip $ffmpegExtract
$ffmpegHome = Get-ChildItem $ffmpegExtract -Directory | Select-Object -First 1
if (-not $ffmpegHome) { throw 'ffmpeg 壓縮檔結構不如預期' }

# ---------- 3. 組裝安裝內容 ----------
Write-Host '組裝安裝內容…'
if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Force $Stage, (Join-Path $Stage 'runtime'), (Join-Path $Stage 'licenses') | Out-Null

Copy-Item (Join-Path $appOut 'Synaplex.exe') $Stage
Copy-Item (Join-Path $appOut 'Synaplex.exe.config') $Stage
Copy-Item (Join-Path $appOut 'Microsoft.Web.WebView2.Core.dll') $Stage
Copy-Item (Join-Path $appOut 'Microsoft.Web.WebView2.WinForms.dll') $Stage
Copy-Item (Join-Path $appOut 'runtimes') $Stage -Recurse
# WebView2Loader 也放一份在程式旁邊，確保找得到。
Copy-Item (Join-Path $appOut 'runtimes\win-x64\native\WebView2Loader.dll') $Stage
Copy-Item (Join-Path $Root 'server') $Stage -Recurse
Copy-Item (Join-Path $Root 'public') $Stage -Recurse
Copy-Item (Join-Path $Root 'LICENSE') $Stage
Copy-Item (Join-Path $Root 'package.json') $Stage
Copy-Item (Join-Path $WindowsDir 'THIRD-PARTY-NOTICES.md') $Stage

Copy-Item (Join-Path $nodeHome 'node.exe') (Join-Path $Stage 'runtime')
Copy-Item (Join-Path $ffmpegHome.FullName 'bin\ffmpeg.exe') (Join-Path $Stage 'runtime')
Copy-Item (Join-Path $ffmpegHome.FullName 'bin\ffprobe.exe') (Join-Path $Stage 'runtime')
Copy-Item (Join-Path $nodeHome 'LICENSE') (Join-Path $Stage 'licenses\Node.js-LICENSE.txt')
Copy-Item (Join-Path $ffmpegHome.FullName 'LICENSE') (Join-Path $Stage 'licenses\ffmpeg-LICENSE.txt')
Copy-Item (Join-Path $appOut 'WebView2-LICENSE.txt') (Join-Path $Stage 'licenses')

# ---------- 4. 煙霧測試：內含的 Node 能啟動伺服器 ----------
Write-Host '煙霧測試…'
$testData = Join-Path $Cache 'smoke-data'
if (Test-Path $testData) { Remove-Item $testData -Recurse -Force }
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = Join-Path $Stage 'runtime\node.exe'
$psi.Arguments = '"' + (Join-Path $Stage 'server\index.mjs') + '"'
$psi.WorkingDirectory = $Stage
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$psi.RedirectStandardInput = $true
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.EnvironmentVariables['SYNAPLEX_DATA'] = $testData
$psi.EnvironmentVariables['SYNAPLEX_SECRET_FILE'] = Join-Path $testData 'gemini.key' # 不碰這台電腦真正的 API key
$psi.EnvironmentVariables['SYNAPLEX_BIN_DIR'] = Join-Path $Stage 'runtime'
$psi.EnvironmentVariables['SYNAPLEX_CONTROL'] = 'stdin'
$psi.EnvironmentVariables['SYNAPLEX_PORT'] = '4799'
$server = [System.Diagnostics.Process]::Start($psi)
try {
    $ok = $false
    foreach ($i in 1..60) {
        if ($server.HasExited) { break }
        try {
            # 不用 localhost：Windows 會先試 IPv6，光等它失敗就超過 2 秒
            $state = Invoke-RestMethod 'http://127.0.0.1:4799/api/state' -TimeoutSec 5
            if ($state.version -eq $Version) { $ok = $true; break }
        } catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $ok) {
        if (-not $server.HasExited) { $server.Kill(); $server.WaitForExit() }
        throw "伺服器沒有在預期時間內啟動（結束代碼 $($server.ExitCode)）：$($server.StandardOutput.ReadToEnd()) $($server.StandardError.ReadToEnd())"
    }
    $ffmpegVersion = & (Join-Path $Stage 'runtime\ffmpeg.exe') -version | Select-Object -First 1
    Write-Host "  伺服器 OK；$ffmpegVersion"
} finally {
    if (-not $server.HasExited) {
        $server.StandardInput.WriteLine('shutdown')
        if (-not $server.WaitForExit(6000)) { $server.Kill() }
    }
}

if ($SkipInstaller) {
    Write-Host "完成（略過安裝程式）：$Stage"
    return
}

# ---------- 5. WebView2 安裝程式（目標電腦缺少時才會用到） ----------
$bootstrapper = Join-Path $Cache 'MicrosoftEdgeWebview2Setup.exe'
Write-Host '下載 WebView2 安裝程式…'
Invoke-WebRequest -Uri $WebView2BootstrapperUrl -OutFile $bootstrapper -UseBasicParsing
$signature = Get-AuthenticodeSignature $bootstrapper
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Microsoft') {
    throw 'WebView2 安裝程式的數位簽章驗證失敗，不要繼續建置。'
}

# ---------- 6. NSIS 安裝程式 ----------
$nsisZip = Get-PinnedFile $NsisUrl "nsis-$NsisVersion.zip" $NsisSha256
$nsisExtract = Join-Path $Cache 'nsis'
Expand-To $nsisZip $nsisExtract
$makensis = Join-Path $nsisExtract "nsis-$NsisVersion\makensis.exe"
$installer = Join-Path $Dist "Synaplex-Setup-$Version-x64.exe"
$estimatedSizeKb = [int]((Get-ChildItem $Stage -Recurse -File | Measure-Object Length -Sum).Sum / 1KB)
Write-Host '製作安裝程式…'
& $makensis /V3 /WX "/DVERSION=$Version" "/DSTAGE=$Stage" "/DOUTFILE=$installer" `
    "/DBOOTSTRAPPER=$bootstrapper" "/DESTIMATEDSIZE=$estimatedSizeKb" (Join-Path $WindowsDir 'installer.nsi')
if ($LASTEXITCODE -ne 0) { throw '安裝程式製作失敗' }

$hash = (Get-FileHash $installer -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $installer -Leaf)" | Set-Content (Join-Path $Dist 'SHA256SUMS.txt') -Encoding ascii
Write-Host "完成：$installer"
Write-Host "SHA256：$hash"
