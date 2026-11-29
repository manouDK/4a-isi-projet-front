// Page « Commander » : choisir une date de retrait et un article (produit ou menu).

const orderForm = document.getElementById("order-form");
const orderStatus = document.getElementById("order-status");

// Date de demain au format AAAA-MM-JJ, en heure locale.
// toISOString() donnerait la date en UTC : décalée d'un jour la nuit, pour un fuseau en avance.
function getTomorrowDate() {
    const tomorrow = new Date();
    // setDate gère seul les fins de mois : le 31 + 1 devient le 1er du mois suivant
    tomorrow.setDate(tomorrow.getDate() + 1);
    const month = String(tomorrow.getMonth() + 1).padStart(2, "0");
    const day = String(tomorrow.getDate()).padStart(2, "0");
    return tomorrow.getFullYear() + "-" + month + "-" + day;
}

// On commande à l'avance : le calendrier grise aujourd'hui et les jours passés.
// Ce n'est que du confort : le back refusera de toute façon une date passée (422).
function setMinimumDate() {
    document.getElementById("pickup-date").min = getTomorrowDate();
}

// Un <select> ne renvoie qu'une chaîne : on y met le type ET l'id ("product:P1", "menu:M1")
// pour savoir, à l'envoi, s'il faut envoyer id_product ou id_menu.
function createOption(type, id, name) {
    const option = document.createElement("option");
    option.value = type + ":" + id;
    // textContent et non innerHTML : le nom vient de la base (risque XSS)
    option.textContent = name;
    return option;
}

// Ne propose que ce qui peut être commandé : même règle que les badges du catalogue.
function fillProductOptions(products) {
    const group = document.getElementById("product-options");
    const available = products.filter((product) => product.availability === 1 && product.stock > 0);
    for (const product of available) {
        group.appendChild(createOption("product", product.id_product, product.name));
    }
    return available.length;
}

// Les dates d'un menu de la semaine ne sont pas filtrées ici : la date de retrait
// peut encore changer, c'est le back qui vérifie à l'envoi (409).
function fillMenuOptions(menus) {
    const group = document.getElementById("menu-options");
    const available = menus.filter((menu) => menu.availability === 1);
    for (const menu of available) {
        group.appendChild(createOption("menu", menu.id_menu, menu.name));
    }
    return available.length;
}

// Trois états : chargement, erreur, rien à commander.
async function loadOrderableItems() {
    const submitButton = orderForm.querySelector("button[type=submit]");

    // Bouton désactivé tant que la liste n'est pas prête : on ne réserve pas « rien »
    submitButton.disabled = true;
    orderStatus.textContent = "Chargement des articles…";

    try {
        const products = await getProducts();
        const menus = await getMenus();
        const count = fillProductOptions(products) + fillMenuOptions(menus);

        if (count === 0) {
            orderStatus.textContent = "Aucun article n'est disponible à la commande pour le moment.";
            return;
        }
        orderStatus.textContent = "";
        submitButton.disabled = false;
    } catch (error) {
        orderStatus.textContent = error.message;
        orderStatus.classList.add("is-error");
    }
}

// "2026-12-02" -> "02/12/2026". Copie de celle d'index.js, qui n'est pas chargé sur cette page.
// On découpe la chaîne plutôt que d'utiliser new Date(), qui peut décaler d'un jour (fuseau horaire).
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split("-");
    return day + "/" + month + "/" + year;
}

function createClosureItem(closure) {
    const item = document.getElementById("closure-template").content.cloneNode(true);

    const date = item.querySelector(".closure-date");
    // datetime = date lisible par une machine (lecteur d'écran, moteur de recherche),
    // le texte affiché reste au format français
    date.dateTime = closure.closure_date;
    date.textContent = formatDate(closure.closure_date);

    // textContent et non innerHTML : le motif est saisi par un administrateur (risque XSS)
    item.querySelector(".closure-reason").textContent = closure.reason;
    return item;
}

// Affiche les fermetures pour éviter de choisir un jour où la commande sera refusée.
async function loadClosures() {
    const list = document.getElementById("closure-list");
    const status = document.getElementById("closures-status");

    status.textContent = "Chargement des fermetures…";

    try {
        const closures = await getClosures();

        if (closures.length === 0) {
            status.textContent = "Aucune fermeture prévue.";
            return;
        }

        for (const closure of closures) {
            list.appendChild(createClosureItem(closure));
        }
        status.textContent = "";
    } catch (error) {
        status.textContent = error.message;
        status.classList.add("is-error");
    }
}

// "menu:M1" -> { id_menu: "M1" } ; "product:P1" -> { id_product: "P1" }.
// Une commande porte un produit OU un menu, jamais les deux (CHECK de customer_order).
function parseSelectedItem(value) {
    const [type, id] = value.split(":");
    return type === "menu" ? { id_menu: id } : { id_product: id };
}

function showOrderError(message) {
    orderStatus.textContent = message;
    orderStatus.classList.add("is-error");
}

function showOrderSuccess(order) {
    orderStatus.classList.remove("is-error");
    // Le nom vient de la réponse du back, pas du formulaire : on affiche ce qui a vraiment été enregistré
    orderStatus.textContent = "Réservation n°" + order.id_order + " enregistrée : " + order.name
        + ", à retirer le " + formatDate(order.pickup_date) + ".";
}

async function handleOrderSubmit(event) {
    // Sans cela, le navigateur rechargerait la page et on perdrait tout
    event.preventDefault();

    const pickupDate = orderForm.elements["pickup-date"].value;
    const selectedValue = orderForm.elements["order-item"].value;

    // required bloque déjà le formulaire vide ; ce test protège si le HTML change
    if (pickupDate === "" || selectedValue === "") {
        showOrderError("Choisissez une date de retrait et un article.");
        return;
    }

    const submitButton = orderForm.querySelector("button[type=submit]");

    // État « chargement » : bouton désactivé pour éviter une double réservation par double clic
    submitButton.disabled = true;
    orderStatus.classList.remove("is-error");
    orderStatus.textContent = "Réservation en cours…";

    try {
        const order = await createOrder(pickupDate, parseSelectedItem(selectedValue));
        showOrderSuccess(order);
        // On vide le formulaire pour qu'une nouvelle commande reparte de zéro
        orderForm.reset();
    } catch (error) {
        // Ex. jour de fermeture, menu hors période, article devenu indisponible
        showOrderError(error.message);
    } finally {
        submitButton.disabled = false;
    }
}

function initOrderPage() {
    // window.location.href n'arrête pas le script : sans ce return, la page se chargerait quand même
    if (!isLoggedIn()) {
        requireLogin();
        return;
    }

    setMinimumDate();
    loadOrderableItems();
    
    loadClosures();
    orderForm.addEventListener("submit", handleOrderSubmit);
}

initOrderPage();
