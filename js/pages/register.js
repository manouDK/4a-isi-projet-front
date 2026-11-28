// Page d'inscription : envoie le nom d'utilisateur, affiche une seule fois le mot de passe généré.

const registerForm = document.getElementById("register-form");
const registerStatus = document.getElementById("register-status");
const registerResult = document.getElementById("register-result");
const loginHint = document.getElementById("login-hint");

// Déjà connecté : créer un autre compte n'a pas de sens ici
if (isLoggedIn()) {
    window.location.href = "index.html";
}

function showRegisterError(message) {
    registerStatus.textContent = message;
    registerStatus.classList.add("is-error");
}

// textContent et non innerHTML : le nom vient de l'utilisateur (risque XSS).
// Le mot de passe n'est stocké nulle part : il disparaît au rechargement.
function showGeneratedPassword(result) {
    document.getElementById("result-username").textContent = result.username;
    document.getElementById("result-password").textContent = result.password;

    registerForm.hidden = true;
    loginHint.hidden = true;
    registerResult.hidden = false;
}

async function handleRegister(event) {
    // Sans cela, le navigateur rechargerait la page et on perdrait tout
    event.preventDefault();

    const username = registerForm.elements.username.value.trim();
    const name = registerForm.elements["display-name"].value.trim();
    const submitButton = registerForm.querySelector("button[type=submit]");

    // État « chargement »
    submitButton.disabled = true;
    registerStatus.classList.remove("is-error");
    registerStatus.textContent = "Création du compte en cours…";

    try {
        const result = await registerUser(username, name);
        registerStatus.textContent = "";
        showGeneratedPassword(result);
    } catch (error) {
        showRegisterError(error.message);
    } finally {
        submitButton.disabled = false;
    }
}

registerForm.addEventListener("submit", handleRegister);