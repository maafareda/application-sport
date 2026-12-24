#define MyAppName "Anis Gym Supply"
#define MyAppVersion "1.0.0"
#ifndef AppOutput
#define AppOutput "..\app\build\windows\x64\runner\Release"
#endif
#ifndef Delivery
#define Delivery "..\livraison\application finalisée en version Reda"
#endif
[Setup]
AppId={{8A94B4FC-3BB8-49A1-839A-5E8F88012B41}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
DefaultDirName={autopf}\Anis Gym Supply
DefaultGroupName=Anis Gym Supply
OutputDir={#Delivery}
OutputBaseFilename=AnisGymSupply-Setup
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
UninstallDisplayIcon={app}\anis_gym_supply.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
[Files]
Source: "{#AppOutput}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "vc_redist.x64.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall
[Icons]
Name: "{autoprograms}\Anis Gym Supply"; Filename: "{app}\anis_gym_supply.exe"
Name: "{autodesktop}\Anis Gym Supply"; Filename: "{app}\anis_gym_supply.exe"; Tasks: desktopicon
[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le Bureau"; Flags: unchecked
[Code]
function IsVisualCppRuntimeInstalled: Boolean;
var Installed: Cardinal;
begin
  Result := RegQueryDWordValue(HKLM64,
    'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64', 'Installed', Installed) and (Installed = 1);
end;
[Run]
Filename: "{tmp}\vc_redist.x64.exe"; Parameters: "/install /quiet /norestart"; StatusMsg: "Installation des composants Windows…"; Flags: waituntilterminated; Check: not IsVisualCppRuntimeInstalled
