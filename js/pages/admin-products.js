// Page admin « Produits » : liste, ajout, modification du stock et de la disponibilité, suppression.

const addForm = document.getElementById("add-product-form");
const addStatus = document.getElementById("add-product-status");

// Prix en centimes (350) -> « 3,50 € ». Copie de celle d'index.js, qui n'est pas chargé ici.
function formatPrice(cents) {
    return (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

// L'admin saisit des euros (3.5), la base stocke des centimes (350).
// Math.round : 0.1 + 0.2 ne vaut pas exactement 0.3 en JavaScript, 3.5 * 100 peut donner 349.99999.
function eurosToCents(euros) {
    return Math.round(euros * 100);
}

function createProductCard(product) {
    const card = document.getElementById("product-template").content.cloneNode(true);

    // textContent et non innerHTML : le nom vient de la base (risque XSS)
    card.querySelector(".product-name").textContent = product.name;
    card.querySelector(".product-price").textContent = formatPrice(product.price);

    // Les champs sont pré-remplis avec les valeurs actuelles : l'admin ne modifie que ce qu'il veut
    const form = card.querySelector(".product-edit-form");
    form.elements["stock"].value = product.stock;
    // En base, availability vaut 0 ou 1 ; une case à cocher attend true ou false
    form.elements["availability"].checked = product.availability === 1;
    return card;
}

// Trois états : chargement, erreur, aucun produit.
async function loadProducts() {
    const list = document.getElementById("product-list");
    const status = document.getElementById("products-status");

    // Vide la liste : loadProducts est rappelée après chaque ajout, sinon tout serait affiché en double
    list.replaceChildren();
    status.classList.remove("is-error");
    status.textContent = "Chargement des produits…";

    try {
        const products = await getProducts();

        if (products.length === 0) {
            status.textContent = "Aucun produit pour le moment.";
            return;
        }

        for (const product of products) {
            list.appendChild(createProductCard(product));
        }
        status.textContent = "";
    } catch (error) {
        status.textContent = error.message;
        status.classList.add("is-error");
    }
}

// Transforme le formulaire en objet au format de la table product.
// valueAsNumber lit directement un nombre (un input renvoie sinon du texte : "3.5").
function readAddForm() {
    return {
        name: addForm.elements["product-name"].value.trim(),
        price: eurosToCents(addForm.elements["product-price"].valueAsNumber),
        stock: addForm.elements["product-stock"].valueAsNumber,
        availability: addForm.elements["product-availability"].checked ? 1 : 0
    };
}

function showAddMessage(message, isError) {
    addStatus.textContent = message;
    // toggle(classe, condition) : ajoute la classe si true, l'enlève si false
    addStatus.classList.toggle("is-error", isError);
}

async function handleAddSubmit(event) {
    // Sans cela, le navigateur rechargerait la page et on perdrait tout
    event.preventDefault();

    const submitButton = addForm.querySelector("button[type=submit]");

    // État « chargement » : bouton désactivé pour éviter de créer deux fois le même produit
    submitButton.disabled = true;
    showAddMessage("Ajout en cours…", false);

    try {
        const product = await createProduct(readAddForm());
        // Le nom vient de la réponse du back : on affiche ce qui a vraiment été enregistré
        showAddMessage("Produit « " + product.name + " » ajouté.", false);
        addForm.reset();
        await loadProducts();
    } catch (error) {
        // Ex. nom vide ou prix négatif (422)
        showAddMessage(error.message, true);
    } finally {
        submitButton.disabled = false;
    }
}

function initAdminProductsPage() {
    // window.location.href n'arrête pas le script : sans ce return, la page se chargerait quand même.
    // Ce n'est que du confort : le back refuse de toute façon un non-admin (403).
    if (!isAdmin()) {
        requireAdmin();
        return;
    }
    loadProducts();
    addForm.addEventListener("submit", handleAddSubmit);
}

initAdminProductsPage();
