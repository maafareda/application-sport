#Requires -Version 5.1
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$app=Join-Path $root 'app'
$installer=Join-Path $root 'installer'
$redist=Join-Path $installer 'vc_redist.x64.exe'
$out=Join-Path $root 'Reda'
$flutter=Join-Path $env:USERPROFILE 'develop\flutter\bin\flutter.bat'
if(-not(Test-Path $flutter)){throw 'Flutter SDK introuvable dans le profil utilisateur.'}
if(-not(Test-Path $redist)){throw 'Copiez vc_redist.x64.exe dans installer avant la livraison.'}
Push-Location $app
try{
  & $flutter --no-version-check build windows --release
  if($LASTEXITCODE -ne 0){throw "Le build Flutter Windows a échoué ($LASTEXITCODE)."}
}finally{Pop-Location}
$binary=Join-Path $app 'build\windows\x64\runner\Release\anis_gym_supply.exe'
if(-not(Test-Path $binary)){throw 'Le binaire Windows attendu est absent après compilation.'}
$iscc=Get-Command ISCC.exe -ErrorAction SilentlyContinue
if (-not $iscc) {
  $pf86=[Environment]::GetEnvironmentVariable('ProgramFiles(x86)')
  $candidate=Join-Path $pf86 'Inno Setup 6\ISCC.exe'
  if(Test-Path $candidate){$iscc=[pscustomobject]@{Source=$candidate}}
  $userCandidate=Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe'
  if(-not $iscc -and (Test-Path $userCandidate)){$iscc=[pscustomobject]@{Source=$userCandidate}}
}
if (-not $iscc) { throw "ISCC.exe d'Inno Setup 6 est introuvable." }
New-Item -ItemType Directory -Force $out | Out-Null
& $iscc.Source "/DAppOutput=$(Join-Path $app 'build\windows\x64\runner\Release')" "/DDelivery=$out" (Join-Path $installer 'anis-gym-supply.iss')
if($LASTEXITCODE -ne 0){throw "Inno Setup a échoué ($LASTEXITCODE)."}
Copy-Item -LiteralPath $redist -Destination (Join-Path $out 'vc_redist.x64.exe') -Force
$readme=@(
'ANIS GYM SUPPLY — INSTALLATION',
'',
'1. Double-cliquez sur setup.exe et acceptez la demande Windows.',
'2. Si Windows affiche un avertissement, choisissez Informations complémentaires, puis Exécuter quand même.',
'3. Lancez Anis Gym Supply.',
'4. Dans Paramètres, saisissez l''adresse du serveur fourni par votre administrateur. Une connexion Internet est nécessaire.',
'5. Utilisez l application lorsque le serveur est disponible.',
'',
'L application ne stocke pas de base de données sur ce PC. Pour toute aide, contactez la personne qui gère votre installation Anis Gym Supply.'
)
Set-Content (Join-Path $out 'LISEZ-MOI.txt') $readme -Encoding utf8
$forbidden=Get-ChildItem -LiteralPath $out -Recurse -File | Where-Object {
  $_.Name -match '(^|\.)env($|\.)|\.(pem|p12|pfx|key)$' -or $_.Extension -eq '.backup'
}
if ($forbidden) { throw "Fichier de configuration ou secret détecté dans la livraison : $($forbidden[0].Name)" }
Write-Output "Dossier créé : $out"
