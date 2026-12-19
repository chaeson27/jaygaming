/* ==========================================================================
   JAY GAMING - ADMIN.JS
   Full visual editor for products.json and games.json with separate PS4/PC
   game availability, safe event binding, and JSON export.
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
function on(id, event, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(event, handler);
}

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

function getAdminGameAvail(game) {
  const hasPS4 = typeof game.availablePS4 === "boolean";
  const hasPC = typeof game.availablePC === "boolean";
  if (hasPS4 || hasPC) {
    return { ps4: Boolean(game.availablePS4), pc: Boolean(game.availablePC) };
  }
  const legacy = game.available !== false;
  return { ps4: legacy, pc: legacy };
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
on("adminLoginForm", "submit", async (e) => {
  e.preventDefault();
  const pass = document.getElementById("adminPasswordInput")?.value || "";
  if (pass === ADMIN_PASS) {
    document.getElementById("adminLoginScreen").style.display = "none";
    document.getElementById("adminDashboard").style.display = "block";
    await loadAdminData();
  } else {
    adminToast("Incorrect password. Default is: jaygaming2026");
  }
});

/* ---------- Load Data (safe localStorage fallback -> /data/*.json) ---------- */
async function loadJsonWithDraft(storageKey, url, fallbackValue) {
  const raw = localStorage.getItem(storageKey);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      console.warn(`Corrupted local draft in ${storageKey}, falling back to ${url}`);
      localStorage.removeItem(storageKey);
    }
  }
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return (await res.json()) ?? fallbackValue;
}

async function loadAdminData() {
  try {
    adminGames = await loadJsonWithDraft(GAMES_STORAGE_KEY, "data/games.json", []);
    adminProductsData = await loadJsonWithDraft(PRODUCTS_STORAGE_KEY, "data/products.json", {
      driveRules: {},
      products: []
    });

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
    console.error("Admin load error:", err);
    adminToast("Failed to load data JSON files. Check F12 Console for details.");
  }
}

/* ---------- Tabs ---------- */
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    const target = document.getElementById(btn.dataset.tab);
    if (target) target.classList.add("active");
  });
});

/* ---------- Close Modals with Escape Key ---------- */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeGameModal();
    closeProductModal();
  }
});

/* ==========================================================================
   1. GAMES MANAGER (Add, Edit, Delete, PS4/PC Toggles, Bulk Actions)
   ========================================================================== */
function renderGamesTable() {
  const tbody = document.getElementById("adminGamesTbody");
  if (!tbody) return;
  const q = (document.getElementById("adminGameSearch")?.value || "").toLowerCase();
  const status = document.getElementById("adminGameStatusFilter")?.value || "all";

  const filtered = adminGames
    .map((g, idx) => ({ game: g, idx, avail: getAdminGameAvail(g) }))
    .filter(({ game, avail }) => {
      const matchText =
        String(game.title || "").toLowerCase().includes(q) ||
        String(game.genre || "").toLowerCase().includes(q);
      const matchStatus =
        status === "all" ||
        (status === "ps4" && avail.ps4) ||
        (status === "pc" && avail.pc) ||
        (status === "both" && avail.ps4 && avail.pc) ||
        (status === "hidden" && !avail.ps4 && !avail.pc);
      return matchText && matchStatus;
    });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:2rem;">No matching games found. Click <strong>Add Game</strong> to create one.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(({ game: g, idx, avail }) => `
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
      <td style="white-space:nowrap;">
        <button type="button" class="btn btn-sm ${avail.ps4 ? "btn-primary" : "btn-outline"}" data-action="toggle-ps4" data-idx="${idx}" title="Toggle PS4 availability">
          PS4 ${avail.ps4 ? "ON" : "OFF"}
        </button>
        <button type="button" class="btn btn-sm ${avail.pc ? "btn-magenta" : "btn-outline"}" data-action="toggle-pc" data-idx="${idx}" title="Toggle PC availability">
          PC ${avail.pc ? "ON" : "OFF"}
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

on("adminGamesTbody", "click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const action = btn.dataset.action;

  if (action === "toggle-ps4" || action === "toggle-pc") {
    const g = adminGames[idx];
    const avail = getAdminGameAvail(g);
    g.availablePS4 = action === "toggle-ps4" ? !avail.ps4 : avail.ps4;
    g.availablePC = action === "toggle-pc" ? !avail.pc : avail.pc;
    g.available = g.availablePS4 || g.availablePC;
    saveDrafts(`${g.title}: PS4 ${g.availablePS4 ? "ON" : "OFF"} / PC ${g.availablePC ? "ON" : "OFF"}`);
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

on("selectAllGamesCb", "change", (e) => {
  document.querySelectorAll(".bulk-game-cb").forEach(cb => { cb.checked = e.target.checked; });
});

function updateGamePreview() {
  const img = document.getElementById("gfCoverPreview");
  const val = document.getElementById("gfCover")?.value.trim() || "";
  if (img) img.src = val || FALLBACK_COVER;
}

on("gfCover", "input", updateGamePreview);
on("gfCoverPreview", "error", (e) => { e.target.src = FALLBACK_COVER; });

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
    availablePS4: true,
    availablePC: true,
    isNew: true,
    isPopular: false
  };
  const avail = getAdminGameAvail(g);

  document.getElementById("gameFormTitle").textContent = idx >= 0 ? "Edit Game" : "Add New Game";
  document.getElementById("gfTitle").value = g.title || "";
  document.getElementById("gfGenre").value = g.genre || "";
  document.getElementById("gfSize").value = g.sizeGB ?? 50;
  document.getElementById("gfCover").value = g.cover || "";
  document.getElementById("gfTrailer").value = g.trailer || "";
  document.getElementById("gfScreenshots").value = (g.screenshots || []).join(", ");
  document.getElementById("gfDesc").value = g.description || "";
  document.getElementById("gfAvailPS4").checked = avail.ps4;
  document.getElementById("gfAvailPC").checked = avail.pc;
  document.getElementById("gfNew").checked = Boolean(g.isNew);
  document.getElementById("gfPopular").checked = Boolean(g.isPopular);

  updateGamePreview();
  document.getElementById("adminGameModal")?.classList.add("open");
}

function closeGameModal() {
  document.getElementById("adminGameModal")?.classList.remove("open");
}

on("addNewGameBtn", "click", () => openGameEditor(-1));
on("closeAdminGameModal", "click", closeGameModal);
on("cancelAdminGameBtn", "click", closeGameModal);
on("adminGameModal", "click", (e) => {
  if (e.target.id === "adminGameModal") closeGameModal();
});

on("adminGameForm", "submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("gfTitle").value.trim();
  const sizeGB = Number(document.getElementById("gfSize").value);
  if (!title || sizeGB <= 0) {
    adminToast("Enter a valid Game Title and File Size (GB).");
    return;
  }

  const availPS4 = document.getElementById("gfAvailPS4").checked;
  const availPC = document.getElementById("gfAvailPC").checked;

  const obj = {
    id: editingGameIndex >= 0 ? adminGames[editingGameIndex].id : makeId("g", title),
    title,
    cover: document.getElementById("gfCover").value.trim(),
    description: document.getElementById("gfDesc").value.trim(),
    screenshots: document.getElementById("gfScreenshots").value.split(",").map(s => s.trim()).filter(Boolean),
    trailer: document.getElementById("gfTrailer").value.trim(),
    genre: document.getElementById("gfGenre").value.trim(),
    sizeGB,
    availablePS4: availPS4,
    availablePC: availPC,
    available: availPS4 || availPC,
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

on("adminGameSearch", "input", renderGamesTable);
on("adminGameStatusFilter", "change", renderGamesTable);

function bulkSetPlatform(platform, val) {
  const checked = [...document.querySelectorAll(".bulk-game-cb:checked")];
  if (!checked.length) return adminToast("Select at least 1 game checkbox first.");
  checked.forEach(cb => {
    const g = adminGames[Number(cb.dataset.idx)];
    if (!g) return;
    const avail = getAdminGameAvail(g);
    g.availablePS4 = platform === "ps4" ? val : avail.ps4;
    g.availablePC = platform === "pc" ? val : avail.pc;
    g.available = g.availablePS4 || g.availablePC;
  });
  saveDrafts(`Updated ${platform.toUpperCase()} status on ${checked.length} game(s)!`);
  renderGamesTable();
}

on("bulkPs4OnBtn", "click", () => bulkSetPlatform("ps4", true));
on("bulkPs4OffBtn", "click", () => bulkSetPlatform("ps4", false));
on("bulkPcOnBtn", "click", () => bulkSetPlatform("pc", true));
on("bulkPcOffBtn", "click", () => bulkSetPlatform("pc", false));

/* ==========================================================================
   2. PRODUCTS MANAGER (Add, Edit, Delete Products & Variants)
   ========================================================================== */
function renderProductsManager() {
  const container = document.getElementById("adminProductsContainer");
  if (!container) return;
  const q = (document.getElementById("adminProductSearch")?.value || "").toLowerCase();
  const cat = document.getElementById("adminProductCategoryFilter")?.value || "all";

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

on("adminProductsContainer", "click", (e) => {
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

on("adminProductSearch", "input", renderProductsManager);
on("adminProductCategoryFilter", "change", renderProductsManager);

function syncConsoleTypeVisibility() {
  const cat = document.getElementById("pfCategory")?.value;
  const wrap = document.getElementById("pfConsoleTypeWrap");
  if (wrap) wrap.style.display = cat === "consoles" ? "block" : "none";
}

function updateProductPreview() {
  const img = document.getElementById("pfImagePreview");
  const val = document.getElementById("pfImage")?.value.trim() || "";
  if (img) img.src = val || FALLBACK_PRODUCT;
}

on("pfCategory", "change", () => {
  syncConsoleTypeVisibility();
  if (editingProductIndex < 0) {
    const cat = document.getElementById("pfCategory").value;
    document.getElementById("pfRequiresGames").checked =
      cat === "ps4-drives" || cat === "pc-drives";
  }
});

on("pfImage", "input", updateProductPreview);
on("pfImagePreview", "error", (e) => { e.target.src = FALLBACK_PRODUCT; });

function addVariantRow(variant = { label: "", price: "", capacityGB: 0, inStock: true }) {
  const container = document.getElementById("pfVariantsContainer");
  if (!container) return;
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

on("addVariantRowBtn", "click", () => addVariantRow());
on("pfVariantsContainer", "click", (e) => {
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
    variants: [{ label: "500GB", price: 1400, capacityGB: 455, inStock: true }]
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
  document.getElementById("adminProductModal")?.classList.add("open");
}

function closeProductModal() {
  document.getElementById("adminProductModal")?.classList.remove("open");
}

on("addNewProductBtn", "click", () => openProductEditor(-1));
on("closeAdminProductModal", "click", closeProductModal);
on("cancelAdminProductBtn", "click", closeProductModal);
on("adminProductModal", "click", (e) => {
  if (e.target.id === "adminProductModal") closeProductModal();
});

on("adminProductForm", "submit", (e) => {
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
  if (!container) return;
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

on("adminRulesContainer", "change", (e) => {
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

on("adminRulesContainer", "click", (e) => {
  const btn = e.target.closest(".rule-delete");
  if (!btn) return;
  const size = btn.closest(".rule-card").dataset.ruleSize;
  if (!confirm(`Delete drive rule for "${size}"?`)) return;
  delete adminProductsData.driveRules[size];
  saveDrafts(`Deleted rule for ${size}`);
  renderRulesManager();
});

on("addRuleBtn", "click", () => {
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
   4. BULK CSV IMPORT
   Expected headers: title,genre,sizeGB,cover,description,trailer,availablePS4,availablePC,isNew,isPopular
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

on("importCsvBtn", "click", () => {
  const fileInput = document.getElementById("csvFileInput");
  if (!fileInput || !fileInput.files.length) return adminToast("Please choose a .csv file first.");

  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = String(e.target.result || "").split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return adminToast("CSV file looks empty.");

    let added = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (!cols[0]) continue;
      const availPS4 = (cols[6] || "true").toLowerCase() !== "false";
      const availPC = (cols[7] || "true").toLowerCase() !== "false";
      adminGames.unshift({
        id: makeId("g", cols[0]) + "-" + i,
        title: cols[0],
        genre: cols[1] || "Action",
        sizeGB: Number(cols[2]) || 40,
        cover: cols[3] || "https://placehold.co/400x530/12121f/00f3ff?text=" + encodeURIComponent(cols[0]),
        description: cols[4] || "Pre-loaded game.",
        screenshots: [],
        trailer: cols[5] || "",
        availablePS4: availPS4,
        availablePC: availPC,
        available: availPS4 || availPC,
        isNew: (cols[8] || "false").toLowerCase() === "true",
        isPopular: (cols[9] || "false").toLowerCase() === "true",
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  adminToast(`Downloaded ${filename}! Replace it inside data/.`);
}

on("downloadGamesBtn", "click", () => downloadJSON("games.json", adminGames));
on("downloadProductsBtn", "click", () => downloadJSON("products.json", adminProductsData));
async function copyJSON(label, dataObj) {
  const text = JSON.stringify(dataObj, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    adminToast(`Copied ${label}! Paste into data/${label} in VS Code.`);
  } catch {
    const w = window.open("", "_blank", "width=720,height=600");
    if (w) {
      w.document.title = label;
      const pre = w.document.createElement("pre");
      pre.style.cssText = "white-space:pre-wrap; padding:16px; background:#0d0d18; color:#e6ecff; font-family:monospace;";
      pre.textContent = text;
      w.document.body.style.margin = "0";
      w.document.body.appendChild(pre);
      adminToast(`Opened ${label} — press Ctrl+A then Ctrl+C.`);
    } else {
      adminToast("Clipboard blocked. Allow pop-ups or use F12 Console copy.");
    }
  }
}

on("copyGamesBtn", "click", () => copyJSON("games.json", adminGames));
on("copyProductsBtn", "click", () => copyJSON("products.json", adminProductsData));

on("resetDraftsBtn", "click", () => {
  if (!confirm("Discard local preview edits and reload original data/*.json files?")) return;
  localStorage.removeItem(GAMES_STORAGE_KEY);
  localStorage.removeItem(PRODUCTS_STORAGE_KEY);
  location.reload();
});