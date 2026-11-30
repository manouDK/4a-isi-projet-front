// Page admin « Comptes » : liste des utilisateurs standards, blocage et déblocage.

const listStatus = document.getElementById("users-status");

// Petit message dans une zone de statut ; toggle ajoute ou enlève la classe d'erreur.
function showStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
}

// ----- Liste des comptes -----

function createUserCard(user) {
    const card = document.getElementById("user-template").content.cloneNode(true);

    // textContent et non innerHTML : nom et identifiant sont choisis par l'utilisateur (risque XSS)
    card.querySelector(".user-name").textContent = user.name;
    card.querySelector(".user-username").textContent = "Identifiant : " + user.username;

    // state vient de la table standard_user : 0 = actif, 1 = bloqué
    const isBlocked = user.state === 1;
    const state = card.querySelector(".user-state");
    state.textContent = isBlocked ? "Bloqué" : "Actif";
    // Même badge que « Indisponible » dans le catalogue : rouge si bloqué
    state.classList.toggle("is-unavailable", isBlocked);

    // On garde le <li> : après appendChild, le fragment cloné est vide
    const item = card.querySelector(".card");
    const button = item.querySelector(".state-button");
    button.textContent = isBlocked ? "Débloquer" : "Bloquer";
    button.addEventListener("click", () => handleStateChange(item, user));
    return card;
}

// Un seul bouton pour les deux actions : on envoie l'état inverse de l'état actuel.
async function handleStateChange(item, user) {
    const newState = user.state === 1 ? 0 : 1;

    // Bloquer empêche de commander : on confirme. Débloquer est sans risque.
    if (newState === 1 && !confirm("Bloquer le compte de " + user.name + " ?")) {
        return;
    }

    const button = item.querySelector(".state-button");
    const status = item.querySelector(".user-status");
    button.disabled = true;
    showStatus(status, "Enregistrement…", false);

    try {
        const updated = await setUserState(user.username, newState);
        // On recharge depuis l'API : la liste affichée reste identique à la base
        await loadUsers();
        // Message affiché après le rechargement, sinon loadUsers l'effacerait
        const action = updated.state === 1 ? "bloqué" : "débloqué";
        showStatus(listStatus, "Compte de " + updated.name + " " + action + ".", false);
    } catch (error) {
        // Ex. compte supprimé entre-temps (404)
        showStatus(status, error.message, true);
        button.disabled = false;
    }
}

// Trois états : chargement, erreur, aucun compte.
async function loadUsers() {
    const list = document.getElementById("user-list");

    // Vide la liste : loadUsers est rappelée après chaque changement, sinon tout serait en double
    list.replaceChildren();
    showStatus(listStatus, "Chargement des comptes…", false);

    try {
        const users = await getUsers();

        if (users.length === 0) {
            showStatus(listStatus, "Aucun compte utilisateur pour le moment.", false);
            return;
        }

        for (const user of users) {
            list.appendChild(createUserCard(user));
        }
        showStatus(listStatus, "", false);
    } catch (error) {
        showStatus(listStatus, error.message, true);
    }
}

function initAdminUsersPage() {
    // window.location.href n'arrête pas le script : sans ce return, la page se chargerait quand même.
    // Ce n'est que du confort : le back refuse de toute façon un non-admin (403).
    if (!isAdmin()) {
        requireAdmin();
        return;
    }
    loadUsers();
}

initAdminUsersPage();
