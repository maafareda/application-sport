# Anis Gym Supply

Application de gestion locale pour Windows 10 et 11 64 bits. Elle fonctionne sans Internet et conserve les données sur le PC.

## Version locale

- `web/` contient l’interface Angular et TypeScript.
- `desktop/` contient l’application Electron, la gestion SQLite et les tests.
- `installer/anis-gym-local.iss` décrit l’installateur Windows.
- `desktop/creer-installateur.ps1` construit l’installateur.

## Développement

Installer Node.js 24 et npm. Depuis la racine du projet

```powershell
Set-Location web
npm ci
Set-Location ../desktop
npm ci
Set-Location ..
node --test desktop/database.test.cjs
```

Pour créer l’installateur, installer aussi Inno Setup 6 et placer le redistribuable Visual C++ x64 dans `installer/vc_redist.x64.exe`, puis lancer

```powershell
& ./desktop/creer-installateur.ps1
```

L’installateur est créé dans `Reda-Local/Anis-Gym-Setup.exe`. Il reste local et peut être distribué séparément.

## Autres versions

Les dossiers `app/` et `server/` conservent les anciennes versions Flutter et Spring Boot. Les maquettes sont dans `design/`.

## Données locales

Les données de l’application sont enregistrées sur le PC de l’utilisateur. Utiliser les paramètres de l’application pour créer ou restaurer une sauvegarde. Les sauvegardes, installateurs compilés, dépendances et fichiers de travail locaux sont exclus de Git.
