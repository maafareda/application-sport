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

Cette base sert au développement du serveur. L’application Windows finale utilisera la base PostgreSQL en ligne. Les variables doivent être définies dans l’environnement du serveur hébergé. Les écrans et les opérations métier seront ajoutés dans les cycles suivants.
