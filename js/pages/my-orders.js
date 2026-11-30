// Page « Mes commandes » : historique des réservations de l'utilisateur connecté.

// Libellés français des statuts autorisés par le CHECK de customer_order.
const STATUS_LABELS = {
    RESERVED: "Réservée",
    COLLECTED: "Retirée",
    NO_SHOW: "Non retirée",
    CANCELLED: "Annulée"
};

// Statuts affichés en rouge : la commande n'a pas abouti.
const FAILED_STATUSES = ["NO_SHOW", "CANCELLED"];

// Prix en centimes (750) -> « 7,50 € ». Copie de celle d'index.js, qui n'est pas chargé ici.
function formatPrice(cents) {
    return (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

// "2026-12-01" -> "01/12/2026". Copie de celle d'index.js (pas de new Date() : décalage de fuseau).
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split("-");
    return day + "/" + month + "/" + year;
}

// Remplit une balise <time> : datetime pour la machine, texte au format français pour l'humain.
function fillTime(element, isoDate) {
    element.dateTime = isoDate;
    element.textContent = formatDate(isoDate);
}

// Un statut inconnu (ajouté plus tard côté back) s'affiche tel quel au lieu de « undefined ».
function setOrderStatus(element, status) {
    element.textContent = STATUS_LABELS[status] || status;
    if (FAILED_STATUSES.includes(status)) {
        element.classList.add("is-unavailable");
    }
}

function createOrderCard(order) {
    const card = document.getElementById("order-template").content.cloneNode(true);

    // textContent et non innerHTML : le nom vient de la base (risque XSS)
    card.querySelector(".order-name").textContent = order.name;
    // unit_price = prix au moment de la commande : il ne change pas si l'admin modifie le prix ensuite
    card.querySelector(".order-price").textContent = formatPrice(order.unit_price);
    fillTime(card.querySelector(".order-pickup"), order.pickup_date);
    fillTime(card.querySelector(".order-date"), order.order_date);
    setOrderStatus(card.querySelector(".order-status"), order.status);
    return card;
}

// Retrait le plus lointain en premier : les réservations à venir sont en haut.
// Les dates AAAA-MM-JJ se comparent correctement comme du texte.
function sortByPickupDateDesc(orders) {
    // [...orders] : on trie une copie, sans modifier le tableau reçu de api.js
    return [...orders].sort((a, b) => b.pickup_date.localeCompare(a.pickup_date));
}

// Trois états : chargement, erreur, aucune commande.
async function loadMyOrders() {
    const list = document.getElementById("order-list");
    const status = document.getElementById("orders-status");

    status.textContent = "Chargement de vos commandes…";

    try {
        const orders = await getMyOrders();

        if (orders.length === 0) {
            status.textContent = "Vous n'avez encore aucune commande.";
            return;
        }

        for (const order of sortByPickupDateDesc(orders)) {
            list.appendChild(createOrderCard(order));
        }
        status.textContent = "";
    } catch (error) {
        status.textContent = error.message;
        status.classList.add("is-error");
    }
}

function initMyOrdersPage() {
    // window.location.href n'arrête pas le script : sans ce return, la page se chargerait quand même
    if (!isLoggedIn()) {
        requireLogin();
        return;
    }
    loadMyOrders();
}

initMyOrdersPage();
