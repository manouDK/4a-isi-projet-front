// Page admin « Fermetures » : liste des jours fermés, ajout, suppression.

const addForm = document.getElementById("add-closure-form");
const addStatus = document.getElementById("add-closure-status");

// "2026-12-25" -> "25/12/2026" (copie d'index.js, qui n'est pas chargé ici)
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split("-");
    return day + "/" + month + "/" + year;
}

// Petit message dans une zone de statut ; toggle ajoute ou enlève la classe d'erreur.
function showStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
}

// ----- Liste des fermetures -----

function createClosureCard(closure) {
    const card = document.getElementById("closure-template").content.cloneNode(true);

    const date = card.querySelector(".closure-date");
    date.textContent = formatDate(closure.closure_date);
    // datetime garde la date au format machine (AAAA-MM-JJ) pour les navigateurs et lecteurs d'écran
    date.dateTime = closure.closure_date;

    // textContent et non innerHTML : le motif est saisi par un administrateur (risque XSS)
    card.querySelector(".closure-reason").textContent = closure.reason === null ? "Sans motif" : closure.reason;

    // On garde le <li> : le bouton et la zone de message de cette carte sont cherchés à l'intérieur
    const item = card.querySelector(".card");
    item.querySelector(".delete-button").addEventListener("click", () => handleDelete(item, closure));
    return card;
}

async function handleDelete(item, closure) {
    // Suppression définitive : on demande confirmation (confirm renvoie true ou false)
    if (!confirm("Rouvrir le " + formatDate(closure.closure_date) + " ?")) {
        return;
    }

    const button = item.querySelector(".delete-button");
    const status = item.querySelector(".closure-status");
    button.disabled = true;
    showStatus(status, "Suppression…", false);

    try {
        await deleteClosure(closure.id_closure);
        // On recharge depuis l'API : la liste affichée reste identique à la base
        await loadClosures();
    } catch (error) {
        // Ex. fermeture déjà supprimée par un autre admin (404)
        showStatus(status, error.message, true);
        button.disabled = false;
    }
}

// Trois états : chargement, erreur, aucune fermeture.
async function loadClosures() {
    const list = document.getElementById("closure-list");
    const status = document.getElementById("closures-status");

    // Vide la liste : loadClosures est rappelée après chaque ajout, sinon tout serait en double
    list.replaceChildren();
    showStatus(status, "Chargement des fermetures…", false);

    try {
        const closures = await getClosures();

        if (closures.length === 0) {
            showStatus(status, "Aucun jour de fermeture prévu.", false);
            return;
        }

        // [...closures] = copie : sort modifie le tableau sur place, on ne touche pas aux données reçues.
        // Les dates AAAA-MM-JJ se trient correctement comme du texte.
        const sorted = [...closures].sort((a, b) => a.closure_date.localeCompare(b.closure_date));
        for (const closure of sorted) {
            list.appendChild(createClosureCard(closure));
        }
        showStatus(status, "", false);
    } catch (error) {
        showStatus(status, error.message, true);
    }
}

// ----- Ajout d'une fermeture -----

// Format de la table closure ; un motif vide devient NULL (colonne facultative).
function readAddForm() {
    const reason = addForm.elements["closure-reason"].value.trim();
    return {
        closure_date: addForm.elements["closure-date"].value,
        reason: reason === "" ? null : reason
    };
}

async function handleAddSubmit(event) {
    // Sans cela, le navigateur rechargerait la page et on perdrait la saisie
    event.preventDefault();

    const submitButton = addForm.querySelector("button[type=submit]");

    // État « chargement » : bouton désactivé pour éviter un double envoi
    submitButton.disabled = true;
    showStatus(addStatus, "Ajout en cours…", false);

    try {
        const closure = await createClosure(readAddForm());
        showStatus(addStatus, "Fermeture du " + formatDate(closure.closure_date) + " ajoutée.", false);
        addForm.reset();
        await loadClosures();
    } catch (error) {
        // Ex. date vide (422) ou jour déjà fermé (409)
        showStatus(addStatus, error.message, true);
    } finally {
        submitButton.disabled = false;
    }
}

function initAdminClosuresPage() {
    // window.location.href n'arrête pas le script : sans ce return, la page se chargerait quand même.
    // Ce n'est que du confort : le back refuse de toute façon un non-admin (403).
    if (!isAdmin()) {
        requireAdmin();
        return;
    }
    loadClosures();
    addForm.addEventListener("submit", handleAddSubmit);
}

initAdminClosuresPage();
