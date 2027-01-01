"use strict";

/* ==========================================================
   TRACEROOT - COMPLETE FRONTEND JAVASCRIPT
   Product Marketplace | Search | Cart | Market Rates
========================================================== */


/* =========================
   1. API CONFIGURATION
========================= */

const API = {
    products: "/api/products",
    marketRates: "/api/market-rates",
    cart: "/api/cart",
    demandSearch: "/api/demand/search",
    login: "/login"
};

const FALLBACK_IMAGE =
    "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&auto=format&fit=crop";

const CATEGORY_ORDER = [
    "Fruits",
    "Vegetables",
    "Leafy Greens",
    "Other"
];


/* =========================
   2. APPLICATION STATE
========================= */

const state = {
    products: [],
    marketRates: [],
    activeCategory: "",
    searchTerm: "",
    productRequestId: 0,
    marketRequestId: 0,
    searchTimer: null,
    demandTimer: null
};


/* =========================
   3. DOM HELPERS
========================= */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    Array.from(parent.querySelectorAll(selector));


/* =========================
   4. HTML & DATA HELPERS
========================= */

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}


function safeImageUrl(value) {
    if (!value || typeof value !== "string") {
        return FALLBACK_IMAGE;
    }

    try {
        const url = new URL(value, window.location.origin);

        if (
            url.protocol === "https:" ||
            url.protocol === "http:"
        ) {
            return url.href;
        }
    } catch (error) {
        console.warn("Invalid product image URL:", error);
    }

    return FALLBACK_IMAGE;
}


function normalizeCategory(raw) {
    const value = String(raw || "").trim().toLowerCase();

    if (!value) return "Other";
    if (value.includes("fruit")) return "Fruits";
    if (value.includes("leaf") || value.includes("green")) return "Leafy Greens";
    if (value.includes("veg")) return "Vegetables";

    return "Other";
}


function formatPrice(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "Price unavailable";
    }

    return "₹" + number.toLocaleString("en-IN", {
        maximumFractionDigits: 2
    });
}


function formatPriceOrNA(value) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return "N/A";
    }

    return formatPrice(value);
}


function formatNumber(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "0";
    }

    return number.toLocaleString("en-IN");
}


function formatDate(value) {
    if (!value) {
        return "N/A";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return escapeHtml(value);
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}


function getProductImage(product) {
    return safeImageUrl(
        product.image ||
        product.image_url ||
        product.photo ||
        product.product_image ||
        ""
    );
}


/* =========================
   5. MESSAGE SYSTEM
========================= */

function showMessage(message, type = "success") {
    const container = $("#messageContainer");

    if (!container) {
        console.log(message);
        return;
    }

    const element = document.createElement("div");

    element.className = `message ${type}`;
    element.textContent = String(message);

    container.appendChild(element);

    window.setTimeout(() => {
        element.remove();
    }, 3500);
}


/* =========================
   6. API REQUEST HELPER
========================= */

async function apiRequest(url, options = {}) {
    const config = {
        method: options.method || "GET",
        credentials: "same-origin",
        headers: {
            "Accept": "application/json",
            ...(options.headers || {})
        }
    };

    if (options.body !== undefined) {
        config.headers["Content-Type"] = "application/json";
        config.body = JSON.stringify(options.body);
    }

    try {
        const response = await fetch(url, config);

        const contentType =
            response.headers.get("content-type") || "";

        let data = {};

        if (contentType.includes("application/json")) {
            data = await response.json();
        } else {
            const text = await response.text();
            data = { message: text };
        }

        if (response.status === 401) {
            return {
                success: false,
                unauthorized: true,
                message: data.message || "Please log in first."
            };
        }

        if (!response.ok) {
            return {
                success: false,
                status: response.status,
                message:
                    data.message ||
                    data.error ||
                    "Something went wrong."
            };
        }

        return data;

    } catch (error) {
        console.error("API request failed:", error);

        return {
            success: false,
            networkError: true,
            message: "Unable to connect to the server."
        };
    }
}


/* =========================
   7. MOBILE NAVIGATION
========================= */

function initializeNavigation() {
    const menuToggle = $("#menuToggle");
    const navigation = $("#mainNavigation");

    if (!menuToggle || !navigation) {
        return;
    }

    menuToggle.addEventListener("click", () => {
        const isOpen = navigation.classList.toggle("open");
        menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    $$(".navigation a").forEach(link => {
        link.addEventListener("click", () => {
            navigation.classList.remove("open");
            menuToggle.setAttribute("aria-expanded", "false");
        });
    });

    document.addEventListener("click", event => {
        if (
            !navigation.contains(event.target) &&
            !menuToggle.contains(event.target)
        ) {
            navigation.classList.remove("open");
            menuToggle.setAttribute("aria-expanded", "false");
        }
    });
}


/* =========================
   8. PRODUCT LOADING STATE
========================= */

function showProductLoading() {
    const grid = $("#productGrid");

    if (!grid) return;

    grid.className = "product-grid";
    grid.innerHTML = `
        <div class="loading-state">
            <span class="loading-spinner"></span>
            <p>Loading fresh products...</p>
        </div>
    `;
}


function showProductEmpty(message = "No products found.") {
    const grid = $("#productGrid");

    if (!grid) return;

    grid.className = "product-grid";
    grid.innerHTML = `
        <div class="empty-state">
            <span style="font-size:32px;">🥬</span>
            <p>${escapeHtml(message)}</p>
        </div>
    `;
}


/* =========================
   9. PRODUCT CARD
========================= */

function createProductCard(product) {
    const id = product.id;

    const name = escapeHtml(product.name || "Unnamed Product");

    const rawCategory = product.category || "Agriculture";
    const displayGroup = normalizeCategory(rawCategory);
    const categoryLabel = escapeHtml(
        displayGroup !== "Other" ? displayGroup : rawCategory
    );

    const description = escapeHtml(
        product.description || "Fresh agricultural product."
    );

    const image = escapeHtml(getProductImage(product));
    const unit = escapeHtml(product.unit || "unit");
    const price = formatPrice(product.price);

    const stock = Number(
        product.available_stock ?? product.stock ?? 0
    );

    const farmerName = escapeHtml(
        product.farmer_name || "Local Farmer"
    );

    const numericId = Number(id);

    const validId =
        id !== null &&
        id !== undefined &&
        String(id).trim() !== "" &&
        Number.isSafeInteger(numericId) &&
        numericId > 0;

    const stockText = Number.isFinite(stock)
        ? formatNumber(stock)
        : "0";

    return `
        <article class="product-card" data-category="${escapeHtml(displayGroup)}">

            <img
                src="${image}"
                alt="${name}"
                loading="lazy"
                onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">

            <div class="product-card-content">

                <span class="product-category">
                    ${categoryLabel}
                </span>

                <h3>${name}</h3>

                <p>${description}</p>

                <p class="product-farmer">
                    👨‍🌾 ${farmerName}
                </p>

                <div class="product-price">
                    ${price}
                    <small>/ ${unit}</small>
                </div>

                <p class="product-stock">
                    Available stock: ${stockText}
                </p>

                ${
                    validId
                        ? `
                            <button
                                class="add-cart-button"
                                type="button"
                                data-product-id="${numericId}"
                                ${stock <= 0 ? "disabled" : ""}>
                                ${stock <= 0 ? "Out of Stock" : "🛒 Add to Cart"}
                            </button>
                        `
                        : `
                            <button
                                class="add-cart-button"
                                type="button"
                                disabled>
                                Unavailable
                            </button>
                        `
                }

            </div>

        </article>
    `;
}


/* =========================
   10. RENDER PRODUCTS (GROUPED)
========================= */

function renderProducts(products) {
    const grid = $("#productGrid");

    if (!grid) return;

    if (!Array.isArray(products) || products.length === 0) {
        showProductEmpty("No products available right now.");
        return;
    }

    const activeGroup = state.activeCategory
        ? normalizeCategory(state.activeCategory)
        : "";

    if (activeGroup) {
        grid.className = "product-grid";
        grid.innerHTML = products.map(createProductCard).join("");
        return;
    }

    const grouped = {
        Fruits: [],
        Vegetables: [],
        "Leafy Greens": [],
        Other: []
    };

    products.forEach(product => {
        const group = normalizeCategory(product.category);
        grouped[group].push(product);
    });

    const sectionsHtml = CATEGORY_ORDER
        .filter(group => grouped[group].length > 0)
        .map(group => `
            <section class="category-group" data-group="${escapeHtml(group)}">
                <div class="category-group-header">
                    <h3>${escapeHtml(group)}</h3>
                    <span>${grouped[group].length} items</span>
                </div>
                <div class="product-grid">
                    ${grouped[group].map(createProductCard).join("")}
                </div>
            </section>
        `)
        .join("");

    if (!sectionsHtml) {
        grid.className = "product-grid";
        grid.innerHTML = products.map(createProductCard).join("");
        return;
    }

    grid.className = "product-groups";
    grid.innerHTML = sectionsHtml;
}


/* =========================
   11. PRODUCT LOADING
========================= */

async function loadProducts(
    search = "",
    category = ""
) {
    const grid = $("#productGrid");

    if (!grid) return;

    const requestId = ++state.productRequestId;

    state.searchTerm = search.trim();
    state.activeCategory = category.trim();

    showProductLoading();

    const params = new URLSearchParams();

    if (state.searchTerm) {
        params.set("search", state.searchTerm);
    }

    if (state.activeCategory) {
        params.set("category", state.activeCategory);
    }

    const query = params.toString();
    const url = query
        ? `${API.products}?${query}`
        : API.products;

    const data = await apiRequest(url);

    if (requestId !== state.productRequestId) {
        return;
    }

    if (data.unauthorized) {
        showProductEmpty("Please log in to access these products.");
        return;
    }

    if (data.networkError) {
        showProductEmpty(
            "Unable to load products. Please check your connection."
        );
        return;
    }

    if (data.success === false) {
        showProductEmpty(
            data.message || "Unable to load products."
        );
        return;
    }

    const products =
        data.products ||
        data.items ||
        data.data?.products ||
        [];

    if (!Array.isArray(products)) {
        showProductEmpty("Unexpected product response.");
        console.error("Unexpected products API response:", data);
        return;
    }

    state.products = products;

    const filteredProducts = state.activeCategory
        ? products.filter(
            product =>
                normalizeCategory(product.category) ===
                normalizeCategory(state.activeCategory)
          )
        : products;

    renderProducts(filteredProducts);
}


/* =========================
   12. PRODUCT SEARCH
========================= */

function initializeProductSearch() {
    const searchInput = $("#productSearch");
    const searchButton = $("#searchButton");

    if (!searchInput) return;

    function performSearch() {
        const search = searchInput.value.trim();

        loadProducts(search, state.activeCategory);
        recordSearch(search);
    }

    searchInput.addEventListener("input", () => {
        window.clearTimeout(state.searchTimer);

        state.searchTimer = window.setTimeout(() => {
            performSearch();
        }, 400);
    });

    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            window.clearTimeout(state.searchTimer);
            performSearch();
        }
    });

    if (searchButton) {
        searchButton.addEventListener("click", () => {
            window.clearTimeout(state.searchTimer);
            performSearch();
        });
    }
}


/* =========================
   13. CATEGORY FILTERS
========================= */

function updateActiveFilter(category) {
    $$(".filter-buttons [data-category]").forEach(button => {
        const buttonCategory = button.dataset.category || "";
        const active =
            normalizeCategory(buttonCategory) === normalizeCategory(category) &&
            (buttonCategory === "" ? category === "" : true);

        button.classList.toggle("active", active);
    });
}


function initializeCategoryFilters() {
    const filters = $$(".filter-buttons [data-category]");

    filters.forEach(button => {
        button.addEventListener("click", () => {
            const category = button.dataset.category || "";

            updateActiveFilter(category);

            const searchInput = $("#productSearch");
            if (searchInput) {
                searchInput.value = "";
            }

            loadProducts("", category);
        });
    });
}


/* =========================
   14. CATEGORY IMAGE CARDS
========================= */

function initializeCategoryCards() {
    $$(".category-card[data-category]").forEach(card => {
        card.addEventListener("click", () => {
            const category = card.dataset.category || "";

            const searchInput = $("#productSearch");
            if (searchInput) {
                searchInput.value = "";
            }

            updateActiveFilter(category);
            loadProducts("", category);

            const productSection = $("#products");
            if (productSection) {
                productSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });
}


/* =========================
   15. DEMAND SEARCH TRACKING
========================= */

async function recordSearch(search) {
    const term = String(search || "").trim();

    if (term.length < 2) {
        return;
    }

    window.clearTimeout(state.demandTimer);

    state.demandTimer = window.setTimeout(async () => {
        await apiRequest(API.demandSearch, {
            method: "POST",
            body: {
                search: term,
                query: term
            }
        });
    }, 700);
}


/* =========================
   16. ADD TO CART
========================= */

async function addToCart(productId, quantity = 1) {
    const id = Number(productId);
    const amount = Number(quantity);

    if (!Number.isSafeInteger(id) || id <= 0) {
        showMessage("Invalid product.", "error");
        return;
    }

    if (!Number.isSafeInteger(amount) || amount < 1) {
        showMessage("Invalid quantity.", "error");
        return;
    }

    const data = await apiRequest(API.cart, {
        method: "POST",
        body: {
            product_id: id,
            quantity: amount
        }
    });

    if (data.unauthorized) {
        showMessage(
            "Please log in to add products to your cart.",
            "error"
        );

        window.setTimeout(() => {
            window.location.href = API.login;
        }, 1200);

        return;
    }

    if (data.success === false) {
        showMessage(
            data.message || "Unable to add product to cart.",
            "error"
        );
        return;
    }

    showMessage(
        data.message || "Product added to cart successfully.",
        "success"
    );

    await updateCartCount();
}


/* =========================
   17. CART BUTTON EVENTS
========================= */

function initializeProductEvents() {
    const section = $("#products");

    if (!section) return;

    section.addEventListener("click", event => {
        const button = event.target.closest(".add-cart-button");

        if (!button || button.disabled) {
            return;
        }

        const productId = button.dataset.productId;

        if (!productId) {
            return;
        }

        button.disabled = true;
        button.textContent = "Adding...";

        addToCart(productId)
            .finally(() => {
                button.disabled = false;

                if (document.body.contains(button)) {
                    button.textContent = "🛒 Add to Cart";
                }
            });
    });
}


/* =========================
   18. UPDATE CART COUNT
========================= */

async function updateCartCount() {
    const data = await apiRequest(API.cart);

    if (data.unauthorized || data.success === false) {
        return;
    }

    const items =
        data.items ||
        data.cart ||
        data.data?.items ||
        [];

    let count = 0;

    if (Array.isArray(items)) {
        count = items.reduce((total, item) => {
            return total + Number(item.quantity || 1);
        }, 0);
    } else if (typeof data.count === "number") {
        count = data.count;
    }

    const cartElements = $$("[data-cart-count]");

    cartElements.forEach(element => {
        element.textContent = String(count);
    });
}


/* =========================
   19. MARKET RATE LOADING
========================= */

function showMarketLoading() {
    const tbody = $("#marketRatesBody");

    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="8" class="empty-state">
                Loading market information...
            </td>
        </tr>
    `;
}


function renderMarketRates(rates) {
    const tbody = $("#marketRatesBody");

    if (!tbody) return;

    if (!Array.isArray(rates) || rates.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    No market information available.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = rates.map(rate => `
        <tr>
            <td>${escapeHtml(rate.commodity || "N/A")}</td>
            <td>${escapeHtml(rate.market || "N/A")}</td>
            <td>${escapeHtml(rate.district || "N/A")}</td>
            <td>${escapeHtml(rate.state || "N/A")}</td>

            <td>${formatPriceOrNA(rate.min_price)}</td>
            <td>${formatPriceOrNA(rate.max_price)}</td>

            <td>
                <strong>
                    ${formatPriceOrNA(rate.modal_price)}
                </strong>
            </td>

            <td>${formatDate(rate.arrival_date)}</td>
        </tr>
    `).join("");
}


async function loadMarketPrices() {
    const tbody = $("#marketRatesBody");

    if (!tbody) return;

    const requestId = ++state.marketRequestId;

    showMarketLoading();

    const data = await apiRequest(
        `${API.marketRates}?limit=50`
    );

    if (requestId !== state.marketRequestId) {
        return;
    }

    if (data.unauthorized || data.networkError) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Unable to load market information.
                </td>
            </tr>
        `;
        return;
    }

    if (data.success === false) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    ${escapeHtml(data.message || "Market information unavailable.")}
                </td>
            </tr>
        `;
        return;
    }

    const rates =
        data.prices ||
        data.market_rates ||
        data.rates ||
        data.data?.prices ||
        [];

    if (!Array.isArray(rates)) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Unexpected market information response.
                </td>
            </tr>
        `;
        console.error("Unexpected market API response:", data);
        return;
    }

    state.marketRates = rates;
    renderMarketRates(rates);
}


/* =========================
   20. FOOTER YEAR
========================= */

function initializeFooterYear() {
    const footerYear = $(".footer-year");

    if (footerYear) {
        footerYear.textContent =
            String(new Date().getFullYear());
    }
}


/* =========================
   21. INITIALIZE APPLICATION
========================= */

function initializeTraceroot() {
    console.log("TraceRoot frontend initialized.");

    initializeNavigation();
    initializeProductSearch();
    initializeCategoryFilters();
    initializeCategoryCards();
    initializeProductEvents();
    initializeFooterYear();

    loadProducts();
    loadMarketPrices();
    updateCartCount();
}


/* =========================
   22. PUBLIC FUNCTIONS
========================= */

window.loadProducts = loadProducts;
window.loadMarketPrices = loadMarketPrices;
window.addToCart = addToCart;
window.updateCartCount = updateCartCount;
window.showMessage = showMessage;


/* =========================
   23. START APPLICATION
========================= */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeTraceroot
    );
} else {
    initializeTraceroot();
}