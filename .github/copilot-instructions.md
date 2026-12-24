# Anis Gym Supply : instructions du projet

Application desktop Windows pour Anis, propriétaire d'une salle de musculation. Interface en français simple.
Il n'y a pas d'application Android ni d'APK : seul le PC Windows est visé.

## Technologies
- Client : Flutter, cible Windows uniquement. Dossier app/.
- Serveur : API REST Spring Boot, Java 25, Maven, HTTPS. Dossier server/.
- Base : une seule PostgreSQL en ligne, migrations Flyway. Aucune base locale sur les PC.
- Tests : JUnit 5 et Testcontainers (serveur), flutter test (client).
- Livraison : dossier « livraison/application finalisée en version Reda » (installateur Windows).

## Règles permanentes
- Les règles métier et les calculs sont faits uniquement par le serveur.
- L'argent est stocké en centimes (entiers). Affichage en DH.
- Dates affichées en jj/mm/aaaa, fuseau Africa/Casablanca.
- Chaque vente et chaque paiement porte un identifiant unique envoyé par le client (idempotence).
- Aucun secret dans le code ni dans le dépôt : mots de passe et clés via variables d'environnement.
- Ne jamais annoncer qu'un test passe sans l'avoir exécuté.
- Ne pas ajouter de dépendance sans l'expliquer dans AVANCEMENT.md.
- En cas de doute sur une règle métier, poser une seule question précise.
- Coder uniquement l'étape demandée, sans casser les étapes précédentes.
- Lire AVANCEMENT.md au début de chaque session et le mettre à jour à la fin.
- Les couleurs d'état ont toujours un texte : vert payé, orange partiel, rouge impayé ou expiré.

## Expérience utilisateur

- Français simple et arabe avec affichage de droite à gauche. Prévoir les modes clair et sombre.
- Référence visuelle validée dans design/anis-gym-supply.html. Accent doré pour les actions, couleurs d’état accompagnées de texte et d’une icône.
- Une action principale visible en bas à droite de chaque écran. Navigation latérale sur Windows.
- Montants en DH, dates en jj/mm/aaaa. Texte d’au moins 14 px, chiffres clés de 24 px ou plus.
- Cibles de 40 px minimum, espacements de 8 px. Navigation au clavier et focus visible.
- Prévoir les états chargement, vide et erreur pour chaque liste. Les erreurs de champ apparaissent près du champ.
- Confirmer les actions destructives. Annuler avec Échap. Messages de succès de 3 secondes.
- Un seul dialogue à la fois. Lisible de 1280 × 720 à 1920 × 1080, y compris à 125 %.
- L’utilisateur choisit une photo pour chaque produit avec aperçu. Formats JPG, PNG et WebP, maximum 5 Mo.
