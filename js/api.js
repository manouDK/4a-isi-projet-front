// Adresse de base du back. Chemin relatif : en production, le front est servi par le back.
const API_BASE_URL = "/api";

// true tant que les routes n'existent pas côté back ; passer à false pour utiliser le vrai serveur.
const USE_MOCK = true;

// Données fictives calquées sur la table "product" de schema.sql (prix en centimes).
const MOCK_PRODUCTS = [
    { id_product: "P1", name: "Sandwich jambon", price: 350, stock: 12, availability: 1 },
    { id_product: "P2", name: "Salade César", price: 520, stock: 0, availability: 1 },
    { id_product: "P3", name: "Compote", price: 150, stock: 30, availability: 0 }
];

// Données fictives calquées sur la table "menu" + la table d'association "menu_product".
const MOCK_MENUS = [
    {
        id_menu: "M1",
        name: "Menu midi",
        price: 750,
        availability: 1,
        start_date: null,
        end_date: null,
        products: [
            { id_product: "P1", name: "Sandwich jambon", quantity: 1 },
            { id_product: "P3", name: "Compote", quantity: 1 }
        ]
    },
    {
        id_menu: "M2",
        name: "Menu de la semaine",
        price: 900,
        availability: 0,
        start_date: "2026-11-30",
        end_date: "2026-12-04",
        products: [
            { id_product: "P2", name: "Salade César", quantity: 1 },
            { id_product: "P3", name: "Compote", quantity: 2 }
        ]
    }
];

// Point de passage unique vers le back : token, JSON et erreurs sont gérés ici, une seule fois.
// options = { method: "POST", body: {...} } ; par défaut, une requête GET sans corps.
async function request(path, options = {}) {
    const headers = { "Content-Type": "application/json" };

    // getToken() vient de auth.js : il est défini au moment où request() est appelée
    const token = getToken();
    if (token !== null) {
        headers["Authorization"] = "Bearer " + token;
    }

    let response;
    try {
        response = await fetch(API_BASE_URL + path, {
            method: options.method || "GET",
            headers: headers,
            body: options.body === undefined ? undefined : JSON.stringify(options.body)
        });
    } catch (networkError) {
        // fetch n'échoue que si le serveur est injoignable (pas pour un code 404 ou 500)
        throw new Error("Impossible de contacter le serveur. Réessayez plus tard.");
    }

    // 401 avec un token = token expiré ou invalide : sans ce cas, le menu afficherait
    // encore « connecté » alors que le back refuse tout. Sans token (ex. mauvais identifiants
    // à la connexion), c'est une erreur normale : on la laisse passer.
    if (response.status === 401 && token !== null) {
        clearSession();
        window.location.href = "login.html";
        throw new Error("Votre session a expiré. Reconnectez-vous.");
    }

    if (!response.ok) {
        // Le contrat prévoit des erreurs au format {"detail": "message"}
        const body = await response.json().catch(() => null);
        const hasDetail = body !== null && typeof body.detail === "string";
        throw new Error(hasDetail ? body.detail : "Erreur du serveur (code " + response.status + ").");
    }

    // 204 = succès sans contenu (ex. suppression) : il n'y a pas de JSON à lire
    if (response.status === 204) {
        return null;
    }
    return await response.json();
}

// Route supposée GET /api/products : à confirmer dans docs/API.md
async function getProducts() {
    if (USE_MOCK) {
        return MOCK_PRODUCTS;
    }
    return await request("/products");
}

// Route supposée GET /api/menus : à confirmer dans docs/API.md
async function getMenus() {
    if (USE_MOCK) {
        return MOCK_MENUS;
    }
    return await request("/menus");
}

// Comptes fictifs pour tester les 3 cas : utilisateur, compte bloqué, administrateur.
// Ce ne sont que des données de test : elles disparaîtront avec USE_MOCK = false.
const MOCK_USERS = [
    { username: "alice", name: "Alice Martin", password: "alice123", role: "user", blocked: false },
    { username: "bob", name: "Bob Durand", password: "bob123", role: "user", blocked: true },
    { username: "admin", name: "Administrateur", password: "admin123", role: "admin", blocked: false }
];

// Imite les réponses du back : 401 si identifiants faux, 403 si compte bloqué.
function mockLogin(username, password) {
    const user = MOCK_USERS.find((candidate) =>
        candidate.username === username && candidate.password === password
    );

    if (user === undefined) {
        throw new Error("Nom d'utilisateur ou mot de passe incorrect.");
    }
    if (user.blocked) {
        throw new Error("Ce compte est bloqué. Contactez un administrateur.");
    }
    return { token: "mock-token-" + user.username, user: { username: user.username, role: user.role } };
}

// Route proposée POST /api/auth/login : à confirmer dans docs/API.md
async function loginUser(username, password) {
    if (USE_MOCK) {
        return mockLogin(username, password);
    }
    return await request("/auth/login", {
        method: "POST",
        body: { username: username, password: password }
    });
}

// Faux mot de passe pour tester l'affichage. Le vrai est généré par le back :
// le front ne doit jamais pouvoir choisir le mot de passe d'un compte.
function mockGeneratePassword() {
    const characters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let password = "";
    for (let i = 0; i < 10; i++) {
        password += characters[Math.floor(Math.random() * characters.length)];
    }
    return password;
}

// Imite les réponses du back : 422 si un champ est vide, 409 si nom déjà pris.
function mockRegister(username, name) {
    if (username === "") {
        throw new Error("Le nom d'utilisateur est obligatoire.");
    }
    // name est NOT NULL dans la table user : le back le refusera vide
    if (name === "") {
        throw new Error("Le nom affiché est obligatoire.");
    }
    const alreadyTaken = MOCK_USERS.some((candidate) => candidate.username === username);
    if (alreadyTaken) {
        throw new Error("Ce nom d'utilisateur est déjà pris.");
    }

    const password = mockGeneratePassword();
    // Ajout en mémoire seulement : il sera perdu au prochain rechargement de page
    MOCK_USERS.push({ username: username, name: name, password: password, role: "user", blocked: false });
    return { username: username, password: password };
}

// Route proposée POST /api/users : à confirmer dans docs/API.md
// username = id_user (identifiant de connexion), name = nom affiché (colonne NOT NULL de user).
// Réponse attendue (201) : { "username": "...", "password": "..." }
async function registerUser(username, name) {
    if (USE_MOCK) {
        return mockRegister(username, name);
    }
    return await request("/users", {
        method: "POST",
        body: { username: username, name: name }
    });
}

// Imite les réponses du back : 400 si l'ancien mot de passe est faux, 422 si le nouveau est invalide.
// Pas 401 : request() déconnecte sur un 401, et une faute de frappe ne doit pas déconnecter.
function mockChangePassword(oldPassword, newPassword) {
    // getCurrentUser() vient de auth.js : en mode fictif, on retrouve le compte par son nom
    const currentUser = getCurrentUser();
    const user = MOCK_USERS.find((candidate) => candidate.username === currentUser.username);

    if (user === undefined || user.password !== oldPassword) {
        throw new Error("Le mot de passe actuel est incorrect.");
    }
    if (newPassword.length < 8) {
        throw new Error("Le nouveau mot de passe doit contenir au moins 8 caractères.");
    }
    if (newPassword === oldPassword) {
        throw new Error("Le nouveau mot de passe doit être différent de l'actuel.");
    }

    // Modifié en mémoire seulement : perdu au prochain rechargement de page
    user.password = newPassword;
    return null;
}

// Route proposée PATCH /api/users/me/password : à confirmer dans docs/API.md
// "me" = l'utilisateur du token : le front n'envoie jamais de nom, on ne peut changer que son propre mot de passe.
// Réponse attendue : 204 (pas de contenu).
async function changePassword(oldPassword, newPassword) {
    if (USE_MOCK) {
        return mockChangePassword(oldPassword, newPassword);
    }
    return await request("/users/me/password", {
        method: "PATCH",
        body: { old_password: oldPassword, new_password: newPassword }
    });
}

// Convertit un compte fictif au format de la table standard_user : state 0 = actif, 1 = bloqué.
// Le mot de passe n'est jamais renvoyé : le back ne doit pas l'exposer, même à un admin.
function mockToPublicUser(user) {
    return { username: user.username, name: user.name, state: user.blocked ? 1 : 0 };
}

// Route proposée GET /api/users (admin) : à confirmer dans docs/API.md
// Seuls les utilisateurs standards : un administrateur ne peut pas être bloqué (pas de colonne state).
// Réponse attendue (200) : [{ "username": "alice", "name": "Alice Martin", "state": 0 }, ...]
async function getUsers() {
    if (USE_MOCK) {
        return MOCK_USERS.filter((user) => user.role === "user").map(mockToPublicUser);
    }
    return await request("/users");
}

// Route proposée PATCH /api/users/{username} (admin) : à confirmer dans docs/API.md
// state = 1 pour bloquer, 0 pour débloquer. Un compte bloqué reçoit 403 à la connexion.
// Réponse attendue (200) : le compte modifié, au même format que GET /api/users.
async function setUserState(username, state) {
    if (USE_MOCK) {
        const user = MOCK_USERS.find((candidate) => candidate.username === username && candidate.role === "user");
        if (user === undefined) {
            throw new Error("Compte introuvable.");
        }
        user.blocked = state === 1;
        return mockToPublicUser(user);
    }
    return await request("/users/" + encodeURIComponent(username), { method: "PATCH", body: { state: state } });
}

// Données fictives calquées sur la table "closure" de schema.sql.
const MOCK_CLOSURES = [
    { id_closure: "C1", closure_date: "2026-12-02", reason: "Inventaire" },
    { id_closure: "C2", closure_date: "2026-12-25", reason: "Noël" }
];

// Route proposée GET /api/closures : à confirmer dans docs/API.md
async function getClosures() {
    if (USE_MOCK) {
        return MOCK_CLOSURES;
    }
    return await request("/closures");
}

// Même raison que pour les produits : un compteur évite de réutiliser un identifiant supprimé.
let mockNextClosureNumber = MOCK_CLOSURES.length + 1;

// Imite les réponses du back : 422 si la date manque, 409 si elle est déjà fermée
// (closure_date est UNIQUE dans schema.sql).
function mockCreateClosure(fields) {
    if (fields.closure_date === "") {
        throw new Error("Choisissez une date de fermeture.");
    }
    if (MOCK_CLOSURES.some((closure) => closure.closure_date === fields.closure_date)) {
        throw new Error("Ce jour est déjà marqué comme fermé.");
    }
    const closure = { id_closure: "C" + mockNextClosureNumber, ...fields };
    mockNextClosureNumber++;
    MOCK_CLOSURES.push(closure);
    return closure;
}

// Route proposée POST /api/closures (admin) : à confirmer dans docs/API.md
// fields = { closure_date: "AAAA-MM-JJ", reason: "Inventaire" ou null }
// Le back génère id_closure. Réponse attendue (201) : la fermeture créée.
async function createClosure(fields) {
    if (USE_MOCK) {
        return mockCreateClosure(fields);
    }
    return await request("/closures", { method: "POST", body: fields });
}

// Route proposée DELETE /api/closures/{id} (admin) : à confirmer dans docs/API.md
// Rouvre le restaurant ce jour-là. Réponse attendue : 204 (pas de contenu).
async function deleteClosure(closureId) {
    if (USE_MOCK) {
        const closure = MOCK_CLOSURES.find((candidate) => candidate.id_closure === closureId);
        if (closure === undefined) {
            throw new Error("Fermeture introuvable.");
        }
        MOCK_CLOSURES.splice(MOCK_CLOSURES.indexOf(closure), 1);
        return null;
    }
    return await request("/closures/" + encodeURIComponent(closureId), { method: "DELETE" });
}

// Commandes fictives créées pendant la visite (perdues au rechargement).
const MOCK_ORDERS = [];

// Date du jour au format AAAA-MM-JJ, en heure locale.
// toISOString() donnerait la date en UTC : la veille, la nuit, pour un fuseau en avance.
function mockToday() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
}

// Renvoie l'article commandé (produit ou menu) ou lève l'erreur que renverrait le back (404 / 409).
function mockFindOrderable(pickupDate, productId, menuId) {
    if (productId !== undefined) {
        const product = MOCK_PRODUCTS.find((candidate) => candidate.id_product === productId);
        if (product === undefined) {
            throw new Error("Produit introuvable.");
        }
        if (product.availability === 0 || product.stock === 0) {
            throw new Error("Ce produit n'est pas disponible.");
        }
        return product;
    }

    const menu = MOCK_MENUS.find((candidate) => candidate.id_menu === menuId);
    if (menu === undefined) {
        throw new Error("Menu introuvable.");
    }
    if (menu.availability === 0) {
        throw new Error("Ce menu n'est pas disponible.");
    }
    // Les dates AAAA-MM-JJ se comparent correctement comme du texte
    if (menu.start_date !== null && (pickupDate < menu.start_date || pickupDate > menu.end_date)) {
        throw new Error("Ce menu n'est pas proposé à cette date.");
    }
    return menu;
}

// Imite les réponses du back : 422 si date absente ou passée, 409 si fermé ou indisponible.
function mockCreateOrder(pickupDate, productId, menuId) {
    if (pickupDate === "") {
        throw new Error("Choisissez une date de retrait.");
    }
    const today = mockToday();
    if (pickupDate <= today) {
        throw new Error("Les commandes se font à l'avance : choisissez une date à partir de demain.");
    }
    const closure = MOCK_CLOSURES.find((candidate) => candidate.closure_date === pickupDate);
    if (closure !== undefined) {
        // reason est facultatif (NULL autorisé) : sans ce test, on afficherait « (null) »
        throw new Error(closure.reason === null ? "Fermé ce jour-là." : "Fermé ce jour-là (" + closure.reason + ").");
    }

    const item = mockFindOrderable(pickupDate, productId, menuId);
    const order = {
        id_order: MOCK_ORDERS.length + 1,
        order_date: today,
        pickup_date: pickupDate,
        unit_price: item.price,
        status: "RESERVED",
        id_product: productId === undefined ? null : productId,
        id_menu: menuId === undefined ? null : menuId,
        name: item.name
    };
    MOCK_ORDERS.push(order);
    return order;
}

// Route proposée POST /api/orders : à confirmer dans docs/API.md
// Une commande = un produit OU un menu (contrainte CHECK de customer_order).
// Le prix n'est pas envoyé : c'est le back qui le fixe, le front ne doit pas pouvoir le choisir.
// item = { id_product: "P1" } ou { id_menu: "M1" } ; réponse attendue (201) : la commande créée.
async function createOrder(pickupDate, item) {
    if (USE_MOCK) {
        return mockCreateOrder(pickupDate, item.id_product, item.id_menu);
    }
    return await request("/orders", {
        method: "POST",
        body: { pickup_date: pickupDate, ...item }
    });
}

// Historique fictif fixe : MOCK_ORDERS est vidé à chaque changement de page,
// sans ces exemples la page « Mes commandes » serait toujours vide.
// Un exemple par statut autorisé par le CHECK de customer_order.
const MOCK_ORDER_HISTORY = [
    { id_order: 101, order_date: "2026-11-20", pickup_date: "2026-11-23", unit_price: 750, status: "COLLECTED", id_product: null, id_menu: "M1", name: "Menu midi" },
    { id_order: 102, order_date: "2026-11-21", pickup_date: "2026-11-24", unit_price: 350, status: "NO_SHOW", id_product: "P1", id_menu: null, name: "Sandwich jambon" },
    { id_order: 103, order_date: "2026-11-25", pickup_date: "2026-11-27", unit_price: 520, status: "CANCELLED", id_product: "P2", id_menu: null, name: "Salade César" },
    { id_order: 104, order_date: "2026-11-28", pickup_date: "2026-12-01", unit_price: 750, status: "RESERVED", id_product: null, id_menu: "M1", name: "Menu midi" }
];

// Route proposée GET /api/orders/me : à confirmer dans docs/API.md
// "me" = l'utilisateur du token : impossible de lire les commandes d'un autre compte.
// Réponse attendue (200) : liste des commandes, avec "name" (nom du produit ou du menu)
// pour éviter au front un appel supplémentaire par commande.
async function getMyOrders() {
    if (USE_MOCK) {
        // concat crée une nouvelle liste : les tableaux fictifs ne sont pas modifiés
        return MOCK_ORDER_HISTORY.concat(MOCK_ORDERS);
    }
    return await request("/orders/me");
}

// Imite le 422 du back : mêmes règles que les CHECK de la table product.
// fields peut être partiel (PATCH) : on ne vérifie que les champs présents.
function mockValidateProduct(fields) {
    if (fields.name !== undefined && fields.name.trim() === "") {
        throw new Error("Le nom du produit est obligatoire.");
    }
    if (fields.price !== undefined && !(Number.isInteger(fields.price) && fields.price >= 0)) {
        throw new Error("Le prix doit être un nombre positif.");
    }
    if (fields.stock !== undefined && !(Number.isInteger(fields.stock) && fields.stock >= 0)) {
        throw new Error("Le stock doit être un nombre entier positif.");
    }
    if (fields.availability !== undefined && fields.availability !== 0 && fields.availability !== 1) {
        throw new Error("La disponibilité doit valoir 0 ou 1.");
    }
}

// Renvoie le produit ou lève l'erreur 404 que renverrait le back.
function mockFindProduct(productId) {
    const product = MOCK_PRODUCTS.find((candidate) => candidate.id_product === productId);
    if (product === undefined) {
        throw new Error("Produit introuvable.");
    }
    return product;
}

// Compteur qui ne fait qu'augmenter : avec "P" + longueur de la liste, supprimer P2
// puis créer un produit redonnerait P3, qui existe déjà.
let mockNextProductNumber = MOCK_PRODUCTS.length + 1;

// Route proposée POST /api/products (admin) : à confirmer dans docs/API.md
// id_product est un TEXT sans AUTOINCREMENT : on propose que le back le génère,
// le front n'envoie que les champs saisis. Réponse attendue (201) : le produit créé.
async function createProduct(fields) {
    if (USE_MOCK) {
        mockValidateProduct(fields);
        const product = { id_product: "P" + mockNextProductNumber, ...fields };
        mockNextProductNumber++;
        // Ajout en mémoire seulement : perdu au prochain rechargement de page
        MOCK_PRODUCTS.push(product);
        return product;
    }
    return await request("/products", { method: "POST", body: fields });
}

// Route proposée PATCH /api/products/{id} (admin) : à confirmer dans docs/API.md
// PATCH = modification partielle : on n'envoie que ce qui change (ex. { stock: 5 }).
// Réponse attendue (200) : le produit modifié.
async function updateProduct(productId, fields) {
    if (USE_MOCK) {
        const product = mockFindProduct(productId);
        mockValidateProduct(fields);
        // Object.assign recopie les champs reçus dans le produit existant
        return Object.assign(product, fields);
    }
    // encodeURIComponent : un identifiant avec un caractère spécial ne casse pas l'URL
    return await request("/products/" + encodeURIComponent(productId), { method: "PATCH", body: fields });
}

// Route proposée DELETE /api/products/{id} (admin) : à confirmer dans docs/API.md
// 409 si le produit est dans un menu : la clé étrangère de menu_product l'interdit.
// Réponse attendue : 204 (pas de contenu).
async function deleteProduct(productId) {
    if (USE_MOCK) {
        const product = mockFindProduct(productId);
        const usedInMenu = MOCK_MENUS.some((menu) =>
            menu.products.some((item) => item.id_product === productId)
        );
        if (usedInMenu) {
            throw new Error("Ce produit fait partie d'un menu : retirez-le du menu d'abord, ou rendez-le indisponible.");
        }
        MOCK_PRODUCTS.splice(MOCK_PRODUCTS.indexOf(product), 1);
        return null;
    }
    return await request("/products/" + encodeURIComponent(productId), { method: "DELETE" });
}

// Imite le 422 du back : mêmes règles que les CHECK de la table menu.
// On reçoit le menu complet (après fusion pour un PATCH), car la règle sur les dates
// porte sur deux champs à la fois : vérifier start_date seul ne suffirait pas.
function mockValidateMenu(menu) {
    if (menu.name.trim() === "") {
        throw new Error("Le nom du menu est obligatoire.");
    }
    if (!(Number.isInteger(menu.price) && menu.price >= 0)) {
        throw new Error("Le prix doit être un nombre positif.");
    }
    if (menu.availability !== 0 && menu.availability !== 1) {
        throw new Error("La disponibilité doit valoir 0 ou 1.");
    }
    // Soit aucune date (menu permanent), soit les deux dans le bon ordre
    if ((menu.start_date === null) !== (menu.end_date === null)) {
        throw new Error("Indiquez la date de début et la date de fin, ou aucune des deux.");
    }
    if (menu.start_date !== null && menu.start_date > menu.end_date) {
        throw new Error("La date de fin doit être après la date de début.");
    }
}

// Vérifie la composition (table menu_product) et ajoute le nom de chaque produit,
// comme le ferait le back dans sa réponse.
function mockBuildMenuProducts(items) {
    if (items.length === 0) {
        throw new Error("Un menu doit contenir au moins un produit.");
    }
    return items.map((item) => {
        const product = mockFindProduct(item.id_product);
        if (!(Number.isInteger(item.quantity) && item.quantity > 0)) {
            throw new Error("La quantité doit être un nombre entier supérieur à 0.");
        }
        return { id_product: item.id_product, name: product.name, quantity: item.quantity };
    });
}

// Renvoie le menu ou lève l'erreur 404 que renverrait le back.
function mockFindMenu(menuId) {
    const menu = MOCK_MENUS.find((candidate) => candidate.id_menu === menuId);
    if (menu === undefined) {
        throw new Error("Menu introuvable.");
    }
    return menu;
}

// Même raison que mockNextProductNumber : un compteur évite de réutiliser un identifiant.
let mockNextMenuNumber = MOCK_MENUS.length + 1;

// Route proposée POST /api/menus (admin) : à confirmer dans docs/API.md
// fields = { name, price, availability, start_date, end_date, products: [{ id_product, quantity }] }
// Dates à null = menu permanent. Le back crée la ligne menu puis les lignes menu_product.
// Réponse attendue (201) : le menu créé, au même format que GET /api/menus.
async function createMenu(fields) {
    if (USE_MOCK) {
        mockValidateMenu(fields);
        const menu = {
            id_menu: "M" + mockNextMenuNumber,
            ...fields,
            products: mockBuildMenuProducts(fields.products)
        };
        mockNextMenuNumber++;
        MOCK_MENUS.push(menu);
        return menu;
    }
    return await request("/menus", { method: "POST", body: fields });
}

// Route proposée PATCH /api/menus/{id} (admin) : à confirmer dans docs/API.md
// Sert à la disponibilité : { availability: 0 } ou une période { start_date, end_date }.
// Réponse attendue (200) : le menu modifié.
async function updateMenu(menuId, fields) {
    if (USE_MOCK) {
        const menu = mockFindMenu(menuId);
        // On valide le résultat avant de modifier : en cas d'erreur, le menu reste intact
        mockValidateMenu({ ...menu, ...fields });
        return Object.assign(menu, fields);
    }
    return await request("/menus/" + encodeURIComponent(menuId), { method: "PATCH", body: fields });
}

// Route proposée DELETE /api/menus/{id} (admin) : à confirmer dans docs/API.md
// 409 si des commandes utilisent ce menu : la clé étrangère de customer_order l'interdit.
// Les lignes menu_product du menu sont supprimées par le back avec lui.
// Réponse attendue : 204 (pas de contenu).
async function deleteMenu(menuId) {
    if (USE_MOCK) {
        const menu = mockFindMenu(menuId);
        const ordered = MOCK_ORDER_HISTORY.concat(MOCK_ORDERS).some((order) => order.id_menu === menuId);
        if (ordered) {
            throw new Error("Ce menu a déjà été commandé : rendez-le indisponible plutôt que de le supprimer.");
        }
        MOCK_MENUS.splice(MOCK_MENUS.indexOf(menu), 1);
        return null;
    }
    return await request("/menus/" + encodeURIComponent(menuId), { method: "DELETE" });
}