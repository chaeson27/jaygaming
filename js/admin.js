/* ==========================================================================
   JAY GAMING - ADMIN.JS
   Full visual no-backend editor for products.json and games.json.
   Supports Add, Edit, Delete, Stock/Visibility Toggles, Drive Rules,
   CSV Import, Live Preview via localStorage, and JSON File Downloads.
   ========================================================================== */

// Basic client-side password (deterrent only - static sites cannot hide passwords)
const ADMIN_PASS = "jaygaming2026";
const GAMES_STORAGE_KEY = "jay_admin_games";
const PRODUCTS_STORAGE_KEY = "jay_admin_products";

const FALLBACK_COVER = "https://placehold.co/120x160/12121f/00f3ff?text=No+Image";
const FALLBACK_PRODUCT = "https://placehold.co/240x150/12121f/ff007f?text=No+Image";

const CATEGORY_LABELS = {
  "ps4-drives": "PS4 Hard Drives",
  "pc-drives": "PC External Drives",
  "jailbreak": "PS4 Jailbreak",
  "consoles": "Consoles"
};

let adminGames = [];
let adminProductsData = { driveRules: {}, products: [] };
let editingGameIndex = -1;
let editingProductIndex = -1;

/* ---------- Helpers ---------- */
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function formatPesoAdmin(amount) {
  return "₱" + Number(amount || 0).toLocaleString("en-PH");
}

function makeId(prefix, label) {
  const slug = String(label || "item")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28) || "item";
  return `${prefix}-${slug}-${Date.now().toString(36).slice(-4)}`;
}

function adminToast(msg) {
  let t = document.getElementById("adminToast");
  if (!t) {
    t = document.createElement("div");
    t.id = "adminToast";
    t.className = "toast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(window._atimer);
  window._atimer = setTimeout(() => t.classList.remove("show"), 2600);
}

function updateDraftBadge() {
  const badge = document.getElementById("draftStatusBadge");
  if (!badge) return;
  const hasDraft = Boolean(
    localStorage.getItem(GAMES_STORAGE_KEY) || localStorage.getItem(PRODUCTS_STORAGE_KEY)
  );
  badge.style.display = hasDraft ? "inline-flex" : "none";
}

function saveDrafts(msg = "Saved to live preview!") {
  try {
    localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(adminGames));
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(adminProductsData));
    updateDraftBadge();
    adminToast(msg);
  } catch (err) {
    console.error("Failed to save draft:", err);
    adminToast("Could not save draft — browser storage may be full.");
  }
}

/* ---------- Login Gate ---------- */
document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pass = document.getElementById("adminPasswordInput").value;
  if (pass === ADMIN_PASS) {
    document.getElementById("adminLoginScreen").style.display = "none";
    document.getElementById("adminDashboard").style.display = "block";
    await loadAdminData();
  } else {
    adminToast("Incorrect password. Default is: jaygaming2026");
  }
});

/* ---------- Load Data (localStorage draft -> fallback to /data/*.json) ---------- */
async function loadAdminData() {
  try {
    const localGames = localStorage.getItem(GAMES_STORAGE_KEY);
    const localProds = localStorage.getItem(PRODUCTS_STORAGE_KEY);

    if (localGames) {
      adminGames = JSON.parse(localGames);
    } else {
      const res = await fetch("data/games.json", { cache: "no-store" });
      adminGames = await res.json();
    }

    if (localProds) {
      adminProductsData = JSON.parse(localProds);
    } else {
      const res = await fetch("data/products.json", { cache: "no-store" });
      adminProductsData = await res.json();
    }

    if (!Array.isArray(adminGames)) adminGames = [];
    if (!adminProductsData || typeof adminProductsData !== "object") {
      adminProductsData = { driveRules: {}, products: [] };
    }
    if (!adminProductsData.driveRules) adminProductsData.driveRules = {};
    if (!Array.isArray(adminProductsData.products)) adminProductsData.products = [];

    updateDraftBadge();
    renderGamesTable();
    renderProductsManager();
    renderRulesManager();
  } catch (err) {
    console.error(err);
    adminToast("Failed to load data JSON files. Open via Live Server or your live host.");
  }
}

/* ---------- Tabs ---------- */
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

/* ==========================================================================
   1. GAMES MANAGER (Add, Edit, Delete, Hide/Show, Bulk Actions)
   ========================================================================== */
function renderGamesTable() {
  const tbody = document.getElementById("adminGamesTbody");
  const q = (document.getElementById("adminGameSearch").value || "").toLowerCase();
  const status = document.getElementById("adminGameStatusFilter").value;

  const filtered = adminGames
    .map((g, idx) => ({ game: g, idx }))
    .filter(({ game }) => {
      const matchText =
        String(game.title || "").toLowerCase().includes(q) ||
        String(game.genre || "").toLowerCase().includes(q);
      const matchStatus =
        status === "all" ||
        (status === "visible" && game.available) ||
        (status === "hidden" && !game.available);
      return matchText && matchStatus;
    });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:2rem;">No matching games found. Click <strong>Add Game</strong> to create one.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(({ game: g, idx }) => `
    <tr>
      <td><input type="checkbox" class="bulk-game-cb" data-idx="${idx}"></td>
      <td><img src="${escapeHtml(g.cover || FALLBACK_COVER)}" class="thumb-sm" alt="" loading="lazy"></td>
      <td>
        <strong>${escapeHtml(g.title)}</strong><br>
        <small style="color:var(--text-muted)">
          ${g.isNew ? '<span class="tag tag-new">New</span> ' : ""}
          ${g.isPopular ? '<span class="tag tag-popular">Popular</span>' : ""}
        </small>
      </td>
      <td>${escapeHtml(g.genre)}</td>
      <td>${Number(g.sizeGB || 0)} GB</td>
      <td>
        <button type="button" class="btn btn-sm ${g.available ? "btn-primary" : "btn-outline"}" data-action="toggle-game" data-idx="${idx}">
          ${g.available ? "Visible" : "Hidden"}
        </button>
      </td>
      <td style="white-space:nowrap;">
        <button type="button" class="btn btn-outline btn-sm" data-action="edit-game" data-idx="${idx}">Edit</button>
        <button type="button" class="btn btn-outline btn-sm" style="border-color:var(--red); color:var(--red);" data-action="delete-game" data-idx="${idx}">Delete</button>
      </td>
    </tr>
  `).join("");

  tbody.querySelectorAll("img.thumb-sm").forEach(img => {
    img.addEventListener("error", () => { img.src = FALLBACK_COVER; }, { once: true });
  });

  const selectAll = document.getElementById("selectAllGamesCb");
  if (selectAll) selectAll.checked = false;
}

document.getElementById("adminGamesTbody").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const action = btn.dataset.action;

  if (action === "toggle-game") {
    adminGames[idx].available = !adminGames[idx].available;
    saveDrafts("Game visibility updated!");
    renderGamesTable();
  } else if (action === "edit-game") {
    openGameEditor(idx);
  } else if (action === "delete-game") {
    if (!confirm(`Delete "${adminGames[idx].title}"?`)) return;
    adminGames.splice(idx, 1);
    saveDrafts("Game deleted!");
    renderGamesTable();
  }
});

document.getElementById("selectAllGamesCb").addEventListener("change", (e) => {
  document.querySelectorAll(".bulk-game-cb").forEach(cb => { cb.checked = e.target.checked; });
});

function updateGamePreview() {
  const val = document.getElementById("gfCover").value.trim();
  document.getElementById("gfCoverPreview").src = val || FALLBACK_COVER;
}
document.getElementById("gfCover").addEventListener("input", updateGamePreview);
document.getElementById("gfCoverPreview").addEventListener("error", (e) => {
  e.target.src = FALLBACK_COVER;
});

function openGameEditor(idx = -1) {
  editingGameIndex = idx;
  const g = idx >= 0 ? adminGames[idx] : {
    title: "",
    cover: "images/covers/",
    description: "",
    screenshots: [],
    trailer: "",
    genre: "Action-Adventure",
    sizeGB: 50,
    available: true,
    isNew: true,
    isPopular: false
  };

  document.getElementById("gameFormTitle").textContent = idx >= 0 ? "Edit Game" : "Add New Game";
  document.getElementById("gfTitle").value = g.title || "";
  document.getElementById("gfGenre").value = g.genre || "";
  document.getElementById("gfSize").value = g.sizeGB ?? 50;
  document.getElementById("gfCover").value = g.cover || "";
  document.getElementById("gfTrailer").value = g.trailer || "";
  document.getElementById("gfScreenshots").value = (g.screenshots || []).join(", ");
  document.getElementById("gfDesc").value = g.description || "";
  document.getElementById("gfAvailable").checked = g.available !== false;
  document.getElementById("gfNew").checked = Boolean(g.isNew);
  document.getElementById("gfPopular").checked = Boolean(g.isPopular);

  updateGamePreview();
  document.getElementById("adminGameModal").classList.add("open");
}

function closeGameModal() {
  document.getElementById("adminGameModal").classList.remove("open");
}

document.getElementById("addNewGameBtn").addEventListener("click", () => openGameEditor(-1));
document.getElementById("closeAdminGameModal").addEventListener("click", closeGameModal);
document.getElementById("cancelAdminGameBtn").addEventListener("click", closeGameModal);
document.getElementById("adminGameModal").addEventListener("click", (e) => {
  if (e.target.id === "adminGameModal") closeGameModal();
});

document.getElementById("adminGameForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("gfTitle").value.trim();
  const sizeGB = Number(document.getElementById("gfSize").value);
  if (!title || sizeGB <= 0) {
    adminToast("Enter a valid Game Title and File Size (GB).");
    return;
  }

  const obj = {
    id: editingGameIndex >= 0 ? adminGames[editingGameIndex].id : makeId("g", title),
    title,
    cover: document.getElementById("gfCover").value.trim(),
    description: document.getElementById("gfDesc").value.trim(),
    screenshots: document.getElementById("gfScreenshots").value.split(",").map(s => s.trim()).filter(Boolean),
    trailer: document.getElementById("gfTrailer").value.trim(),
    genre: document.getElementById("gfGenre").value.trim(),
    sizeGB,
    available: document.getElementById("gfAvailable").checked,
    isNew: document.getElementById("gfNew").checked,
    isPopular: document.getElementById("gfPopular").checked,
    addedDate: editingGameIndex >= 0
      ? (adminGames[editingGameIndex].addedDate || new Date().toISOString().slice(0, 10))
      : new Date().toISOString().slice(0, 10)
  };

  if (editingGameIndex >= 0) {
    adminGames[editingGameIndex] = obj;
    saveDrafts(`Updated "${title}"!`);
  } else {
    adminGames.unshift(obj);
    saveDrafts(`Added "${title}"!`);
  }

  renderGamesTable();
  closeGameModal();
});

document.getElementById("adminGameSearch").addEventListener("input", renderGamesTable);
document.getElementById("adminGameStatusFilter").addEventListener("change", renderGamesTable);

document.getElementById("bulkEnableBtn").addEventListener("click", () => bulkSetAvailable(true));
document.getElementById("bulkDisableBtn").addEventListener("click", () => bulkSetAvailable(false));

function bulkSetAvailable(val) {
  const checked = [...document.querySelectorAll(".bulk-game-cb:checked")];
  if (!checked.length) return adminToast("Select at least 1 game checkbox first.");
  checked.forEach(cb => { adminGames[Number(cb.dataset.idx)].available = val; });
  saveDrafts(`Updated ${checked.length} game(s)!`);
  renderGamesTable();
}

/* ==========================================================================
   2. PRODUCTS MANAGER (Add, Edit, Delete Products & Variants)
   ========================================================================== */
function renderProductsManager() {
  const container = document.getElementById("adminProductsContainer");
  const q = (document.getElementById("adminProductSearch").value || "").toLowerCase();
  const cat = document.getElementById("adminProductCategoryFilter").value;

  const filtered = adminProductsData.products
    .map((p, idx) => ({ product: p, idx }))
    .filter(({ product: p }) => {
      const matchText =
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.condition || "").toLowerCase().includes(q) ||
        String(p.description || "").toLowerCase().includes(q);
      const matchCat = cat === "all" || p.category === cat;
      return matchText && matchCat;
    });

  if (!filtered.length) {
    container.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted); padding:2rem;">No matching products found. Click <strong>Add Product</strong> to create one.</div>`;
    return;
  }

  container.innerHTML = filtered.map(({ product: p, idx }) => {
    const catLabel = CATEGORY_LABELS[p.category] || p.category;
    const consoleBadge = p.category === "consoles" && p.consoleType
      ? `<span class="tag tag-new">${escapeHtml(p.consoleType)}</span>`
      : "";
    const variantsHtml = (p.variants || []).map(v => `
      <span class="variant-chip ${v.inStock ? "" : "out"}">
        ${escapeHtml(v.label)} — ${formatPesoAdmin(v.price)}${v.capacityGB ? ` (${Number(v.capacityGB)}GB)` : ""}
      </span>
    `).join("");

    return `
      <article class="admin-product-card">
        <img src="${escapeHtml(p.image || FALLBACK_PRODUCT)}" alt="" class="admin-prod-thumb" loading="lazy">
        <div>
          <div class="admin-prod-badges">
            <span class="tag ${p.inStock ? "stock-in" : "stock-out"}">${p.inStock ? "In Stock" : "Sold Out"}</span>
            <span class="tag tag-popular">${escapeHtml(catLabel)}</span>
            ${consoleBadge}
            ${p.featured ? '<span class="tag tag-new">Featured</span>' : ""}
            ${p.requiresGameSelection ? '<span class="tag" style="background:rgba(157,0,255,0.28); color:#e0b3ff;">Game Picker</span>' : ""}
          </div>
          <h3 style="font-size:1.1rem; margin-bottom:0.2rem;">${escapeHtml(p.name)}</h3>
          <small style="color:var(--cyan); display:block; margin-bottom:0.35rem;">${escapeHtml(p.condition || "")}</small>
          <p style="color:var(--text-muted); font-size:0.88rem;">${escapeHtml(p.description || "")}</p>
          <div class="admin-variant-pills">${variantsHtml}</div>
        </div>
        <div class="admin-prod-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="edit-product" data-idx="${idx}">
            <i class="fa-solid fa-pen"></i> Edit
          </button>
          <button type="button" class="btn btn-outline btn-sm" data-action="toggle-product" data-idx="${idx}">
            ${p.inStock ? "Mark Sold Out" : "Mark In Stock"}
          </button>
          <button type="button" class="btn btn-outline btn-sm" style="border-color:var(--red); color:var(--red);" data-action="delete-product" data-idx="${idx}">
            <i class="fa-solid fa-trash"></i> Delete
          </button>
        </div>
      </article>
    `;
  }).join("");

  container.querySelectorAll("img.admin-prod-thumb").forEach(img => {
    img.addEventListener("error", () => { img.src = FALLBACK_PRODUCT; }, { once: true });
  });
}

document.getElementById("adminProductsContainer").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const action = btn.dataset.action;

  if (action === "edit-product") {
    openProductEditor(idx);
  } else if (action === "toggle-product") {
    adminProductsData.products[idx].inStock = !adminProductsData.products[idx].inStock;
    saveDrafts("Product stock updated!");
    renderProductsManager();
  } else if (action === "delete-product") {
    if (!confirm(`Delete product "${adminProductsData.products[idx].name}"?`)) return;
    adminProductsData.products.splice(idx, 1);
    saveDrafts("Product deleted!");
    renderProductsManager();
  }
});

document.getElementById("adminProductSearch").addEventListener("input", renderProductsManager);
document.getElementById("adminProductCategoryFilter").addEventListener("change", renderProductsManager);

function syncConsoleTypeVisibility() {
  const cat = document.getElementById("pfCategory").value;
  document.getElementById("pfConsoleTypeWrap").style.display = cat === "consoles" ? "block" : "none";
}

function updateProductPreview() {
  const val = document.getElementById("pfImage").value.trim();
  document.getElementById("pfImagePreview").src = val || FALLBACK_PRODUCT;
}

document.getElementById("pfCategory").addEventListener("change", () => {
  syncConsoleTypeVisibility();
  // When creating a new PS4 drive, default Game Picker toggle ON
  if (editingProductIndex < 0) {
    document.getElementById("pfRequiresGames").checked =
      document.getElementById("pfCategory").value === "ps4-drives";
  }
});

document.getElementById("pfImage").addEventListener("input", updateProductPreview);
document.getElementById("pfImagePreview").addEventListener("error", (e) => {
  e.target.src = FALLBACK_PRODUCT;
});

/* Variant Row Builder inside Product Modal */
function addVariantRow(variant = { label: "", price: "", capacityGB: 0, inStock: true }) {
  const container = document.getElementById("pfVariantsContainer");
  const row = document.createElement("div");
  row.className = "variant-edit-row";
  row.innerHTML = `
    <input type="text" class="input v-label" placeholder="Option (e.g. 500GB)" required>
    <input type="number" class="input v-price" min="0" step="1" placeholder="Price ₱" required>
    <input type="number" class="input v-cap" min="0" step="1" placeholder="GB (drives)">
    <label class="check-label" style="white-space:nowrap;">
      <input type="checkbox" class="v-stock"> Stock
    </label>
    <button type="button" class="btn btn-outline btn-sm v-remove" style="border-color:var(--red); color:var(--red);" title="Remove option">
      <i class="fa-solid fa-trash"></i>
    </button>
  `;

  row.querySelector(".v-label").value = variant.label || "";
  row.querySelector(".v-price").value = variant.price ?? "";
  row.querySelector(".v-cap").value = variant.capacityGB ?? "";
  row.querySelector(".v-stock").checked = variant.inStock !== false;

  container.appendChild(row);
}

document.getElementById("addVariantRowBtn").addEventListener("click", () => addVariantRow());
document.getElementById("pfVariantsContainer").addEventListener("click", (e) => {
  const btn = e.target.closest(".v-remove");
  if (!btn) return;
  const rows = document.querySelectorAll("#pfVariantsContainer .variant-edit-row");
  if (rows.length <= 1) {
    adminToast("A product needs at least 1 size / price option.");
    return;
  }
  btn.closest(".variant-edit-row").remove();
});

function openProductEditor(idx = -1) {
  editingProductIndex = idx;
  const p = idx >= 0 ? adminProductsData.products[idx] : {
    name: "",
    category: "ps4-drives",
    consoleType: "PS4",
    condition: "",
    image: "images/products/",
    description: "",
    inStock: true,
    featured: false,
    requiresGameSelection: true,
    variants: [{ label: "500GB", price: 1400, capacityGB: 500, inStock: true }]
  };

  document.getElementById("productFormTitle").textContent = idx >= 0 ? "Edit Product" : "Add New Product";
  document.getElementById("pfName").value = p.name || "";
  document.getElementById("pfCategory").value = p.category || "ps4-drives";
  document.getElementById("pfConsoleType").value = p.consoleType || "PS4";
  document.getElementById("pfCondition").value = p.condition || "";
  document.getElementById("pfImage").value = p.image || "";
  document.getElementById("pfDesc").value = p.description || "";
  document.getElementById("pfInStock").checked = p.inStock !== false;
  document.getElementById("pfFeatured").checked = Boolean(p.featured);
  document.getElementById("pfRequiresGames").checked = Boolean(p.requiresGameSelection);

  const vBox = document.getElementById("pfVariantsContainer");
  vBox.innerHTML = "";
  const list = Array.isArray(p.variants) && p.variants.length
    ? p.variants
    : [{ label: "Standard", price: 0, capacityGB: 0, inStock: true }];
  list.forEach(v => addVariantRow(v));

  syncConsoleTypeVisibility();
  updateProductPreview();
  document.getElementById("adminProductModal").classList.add("open");
}

function closeProductModal() {
  document.getElementById("adminProductModal").classList.remove("open");
}

document.getElementById("addNewProductBtn").addEventListener("click", () => openProductEditor(-1));
document.getElementById("closeAdminProductModal").addEventListener("click", closeProductModal);
document.getElementById("cancelAdminProductBtn").addEventListener("click", closeProductModal);
document.getElementById("adminProductModal").addEventListener("click", (e) => {
  if (e.target.id === "adminProductModal") closeProductModal();
});

document.getElementById("adminProductForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("pfName").value.trim();
  const category = document.getElementById("pfCategory").value;
  const variantRows = [...document.querySelectorAll("#pfVariantsContainer .variant-edit-row")];

  const variants = variantRows.map(row => {
    const label = row.querySelector(".v-label").value.trim();
    const price = Number(row.querySelector(".v-price").value);
    const capVal = Number(row.querySelector(".v-cap").value);
    const inStock = row.querySelector(".v-stock").checked;
    const item = { label, price: Number.isNaN(price) ? 0 : price, inStock };
    if (capVal > 0) item.capacityGB = capVal;
    return item;
  }).filter(v => v.label);

  if (!name || !variants.length) {
    adminToast("Enter a Product Name and at least 1 valid option.");
    return;
  }

  const productObj = {
    id: editingProductIndex >= 0 ? adminProductsData.products[editingProductIndex].id : makeId("p", name),
    name,
    category,
    featured: document.getElementById("pfFeatured").checked,
    requiresGameSelection: document.getElementById("pfRequiresGames").checked,
    inStock: document.getElementById("pfInStock").checked,
    condition: document.getElementById("pfCondition").value.trim(),
    image: document.getElementById("pfImage").value.trim(),
    description: document.getElementById("pfDesc").value.trim(),
    variants
  };

  if (category === "consoles") {
    productObj.consoleType = document.getElementById("pfConsoleType").value;
  }

  if (editingProductIndex >= 0) {
    adminProductsData.products[editingProductIndex] = productObj;
    saveDrafts(`Updated "${name}"!`);
  } else {
    adminProductsData.products.unshift(productObj);
    saveDrafts(`Added "${name}"!`);
  }

  renderProductsManager();
  closeProductModal();
});

/* ==========================================================================
   3. DRIVE RULES (Edit, Add, Delete Max Games per Drive Size)
   ========================================================================== */
function renderRulesManager() {
  const container = document.getElementById("adminRulesContainer");
  const rules = adminProductsData.driveRules || {};
  const keys = Object.keys(rules);

  if (!keys.length) {
    container.innerHTML = `<div class="card" style="color:var(--text-muted);">No drive rules yet. Add one below.</div>`;
    return;
  }

  container.innerHTML = keys.map(size => `
    <div class="card rule-card" data-rule-size="${escapeHtml(size)}">
      <strong>${escapeHtml(size)} Drive</strong>
      <div class="rule-fields">
        <label>Capacity (GB):
          <input class="input rule-cap" type="number" min="1" style="width:105px;" value="${Number(rules[size].capacityGB || 0)}">
        </label>
        <label>Max Games:
          <input class="input rule-max" type="number" min="1" style="width:90px;" value="${Number(rules[size].maxGames || 0)}">
        </label>
        <button type="button" class="btn btn-outline btn-sm rule-delete" style="border-color:var(--red); color:var(--red);" title="Delete rule">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
    </div>
  `).join("");
}

document.getElementById("adminRulesContainer").addEventListener("change", (e) => {
  const card = e.target.closest(".rule-card");
  if (!card) return;
  const size = card.dataset.ruleSize;
  if (e.target.classList.contains("rule-cap")) {
    adminProductsData.driveRules[size].capacityGB = Number(e.target.value);
    saveDrafts(`${size} capacity updated!`);
  } else if (e.target.classList.contains("rule-max")) {
    adminProductsData.driveRules[size].maxGames = Number(e.target.value);
    saveDrafts(`${size} max games updated!`);
  }
});

document.getElementById("adminRulesContainer").addEventListener("click", (e) => {
  const btn = e.target.closest(".rule-delete");
  if (!btn) return;
  const size = btn.closest(".rule-card").dataset.ruleSize;
  if (!confirm(`Delete drive rule for "${size}"?`)) return;
  delete adminProductsData.driveRules[size];
  saveDrafts(`Deleted rule for ${size}`);
  renderRulesManager();
});

document.getElementById("addRuleBtn").addEventListener("click", () => {
  const label = document.getElementById("newRuleSize").value.trim();
  const cap = Number(document.getElementById("newRuleCap").value);
  const max = Number(document.getElementById("newRuleMax").value);
  if (!label || cap <= 0 || max <= 0) {
    adminToast("Enter a Size Label, Capacity (GB), and Max Games.");
    return;
  }
  adminProductsData.driveRules[label] = { capacityGB: cap, maxGames: max };
  document.getElementById("newRuleSize").value = "";
  document.getElementById("newRuleCap").value = "";
  document.getElementById("newRuleMax").value = "";
  saveDrafts(`Added rule for ${label}!`);
  renderRulesManager();
});

/* ==========================================================================
   4. BULK CSV IMPORT (Handles quoted commas and empty cells safely)
   Expected headers: title,genre,sizeGB,cover,description,trailer,available,isNew,isPopular
   ========================================================================== */
function parseCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

document.getElementById("importCsvBtn").addEventListener("click", () => {
  const fileInput = document.getElementById("csvFileInput");
  if (!fileInput.files.length) return adminToast("Please choose a .csv file first.");

  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = String(e.target.result || "").split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return adminToast("CSV file looks empty.");

    let added = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (!cols[0]) continue;
      adminGames.unshift({
        id: makeId("g", cols[0]) + "-" + i,
        title: cols[0],
        genre: cols[1] || "Action",
        sizeGB: Number(cols[2]) || 40,
        cover: cols[3] || "https://placehold.co/400x530/12121f/00f3ff?text=" + encodeURIComponent(cols[0]),
        description: cols[4] || "Pre-loaded PS4 game.",
        screenshots: [],
        trailer: cols[5] || "",
        available: (cols[6] || "true").toLowerCase() !== "false",
        isNew: (cols[7] || "false").toLowerCase() === "true",
        isPopular: (cols[8] || "false").toLowerCase() === "true",
        addedDate: new Date().toISOString().slice(0, 10)
      });
      added++;
    }
    saveDrafts(`Imported ${added} game(s) from CSV!`);
    renderGamesTable();
    fileInput.value = "";
  };
  reader.readAsText(fileInput.files[0]);
});

/* ==========================================================================
   5. DOWNLOAD UPDATED JSON FILES & RESET DRAFTS
   ========================================================================== */
function downloadJSON(filename, dataObj) {
  const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Delay revoking so mobile browsers finish initiating the download
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  adminToast(`Downloaded ${filename}! Replace it inside data/.`);
}

document.getElementById("downloadGamesBtn").addEventListener("click", () => downloadJSON("games.json", adminGames));
document.getElementById("downloadProductsBtn").addEventListener("click", () => downloadJSON("products.json", adminProductsData));

document.getElementById("resetDraftsBtn").addEventListener("click", () => {
  if (!confirm("Discard local preview edits and reload original data/*.json files?")) return;
  localStorage.removeItem(GAMES_STORAGE_KEY);
  localStorage.removeItem(PRODUCTS_STORAGE_KEY);
  location.reload();
});