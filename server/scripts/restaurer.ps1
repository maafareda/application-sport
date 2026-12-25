param(
  [Parameter(Mandatory=$true)][string]$BackupFile,
  [string]$ImagesBackupFile,
  [string]$ImagesDirectory = $(if ($env:APP_IMAGES_DIR) { $env:APP_IMAGES_DIR } else { Join-Path $PSScriptRoot '..\images' })
)
$ErrorActionPreference='Stop'
if (-not (Test-Path -LiteralPath $BackupFile)) { throw 'Le fichier de sauvegarde est introuvable.' }
if ($ImagesBackupFile -and -not (Test-Path -LiteralPath $ImagesBackupFile)) { throw 'L archive des images est introuvable.' }
foreach($name in 'APP_DATABASE_URL','APP_DATABASE_USER','APP_DATABASE_PASSWORD'){
  if (-not [Environment]::GetEnvironmentVariable($name)) { throw "Définissez $name dans l'environnement du serveur." }
}
$tool=Get-Command pg_restore -ErrorAction SilentlyContinue
if (-not $tool) { throw "pg_restore doit être installé sur l'hôte du serveur." }
$match=[regex]::Match($env:APP_DATABASE_URL,'^jdbc:postgresql://([^:/?#]+)(?::(\d+))?/([^?]+)')
if (-not $match.Success) { throw 'APP_DATABASE_URL est invalide.' }
Write-Warning 'La restauration remplace les données de la base ciblée.'
$answer=Read-Host 'Pour confirmer la restauration, tapez RESTAURER'
if($answer -cne 'RESTAURER'){throw 'Restauration annulée.'}
$env:PGPASSWORD=$env:APP_DATABASE_PASSWORD
try{
  & $tool.Source --host $match.Groups[1].Value --port $(if($match.Groups[2].Success){$match.Groups[2].Value}else{'5432'}) --username $env:APP_DATABASE_USER --dbname $match.Groups[3].Value --clean --if-exists --no-owner --no-acl $BackupFile
  if($LASTEXITCODE -ne 0){throw "pg_restore a échoué avec le code $LASTEXITCODE."}
}finally{Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue}
if ($ImagesBackupFile) {
  $imageTarget=if([IO.Path]::IsPathRooted($ImagesDirectory)){[IO.Path]::GetFullPath($ImagesDirectory)}else{[IO.Path]::GetFullPath((Join-Path (Split-Path $PSScriptRoot -Parent) $ImagesDirectory))}
  New-Item -ItemType Directory -Force -Path $imageTarget | Out-Null
  Expand-Archive -LiteralPath $ImagesBackupFile -DestinationPath $imageTarget -Force
}
Write-Output 'Restauration terminée.'
