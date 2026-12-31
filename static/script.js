
"use strict";

/* ==========================================================
   TRACEROOT - HOMEPAGE JAVASCRIPT
   Products | Search | Categories | Cart | Market Rates
========================================================== */

const API = {
    products: "/api/products",
    marketRates: "/api/market-rates",
    cart: "/api/cart",
    demandSearch: "/api/demand/search",
    login: "/login"
};

const FALLBACK_IMAGE =
    "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&auto=format&fit=crop";

const state = {
    products: [],
    marketRates: [],
    activeCategory: "All",
    searchTerm: "",
    productRequestId: 0,
    marketRequestId: 0
};

/* ==========================================================
   GENERAL HELPERS
========================================================== */

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

function formatPrice(value) {
    if (value === null || value === undefined || value === "") {
        return "Price unavailable";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "Price unavailable";
    }

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(number);
}

function formatPriceOrNA(value) {
    if (value === null || value === undefined || value === "") {
        return "N/A";
    }

    return formatPrice(value);
}

function formatNumber(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "0";
    }

    return new Intl.NumberFormat("en-IN").format(number);
}

function formatDate(value) {
    if (!value) {
        return "N/A";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function getProductImage(product) {
    const image =
        product.image ||
        product.image_url ||
        product.photo ||
        "";

    if (
        typeof image === "string" &&
        (
            image.startsWith("https://") ||
            image.startsWith("http://") ||
            image.startsWith("/")
        )
    ) {
        return image;
    }

    return FALLBACK_IMAGE;
}

function showMessage(message, type = "success") {
    const container = document.getElementById("messageContainer");

    if (!container) {
        return;
    }

    const notification = document.createElement("div");

    notification.className = `alert alert-${type}`;
    notification.textContent = message;
    notification.setAttribute("role", "status");

    container.appendChild(notification);

    window.setTimeout(() => {
        notification.remove();
    }, 3500);
}

/* ==========================================================
   API REQUEST
========================================================== */

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? {
                "Content-Type": "application/json"
            } : {}),
            ...(options.headers || {})
        }
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    // Login-required responses should not interrupt homepage loading.
    if (response.status === 401) {
        return {
            success: false,
            unauthorized: true
        };
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.message ||
            data.error ||
            `Request failed (${response.status})`
        );
    }

    return data;
}

/* ==========================================================
   PRODUCT CARD
========================================================== */

function createProductCard(product) {
    const id = Number(product.id);

    if (!Number.isFinite(id)) {
        return "";
    }

    const name = escapeHtml(product.name || "Unnamed Product");
    const category = escapeHtml(product.category || "General");

    const description = escapeHtml(
        product.description || "Fresh agricultural product."
    );

    const unit = escapeHtml(product.unit || "kg");

    const price = formatPrice(product.price);

    const marketRate =
        product.market_rate !== null &&
        product.market_rate !== undefined
            ? formatPrice(product.market_rate)
            : "Unavailable";

    const stock = Number(
        product.available_stock ?? product.stock ?? 0
    );

    const image = escapeHtml(getProductImage(product));

    const farmer = escapeHtml(
        product.farmer_name || "Local Farmer"
    );

    const available = Number.isFinite(stock) && stock > 0;

    return `
        <article class="product-card">

            <div class="product-image-wrapper">

                <img
                    src="${image}"
                    alt="${name}"
                    class="product-image"
                    loading="lazy"
                    onerror="this.onerror=null;this.src='${FALLBACK_IMAGE}'">

                <span class="product-category">
                    ${category}
                </span>

            </div>

            <div class="product-info">

                <h3>${name}</h3>

                <p class="product-description">
                    ${description}
                </p>

                <p class="product-farmer">
                    Farmer: ${farmer}
                </p>

                <div class="product-price-row">

                    <strong class="product-price">
                        ${price}
                    </strong>

                    <span class="product-unit">
                        / ${unit}
                    </span>

                </div>

                <p class="product-market-rate">
                    Market Rate: ${marketRate}
                </p>

                <p class="product-stock">
                    ${available
                        ? `Available: ${formatNumber(stock)} ${unit}`
                        : "Currently unavailable"}
                </p>

                <button
                    type="button"
                    class="btn btn-primary add-cart-button"
                    data-product-id="${id}"
                    ${available ? "" : "disabled"}>
                    ${available ? "Add to Cart" : "Out of Stock"}
                </button>

            </div>

        </article>
    `;
}

/* ==========================================================
   LOAD PRODUCTS
========================================================== */

async function loadProducts(
    search = state.searchTerm,
    category = state.activeCategory
) {
    const grid = document.getElementById("productGrid");

    if (!grid) {
        return;
    }

    const requestId = ++state.productRequestId;

    state.searchTerm = search;
    state.activeCategory = category;

    grid.innerHTML = `
        <div class="loading">
            Loading products...
        </div>
    `;

    const params = new URLSearchParams();

    if (search.trim()) {
        params.set("search", search.trim());
    }

    if (category && category.toLowerCase() !== "all") {
        params.set("category", category);
    }

    try {
        const url = `${API.products}?${params.toString()}`;

        const data = await apiRequest(url);

        if (requestId !== state.productRequestId) {
            return;
        }

        if (data.unauthorized) {
            grid.innerHTML = `
                <div class="empty-state">
                    <h3>Please log in</h3>
                    <p>Log in to view this content.</p>
                </div>
            `;
            return;
        }

        const products = Array.isArray(data.products)
            ? data.products
            : [];

        state.products = products;

        if (products.length === 0) {
            grid.innerHTML = `
                <div class="empty-state">
                    <h3>No products found</h3>
                    <p>Try another search or category.</p>
                </div>
            `;

            return;
        }

        grid.innerHTML = products
            .map(createProductCard)
            .join("");

    } catch (error) {
        if (requestId !== state.productRequestId) {
            return;
        }

        console.error("Product loading error:", error);

        grid.innerHTML = `
            <div class="empty-state">
                <h3>Unable to load products</h3>
                <p>${escapeHtml(error.message)}</p>

                <button
                    type="button"
                    class="btn btn-primary"
                    id="retryProducts">
                    Try Again
                </button>
            </div>
        `;
    }
}

/* ==========================================================
   PRODUCT SEARCH
========================================================== */

let searchTimeout = null;
let lastRecordedSearch = "";

function initializeSearch() {
    const searchInput = document.getElementById("productSearch");
    const searchButton = document.getElementById("searchButton");

    if (!searchInput) {
        return;
    }

    function performSearch() {
        const search = searchInput.value.trim();

        recordSearch(search);

        loadProducts(search, state.activeCategory);
    }

    if (searchButton) {
        searchButton.addEventListener("click", performSearch);
    }

    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            performSearch();
        }
    });

    searchInput.addEventListener("input", () => {
        window.clearTimeout(searchTimeout);

        searchTimeout = window.setTimeout(() => {
            const search = searchInput.value.trim();

            loadProducts(search, state.activeCategory);
        }, 450);
    });
}

/* ==========================================================
   DEMAND SEARCH
========================================================== */

async function recordSearch(search) {
    if (!search || search.length < 2) {
        return;
    }

    if (search === lastRecordedSearch) {
        return;
    }

    lastRecordedSearch = search;

    try {
        await apiRequest(API.demandSearch, {
            method: "POST",
            body: JSON.stringify({
                search: search,
                keyword: search
            })
        });
    } catch (error) {
        console.warn(
            "Search tracking unavailable:",
            error.message
        );
    }
}

/* ==========================================================
   CATEGORY FILTERS
========================================================== */

function initializeCategories() {
    const filterButtons = document.querySelectorAll(
        ".filter-buttons [data-category]"
    );

    filterButtons.forEach(button => {
        button.addEventListener("click", () => {
            const category = button.dataset.category || "All";

            filterButtons.forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");

            const searchInput =
                document.getElementById("productSearch");

            const search = searchInput
                ? searchInput.value.trim()
                : "";

            loadProducts(search, category);
        });
    });

    const categoryCards = document.querySelectorAll(
        ".category-card[data-category]"
    );

    categoryCards.forEach(card => {
        card.addEventListener("click", () => {
            const category = card.dataset.category || "All";

            const searchInput =
                document.getElementById("productSearch");

            if (searchInput) {
                searchInput.value = "";
            }

            const target = document.getElementById("products");

            if (target) {
                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }

            const matchingButton = Array.from(filterButtons)
                .find(button => button.dataset.category === category);

            if (matchingButton) {
                matchingButton.click();
            } else {
                loadProducts("", category);
            }
        });
    });
}

/* ==========================================================
   ADD TO CART
========================================================== */

async function addToCart(productId, quantity = 1) {
    const id = Number(productId);

    if (!Number.isInteger(id) || id <= 0) {
        showMessage("Invalid product.", "danger");
        return;
    }

    try {
        const data = await apiRequest(API.cart, {
            method: "POST",
            body: JSON.stringify({
                product_id: id,
                quantity: quantity
            })
        });

        if (data.unauthorized) {
            showMessage("Please log in to add products to your cart.", "warning");
            window.location.href = API.login;
            return;
        }

        showMessage(
            data.message || "Product added to cart successfully."
        );

        await updateCartCount();

    } catch (error) {
        console.error("Add to cart error:", error);

        showMessage(error.message, "danger");
    }
}

/* ==========================================================
   CART COUNT
========================================================== */

async function updateCartCount() {
    try {
        const data = await apiRequest(API.cart);

        // Guests can browse without a login warning.
        if (data.unauthorized) {
            document.querySelectorAll(
                ".cart-count, #cartCount"
            ).forEach(element => {
                element.textContent = "0";
            });

            return;
        }

        // Support common cart response shapes until the
        // exact backend response is confirmed.
        const items = Array.isArray(data.items)
            ? data.items
            : Array.isArray(data.cart)
                ? data.cart
                : Array.isArray(data.data?.items)
                    ? data.data.items
                    : [];

        const count = items.reduce((total, item) => {
            const quantity = Number(item.quantity || 0);

            return total + (
                Number.isFinite(quantity) && quantity > 0
                    ? quantity
                    : 0
            );
        }, 0);

        document.querySelectorAll(
            ".cart-count, #cartCount"
        ).forEach(element => {
            element.textContent = String(count);
        });

    } catch (error) {
        console.warn("Cart count unavailable:", error.message);
    }
}

/* ==========================================================
   MARKET RATE ROW
========================================================== */

function createMarketRateRow(rate) {
    const commodity = escapeHtml(rate.commodity || "N/A");
    const market = escapeHtml(rate.market || "N/A");
    const district = escapeHtml(rate.district || "N/A");
    const stateName = escapeHtml(rate.state || "N/A");

    return `
        <tr>
            <td>${commodity}</td>
            <td>${market}</td>
            <td>${district}</td>
            <td>${stateName}</td>
            <td>${formatPriceOrNA(rate.min_price)}</td>
            <td>${formatPriceOrNA(rate.max_price)}</td>
            <td>${formatPriceOrNA(rate.modal_price)}</td>
            <td>${escapeHtml(formatDate(rate.arrival_date))}</td>
        </tr>
    `;
}

/* ==========================================================
   LOAD MARKET RATES
========================================================== */

async function loadMarketPrices() {
    const tbody = document.getElementById("marketRatesBody");

    if (!tbody) {
        return;
    }

    const requestId = ++state.marketRequestId;

    try {
        const data = await apiRequest(
            `${API.marketRates}?limit=50`
        );

        if (requestId !== state.marketRequestId) {
            return;
        }

        const prices = Array.isArray(data.prices)
            ? data.prices
            : [];

        state.marketRates = prices;

        if (prices.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-state">
                        No market rates are currently available.
                    </td>
                </tr>
            `;

            return;
        }

        tbody.innerHTML = prices
            .map(createMarketRateRow)
            .join("");

    } catch (error) {
        if (requestId !== state.marketRequestId) {
            return;
        }

        console.error("Market rates error:", error);

        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-state">
                    Unable to load market rates.
                </td>
            </tr>
        `;
    }
}

/* ==========================================================
   MOBILE NAVIGATION
========================================================== */

function initializeNavigation() {
    const toggle = document.getElementById("menuToggle");
    const navigation = document.getElementById("mainNavigation");

    if (!toggle || !navigation) {
        return;
    }

    toggle.addEventListener("click", () => {
        const isOpen = navigation.classList.toggle("open");

        toggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
    });

    navigation.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            navigation.classList.remove("open");

            toggle.setAttribute("aria-expanded", "false");
        });
    });

    document.addEventListener("click", event => {
        if (
            !navigation.contains(event.target) &&
            !toggle.contains(event.target)
        ) {
            navigation.classList.remove("open");

            toggle.setAttribute("aria-expanded", "false");
        }
    });
}

/* ==========================================================
   FOOTER YEAR
========================================================== */

function initializeFooterYear() {
    const yearElement = document.getElementById("currentYear");

    if (yearElement) {
        yearElement.textContent = String(
            new Date().getFullYear()
        );
    }
}

/* ==========================================================
   EVENT DELEGATION
========================================================== */

function initializeProductEvents() {
    const grid = document.getElementById("productGrid");

    if (!grid) {
        return;
    }

    grid.addEventListener("click", event => {
        const button = event.target.closest(".add-cart-button");

        if (button) {
            addToCart(button.dataset.productId);
            return;
        }

        if (event.target.closest("#retryProducts")) {
            loadProducts();
        }
    });
}

/* ==========================================================
   INITIALIZATION
========================================================== */

function initializeTraceroot() {
    initializeNavigation();
    initializeSearch();
    initializeCategories();
    initializeProductEvents();
    initializeFooterYear();

    loadProducts();
    loadMarketPrices();
    updateCartCount();
}

/* ==========================================================
   GLOBAL FUNCTIONS
========================================================== */

window.loadProducts = loadProducts;
window.loadMarketPrices = loadMarketPrices;
window.addToCart = addToCart;
window.updateCartCount = updateCartCount;

/* ==========================================================
   START APPLICATION
========================================================== */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeTraceroot
    );
} else {
    initializeTraceroot();
}
