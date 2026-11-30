# 4a-isi-projet-front

Front-end de **Pol-eat-heck**, une application web permettant de créer des menus permanents à la semaine, avec un système de réservation.

Projet réalisé dans le cadre du TP 5 de 4A ISI.

## Dépôts du projet

| Partie | Dépôt | Technologies |
|---|---|---|
| Front-end (ce dépôt) | [4a-isi-projet-front](https://github.com/manouDK/4a-isi-projet-front) | HTML, CSS, JavaScript |
| Back-end (dépôt d'assemblage) | [4a-isi-projet-back](https://github.com/manouDK/4a-isi-projet-back) | Python, FastAPI, SQLModel |
| Base de données | [4a-isi-projet-db](https://github.com/manouDK/4a-isi-projet-db) | SQLite |

La documentation globale du projet (contrat d'interface `docs/API.md`, architecture, charte d'équipe `CONTRIBUTING.md`) sera centralisée dans le dépôt back.

## Fonctionnalités

- **Visiteur** : consulter les produits et les menus, créer un compte (le mot de passe généré n'est affiché qu'une seule fois), se connecter.
- **Utilisateur connecté** : commander des produits ou des menus à l'avance, consulter ses commandes, changer son mot de passe.
- **Administrateur** : gérer les produits et leur stock, les menus et leur disponibilité, les jours de fermeture, et bloquer / débloquer des comptes.

Le paiement n'est pas géré dans l'application : il se fait au moment du retrait de la commande.

## Architecture globale

```mermaid
flowchart LR
    N[Navigateur<br/>HTML / CSS / JS] -- "fetch (JSON) /api/..." --> B[Back-end<br/>FastAPI]
    B -- SQLModel --> D[(SQLite)]
```

En production, le front sera intégré au dépôt back (submodule Git ou lien symbolique) et servi en statique par FastAPI, sur la même adresse que l'API. Les appels utilisent donc des chemins relatifs.

## Équipe

| Membre | GitHub | Rôle |
|---|---|---|
| Ahmad | [ahmaditani24](https://github.com/ahmaditani24) | Front-end (responsable de ce dépôt) |
| Manuella | [manouDK](https://github.com/manouDK) | Base de données, binôme d'intégration |
| Jephte | [jomojephte-star](https://github.com/jomojephte-star) | Back-end, binôme d'intégration |
| Enseignant | [esirem-chassel](https://github.com/esirem-chassel) | Collaborateur (suivi du projet) |

## Lancer le front en local

Pendant le développement, ouvrir le dossier dans VS Code et utiliser l'extension **Live Server** (bouton « Go Live »), ou lancer :

```bash
python -m http.server 5500
```

puis ouvrir `http://localhost:5500`.

Tant que les routes du back ne sont pas prêtes, le front utilise des données fictives conformes au contrat d'interface. Elles sont activées par la constante `USE_MOCK = true` en haut de `js/api.js` : la passer à `false` fait appeler le vrai back, sans rien changer dans les pages. Les données fictives sont en mémoire : elles reviennent à leur état initial à chaque changement de page.

Comptes de test (données fictives) : `alice` / `alice123` (utilisateur), `bob` / `bob123` (compte bloqué), `admin` / `admin123` (administrateur).

## Structure du dépôt

```
4a-isi-projet-front/
├── index.html                catalogue public (menus et produits)
├── login.html                connexion
├── register.html             création de compte (mot de passe généré affiché une fois)
├── order.html                commander un produit ou un menu à l'avance (connecté)
├── my-orders.html            mes commandes (connecté)
├── account.html              changement de mot de passe (connecté)
├── admin-products.html       produits : ajout, stock, disponibilité, suppression (admin)
├── admin-menus.html          menus : création, composition, période, suppression (admin)
├── admin-closures.html       jours de fermeture (admin)
├── admin-users.html          blocage / déblocage des comptes (admin)
├── css/
│   └── style.css             style commun à toutes les pages
├── js/
│   ├── api.js                seul fichier qui appelle le back (+ données fictives)
│   ├── auth.js               session : token, utilisateur connecté, rôle, menu
│   └── pages/                un script par page, même nom que la page
│       ├── index.js
│       ├── login.js
│       ├── register.js
│       ├── order.js
│       ├── my-orders.js
│       ├── account.js
│       ├── admin-products.js
│       ├── admin-menus.js
│       ├── admin-closures.js
│       └── admin-users.js
├── .gitattributes            fins de ligne LF
└── README.md
```

Chaque page `xxx.html` charge trois scripts : `js/api.js`, `js/auth.js` et son propre `js/pages/xxx.js`.

Masquer un lien ou rediriger un visiteur sur une page admin n'est que du confort : la sécurité (401 non connecté, 403 non autorisé ou compte bloqué) est vérifiée par le back.
