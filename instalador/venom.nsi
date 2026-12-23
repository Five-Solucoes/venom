Unicode true
!ifndef VERSAO
  !define VERSAO "0.0.0"
!endif
Name "Venom"
OutFile "Venom-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Venom"
InstallDirRegKey HKCU "Software\Venom" "Pasta"
RequestExecutionLevel user
ManifestDPIAware true
ManifestSupportedOS Win10
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Venom ${VERSAO}"
!include MUI2.nsh
!include x64.nsh
!include WinVer.nsh
!include LogicLib.nsh
!include FileFunc.nsh
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Venom"
!define MUI_ICON "marca\venom.ico"
!define MUI_UNICON "marca\venom.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "lado.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "lado.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "topo.bmp"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_ABORTWARNING_TEXT "Cancelar a instalação do Venom?"
!define MUI_WELCOMEPAGE_TITLE "Instalar o Venom"
!define MUI_WELCOMEPAGE_TEXT "Editor de código com agentes de IA, no seu computador e na nuvem.$\r$\n$\r$\nA instalação leva poucos minutos e não precisa de administrador. Na primeira vez que abrir, o Venom ajuda você a deixar a IA pronta.$\r$\n$\r$\nClique em Próximo para continuar."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "licencas.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Venom instalado"
!define MUI_FINISHPAGE_TEXT "Ao abrir, um guia rápido prepara a IA, os atalhos do teclado e o seu primeiro projeto."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Venom.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Venom agora"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "Venom"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do Venom"
VIAddVersionKey /LANG=1046 "CompanyName" "Five"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "Editor VSCodium (MIT) e agente Pi. Licenças incluídas."

; Só o Venom desta pasta precisa estar fechado.
!macro FECHAR un
Function ${un}Fechado
  de_novo:
  ${IfNot} ${FileExists} "$INSTDIR\Venom.exe"
    Return
  ${EndIf}
  ClearErrors
  FileOpen $0 "$INSTDIR\Venom.exe" a
  ${If} ${Errors}
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "O Venom está aberto. Salve o que estiver fazendo, feche o Venom e clique em Repetir." /SD IDCANCEL IDRETRY de_novo
    Abort
  ${EndIf}
  FileClose $0
FunctionEnd
!macroend
!insertmacro FECHAR ""
!insertmacro FECHAR "un."

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "O Venom precisa do Windows 10 ou 11 de 64 bits." /SD IDOK
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd
Function un.onInit
  SetRegView 64
FunctionEnd

; Apaga só o que é do programa, item por item. Nunca a pasta inteira que a pessoa escolheu.
!macro LIMPAR
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\bin"
  !include "arquivos.nsh"
!macroend

Section "Venom" S1
  SectionIn RO
  Call Fechado
  ${If} ${FileExists} "$INSTDIR\Venom.exe"
    DetailPrint "Atualizando a versão instalada..."
    !insertmacro LIMPAR
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "app\*.*"
  ; O isolamento do navegador interno precisa ler a pasta do programa (só leitura).
  nsExec::Exec '"$SYSDIR\icacls.exe" "$INSTDIR" /grant "*S-1-15-2-1:(OI)(CI)(RX)" "*S-1-15-2-2:(OI)(CI)(RX)" /Q'
  Pop $0
  ; Primeira vez: aproveita o Venom antigo de C:\venom, se houver, com conversas e chaves (que só abrem no seu usuário do Windows).
  ${IfNot} ${FileExists} "$APPDATA\Venom\User\*.*"
    CreateDirectory "$APPDATA\Venom\User"
    ${If} ${FileExists} "C:\venom\programa\data\user-data\User\*.*"
      MessageBox MB_YESNO|MB_ICONQUESTION "Achei um Venom de testes em C:\venom.$\r$\n$\r$\nTrazer as conversas, configurações e conexões dele? Feche o Venom antigo antes de responder." /SD IDNO IDNO novo
      DetailPrint "Trazendo suas conversas e configurações..."
      CopyFiles /SILENT "C:\venom\programa\data\user-data\User\*.*" "$APPDATA\Venom\User"
      CopyFiles /SILENT "C:\venom\programa\data\user-data\Local State" "$APPDATA\Venom"
      Delete "$APPDATA\Venom\User\globalStorage\storage.json"
    ${EndIf}
    novo:
    ${IfNot} ${FileExists} "$APPDATA\Venom\User\settings.json"
      CopyFiles /SILENT "$INSTDIR\resources\app\venom\configuracao.json" "$APPDATA\Venom\User\settings.json"
    ${EndIf}
  ${EndIf}
  CreateShortcut "$SMPROGRAMS\Venom.lnk" "$INSTDIR\Venom.exe" "" "$INSTDIR\Venom.exe" 0 SW_SHOWNORMAL "" "Editor de código com agentes de IA"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  WriteRegStr HKCU "Software\Venom" "Pasta" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "DisplayName" "Venom"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${UN}" "Publisher" "Five"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Venom.exe"
  WriteRegStr HKCU "${UN}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegStr HKCU "${UN}" "QuietUninstallString" '"$INSTDIR\Desinstalar.exe" /S'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  WriteRegDWORD HKCU "${UN}" "EstimatedSize" ${TAMANHO}
SectionEnd
Section "Atalho na área de trabalho" S2
  CreateShortcut "$DESKTOP\Venom.lnk" "$INSTDIR\Venom.exe" "" "$INSTDIR\Venom.exe" 0
SectionEnd
Section "Abrir com Venom (botão direito)" S3
  WriteRegStr HKCU "Software\Classes\Directory\shell\Venom" "" "Abrir com Venom"
  WriteRegStr HKCU "Software\Classes\Directory\shell\Venom" "Icon" "$INSTDIR\Venom.exe"
  WriteRegStr HKCU "Software\Classes\Directory\shell\Venom\command" "" '"$INSTDIR\Venom.exe" "%V"'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Venom" "" "Abrir com Venom"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Venom" "Icon" "$INSTDIR\Venom.exe"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Venom\command" "" '"$INSTDIR\Venom.exe" "%V"'
  WriteRegStr HKCU "Software\Classes\*\shell\Venom" "" "Abrir com Venom"
  WriteRegStr HKCU "Software\Classes\*\shell\Venom" "Icon" "$INSTDIR\Venom.exe"
  WriteRegStr HKCU "Software\Classes\*\shell\Venom\command" "" '"$INSTDIR\Venom.exe" "%1"'
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${S1} "O editor, o agente e o motor que ele usa."
  !insertmacro MUI_DESCRIPTION_TEXT ${S2} "Ícone do Venom na área de trabalho."
  !insertmacro MUI_DESCRIPTION_TEXT ${S3} "Clique com o botão direito em uma pasta ou arquivo para abrir no Venom."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  Call un.Fechado
  !insertmacro LIMPAR
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Venom.lnk"
  Delete "$DESKTOP\Venom.lnk"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\Venom"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\Venom"
  DeleteRegKey HKCU "Software\Classes\*\shell\Venom"
  DeleteRegKey HKCU "${UN}"
  DeleteRegKey HKCU "Software\Venom"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também suas conversas, configurações e chaves do Venom?$\r$\n$\r$\nSeus projetos não são tocados." /SD IDNO IDNO fim
  RMDir /r "$APPDATA\Venom"
  RMDir /r "$PROFILE\.venom-editor"
  fim:
SectionEnd
