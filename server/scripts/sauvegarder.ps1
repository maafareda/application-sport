param(
  [string]$BackupDirectory = $(if ($env:APP_BACKUP_DIR) { $env:APP_BACKUP_DIR } else { Join-Path $PSScriptRoot '..\backups' }),
  [int]$RetentionDays = $(if ($env:APP_BACKUP_RETENTION_DAYS) { [int]$env:APP_BACKUP_RETENTION_DAYS } else { 30 })
)
$ErrorActionPreference = 'Stop'
if (-not $env:APP_DATABASE_URL -or -not $env:APP_DATABASE_USER -or -not $env:APP_DATABASE_PASSWORD) {
  throw "Définissez APP_DATABASE_URL, APP_DATABASE_USER et APP_DATABASE_PASSWORD dans l'environnement du serveur."
}
$dump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $dump) { throw "pg_dump doit être installé sur l'hôte du serveur." }
$match = [regex]::Match($env:APP_DATABASE_URL, '^jdbc:postgresql://([^:/?#]+)(?::(\d+))?/([^?]+)')
if (-not $match.Success) { throw 'APP_DATABASE_URL doit utiliser jdbc:postgresql://hote:port/base.' }
$hostName=$match.Groups[1].Value
$port=if($match.Groups[2].Success){$match.Groups[2].Value}else{'5432'}
$database=$match.Groups[3].Value
$resolvedBackup=[IO.Path]::GetFullPath($BackupDirectory)
New-Item -ItemType Directory -Force -Path $resolvedBackup | Out-Null
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
$destination=Join-Path $resolvedBackup "anis-gym-$stamp.backup"
$env:PGPASSWORD=$env:APP_DATABASE_PASSWORD
try {
  & $dump.Source --host $hostName --port $port --username $env:APP_DATABASE_USER --dbname $database --format custom --file $destination --no-password
  if ($LASTEXITCODE -ne 0) { throw "pg_dump a échoué avec le code $LASTEXITCODE." }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
$imagesSetting=if($env:APP_IMAGES_DIR){$env:APP_IMAGES_DIR}else{Join-Path $PSScriptRoot '..\images'}
$images=if([IO.Path]::IsPathRooted($imagesSetting)){[IO.Path]::GetFullPath($imagesSetting)}else{[IO.Path]::GetFullPath((Join-Path (Split-Path $PSScriptRoot -Parent) $imagesSetting))}
if(Test-Path $images) {
  $archive=Join-Path $resolvedBackup "images-$stamp.zip"
  Compress-Archive -Path (Join-Path $images '*') -DestinationPath $archive -CompressionLevel Optimal
}
Get-ChildItem -LiteralPath $resolvedBackup -File -Filter '*.backup' |
  Where-Object LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) |
  Remove-Item -Force
Get-ChildItem -LiteralPath $resolvedBackup -File -Filter 'images-*.zip' |
  Where-Object LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) |
  Remove-Item -Force
Write-Output "Sauvegarde créée : $destination"
