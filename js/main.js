/* ==========================================================================
   KargaBytes - MAIN.JS
   Handles store settings, shared header/footer, JSON data loading,
   product card rendering, toast notifications, and scroll animations.
   ========================================================================== */

// EDIT YOUR CONTACT DETAILS HERE (Updates all Messenger/Viber/WhatsApp links!)
const STORE_CONFIG = {
  storeName: "KargaBytes",
  messengerUsername: "chaesonnn",     // e.g. m.me/jaygamingph
  whatsappNumber: "+639454820994",       // Country code 63 + number, no + or spaces
  phoneDisplay: "0924-100-4665",
  serviceArea: "Nationwide Shipping (J&T / LBC) & Local Meetups (PH)"
};

// Format numbers as Philippine Pesos (e.g., ₱1,400)
function formatPeso(amount) {
  return "₱" + Number(amount || 0).toLocaleString("en-PH");
}

// Show a floating toast notification
function showToast(message) {
  let toast = document.getElementById("jg-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "jg-toast";
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

/* ---------- Data Loaders (Always reads /data/*.json unless Preview Mode is on) ---------- */
function isPreviewMode() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("preview") === "1") {
    sessionStorage.setItem("jg_preview", "1");
  } else if (params.get("preview") === "0") {
    sessionStorage.removeItem("jg_preview");
  }
  return sessionStorage.getItem("jg_preview") === "1";
}

async function loadProductsData() {
  if (isPreviewMode()) {
    const override = localStorage.getItem("jay_admin_products");
    if (override) {
      try { return JSON.parse(override); } catch (e) { console.warn("Invalid local products override"); }
    }
  }
  const res = await fetch(`data/products.json?v=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading data/products.json`);
  return await res.json();
}

async function loadGamesData() {
  if (isPreviewMode()) {
    const override = localStorage.getItem("jay_admin_games");
    if (override) {
      try { return JSON.parse(override); } catch (e) { console.warn("Invalid local games override"); }
    }
  }
  const res = await fetch(`data/games.json?v=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading data/games.json`);
  return await res.json();
}

/* ---------- Shared Navbar, Footer & Floating Chat ---------- */
function renderLayout() {
  const currentPage = location.pathname.split("/").pop() || "index.html";

  const navHTML = `
    <nav class="navbar">
      <div class="container nav-inner">
        <a href="index.html" class="kb-logo-link" aria-label="KargaBytes Gaming Shop Home">
          <img src="images/kargabytes-logo.png" alt="KargaBytes Gaming Shop Logo" class="kb-logo-img kb-logo-img--compact" />
          <span class="kb-wordmark">KARGA<span>BYTES</span></span>
</a>
        <ul class="nav-links" id="navLinks">
          <li><a href="index.html" class="${currentPage === 'index.html' ? 'active' : ''}">Home</a></li>
       <li><a href="hard-drives.html" class="${currentPage === 'hard-drives.html' ? 'active' : ''}">Game Drives</a></li>
       <li><a href="jailbreak.html" class="${currentPage === 'jailbreak.html' ? 'active' : ''}">Jailbreak</a></li>
       <li><a href="consoles.html" class="${currentPage === 'consoles.html' ? 'active' : ''}">Consoles</a></li>
       <li><a href="games-library.html" class="${currentPage === 'games-library.html' ? 'active' : ''}">Games Library</a></li>
       <li><a href="contact.html" class="${currentPage === 'contact.html' ? 'active' : ''}">Contact</a></li>
        </ul>
        <div class="nav-actions">
          <a href="cart.html" class="cart-btn">
            <i class="fa-solid fa-cart-shopping"></i>
            <span>Cart</span>
            <span class="cart-badge" id="navCartCount">0</span>
          </a>
          <button class="mobile-menu-btn" id="mobileMenuBtn" aria-label="Toggle Menu">
            <i class="fa-solid fa-bars"></i>
          </button>
        </div>
      </div>
    </nav>
  `;

  const footerHTML = `
    <footer class="footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <h4><i class="fa-solid fa-gamepad neon-text"></i> KargaBytes PH</h4>
            <p>Your trusted Pinoy hub for pre-loaded PS4 & PC external hard drives, clean PS4 jailbreak services, and tested consoles. Sulit, mabilis, at siguradong gumagana!</p>
          </div>
          <div>
            <h4>Quick Links</h4>
            <ul>
              <li><a href="hard-drives.html">PS4 & PC Game Drives</a></li>
              <li><a href="jailbreak.html">PS4 Jailbreak Service</a></li>
              <li><a href="games-library.html">Browse Games Library</a></li>
              <li><a href="admin.html">Admin Panel</a></li>
            </ul>
          </div>
          <div>
            <h4>Order & Support</h4>
            <ul>
              <li><i class="fa-brands fa-facebook-messenger neon-text"></i> m.me/${STORE_CONFIG.messengerUsername}</li>
              <li><i class="fa-brands fa-viber magenta-text"></i> ${STORE_CONFIG.phoneDisplay}</li>
              <li><i class="fa-solid fa-truck-fast neon-text"></i> ${STORE_CONFIG.serviceArea}</li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          © ${new Date().getFullYear()} ${STORE_CONFIG.storeName} Philippines. Built for Filipino Gamers.
        </div>
      </div>
    </footer>
    <a class="floating-chat" href="https://m.me/${STORE_CONFIG.messengerUsername}" target="_blank" rel="noopener">
      <i class="fa-brands fa-facebook-messenger"></i> Chat with us
    </a>
  `;

  const headerSlot = document.getElementById("site-header");
  const footerSlot = document.getElementById("site-footer");
  if (headerSlot) headerSlot.innerHTML = navHTML;
  if (footerSlot) footerSlot.innerHTML = footerHTML;

  // Mobile menu toggle
  const menuBtn = document.getElementById("mobileMenuBtn");
  const navLinks = document.getElementById("navLinks");
  if (menuBtn && navLinks) {
    menuBtn.addEventListener("click", () => navLinks.classList.toggle("open"));
  }

  if (typeof updateCartBadge === "function") updateCartBadge();
}

/* ---------- Dynamic Product Card Renderer ---------- */
function renderProductCards(containerId, productsList) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!productsList.length) {
    container.innerHTML = `<p style="color:var(--text-muted)">No products available in this category yet.</p>`;
    return;
  }

  container.innerHTML = productsList.map(product => {
    const firstAvailableIdx = Math.max(0, product.variants.findIndex(v => v.inStock));
    const activeVariant = product.variants[firstAvailableIdx] || product.variants[0];
    const isSoldOut = !product.inStock || !product.variants.some(v => v.inStock);

    const variantsHTML = product.variants.map((v, idx) => `
      <button type="button"
        class="variant-btn ${idx === firstAvailableIdx ? 'active' : ''} ${!v.inStock ? 'sold-out' : ''}"
        data-product-id="${product.id}"
        data-variant-idx="${idx}"
        ${!v.inStock ? 'disabled' : ''}>
        ${v.label}
      </button>
    `).join("");

    return `
      <article class="card product-card reveal" data-product-id="${product.id}">
        <div class="product-img-wrap">
          <img src="${product.image}" alt="${product.name}" loading="lazy">
          <span class="stock-badge ${isSoldOut ? 'stock-out' : 'stock-in'}">
            ${isSoldOut ? 'Sold Out' : 'In Stock'}
          </span>
        </div>
        <div class="product-body">
          <div class="product-condition">${product.condition || ''}</div>
          <h3 class="product-title">${product.name}</h3>
          <p class="product-desc">${product.description}</p>
          <div class="variant-group">${variantsHTML}</div>
          <div class="product-footer">
            <span class="price-tag" id="price-${product.id}">${formatPeso(activeVariant.price)}</span>
            <button type="button"
              class="btn btn-primary btn-sm glitch-hover add-to-cart-btn"
              data-product-id="${product.id}"
              data-variant-idx="${firstAvailableIdx}"
              ${isSoldOut ? 'disabled' : ''}>
              <i class="fa-solid ${product.requiresGameSelection ? 'fa-list-check' : 'fa-cart-plus'}"></i>
              ${product.requiresGameSelection ? 'Pick Games & Add' : 'Add to Cart'}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  // Variant selector button listeners
  container.querySelectorAll(".variant-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const pid = btn.dataset.productId;
      const vIdx = Number(btn.dataset.variantIdx);
      const product = productsList.find(p => p.id === pid);
      if (!product) return;

      const card = btn.closest(".product-card");
      card.querySelectorAll(".variant-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");

      const chosen = product.variants[vIdx];
      card.querySelector(`#price-${pid}`).textContent = formatPeso(chosen.price);
      card.querySelector(".add-to-cart-btn").dataset.variantIdx = vIdx;
    });
  });

  // Add to cart button listeners
  container.querySelectorAll(".add-to-cart-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const pid = btn.dataset.productId;
      const vIdx = Number(btn.dataset.variantIdx);
      const product = productsList.find(p => p.id === pid);
      const variant = product.variants[vIdx];

      if (product.requiresGameSelection && typeof openGamePickerModal === "function") {
        // Opens "Choose Your Games" modal for PS4 hard drives
        openGamePickerModal({ product, variant });
      } else if (typeof addToCart === "function") {
        addToCart({
          productId: product.id,
          name: product.name,
          variantLabel: variant.label,
          price: variant.price,
          capacityGB: variant.capacityGB || 0,
          selectedGames: [],
          emptyDrive: false
        });
      }
    });
  });

  initScrollReveal();
}

/* ---------- Smooth Scroll Reveal ---------- */
function initScrollReveal() {
  const els = document.querySelectorAll(".reveal");
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  els.forEach(el => observer.observe(el));
}

document.addEventListener("DOMContentLoaded", () => {
  renderLayout();
  initScrollReveal();
});