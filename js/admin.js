/* ==========================================================================
   JAY GAMING - ADMIN.JS
   Visual no-backend editor for games.json and products.json.
   Saves drafts to localStorage for live preview, and exports updated JSON files.
   ========================================================================== */

// Basic client-side password (deterrent only - static sites cannot truly hide passwords)
const ADMIN_PASS = "jaygaming2026";

let adminGames = [];
let adminProductsData = { driveRules: {}, products: [] };
let editingGameIndex = -1;

/* ---------- Toast Helper ---------- */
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
  const localGames = localStorage.getItem("jay_admin_games");
  const localProds = localStorage.getItem("jay_admin_products");

  adminGames = localGames ? JSON.parse(localGames) : await (await fetch("data/games.json")).json();
  adminProductsData = localProds ? JSON.parse(localProds) : await (await fetch("data/products.json")).json();

  renderGamesTable();
  renderProductsManager();
  renderRulesManager();
}

function saveDrafts(msg = "Saved to live preview!") {
  localStorage.setItem("jay_admin_games", JSON.stringify(adminGames));
  localStorage.setItem("jay_admin_products", JSON.stringify(adminProductsData));
  adminToast(msg);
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
   1. GAMES MANAGER
   ========================================================================== */
function renderGamesTable() {
  const tbody = document.getElementById("adminGamesTbody");
  const q = (document.getElementById("adminGameSearch").value || "").toLowerCase();

  const filtered = adminGames
    .map((g, idx) => ({ ...g, _idx: idx }))
    .filter(g => g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q));

  tbody.innerHTML = filtered.map(g => `
    <tr>
      <td><input type="checkbox" class="bulk-game-cb" data-idx="${g._idx}"></td>
      <td><img src="${g.cover}" class="thumb-sm" alt=""></td>
      <td>
        <strong>${g.title}</strong><br>
        <small style="color:var(--text-muted)">
          ${g.isNew ? '🟢 New ' : ''}${g.isPopular ? '🔥 Popular' : ''}
        </small>
      </td>
      <td>${g.genre}</td>
      <td>${g.sizeGB} GB</td>
      <td>
        <button class="btn btn-sm ${g.available ? 'btn-primary' : 'btn-outline'}" onclick="toggleGameAvailable(${g._idx})">
          ${g.available ? 'Visible' : 'Hidden'}
        </button>
      </td>
      <td style="white-space:nowrap;">
        <button class="btn btn-outline btn-sm" onclick="openGameEditor(${g._idx})">Edit</button>
        <button class="btn btn-outline btn-sm" style="border-color:var(--red); color:var(--red);" onclick="deleteGame(${g._idx})">Delete</button>
      </td>
    </tr>
  `).join("");
}

window.toggleGameAvailable = (idx) => {
  adminGames[idx].available = !adminGames[idx].available;
  saveDrafts("Game visibility updated!");
  renderGamesTable();
};

window.deleteGame = (idx) => {
  if (!confirm(`Delete "${adminGames[idx].title}"?`)) return;
  adminGames.splice(idx, 1);
  saveDrafts("Game deleted!");
  renderGamesTable();
};

window.openGameEditor = (idx = -1) => {
  editingGameIndex = idx;
  const g = idx >= 0 ? adminGames[idx] : {
    id: "g-" + Date.now(),
    title: "",
    cover: "images/covers/default.jpg",
    description: "",
    screenshots: [],
    trailer: "",
    genre: "Action-Adventure",
    sizeGB: 50,
    available: true,
    isNew: true,
    isPopular: false,
    addedDate: new Date().toISOString().slice(0, 10)
  };

  document.getElementById("gameFormTitle").textContent = idx >= 0 ? "Edit Game" : "Add New Game";
  document.getElementById("gfTitle").value = g.title;
  document.getElementById("gfGenre").value = g.genre;
  document.getElementById("gfSize").value = g.sizeGB;
  document.getElementById("gfCover").value = g.cover;
  document.getElementById("gfTrailer").value = g.trailer || "";
  document.getElementById("gfScreenshots").value = (g.screenshots || []).join(", ");
  document.getElementById("gfDesc").value = g.description || "";
  document.getElementById("gfAvailable").checked = !!g.available;
  document.getElementById("gfNew").checked = !!g.isNew;
  document.getElementById("gfPopular").checked = !!g.isPopular;

  document.getElementById("adminGameModal").classList.add("open");
};

document.getElementById("addNewGameBtn").addEventListener("click", () => openGameEditor(-1));
document.getElementById("closeAdminGameModal").addEventListener("click", () => {
  document.getElementById("adminGameModal").classList.remove("open");
});

document.getElementById("adminGameForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const obj = {
    id: editingGameIndex >= 0 ? adminGames[editingGameIndex].id : "g-" + Date.now(),
    title: document.getElementById("gfTitle").value.trim(),
    genre: document.getElementById("gfGenre").value.trim(),
    sizeGB: Number(document.getElementById("gfSize").value),
    cover: document.getElementById("gfCover").value.trim(),
    trailer: document.getElementById("gfTrailer").value.trim(),
    screenshots: document.getElementById("gfScreenshots").value.split(",").map(s => s.trim()).filter(Boolean),
    description: document.getElementById("gfDesc").value.trim(),
    available: document.getElementById("gfAvailable").checked,
    isNew: document.getElementById("gfNew").checked,
    isPopular: document.getElementById("gfPopular").checked,
    addedDate: editingGameIndex >= 0 ? (adminGames[editingGameIndex].addedDate || new Date().toISOString().slice(0, 10)) : new Date().toISOString().slice(0, 10)
  };

  if (editingGameIndex >= 0) adminGames[editingGameIndex] = obj;
  else adminGames.unshift(obj);

  saveDrafts("Game saved!");
  renderGamesTable();
  document.getElementById("adminGameModal").classList.remove("open");
});

document.getElementById("adminGameSearch").addEventListener("input", renderGamesTable);

// Bulk Enable / Disable
document.getElementById("bulkEnableBtn").addEventListener("click", () => bulkSetAvailable(true));
document.getElementById("bulkDisableBtn").addEventListener("click", () => bulkSetAvailable(false));

function bulkSetAvailable(val) {
  const checked = [...document.querySelectorAll(".bulk-game-cb:checked")];
  if (!checked.length) return adminToast("Select at least 1 game checkbox first.");
  checked.forEach(cb => { adminGames[Number(cb.dataset.idx)].available = val; });
  saveDrafts(`Updated ${checked.length} games!`);
  renderGamesTable();
}

/* ==========================================================================
   2. PRODUCTS MANAGER (Prices, Sizes, Stock, Descriptions)
   ========================================================================== */
function renderProductsManager() {
  const container = document.getElementById("adminProductsContainer");
  container.innerHTML = adminProductsData.products.map((p, pIdx) => `
    <div class="product-edit-card">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.8rem;">
        <h3>${p.name} <small style="color:var(--cyan)">(${p.category})</small></h3>
        <label style="cursor:pointer;">
          <input type="checkbox" ${p.inStock ? 'checked' : ''} onchange="updateProductField(${pIdx}, 'inStock', this.checked)"> In Stock
        </label>
      </div>
      <div class="grid-2" style="margin-bottom:0.8rem;">
        <div class="form-group">
          <label>Product Name</label>
          <input class="input" value="${p.name}" onchange="updateProductField(${pIdx}, 'name', this.value)">
        </div>
        <div class="form-group">
          <label>Condition / Subtitle</label>
          <input class="input" value="${p.condition || ''}" onchange="updateProductField(${pIdx}, 'condition', this.value)">
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea class="textarea" rows="2" onchange="updateProductField(${pIdx}, 'description', this.value)">${p.description}</textarea>
      </div>
      <h4 style="font-family:var(--font-sub); margin-bottom:0.5rem; color:var(--cyan);">Sizes / Variants & Prices (₱)</h4>
      ${p.variants.map((v, vIdx) => `
        <div class="variant-row">
          <input class="input" value="${v.label}" placeholder="Label (e.g. 500GB)" onchange="updateVariant(${pIdx}, ${vIdx}, 'label', this.value)">
          <input class="input" type="number" value="${v.price}" placeholder="Price ₱" onchange="updateVariant(${pIdx}, ${vIdx}, 'price', Number(this.value))">
          <input class="input" type="number" value="${v.capacityGB || 0}" placeholder="GB (drives only)" onchange="updateVariant(${pIdx}, ${vIdx}, 'capacityGB', Number(this.value))">
          <label style="white-space:nowrap;">
            <input type="checkbox" ${v.inStock ? 'checked' : ''} onchange="updateVariant(${pIdx}, ${vIdx}, 'inStock', this.checked)"> Stock
          </label>
        </div>
      `).join("")}
    </div>
  `).join("");
}

window.updateProductField = (pIdx, field, value) => {
  adminProductsData.products[pIdx][field] = value;
  saveDrafts("Product updated!");
};

window.updateVariant = (pIdx, vIdx, field, value) => {
  adminProductsData.products[pIdx].variants[vIdx][field] = value;
  saveDrafts("Price/Variant saved!");
};

/* ==========================================================================
   3. DRIVE RULES (Max Games per Drive Size)
   ========================================================================== */
function renderRulesManager() {
  const container = document.getElementById("adminRulesContainer");
  const rules = adminProductsData.driveRules || {};
  container.innerHTML = Object.keys(rules).map(size => `
    <div class="card" style="display:flex; align-items:center; justify-content:space-between; gap:1rem; margin-bottom:0.75rem;">
      <strong>${size} Drive</strong>
      <div style="display:flex; gap:0.75rem; align-items:center;">
        <label>Capacity (GB):
          <input class="input" type="number" style="width:100px;" value="${rules[size].capacityGB}"
            onchange="updateRule('${size}', 'capacityGB', Number(this.value))">
        </label>
        <label>Max Games:
          <input class="input" type="number" style="width:90px;" value="${rules[size].maxGames}"
            onchange="updateRule('${size}', 'maxGames', Number(this.value))">
        </label>
      </div>
    </div>
  `).join("");
}

window.updateRule = (size, field, value) => {
  adminProductsData.driveRules[size][field] = value;
  saveDrafts("Drive rule saved!");
};

/* ==========================================================================
   4. BULK CSV IMPORT (Works with Excel -> Save as CSV)
   Expected headers: title,genre,sizeGB,cover,description,trailer,available,isNew,isPopular
   ========================================================================== */
document.getElementById("importCsvBtn").addEventListener("click", () => {
  const fileInput = document.getElementById("csvFileInput");
  if (!fileInput.files.length) return adminToast("Please choose a .csv file first.");

  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = e.target.result.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return adminToast("CSV file looks empty.");

    let added = 0;
    for (let i = 1; i < lines.length; i++) {
      // Split CSV safely respecting quoted commas
      const cols = lines[i].match(/(".*?"|[^",]+)(?=\s*,|\s*$)/g)?.map(c => c.replace(/^"|"$/g, "").trim()) || [];
      if (!cols[0]) continue;
      adminGames.unshift({
        id: "g-csv-" + Date.now() + "-" + i,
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
    saveDrafts(`Imported ${added} games from CSV!`);
    renderGamesTable();
  };
  reader.readAsText(fileInput.files[0]);
});

/* ==========================================================================
   5. DOWNLOAD UPDATED JSON FILES & RESET
   ========================================================================== */
function downloadJSON(filename, dataObj) {
  const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  adminToast(`Downloaded ${filename}! Replace it in /data/ folder.`);
}

document.getElementById("downloadGamesBtn").addEventListener("click", () => downloadJSON("games.json", adminGames));
document.getElementById("downloadProductsBtn").addEventListener("click", () => downloadJSON("products.json", adminProductsData));

document.getElementById("resetDraftsBtn").addEventListener("click", () => {
  if (!confirm("Discard local edits and reload original /data/ files?")) return;
  localStorage.removeItem("jay_admin_games");
  localStorage.removeItem("jay_admin_products");
  location.reload();
});