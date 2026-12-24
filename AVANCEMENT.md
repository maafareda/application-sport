# Avancement

## Préparation Windows

- Branche vérifiée : feature/serveur-base.
- Instructions Copilot créées et exclusions docs/, livraison/, build/ ajoutées.
- Java 25 et Docker vérifiés. Le moteur Docker répond en session Windows.
- Extensions Java, Spring Boot, Dart et Flutter vérifiées ou installées. Copilot Chat est intégré à VS Code. La connexion GitHub reste à vérifier dans VS Code.
- Inno Setup 6 installé dans le profil Windows.
- SDK Flutter stable 3.50.4 installé et ajouté au PATH utilisateur. flutter doctor exécuté avec le contrôle des mises à jour désactivé pour cette commande.
- Installation de Visual Studio Build Tools avec C++ interrompue (code 1602). flutter doctor indique les composants MSVC, C++ CMake et Windows SDK manquants.
- Cahier des charges à compléter dès réception du PDF.
- Préparation initiale terminée.
- Les avertissements Android et Chrome de flutter doctor concernent des cibles hors du projet Windows.

## Maquette visuelle

- Prototype HTML autonome dans design/anis-gym-supply.html, avec navigation et données fictives. Style sombre et doré inspiré de la référence. Aucun serveur ni cycle applicatif développé.

- Maquette enrichie avec thèmes clair/sombre, interface français/arabe et sélection de photo par produit. Préférences conservées dans le navigateur, photos limitées à la session de démonstration.

## Cycle 1 — serveur et base

- Serveur Java 25 et Spring Boot 4.2.0 créé dans server/ avec Maven Wrapper.
- PostgreSQL et migrations Flyway V1 à V3 pour les produits, lots, clients, ventes, lignes, paiements et pertes.
- Profil demo facultatif, réservé à une base vide. Quatre produits, six lots, trois clients et cinq ventes.
- Tests exécutés avec .\mvnw.cmd test sur Docker et PostgreSQL 17. Résultat final : 5 réussis, 0 échec, 0 ignoré. Vérification du démarrage Spring, des migrations, des contraintes, des données de démonstration et de la persistance après redémarrage.
- Dépendances Maven retenues : Spring Web pour les futurs appels HTTP, Data JPA pour la persistance, Validation pour les futurs formulaires, Flyway et son module PostgreSQL pour les migrations, pilote PostgreSQL pour les connexions.
- JUnit 5 et Testcontainers PostgreSQL/Jupiter permettent les tests sur une base temporaire. Avec Spring Boot 4, le démarrage Spring est testé directement depuis JUnit 5, sans extension Spring pour JUnit 6.
- Commandes de démarrage et de test dans server/README.md. La base Docker de développement est réservée au serveur.
- Référence visuelle validée dans design/ : thèmes clair/sombre, français/arabe et photos choisies par produit. Les écrans Flutter restent prévus au cycle 3.
- Le PDF du cahier des charges reste à fournir. Le schéma suit les règles détaillées des cycles transmis.
