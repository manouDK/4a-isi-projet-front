// Page « Mon compte » : affiche l'utilisateur connecté et permet de changer son mot de passe.

const passwordForm = document.getElementById("password-form");
const passwordStatus = document.getElementById("password-status");

function showPasswordError(message) {
    passwordStatus.textContent = message;
    passwordStatus.classList.add("is-error");
}

function showPasswordSuccess(message) {
    passwordStatus.classList.remove("is-error");
    passwordStatus.textContent = message;
}

async function handlePasswordChange(event) {
    // Sans cela, le navigateur rechargerait la page et on perdrait tout
    event.preventDefault();

    const oldPassword = passwordForm.elements["old-password"].value;
    const newPassword = passwordForm.elements["new-password"].value;
    const confirmPassword = passwordForm.elements["confirm-password"].value;

    // Inutile d'appeler le back pour une simple faute de frappe
    if (newPassword !== confirmPassword) {
        showPasswordError("Les deux nouveaux mots de passe ne sont pas identiques.");
        return;
    }

    const submitButton = passwordForm.querySelector("button[type=submit]");

    // État « chargement »
    submitButton.disabled = true;
    passwordStatus.classList.remove("is-error");
    passwordStatus.textContent = "Modification en cours…";

    try {
        await changePassword(oldPassword, newPassword);
        // On vide les champs : des mots de passe ne doivent pas rester à l'écran
        passwordForm.reset();
        showPasswordSuccess("Mot de passe modifié.");
    } catch (error) {
        showPasswordError(error.message);
    } finally {
        submitButton.disabled = false;
    }
}

function initAccountPage() {
    // window.location.href n'arrête pas le script : sans ce return,
    // getCurrentUser() renverrait null et la ligne suivante planterait.
    if (!isLoggedIn()) {
        requireLogin();
        return;
    }

    // textContent et non innerHTML : le nom a été choisi par l'utilisateur (risque XSS)
    document.getElementById("account-username").textContent = getCurrentUser().username;
    passwordForm.addEventListener("submit", handlePasswordChange);
}

initAccountPage();
