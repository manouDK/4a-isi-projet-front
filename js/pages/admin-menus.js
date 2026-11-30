// Page admin « Menus » : liste, création (avec composition), disponibilité et période, suppression.

const addForm = document.getElementById("add-menu-form");
const addStatus = document.getElementById("add-menu-status");

// Prix en centimes (750) -> « 7,50 € ». Copie de celle d'index.js, qui n'est pas chargé ici.
function formatPrice(cents) {
    return (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

// Même conversion que pour les produits : Math.round corrige les arrondis des nombres à virgule.
function eurosToCents(euros) {
    return Math.round(euros * 100);
}

// "2026-11-30" -> "30/11/2026" (copie d'index.js)
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split("-");
    return day + "/" + month + "/" + year;
}

// Un champ date vide vaut "" ; la base attend NULL pour un menu permanent.
function dateOrNull(value) {
    return value === "" ? null : value;
}

// Sans dates, le menu est permanent (règle du CHECK de la table menu)
function formatPeriod(menu) {
    if (menu.start_date === null) {
        return "Menu permanent";
    }
    return "Du " + formatDate(menu.start_date) + " au " + formatDate(menu.end_date);
}

// Petit message dans une zone de statut ; toggle ajoute ou enlève la classe d'erreur.
function showStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
}

// ----- Liste des menus existants -----

function createMenuCard(menu) {
    const card = document.getElementById("menu-template").content.cloneNode(true);

    // textContent et non innerHTML : les noms viennent de la base (risque XSS)
    card.querySelector(".menu-name").textContent = menu.name;
    card.querySelector(".menu-price").textContent = formatPrice(menu.price);
    card.querySelector(".menu-dates").textContent = formatPeriod(menu);

    const productList = card.querySelector(".menu-products");
    for (const product of menu.products) {
        const item = document.createElement("li");
        item.textContent = product.quantity + " × " + product.name;
        productList.appendChild(item);
    }

    // Pré-remplissage avec les valeurs actuelles ; null -> "" pour qu'un champ date reste vide
    const form = card.querySelector(".menu-edit-form");
    form.elements["start"].value = menu.start_date === null ? "" : menu.start_date;
    form.elements["end"].value = menu.end_date === null ? "" : menu.end_date;
    form.elements["availability"].checked = menu.availability === 1;

    // Fonctions fléchées : chaque carte « se souvient » de son propre menu (fermeture / closure)
    form.addEventListener("submit", (event) => handleEditSubmit(event, menu.id_menu));
    form.querySelector(".delete-button").addEventListener("click", () => handleDelete(form, menu));

    return card;
}

// Désactive Enregistrer ET Supprimer : on ne supprime pas un menu en cours d'enregistrement.
function setCardButtonsDisabled(form, isDisabled) {
    for (const button of form.querySelectorAll("button")) {
        button.disabled = isDisabled;
    }
}

// PATCH : disponibilité et période, les deux réglages demandés par le sujet (jour, semaine).
async function handleEditSubmit(event, menuId) {
    event.preventDefault();
    // currentTarget = le formulaire sur lequel l'écouteur est posé (celui de cette carte)
    const form = event.currentTarget;
    const status = form.querySelector(".menu-status");

    const fields = {
        availability: form.elements["availability"].checked ? 1 : 0,
        start_date: dateOrNull(form.elements["start"].value),
        end_date: dateOrNull(form.elements["end"].value)
    };

    setCardButtonsDisabled(form, true);
    showStatus(status, "Enregistrement…", false);

    try {
        const menu = await updateMenu(menuId, fields);
        // closest remonte jusqu'à la carte : on met à jour la période affichée avec la réponse du back
        form.closest(".card").querySelector(".menu-dates").textContent = formatPeriod(menu);
        showStatus(status, "Modifications enregistrées.", false);
    } catch (error) {
        // Ex. fin avant début (422) ou menu supprimé entre-temps (404)
        showStatus(status, error.message, true);
    } finally {
        setCardButtonsDisabled(form, false);
    }
}

async function handleDelete(form, menu) {
    // Suppression définitive : on demande confirmation (confirm renvoie true ou false)
    if (!confirm("Supprimer définitivement « " + menu.name + " » ?")) {
        return;
    }

    const status = form.querySelector(".menu-status");
    setCardButtonsDisabled(form, true);
    showStatus(status, "Suppression…", false);

    try {
        await deleteMenu(menu.id_menu);
        // On recharge depuis l'API : la liste affichée reste identique à la base
        await loadMenus();
    } catch (error) {
        // Ex. menu déjà commandé (409)
        showStatus(status, error.message, true);
        setCardButtonsDisabled(form, false);
    }
}

// Trois états : chargement, erreur, aucun menu.
async function loadMenus() {
    const list = document.getElementById("menu-list");
    const status = document.getElementById("menus-status");

    // Vide la liste : loadMenus est rappelée après chaque création, sinon tout serait en double
    list.replaceChildren();
    showStatus(status, "Chargement des menus…", false);

    try {
        const menus = await getMenus();

        if (menus.length === 0) {
            showStatus(status, "Aucun menu pour le moment.", false);
            return;
        }

        for (const menu of menus) {
            list.appendChild(createMenuCard(menu));
        }
        showStatus(status, "", false);
    } catch (error) {
        showStatus(status, error.message, true);
    }
}

// ----- Composition du nouveau menu -----

function createCompositionRow(product) {
    const row = document.getElementById("composition-template").content.cloneNode(true);

    // On signale un produit indisponible sans l'interdire : le menu peut être préparé à l'avance
    const label = product.availability === 1 ? product.name : product.name + " (indisponible)";
    row.querySelector(".composition-name").textContent = label;

    // dataset.productId crée l'attribut data-product-id : à l'envoi, chaque champ dit à quel produit il correspond
    row.querySelector("input").dataset.productId = product.id_product;
    return row;
}

// Une ligne par produit existant. Mêmes trois états que pour la liste des menus.
async function loadComposition() {
    const list = document.getElementById("composition-list");
    const status = document.getElementById("composition-status");

    list.replaceChildren();
    showStatus(status, "Chargement des produits…", false);

    try {
        const products = await getProducts();

        if (products.length === 0) {
            showStatus(status, "Aucun produit : créez d'abord des produits.", false);
            return;
        }

        for (const product of products) {
            list.appendChild(createCompositionRow(product));
        }
        showStatus(status, "", false);
    } catch (error) {
        showStatus(status, error.message, true);
    }
}

// Lignes à 0 ignorées (produit absent du menu) ; le reste au format de la table menu_product.
function readComposition() {
    const inputs = document.querySelectorAll("#composition-list input");
    // querySelectorAll renvoie une NodeList : Array.from la transforme en tableau pour filter/map
    return Array.from(inputs)
        .filter((input) => input.valueAsNumber > 0)
        .map((input) => ({ id_product: input.dataset.productId, quantity: input.valueAsNumber }));
}

// ----- Création d'un menu -----

// Transforme le formulaire en objet au format attendu par POST /api/menus.
function readAddForm() {
    return {
        name: addForm.elements["menu-name"].value.trim(),
        price: eurosToCents(addForm.elements["menu-price"].valueAsNumber),
        availability: addForm.elements["menu-availability"].checked ? 1 : 0,
        start_date: dateOrNull(addForm.elements["menu-start"].value),
        end_date: dateOrNull(addForm.elements["menu-end"].value),
        products: readComposition()
    };
}

async function handleAddSubmit(event) {
    // Sans cela, le navigateur rechargerait la page et on perdrait la saisie
    event.preventDefault();

    const submitButton = addForm.querySelector("button[type=submit]");

    // État « chargement » : bouton désactivé pour éviter de créer deux fois le même menu
    submitButton.disabled = true;
    showStatus(addStatus, "Création en cours…", false);

    try {
        const menu = await createMenu(readAddForm());
        showStatus(addStatus, "Menu « " + menu.name + " » créé.", false);
        // reset remet aussi les quantités à 0 (leur valeur de départ dans le HTML)
        addForm.reset();
        await loadMenus();
    } catch (error) {
        // Ex. aucun produit choisi, une seule date sur deux, fin avant début (422)
        showStatus(addStatus, error.message, true);
    } finally {
        submitButton.disabled = false;
    }
}

function initAdminMenusPage() {
    // window.location.href n'arrête pas le script : sans ce return, la page se chargerait quand même.
    // Ce n'est que du confort : le back refuse de toute façon un non-admin (403).
    if (!isAdmin()) {
        requireAdmin();
        return;
    }
    loadMenus();
    loadComposition();
    addForm.addEventListener("submit", handleAddSubmit);
}

initAdminMenusPage();
