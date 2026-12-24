# Serveur Anis Gym Supply

Java 25, Spring Boot, Maven et PostgreSQL. Les migrations Flyway créent les tables au démarrage. Le profil demo charge les données fictives dans une base vide. Ne pas activer ce profil sur une base réelle.

## Tests

Démarrer Docker Desktop, puis depuis le dossier server dans PowerShell

```powershell
.\mvnw.cmd test
```

Testcontainers démarre un PostgreSQL temporaire. Les tests vérifient les migrations, les contraintes, les données de démonstration, le démarrage Spring et la persistance après redémarrage.

## Base de développement et démarrage

Depuis le dossier server, dans le même terminal PowerShell

```powershell
$env:APP_DATABASE_USER = 'gym_dev'
$env:APP_DATABASE_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Mot de passe PostgreSQL de développement' -AsSecureString)).Password
$env:APP_DATABASE_URL = 'jdbc:postgresql://localhost:5432/gym_supply'
docker compose -f compose.dev.yml up -d --wait
.\mvnw.cmd spring-boot:run
```

Pour une base de démonstration vide, lancer le serveur avec le profil demo

```powershell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=demo"
```

Pour arrêter la base de développement en conservant ses données

```powershell
docker compose -f compose.dev.yml down
```

Cette base sert au développement du serveur. L’application Windows utilise l’API et ne stocke pas de base locale. Les points d’accès couvrent les produits et photos, lots et pertes, clients et paiements, ventes et annulations, rapports, paramètres, reçus et exports. PDFBox 3.0.8 génère les reçus et rapports PDF. Les exports CSV sont produits côté serveur.

## Serveur conteneurisé local

Copier `.env.example` en `.env`, définir `POSTGRES_DB`, `APP_DATABASE_USER` et un mot de passe fort `APP_DATABASE_PASSWORD`, puis démarrer la pile locale

```powershell
docker compose -f compose.yml up -d --build
```

Le port Compose est lié à `127.0.0.1`. L’API de gestion n’a pas encore de protection de connexion ni de HTTPS. Ne publiez pas et n’hébergez pas cette pile sur un réseau. `APP_IMAGES_DIR` doit désigner un dossier persistant de l’hôte pour permettre l’archivage des photos.

## Sauvegarde et restauration

Installer `pg_dump` et `pg_restore` sur l’hôte Windows puis définir `APP_DATABASE_URL`, `APP_DATABASE_USER`, `APP_DATABASE_PASSWORD` et `APP_IMAGES_DIR` dans l’environnement du compte de sauvegarde. Planifier `scripts/sauvegarder.ps1` une fois par jour avec le Planificateur de tâches Windows. `APP_BACKUP_DIR` et `APP_BACKUP_RETENTION_DAYS` sont facultatifs. La procédure est dans `docs/restauration.md`.

Les scripts de sauvegarde et de restauration passent la vérification de syntaxe PowerShell. La restauration n’a pas encore été testée sur une base temporaire. La livraison Windows reste bloquée par la toolchain C++ manquante et l’absence de `installer/vc_redist.x64.exe`.
