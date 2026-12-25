#ifndef AppOutput
#error AppOutput must point to the packaged application
#endif
#ifndef Delivery
#error Delivery must point to the output directory
#endif
[Setup]
AppId={{D7BC8D20-39DD-4D13-A319-2368AD190E92}
AppName=Anis Gym Supply Local
AppVersion=1.0.0
DefaultDirName={localappdata}\Programs\Anis Gym Supply Local
DefaultGroupName=Anis Gym Supply Local
OutputDir={#Delivery}
OutputBaseFilename=Anis-Gym-Setup
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
UninstallDisplayIcon={app}\Anis Gym Supply.exe
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
[Files]
Source: "{#AppOutput}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "vc_redist.x64.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall
[Code]
function HasVCRuntime: Boolean;
var Installed: Cardinal;
begin
  Result := RegQueryDWordValue(HKLM64, 'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64', 'Installed', Installed) and (Installed = 1);
end;
[Icons]
Name: "{autoprograms}\Anis Gym Supply"; Filename: "{app}\Anis Gym Supply.exe"
Name: "{autodesktop}\Anis Gym Supply"; Filename: "{app}\Anis Gym Supply.exe"
[Run]
Filename: "{tmp}\vc_redist.x64.exe"; Parameters: "/install /quiet /norestart"; StatusMsg: "Installation des composants Windows…"; Flags: shellexec waituntilterminated; Check: not HasVCRuntime
Filename: "{app}\Anis Gym Supply.exe"; Description: "Ouvrir Anis Gym Supply"; Flags: nowait postinstall skipifsilent
