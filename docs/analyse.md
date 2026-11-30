# Analyse du front-end : sécurité, extensibilité, résilience

Pour chaque axe : ce qui est **déjà en place** dans le front, puis nos **suggestions d'amélioration**, de la plus importante à la moins urgente. La conception est décrite dans [conception.md](conception.md).

## 1. Sécurité

### Déjà en place

| Mesure | Où | Ce qu'elle protège |
|---|---|---|
| Affichage par `<template>` + `textContent`, jamais `innerHTML` | toutes les pages | Un nom de produit ou un motif contenant du code s'affiche comme du texte : pas de XSS. |
| Aucun script ni style écrit dans le HTML (pas de `<script>` inline, pas de `onclick=`) | tous les `.html` | Permet d'activer une politique CSP stricte (voir suggestion 2). |
| Aucune bibliothèque externe (pas de CDN, pas de npm) | tout le dépôt | Personne ne peut injecter du code par une dépendance compromise. |
| Le front n'envoie jamais le prix d'une commande | `api.js`, `createOrder` | Un utilisateur ne peut pas choisir son prix : c'est le back qui le fixe. |
| Masquage des liens et redirections présentés comme du **confort** | `auth.js` | Le front ne se croit pas protégé : le back doit répondre 401 / 403. |
| Mot de passe généré affiché une seule fois, jamais stocké | `register.js` | Il ne reste pas dans le navigateur. |
| Champs de mot de passe vidés après un changement | `account.js` | Les mots de passe ne restent pas à l'écran. |

### Suggestions

1. **Servir l'application en HTTPS.** Le token et les mots de passe circulent dans chaque requête : en HTTP, n'importe qui sur le même réseau (Wi-Fi de l'école) peut les lire.
2. **Ajouter un en-tête Content-Security-Policy** envoyé par le back, par exemple `default-src 'self'`. Le navigateur refuse alors tout script qui ne vient pas de nos fichiers. Notre front n'a aucun script inline, donc il fonctionnerait sans modification. C'est une deuxième barrière si un XSS passait malgré `textContent`.
3. **Ne plus garder le token dans le `localStorage`.** Tout script exécuté sur la page peut le lire. Mieux : un cookie `HttpOnly` (illisible en JavaScript), `Secure` (HTTPS seulement) et `SameSite=Strict` (pas envoyé depuis un autre site, contre le CSRF). Il faudrait alors modifier `auth.js` et `request()`, et le back.
4. **Supprimer les données fictives avant la mise en production**, en particulier `MOCK_USERS` dans `api.js` : le fichier est public, et il contient des mots de passe de test.
5. **Donner une durée de vie courte au token**, et ajouter une route de déconnexion côté back. Aujourd'hui, `logout()` efface seulement le token du navigateur : une copie volée resterait valable.
6. **Obliger à changer le mot de passe généré à la première connexion** : il a été affiché à l'écran, donc quelqu'un a pu le voir.
7. **Limiter les tentatives de connexion côté back** (par exemple 5 essais par minute) contre les attaques par force brute. Le front ne peut pas le garantir.

## 2. Extensibilité

### Déjà en place

- **Un seul fichier pour les appels au back (`api.js`)** : si une route change, on ne modifie qu'une fonction, et aucune page.
- **`USE_MOCK`** : le front a été développé sans attendre le back. Passer au vrai serveur ne touche pas les pages.
- **Une page = un HTML + un script du même nom** : ajouter une fonctionnalité, c'est ajouter deux fichiers sans toucher aux autres.
- **Rôles déclarés dans le HTML (`data-role`)** : afficher un nouveau lien seulement pour l'admin, c'est un simple attribut.
- **Fonction `request()` commune** : le token, le JSON et les erreurs sont traités une seule fois pour toutes les routes.

### Suggestions

1. **Regrouper les fonctions dupliquées dans un fichier commun `js/utils.js`.** `formatPrice` est écrite dans 4 scripts et `eurosToCents` dans 2. Changer l'affichage des prix demande aujourd'hui 4 modifications.
2. **Générer le menu de navigation à un seul endroit.** Le `<header>` est recopié dans les 10 pages : ajouter une page oblige à modifier 10 fichiers. `auth.js` pourrait construire le menu à partir d'une liste `{ page, titre, rôle }`.
3. **Séparer les données fictives** de `api.js` dans un fichier `js/mock.js`. `api.js` fait 580 lignes, dont la moitié de données fictives qu'on supprimera.
4. **Passer aux modules JavaScript (`import` / `export`).** Aujourd'hui, les fonctions sont globales, et l'ordre des balises `<script>` compte. Avec les modules, chaque fichier déclare ce qu'il utilise.
5. **Versionner l'API (`/api/v1/...`)** : on pourrait faire évoluer les routes sans casser un front déjà déployé.
6. **S'appuyer sur la documentation OpenAPI générée par FastAPI** (`/docs`) comme contrat. Le front pourrait vérifier automatiquement que ses appels correspondent aux routes réelles.

## 3. Résilience

### Déjà en place

- **Trois états pour chaque appel** (chargement, erreur, liste vide) : la page n'est jamais blanche ou bloquée sans explication.
- **Panne réseau traduite en message clair** dans `request()` (« Impossible de contacter le serveur ») au lieu d'une erreur technique.
- **Toujours tester `response.ok`**, avec un message par défaut si le back ne renvoie pas le format `{"detail": ...}`.
- **Token expiré (401) géré** : la session est vidée et l'utilisateur est renvoyé vers la connexion, au lieu d'un menu « connecté » qui ne marche plus.
- **Boutons désactivés pendant l'envoi** : un double clic n'envoie pas deux commandes.
- **Le back revérifie tout** : si une donnée a changé entre l'affichage et l'envoi (produit supprimé, stock épuisé, jour fermé), le message du back (404, 409) est affiché.
- **Tests de bout en bout** dans un navigateur sans interface (Chrome) sur les pages admin, y compris en largeur téléphone.

### Suggestions

1. **Ajouter un délai maximum aux requêtes** (`AbortController`, par exemple 10 secondes). Aujourd'hui, si le back ne répond jamais, la page reste sur « Chargement… » indéfiniment.
2. **Proposer un bouton « Réessayer »** sur les messages d'erreur de chargement, au lieu d'obliger à recharger toute la page.
3. **Relancer automatiquement les lectures (GET) qui échouent**, une ou deux fois avec un délai croissant. Pas pour les POST : relancer une commande risquerait de la créer deux fois.
4. **Rendre la création de commande idempotente** : le front envoie un identifiant unique par commande, et le back ignore un doublon. Une commande ne serait plus créée deux fois si la réponse se perd et que l'utilisateur renvoie.
5. **Garder le catalogue en cache** (Service Worker) : les visiteurs pourraient consulter les menus même si le back est momentanément indisponible.
6. **Lancer les tests automatiquement** à chaque Pull Request (GitHub Actions), pour qu'une modification ne casse pas une page sans qu'on le voie.
7. **Remonter les erreurs du front** (route de journalisation côté back) : aujourd'hui, une erreur JavaScript chez un utilisateur reste invisible pour l'équipe.
