# Anis Gym Supply sur le web

L’interface Angular et TypeScript utilise l’API Spring Boot existante. PostgreSQL conserve les produits, ventes, clients et paiements. Tous les navigateurs qui utilisent le même serveur voient les mêmes données enregistrées.

## Développement local

Installer Node.js 24.15 ou plus récent dans la série 24 avec npm. Java 25, PostgreSQL et Maven Wrapper sont utilisés par le serveur. Les instructions pour démarrer PostgreSQL et Spring Boot sont dans `server/README.md`.

Depuis `web`, lancer

```powershell
npm ci
npm start
```

Ouvrir l’adresse indiquée par Angular, habituellement http://localhost:4200. Le proxy de développement transmet les appels de données au serveur local sur le port 8080.

## Construire un seul ensemble

Depuis `web`, lancer `npm run build`. Depuis `server`, lancer `.\mvnw.cmd -DskipTests package`. Maven ajoute les fichiers web compilés au JAR. Avec les variables de base de données définies pour Spring Boot, le JAR sert l’interface et l’API sur la même adresse.

Le Dockerfile du serveur construit également Angular et Spring Boot. Les photos doivent être conservées dans un volume persistant avec PostgreSQL pour garder les données après redémarrage.

## Téléphone et PC

Sur un réseau local, un appareil peut ouvrir l’adresse du serveur si le serveur est accessible sur ce réseau. Pour la 4G, un hébergement accessible sur Internet est nécessaire. Aucun hébergement public n’a été créé. La connexion utilisateur demandée reste à réaliser avant une mise en ligne publique.
