# Conception du front-end

Ce document décrit comment le front de Pol-eat-heck est organisé et comment il échange avec le back. Le modèle de données est décrit dans le dépôt [4a-isi-projet-db](https://github.com/manouDK/4a-isi-projet-db), les routes dans le dépôt [4a-isi-projet-back](https://github.com/manouDK/4a-isi-projet-back).

## 1. Contraintes et choix

| Contrainte | Conséquence dans le front |
|---|---|
| HTML / CSS / JavaScript sans framework | Pas de npm ni de build : les fichiers sont servis tels quels. |
| Le front est servi par le back (FastAPI, fichiers statiques) | Front et API ont la même adresse : chemins relatifs (`/api/...`), pas de CORS. |
| Le back est développé en parallèle | Le front fonctionne d'abord avec des **données fictives**, conformes au contrat d'interface (voir §6). |
| Données saisies par les utilisateurs (noms, motifs…) | Affichage avec `<template>` + `textContent`, jamais `innerHTML` (voir §7). |

## 2. Architecture en couches

Chaque page est découpée en trois couches. Une couche ne parle qu'à celle juste en dessous.

```mermaid
flowchart TB
    subgraph Navigateur
        H["Page HTML<br/>structure + &lt;template&gt;"]
        P["js/pages/xxx.js<br/>logique de la page"]
        A["js/auth.js<br/>session, rôle, menu"]
        API["js/api.js<br/>seul fichier qui appelle le back"]
        LS[("localStorage<br/>token + utilisateur")]
    end
    B["Back-end FastAPI<br/>/api/..."]
    D[("SQLite")]

    H --> P
    P --> API
    P --> A
    A --> LS
    API -- "lit le token" --> A
    API -- "fetch JSON<br/>Authorization: Bearer token" --> B
    B --> D
```

- **Page HTML** : la structure et les modèles (`<template>`) des éléments répétés (cartes, lignes de tableau). Aucune logique.
- **`js/pages/xxx.js`** : un script par page, du même nom. Il lit le formulaire, appelle une fonction de `api.js`, puis met à jour la page.
- **`js/api.js`** : une fonction par route (`getProducts`, `createOrder`…). C'est le **seul** fichier qui contient `fetch` et l'URL de base. Si une route change, on ne modifie qu'un endroit.
- **`js/auth.js`** : garde le token et l'utilisateur connecté, et affiche ou masque les liens du menu selon le rôle.

Chaque page charge ses trois scripts dans cet ordre, avec `defer` (le script s'exécute une fois le HTML lu) :

```html
<script src="js/api.js" defer></script>
<script src="js/auth.js" defer></script>
<script src="js/pages/index.js" defer></script>
```

## 3. Pages et droits d'accès

| Page | Accès | Rôle |
|---|---|---|
| `index.html` | public | catalogue des menus et produits |
| `login.html` | visiteur | connexion |
| `register.html` | visiteur | création de compte, mot de passe généré affiché une seule fois |
| `order.html` | connecté | commander un produit ou un menu à l'avance |
| `my-orders.html` | connecté | historique et statut de ses commandes |
| `account.html` | connecté | changer son mot de passe |
| `admin-products.html` | admin | ajouter, modifier, supprimer des produits ; stock et disponibilité |
| `admin-menus.html` | admin | créer et supprimer des menus ; composition, disponibilité, période |
| `admin-closures.html` | admin | jours de fermeture |
| `admin-users.html` | admin | bloquer / débloquer des comptes |

```mermaid
flowchart LR
    V((Visiteur)) --> index[index.html]
    V --> login[login.html]
    V --> register[register.html]
    register --> login
    login --> U((Utilisateur))
    login --> AD((Admin))
    U --> order[order.html]
    U --> myorders[my-orders.html]
    U --> account[account.html]
    AD --> ap[admin-products.html]
    AD --> am[admin-menus.html]
    AD --> ac[admin-closures.html]
    AD --> au[admin-users.html]
```

## 4. Session et rôles (`auth.js`)

- À la connexion, le back renvoie `{ token, user: { username, role } }`. Le front les range dans le `localStorage` (clés `poleatheck_token` et `poleatheck_user`).
- `api.js` ajoute l'en-tête `Authorization: Bearer <token>` à chaque requête.
- Les liens du menu portent un attribut `data-role` (`guest`, `logged`, `admin`) ; `updateNavigation()` les masque selon l'utilisateur.
- Les pages réservées appellent `requireLogin()` ou `requireAdmin()`, qui redirigent un visiteur non autorisé.

Masquer un lien ou rediriger n'est **que du confort** : un utilisateur peut modifier son `localStorage` à la main. La vraie protection est faite par le back, qui répond 401 (pas de token valide) ou 403 (pas admin, ou compte bloqué).

## 5. Communication avec le back (`api.js`)

### La fonction `request()`

Tous les appels passent par une seule fonction, `request(path, options)`, qui :

1. ajoute `Content-Type: application/json` et le token s'il existe ;
2. transforme une panne réseau (`fetch` qui échoue) en message clair : « Impossible de contacter le serveur » ;
3. sur un **401 alors qu'un token est envoyé** (token expiré), vide la session et renvoie vers `login.html` ;
4. vérifie `response.ok` ; sinon lit le message d'erreur au format du contrat `{"detail": "..."}` et le lance comme une `Error` ;
5. renvoie `null` pour un 204 (pas de contenu), sinon le JSON de la réponse.

Les pages n'ont donc qu'un `try / catch` à écrire : le message de l'erreur est directement affichable.

### Routes utilisées

Toutes les routes sont préfixées par `/api`. Ce sont celles que le front a proposées à l'équipe ; elles doivent être confirmées dans `docs/API.md` du dépôt back.

| Méthode | Route | Accès | Page | Corps envoyé |
|---|---|---|---|---|
| GET | `/products` | public | index, order, admin-products, admin-menus | — |
| GET | `/menus` | public | index, order, admin-menus | — |
| POST | `/auth/login` | public | login | `{ username, password }` |
| POST | `/users` | public | register | `{ username, name }` → réponse avec le mot de passe généré |
| PATCH | `/users/me/password` | connecté | account | `{ old_password, new_password }` |
| GET | `/closures` | public | order, admin-closures | — |
| POST | `/orders` | connecté | order | `{ pickup_date, id_product }` ou `{ pickup_date, id_menu }` |
| GET | `/orders/me` | connecté | my-orders | — |
| POST | `/products` | admin | admin-products | `{ name, price, stock, availability }` |
| PATCH | `/products/{id}` | admin | admin-products | champs modifiés uniquement |
| DELETE | `/products/{id}` | admin | admin-products | — |
| POST | `/menus` | admin | admin-menus | `{ name, price, availability, start_date, end_date, products: [{ id_product, quantity }] }` |
| PATCH | `/menus/{id}` | admin | admin-menus | `{ availability }` ou `{ start_date, end_date }` |
| DELETE | `/menus/{id}` | admin | admin-menus | — |
| POST | `/closures` | admin | admin-closures | `{ closure_date, reason }` |
| DELETE | `/closures/{id}` | admin | admin-closures | — |
| GET | `/users` | admin | admin-users | — |
| PATCH | `/users/{username}` | admin | admin-users | `{ state }` (1 = bloqué, 0 = actif) |

Conventions communes : JSON partout, dates `AAAA-MM-JJ`, prix en **centimes** (entiers) comme dans la base. Le front convertit en euros pour l'affichage et la saisie.

Le prix d'une commande n'est **pas** envoyé par le front : c'est le back qui le fixe, sinon un utilisateur pourrait choisir son prix.

## 6. Flux principaux

### Connexion

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant P as login.js
    participant A as api.js
    participant S as auth.js
    participant B as Back

    U->>P: saisit nom + mot de passe
    P->>A: loginUser(username, password)
    A->>B: POST /api/auth/login
    alt identifiants corrects
        B-->>A: 200 { token, user }
        A-->>P: { token, user }
        P->>S: saveSession(token, user)
        P->>U: redirection vers index.html
    else faux (401) ou compte bloqué (403)
        B-->>A: { "detail": "..." }
        A-->>P: Error(detail)
        P->>U: message d'erreur sous le formulaire
    end
```

### Création de compte

```mermaid
sequenceDiagram
    actor V as Visiteur
    participant P as register.js
    participant A as api.js
    participant B as Back

    V->>P: saisit nom d'utilisateur + nom
    P->>A: registerUser(username, name)
    A->>B: POST /api/users
    alt nom libre
        B-->>A: 201 { username, password }
        A-->>P: compte créé
        P->>V: affiche le mot de passe généré (une seule fois)
    else nom déjà pris
        B-->>A: 409 { "detail": "..." }
        P->>V: message d'erreur
    end
```

Le mot de passe n'est stocké nulle part côté front : s'il quitte la page, il ne pourra plus le revoir.

### Commande à l'avance

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant P as order.js
    participant A as api.js
    participant B as Back

    P->>A: getProducts(), getMenus(), getClosures()
    A->>B: GET /api/products, /api/menus, /api/closures
    B-->>P: listes
    P->>U: liste des articles disponibles + jours de fermeture
    U->>P: choisit un article et une date de retrait
    P->>A: createOrder(pickup_date, { id_product } ou { id_menu })
    A->>B: POST /api/orders (avec token)
    alt commande acceptée
        B-->>P: 201 commande créée (prix fixé par le back)
        P->>U: confirmation
    else jour fermé, stock épuisé, article indisponible
        B-->>P: 409 ou 422 { "detail": "..." }
        P->>U: message d'erreur
    end
```

Le front empêche déjà les cas évidents (date passée, article indisponible), mais le back revérifie tout : le front n'est jamais une garantie.

## 7. Affichage des données

- **Trois états pour chaque appel** : un message « Chargement… », un message d'erreur clair si l'appel échoue, et un message si la liste est vide.
- **`<template>` + `textContent`** : les éléments répétés sont clonés depuis un `<template>` du HTML et remplis avec `textContent`. Un nom de produit comme `<script>…</script>` s'affiche alors comme du texte et n'est jamais exécuté (protection contre le XSS).
- **Boutons désactivés pendant l'envoi** : évite qu'un double clic envoie deux fois la même commande.
- **Responsive** : une seule feuille `css/style.css`, pensée d'abord pour le téléphone (une colonne) ; à partir de 640 px de large, une `@media` passe les cartes en grille.

## 8. Données fictives et passage au vrai back

En haut de `api.js`, la constante `USE_MOCK` choisit la source des données :

```js
const USE_MOCK = true;   // données fictives
const USE_MOCK = false;  // vrai back
```

Avec `true`, chaque fonction renvoie des données fictives calquées sur `schema.sql` et imite les erreurs du back (401, 403, 404, 409, 422) avec les mêmes messages. Les pages ne savent pas d'où viennent les données : passer à `false` ne demande aucune modification dans les pages. Il restera à supprimer les données fictives (notamment `MOCK_USERS`, qui contient des mots de passe de test).

Limite connue : les données fictives sont en mémoire, elles reviennent à leur état initial à chaque changement de page.
