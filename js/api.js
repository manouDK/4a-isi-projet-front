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
    { username: "alice", password: "alice123", role: "user", blocked: false },
    { username: "bob", password: "bob123", role: "user", blocked: true },
    { username: "admin", password: "admin123", role: "admin", blocked: false }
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