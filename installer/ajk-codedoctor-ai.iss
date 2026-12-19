; AJK CodeDoctor AI — Inno Setup 6 Windows x64 Installer Script
; Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
;
; Builds a non-admin per-user Windows 10/11 x64 installer from the unpacked
; Electron production directory produced by `electron-builder --dir` (release\win-unpacked).
; Preserves user scan history in %APPDATA%\AJK CodeDoctor AI during upgrades and uninstalls.

#define MyAppName "AJK CodeDoctor AI"
#define MyAppVersion "0.1.0"
#define MyAppPublisher "Ehtisham Ali Qadri"
#define MyAppDescription "Intelligent Code Analysis, Bug Detection & Deployment Readiness."
#define MyAppExeName "AJK CodeDoctor AI.exe"
#define UnpackedDir "..\release\win-unpacked"

[Setup]
AppId={{8F6A9D4B-41E2-4C6B-9E72-AJKCODEDOCTORAI}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppCopyright=Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
VersionInfoVersion={#MyAppVersion}.0
VersionInfoCompany={#MyAppPublisher}
VersionInfoDescription={#MyAppDescription}
VersionInfoProductName={#MyAppName}
VersionInfoProductVersion={#MyAppVersion}
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir=..\release
OutputBaseFilename=AJK-CodeDoctor-AI-InnoSetup-x64
SetupIconFile=..\build\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#UnpackedDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Remove temporary application cache only; explicitly preserve %APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite
Type: filesandordirs; Name: "{localappdata}\ajk-codedoctor-ai-updater"
