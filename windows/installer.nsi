; 知萃 Synaplex Windows 安裝程式（NSIS）
; 由 windows/build.ps1 呼叫，傳入 VERSION、STAGE、OUTFILE、BOOTSTRAPPER、ESTIMATEDSIZE。
; 每位使用者安裝到 %LOCALAPPDATA%\Programs\Synaplex，不需要系統管理員權限；
; 影片庫在 %LOCALAPPDATA%\Synaplex\data，更新和解除安裝都不會動到它。
; 參數：/S 靜默安裝；/UPDATE 由知萃更新時使用，略過歡迎、授權和位置頁。

Unicode True
RequestExecutionLevel user
SetCompressor /SOLID lzma

!ifndef VERSION | STAGE | OUTFILE | BOOTSTRAPPER | ESTIMATEDSIZE
  !error "請用 windows\build.ps1 製作安裝程式"
!endif

!define APPNAME "知萃 Synaplex"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Synaplex"
!define WEBVIEW2_CLIENT "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Synaplex"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "${APPNAME} Setup"
VIAddVersionKey "FileVersion" "${VERSION}.0"
VIAddVersionKey "ProductVersion" "${VERSION}.0"
VIAddVersionKey "CompanyName" "Synaplex"
VIAddVersionKey "LegalCopyright" "MIT License"

Var Updating

!define MUI_ICON "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Synaplex.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(OpenNow)"

!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipWhenUpdating
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipWhenUpdating
!insertmacro MUI_PAGE_LICENSE "..\LICENSE"
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipWhenUpdating
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE CheckFolder
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

; 依 Windows 的語言選用，其他語言用英文（第一個是預設）。
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "TradChinese"
!macro Text name en zh
  LangString ${name} ${LANG_ENGLISH} "${en}"
  LangString ${name} ${LANG_TRADCHINESE} "${zh}"
!macroend
!insertmacro Text OpenNow "Open Synaplex now" "立即開啟知萃"
!insertmacro Text Desktop "Desktop shortcut" "桌面捷徑"
!insertmacro Text Running "Synaplex is open and will be closed first. A video that is still being processed can continue from the same point next time." "知萃正在執行，會先關閉它。還在處理的影片，下次可以從中斷處繼續。"
!insertmacro Text StillRunning "Synaplex could not be closed. Quit it, then try again." "無法關閉知萃。請先結束它，再重試一次。"
!insertmacro Text BadFolder "Choose an empty folder, or the folder where Synaplex is already installed." "請選擇空的資料夾，或知萃原本安裝的位置。"
!insertmacro Text GetWebView "Installing Microsoft Edge WebView2..." "正在安裝 Microsoft Edge WebView2⋯"
!insertmacro Text NoWebView "WebView2 was not installed. Synaplex will offer it again when it opens." "WebView2 沒有安裝成功，知萃開啟時會再提示一次。"
!insertmacro Text Kept "Your library is kept in $LOCALAPPDATA\Synaplex\data. Delete that folder yourself if you no longer need it." "影片庫保留在 $LOCALAPPDATA\Synaplex\data，不需要時請自行刪除。"

; 知萃開著時檔案會被占用。App 用具名 Mutex 標記自己；先請它正常結束，等不到才強制關閉。
; 不能用 taskkill /T：由知萃開啟的安裝程式也算它的子程序，會連自己一起關掉。
!macro CloseApp un
Function ${un}IsRunning ; 結果放在 $0：1 表示知萃還開著
  System::Call 'kernel32::OpenMutex(i 0x100000, i 0, t "Local\Synaplex.App") p .r0'
  ${If} $0 <> 0
    System::Call 'kernel32::CloseHandle(p r0)'
    StrCpy $0 1
  ${EndIf}
FunctionEnd

Function ${un}CloseApp
  Call ${un}IsRunning
  ${If} $0 != 1
    Return
  ${EndIf}
  MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(Running)" /SD IDOK IDOK +2
  Abort
  nsExec::Exec 'taskkill /IM Synaplex.exe'
  Pop $1
  ${For} $2 1 40
    Sleep 250
    Call ${un}IsRunning
    ${If} $0 != 1
      ${Break}
    ${EndIf}
    ${If} $2 == 32 ; 等了 8 秒，可能停在詢問視窗
      nsExec::Exec 'taskkill /F /IM Synaplex.exe'
      Pop $1
      Sleep 4500 ; 背後的程式會跟著結束，給它時間收尾
    ${EndIf}
  ${Next}
  ${If} $0 == 1
    MessageBox MB_OK|MB_ICONSTOP "$(StillRunning)" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Function ${un}WaitForExit ; 剛結束的 App 還會占用檔案一下子，最多等 10 秒
  ${For} $2 1 40
    ${IfNot} ${FileExists} "$INSTDIR\Synaplex.exe"
      Return
    ${EndIf}
    ClearErrors
    FileOpen $0 "$INSTDIR\Synaplex.exe" a
    ${IfNot} ${Errors}
      FileClose $0
      Return
    ${EndIf}
    Sleep 250
  ${Next}
FunctionEnd
!macroend
!insertmacro CloseApp ""
!insertmacro CloseApp "un."

Function .onInit
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  ${IfNot} ${Errors}
    StrCpy $Updating 1
  ${EndIf}
  Call CloseApp
FunctionEnd

Function un.onInit
  Call un.CloseApp
FunctionEnd

Function SkipWhenUpdating
  ${If} $Updating == 1
    Abort
  ${EndIf}
FunctionEnd

; 只裝進空資料夾或知萃原本的位置，也不能裝進放影片庫的地方，才不會和使用者的檔案混在一起。
Function CheckFolder
  ${If} ${FileExists} "$INSTDIR\Synaplex.exe"
  ${AndIf} ${FileExists} "$INSTDIR\server\index.mjs"
    Return
  ${EndIf}
  ${DirState} "$INSTDIR" $0 ; 1 表示裡面有東西
  ${If} $0 == 1
  ${OrIf} "$INSTDIR" == "$LOCALAPPDATA\Synaplex"
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(BadFolder)"
    Abort
  ${EndIf}
FunctionEnd

; WebView2：Windows 11 與更新過的 Windows 10 已內建；缺少時執行微軟的安裝程式。
Function EnsureWebView2
  ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\${WEBVIEW2_CLIENT}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2_CLIENT}" "pv"
  ${EndIf}
  ${If} $0 != ""
  ${AndIf} $0 != "0.0.0.0"
    Return
  ${EndIf}
  DetailPrint "$(GetWebView)"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "/oname=MicrosoftEdgeWebview2Setup.exe" "${BOOTSTRAPPER}"
  ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $1
  ${If} $1 != 0
    DetailPrint "$(NoWebView)"
  ${EndIf}
FunctionEnd

; 只刪知萃裝進去的東西。不能刪整個 $INSTDIR：使用者可能把別的檔案放在同一個資料夾。
!macro RemoveProgram
  RMDir /r "$INSTDIR\server"
  RMDir /r "$INSTDIR\public"
  ; AI 助理可能正在用它查詢影片庫。執行中的檔案不能刪除，但可以改名，下次更新再刪。
  Delete "$INSTDIR\runtime\node.exe.old"
  Rename "$INSTDIR\runtime\node.exe" "$INSTDIR\runtime\node.exe.old"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\runtimes"
  RMDir /r "$INSTDIR\licenses"
  Delete "$INSTDIR\Synaplex.exe"
  Delete "$INSTDIR\Synaplex.exe.config"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\package.json"
  Delete "$INSTDIR\THIRD-PARTY-NOTICES.md"
!macroend

Section "${APPNAME}" SecMain
  SectionIn RO
  Call EnsureWebView2

  Call WaitForExit
  !insertmacro RemoveProgram ; 舊版有、新版沒有的檔案不留下來
  SetOutPath "$INSTDIR"
  File /r "${STAGE}\*.*"

  CreateDirectory "$SMPROGRAMS\知萃"
  CreateShortcut "$SMPROGRAMS\知萃\知萃 Synaplex.lnk" "$INSTDIR\Synaplex.exe"
  CreateShortcut "$SMPROGRAMS\知萃\解除安裝 Uninstall.lnk" "$INSTDIR\Uninstall.exe"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "Synaplex"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\Synaplex.exe"
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" ${ESTIMATEDSIZE}
SectionEnd

Section "$(Desktop)" SecDesktop
  ${If} $Updating != 1 ; 使用者可能已經刪掉捷徑，更新時不再放回去
    CreateShortcut "$DESKTOP\知萃 Synaplex.lnk" "$INSTDIR\Synaplex.exe"
  ${EndIf}
SectionEnd

Section "Uninstall"
  Call un.WaitForExit
  !insertmacro RemoveProgram
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR" ; 沒有 /r：裡面還有別的檔案時會保留
  Delete "$DESKTOP\知萃 Synaplex.lnk"
  RMDir /r "$SMPROGRAMS\知萃"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DetailPrint "$(Kept)"
SectionEnd
