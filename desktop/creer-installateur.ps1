param(
  [string]$ElectronDirectory,
  [string]$InnoCompiler
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (!$ElectronDirectory) {
  $ElectronDirectory = Join-Path $PSScriptRoot 'node_modules\electron\dist'
  if (!(Test-Path (Join-Path $ElectronDirectory 'electron.exe'))) {
    $ElectronDirectory = Join-Path $root 'app\build\electron-win64'
  }
}
if (!$InnoCompiler) {
  $command = Get-Command ISCC.exe -ErrorAction SilentlyContinue
  if ($command) { $InnoCompiler = $command.Source }
  else { $InnoCompiler = Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe' }
}
if (!(Test-Path (Join-Path $ElectronDirectory 'electron.exe'))) { throw 'Installez les dépendances de desktop avec npm ci.' }
if (!(Test-Path $InnoCompiler)) { throw 'Installez Inno Setup 6 ou indiquez -InnoCompiler.' }
if (!(Test-Path (Join-Path $root 'installer\vc_redist.x64.exe'))) { throw 'Placez le redistribuable Visual C++ x64 dans installer\vc_redist.x64.exe.' }
$web = Join-Path $root 'web'
$build = Join-Path $root ('app\build\desktop-package-' + [guid]::NewGuid().ToString('N'))
$delivery = Join-Path $root 'Reda-Local'
Push-Location $web
try {
  $localNpm = Join-Path $root 'app\build\web-tools\package\bin\npm-cli.js'
  if (Test-Path $localNpm) { & node $localNpm run build }
  else { & npm.cmd run build }
  if ($LASTEXITCODE -ne 0) { throw 'Compilation Angular échouée.' }
} finally { Pop-Location }
New-Item -ItemType Directory -Path $build,$delivery -Force | Out-Null
Copy-Item (Join-Path $ElectronDirectory '*') $build -Recurse -Force
Rename-Item (Join-Path $build 'electron.exe') 'Anis Gym Supply.exe'
$appDir = Join-Path $build 'resources\app'
New-Item -ItemType Directory -Path $appDir -Force | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'main.cjs'),(Join-Path $PSScriptRoot 'database.cjs'),(Join-Path $PSScriptRoot 'package.json') $appDir
Copy-Item (Join-Path $web 'dist\web\browser') (Join-Path $appDir 'web') -Recurse
& $InnoCompiler ("/DAppOutput=" + $build) ("/DDelivery=" + $delivery) (Join-Path $root 'installer\anis-gym-local.iss')
if ($LASTEXITCODE -ne 0) { throw "Création de l'installateur échouée." }
Copy-Item (Join-Path $PSScriptRoot 'LISEZMOI.txt') $delivery -Force
Write-Output "Application préparée dans $build"
Write-Output "Installateur dans $delivery"
