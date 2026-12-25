# Avancement

## Préparation Windows

- Projet ouvert dans `D:\application-sport`. Les branches `feature/serveur-base`, `feature/app-base` et `feature/produits` existent localement.
- Java 25, Docker Desktop, Flutter 3.50.4 et Inno Setup 6 sont présents.
- Les tests Testcontainers ont réussi avec Docker Desktop.
- Visual Studio Build Tools ne contient pas la toolchain C++ Windows. La compilation du binaire et de l’installateur reste bloquée.
- Le PDF du cahier des charges n’est pas présent. `docs/` reste ignoré par Git comme demandé.
- Aucun secret n’a été ajouté au dépôt.

## Maquette et interface

- Le prototype de référence est `design/anis-gym-supply.html`.
- L’application Flutter Windows reprend la navigation latérale, le thème sombre doré, le thème clair, le français et l’arabe avec RTL.
- Les produits acceptent une photo JPG, PNG ou WebP de 5 Mo maximum. Une grille de produits avec photos est affichée dans le dialogue de vente.
- Le raccourci F2 ouvre la vente et Ctrl+F place le curseur dans la recherche.
- Le thème et la langue sont enregistrés localement dans les préférences Windows. Aucune base locale n’est créée.
- La dépendance Flutter `material_ui` est conservée car Flutter 3.50.4 signale `flutter/material.dart` comme déprécié et recommande ce paquet. Elle a été validée par `flutter analyze`.

## Cycle 1 — serveur et migrations

- Spring Boot, Java 25, Maven Wrapper, PostgreSQL et migrations Flyway V1 à V3 sont en place. Les tables couvrent produits, clients, lots, pertes, ventes, lignes et paiements.
- Le profil `demo` est facultatif et charge quatre produits, six lots, trois clients et cinq ventes dans une base de démonstration.
- Les migrations V4 à V6 ajoutent l’idempotence des encaissements clients, l’annulation et les paramètres.
- La dernière exécution de `server\\mvnw.cmd test` a réussi avec 7 tests, 0 échec et 0 erreur. Les tests couvrent les migrations, contraintes, données de démonstration, persistance, démarrage Spring, vente FIFO, idempotence et paiement des dettes en commençant par la plus ancienne.

## Cycle 2 — connexion et sécurité

- Non réalisé. Il n’y a pas d’écran de connexion, de jeton ou de contrôle d’accès sur l’API.
- Compose lie le port de l’API à `127.0.0.1`. Ne pas publier ni héberger cette API sur un réseau avant la mise en place et la validation de l’authentification et du HTTPS.

## Cycle 3 — application Windows

- Application Flutter créée dans `app/`, avec tableau de bord, navigation, produits, stock, vente, clients, ventes, rapports et paramètres.
- Analyse Flutter réussie et 3 tests Flutter réussis lors de la dernière exécution.
- Les écrans ne sont pas encore validés visuellement dans une version Windows compilée. `flutter build windows --release` échoue en l’absence de la toolchain C++ de Visual Studio.
- Le parcours d’authentification du cycle reste absent avec le cycle 2.

## Cycles 4 à 9 — opérations métier

- API et interface disponibles pour produits, photos, lots, pertes, clients, paiements, ventes, annulations et rapports.
- La vente est transactionnelle, utilise les lots les plus proches de l’expiration et accepte un identifiant idempotent. Les calculs et montants en centimes sont faits par le serveur.
- Le paiement client répartit le montant sur les ventes les plus anciennes et accepte un identifiant idempotent.
- Les reçus et rapports PDF sont produits côté serveur avec PDFBox 3.0.8. Les exports CSV sont également produits côté serveur. Cette dépendance est expliquée dans `server/README.md`.
- L’interface contient des parcours fonctionnels, mais il reste des éléments des cycles à compléter, notamment les filtres et la pagination des ventes, l’historique détaillé des clients, l’aperçu du coût d’achat dans l’écran de création de lot et une revue UX complète avec Anis.
- Les scénarios de concurrence, l’ensemble des validations d’API et les calculs du tableau de bord doivent encore recevoir des tests dédiés.

## Cycle 10 — paramètres et livraison

- Les paramètres, catégories, seuils d’alerte et thème sont persistés dans PostgreSQL. Le changement de logo peut être envoyé par l’interface.
- Le conteneur serveur, Compose local, exemple d’environnement, scripts PowerShell de sauvegarde et de restauration, guide local `docs/restauration.md` et script de préparation de livraison sont créés.
- La syntaxe des scripts PowerShell et la configuration Compose ont été vérifiées. La restauration n’a pas été exécutée sur une base jetable. La tâche quotidienne du Planificateur Windows doit encore être configurée.
- La livraison n’a pas été générée. La toolchain C++ et `installer/vc_redist.x64.exe` manquent. Le test d’installation sur un autre PC n’a donc pas été réalisé.
- Le reverse proxy HTTPS et l’hébergement ne sont pas configurés. L’API ne doit pas être exposée avant la fin du cycle 2.

## Prochaines validations

1. Compiler et lancer l’interface sur Windows après installation de Visual Studio Build Tools avec le composant C++.
2. Tester avec Anis les ventes, paiements, images, pertes, annulations et affichage clair/arabe, environ 30 à 45 minutes.
3. Tester la restauration sur une base PostgreSQL jetable et vérifier les images avant toute donnée réelle, environ 30 minutes.
4. Ajouter et valider l’authentification de l’API avant tout hébergement public.
5. Générer et tester l’installateur sur un autre PC après disponibilité de `vc_redist.x64.exe`.

Les modifications en cours sont sur `feature/produits`. Elles n’ont pas été poussées sur le dépôt public.
