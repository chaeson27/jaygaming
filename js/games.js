/* ==========================================================================
   JAY GAMING - GAMES.JS
   1. "Choose Your Games" Modal (filters strictly by PS4 or PC availability)
   2. Games Library Page (Platform filter, PS4/PC badges, trailer modal)
   ========================================================================== */

function getGameAvailability(game) {
  const hasPS4 = typeof game.availablePS4 === "boolean";
  const hasPC = typeof game.availablePC === "boolean";
  if (hasPS4 || hasPC) {
    return {
      ps4: Boolean(game.availablePS4),
      pc: Boolean(game.availablePC)
    };
  }
  // Fallback for older games.json entries that only have "available"
  const legacy = game.available !== false;
  return { ps4: legacy, pc: legacy };
}

function getPlatformForProduct(product) {
  if (
    product?.platform === "pc" ||
    product?.category === "pc-drives" ||
    product?.id === "pc-hdd"
  ) {
    return "pc";
  }
  return "ps4";
}

function escapeGameHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function preselectKey(platform) {
  return platform === "pc" ? "jay_preselected_games_pc" : "jay_preselected_games_ps4";
}

function getPreselectedIds(platform) {
  try {
    return JSON.parse(localStorage.getItem(preselectKey(platform))) || [];
  } catch {
    return [];
  }
}

function savePreselectedIds(platform, ids) {
  localStorage.setItem(preselectKey(platform), JSON.stringify([...new Set(ids)]));
}

// Converts standard YouTube URLs into safe embed URLs
function toYouTubeEmbed(url) {
  if (!url) return "";
  if (url.includes("/embed/")) return url;
  const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : url;
}

/* ==========================================================================
   PART A: "CHOOSE YOUR GAMES" MODAL (PS4 & PC Hard Drives)
   ========================================================================== */
let pickerState = {
  product: null,
  variant: null,
  platform: "ps4",
  capacityGB: 290,
  maxGames: 99,
  allGames: [],
  selectedIds: new Set(),
  emptyDrive: false,
  editingCartItemId: null
};

function ensureGamePickerModalExists() {
  if (document.getElementById("gamePickerModal")) return;

  const modalHTML = `
    <div class="modal-backdrop" id="gamePickerModal">
      <div class="modal">
        <div class="modal-header">
          <div>
            <h3 id="pickerModalTitle">Choose Your Games</h3>
            <small id="pickerModalSub" style="color:var(--text-muted)"></small>
          </div>
          <button type="button" class="modal-close" id="closePickerBtn">&times;</button>
        </div>

        <div class="modal-body">
          <div class="storage-bar-wrap">
            <div class="storage-stats">
              <span id="storageUsedText">Used 0 GB of 290 GB</span>
              <span id="storageRemainText" style="color:var(--cyan)">290 GB remaining</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" id="storageProgressFill"></div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-top:0.65rem;">
              <small id="maxGamesHint" style="color:var(--text-muted)"></small>
              <label style="display:inline-flex; align-items:center; gap:0.45rem; cursor:pointer; font-size:0.88rem; color:var(--magenta);">
                <input type="checkbox" id="emptyDriveToggle"> No games, empty drive
              </label>
            </div>
          </div>

          <div class="controls-bar">
            <input type="text" class="input" id="pickerSearch" placeholder="Search games (e.g. GTA, Spider-Man)...">
            <select class="select" id="pickerGenre"><option value="all">All Genres</option></select>
            <select class="select" id="pickerSort">
              <option value="az">Sort: A–Z</option>
              <option value="size-asc">Size: Smallest First</option>
              <option value="size-desc">Size: Largest First</option>
              <option value="newest">Newest Added</option>
            </select>
          </div>

          <div class="games-grid" id="pickerGamesGrid"></div>
        </div>

        <div class="modal-footer">
          <div id="pickerSelectionCount" style="font-family:var(--font-sub); font-weight:700;">0 games selected</div>
          <div style="display:flex; gap:0.6rem;">
            <button type="button" class="btn btn-outline btn-sm" id="clearPickerBtn">Clear</button>
            <button type="button" class="btn btn-primary" id="confirmPickerBtn">
              <i class="fa-solid fa-cart-plus"></i> Confirm & Add to Cart
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML("beforeend", modalHTML);

  document.getElementById("closePickerBtn").addEventListener("click", closeGamePickerModal);
  document.getElementById("pickerSearch").addEventListener("input", renderPickerGrid);
  document.getElementById("pickerGenre").addEventListener("change", renderPickerGrid);
  document.getElementById("pickerSort").addEventListener("change", renderPickerGrid);
  document.getElementById("clearPickerBtn").addEventListener("click", () => {
    pickerState.selectedIds.clear();
    updatePickerUI();
  });

  document.getElementById("emptyDriveToggle").addEventListener("change", (e) => {
    pickerState.emptyDrive = e.target.checked;
    if (pickerState.emptyDrive) pickerState.selectedIds.clear();
    updatePickerUI();
  });

  document.getElementById("confirmPickerBtn").addEventListener("click", confirmGameSelection);
}

async function openGamePickerModal({ product, variant, editingCartItemId = null, existingGameIds = null, existingEmptyDrive = false }) {
  ensureGamePickerModalExists();

  const [productsData, games] = await Promise.all([loadProductsData(), loadGamesData()]);
  const rule = productsData.driveRules?.[variant.label] || {};
  const platform = getPlatformForProduct(product);
  const platformLabel = platform === "pc" ? "PC" : "PS4";

  // Show only games marked available for this specific drive platform
  const availableGames = games.filter(g => getGameAvailability(g)[platform] === true);

  pickerState.product = product;
  pickerState.variant = variant;
  pickerState.platform = platform;
  pickerState.capacityGB = rule.capacityGB || variant.capacityGB || 290;
  pickerState.maxGames = rule.maxGames || 99;
  pickerState.allGames = availableGames;
  pickerState.editingCartItemId = editingCartItemId;
  pickerState.emptyDrive = existingEmptyDrive;
  pickerState.selectedIds = new Set();

  // Seed existing cart games or platform-specific library pre-selections (if they fit)
  const seedIds = existingGameIds || getPreselectedIds(platform);
  let runningGB = 0;
  seedIds.forEach(id => {
    const g = availableGames.find(x => x.id === id);
    if (g && (runningGB + g.sizeGB <= pickerState.capacityGB) && pickerState.selectedIds.size < pickerState.maxGames) {
      pickerState.selectedIds.add(g.id);
      runningGB += g.sizeGB;
    }
  });

  // Populate genre dropdown
  const genres = [...new Set(availableGames.map(g => g.genre))].sort();
  document.getElementById("pickerGenre").innerHTML =
    `<option value="all">All Genres</option>` +
    genres.map(g => `<option value="${escapeGameHtml(g)}">${escapeGameHtml(g)}</option>`).join("");

  document.getElementById("pickerModalTitle").textContent =
    `Choose ${platformLabel} Games — ${variant.label} (${formatPeso(variant.price)})`;
  document.getElementById("pickerModalSub").textContent =
    `Showing games available for ${platformLabel} external drives.`;
  document.getElementById("pickerSearch").value = "";
  document.getElementById("emptyDriveToggle").checked = pickerState.emptyDrive;
  document.getElementById("confirmPickerBtn").innerHTML = editingCartItemId
    ? `<i class="fa-solid fa-check"></i> Save Changes`
    : `<i class="fa-solid fa-cart-plus"></i> Confirm & Add to Cart`;

  updatePickerUI();
  document.getElementById("gamePickerModal").classList.add("open");
}

function closeGamePickerModal() {
  document.getElementById("gamePickerModal")?.classList.remove("open");
}

function getUsedGB() {
  let total = 0;
  pickerState.selectedIds.forEach(id => {
    const g = pickerState.allGames.find(x => x.id === id);
    if (g) total += Number(g.sizeGB);
  });
  return total;
}

function updatePickerUI() {
  const used = getUsedGB();
  const cap = pickerState.capacityGB;
  const remain = Math.max(0, cap - used);
  const pct = Math.min(100, (used / cap) * 100);
  const platformLabel = pickerState.platform === "pc" ? "PC" : "PS4";

  document.getElementById("storageUsedText").textContent = `Used ${used} GB of ${cap} GB`;
  document.getElementById("storageRemainText").textContent = `${remain} GB remaining`;
  document.getElementById("storageProgressFill").style.width = `${pct}%`;
  document.getElementById("maxGamesHint").textContent =
    `${platformLabel} Selection: ${pickerState.selectedIds.size} / Max ${pickerState.maxGames} games for ${pickerState.variant.label}`;
  document.getElementById("pickerSelectionCount").textContent = pickerState.emptyDrive
    ? "Empty drive selected (0 games)"
    : `${pickerState.selectedIds.size} game(s) • ${used} GB used`;

  renderPickerGrid();
}

function renderPickerGrid() {
  const grid = document.getElementById("pickerGamesGrid");
  const q = document.getElementById("pickerSearch").value.toLowerCase();
  const genre = document.getElementById("pickerGenre").value;
  const sort = document.getElementById("pickerSort").value;

  let list = pickerState.allGames.filter(g => {
    const matchText = g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
    const matchGenre = genre === "all" || g.genre === genre;
    return matchText && matchGenre;
  });

  if (sort === "az") list.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "size-asc") list.sort((a, b) => a.sizeGB - b.sizeGB);
  if (sort === "size-desc") list.sort((a, b) => b.sizeGB - a.sizeGB);
  if (sort === "newest") list.sort((a, b) => (b.addedDate || "").localeCompare(a.addedDate || ""));

  if (!list.length) {
    grid.innerHTML = `<p style="color:var(--text-muted); grid-column:1 / -1; text-align:center; padding:1.5rem 0;">No games match your filter for this platform.</p>`;
    return;
  }

  const used = getUsedGB();

  grid.innerHTML = list.map(g => {
    const isSelected = pickerState.selectedIds.has(g.id);
    const exceedsSpace = !isSelected && (used + g.sizeGB > pickerState.capacityGB);
    const exceedsMax = !isSelected && (pickerState.selectedIds.size >= pickerState.maxGames);
    const disabled = pickerState.emptyDrive || exceedsSpace || exceedsMax;

    return `
      <div class="game-card ${isSelected ? "selected" : ""} ${disabled ? "unavailable" : ""}" data-game-id="${escapeGameHtml(g.id)}">
        <div class="game-cover-wrap">
          <img src="${escapeGameHtml(g.cover)}" alt="${escapeGameHtml(g.title)}" loading="lazy">
          <div class="game-badges">
            ${g.isNew ? '<span class="tag tag-new">New</span>' : ""}
            ${g.isPopular ? '<span class="tag tag-popular">Popular</span>' : ""}
          </div>
          <input type="checkbox" ${isSelected ? "checked" : ""} ${disabled ? "disabled" : ""}
            style="position:absolute; top:8px; right:8px; width:20px; height:20px; accent-color:var(--green); pointer-events:none;">
        </div>
        <div class="game-info">
          <div class="game-title">${escapeGameHtml(g.title)}</div>
          <div class="game-meta">
            <span>${escapeGameHtml(g.genre)}</span>
            <span class="game-size">${Number(g.sizeGB)} GB</span>
          </div>
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll(".game-card").forEach(card => {
    card.addEventListener("click", () => {
      if (pickerState.emptyDrive) {
        showToast("Uncheck 'No games, empty drive' to pick games.");
        return;
      }
      const id = card.dataset.gameId;
      const g = pickerState.allGames.find(x => x.id === id);

      if (pickerState.selectedIds.has(id)) {
        pickerState.selectedIds.delete(id);
      } else {
        if (getUsedGB() + g.sizeGB > pickerState.capacityGB) {
          showToast(`Not enough space for ${g.title} (${g.sizeGB} GB)!`);
          return;
        }
        if (pickerState.selectedIds.size >= pickerState.maxGames) {
          showToast(`Max ${pickerState.maxGames} games reached for ${pickerState.variant.label}.`);
          return;
        }
        pickerState.selectedIds.add(id);
      }
      updatePickerUI();
    });
  });
}

function confirmGameSelection() {
  if (!pickerState.emptyDrive && pickerState.selectedIds.size === 0) {
    showToast("Pick at least 1 game or check 'No games, empty drive'.");
    return;
  }

  const chosenGames = pickerState.allGames
    .filter(g => pickerState.selectedIds.has(g.id))
    .map(g => ({ id: g.id, title: g.title, sizeGB: g.sizeGB }));

  if (pickerState.editingCartItemId) {
    updateCartItemGames(pickerState.editingCartItemId, chosenGames, pickerState.emptyDrive);
  } else {
    addToCart({
      productId: pickerState.product.id,
      name: pickerState.product.name,
      variantLabel: pickerState.variant.label,
      price: pickerState.variant.price,
      capacityGB: pickerState.capacityGB,
      platform: pickerState.platform,
      requiresGameSelection: Boolean(pickerState.product.requiresGameSelection),
      selectedGames: chosenGames,
      emptyDrive: pickerState.emptyDrive
    });
    savePreselectedIds(pickerState.platform, []);
  }
  closeGamePickerModal();
}

/* ==========================================================================
   PART B: GAMES LIBRARY PAGE (games-library.html)
   ========================================================================== */
async function initGamesLibraryPage() {
  const grid = document.getElementById("libraryGamesGrid");
  if (!grid) return;

  const games = await loadGamesData();
  const searchEl = document.getElementById("libSearch");
  const platformEl = document.getElementById("libPlatform");
  const genreEl = document.getElementById("libGenre");
  const sortEl = document.getElementById("libSort");

  const genres = [...new Set(games.map(g => g.genre))].sort();
  genreEl.innerHTML =
    `<option value="all">All Genres</option>` +
    genres.map(g => `<option value="${escapeGameHtml(g)}">${escapeGameHtml(g)}</option>`).join("");

  function renderLibrary() {
    const q = searchEl.value.toLowerCase();
    const platformFilter = platformEl ? platformEl.value : "all";
    const genre = genreEl.value;
    const sort = sortEl.value;
    const prePS4 = getPreselectedIds("ps4");
    const prePC = getPreselectedIds("pc");

    let list = games.filter(g => {
      const avail = getGameAvailability(g);
      const matchText = g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
      const matchGenre = genre === "all" || g.genre === genre;
      const matchPlatform =
        platformFilter === "all" ||
        (platformFilter === "ps4" && avail.ps4) ||
        (platformFilter === "pc" && avail.pc) ||
        (platformFilter === "both" && avail.ps4 && avail.pc);
      return matchText && matchGenre && matchPlatform;
    });

    if (sort === "newest") list.sort((a, b) => (b.addedDate || "").localeCompare(a.addedDate || ""));
    if (sort === "size-asc") list.sort((a, b) => a.sizeGB - b.sizeGB);
    if (sort === "size-desc") list.sort((a, b) => b.sizeGB - a.sizeGB);
    if (sort === "az") list.sort((a, b) => a.title.localeCompare(b.title));

    if (!list.length) {
      grid.innerHTML = `<p style="color:var(--text-muted); grid-column:1 / -1; text-align:center; padding:2rem 0;">No games found for this filter.</p>`;
      return;
    }

    grid.innerHTML = list.map(g => {
      const avail = getGameAvailability(g);
      const isAnyAvailable = avail.ps4 || avail.pc;
      const isSelected = prePS4.includes(g.id) || prePC.includes(g.id);

      return `
        <div class="game-card ${!isAnyAvailable ? "unavailable" : ""} ${isSelected ? "selected" : ""}" data-game-id="${escapeGameHtml(g.id)}">
          <div class="game-cover-wrap">
            <img src="${escapeGameHtml(g.cover)}" alt="${escapeGameHtml(g.title)}" loading="lazy">
            <div class="game-badges">
              ${!isAnyAvailable ? '<span class="tag tag-unavail">Unavailable</span>' : ""}
              ${avail.ps4 ? '<span class="tag tag-ps4">PS4</span>' : ""}
              ${avail.pc ? '<span class="tag tag-pc">PC</span>' : ""}
              ${g.isNew ? '<span class="tag tag-new">New</span>' : ""}
              ${g.isPopular ? '<span class="tag tag-popular">Popular</span>' : ""}
            </div>
          </div>
          <div class="game-info">
            <div class="game-title">${escapeGameHtml(g.title)}</div>
            <div class="game-meta">
              <span>${escapeGameHtml(g.genre)}</span>
              <span class="game-size">${Number(g.sizeGB)} GB</span>
            </div>
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".game-card").forEach(card => {
      card.addEventListener("click", () => {
        const g = games.find(x => x.id === card.dataset.gameId);
        openGameDetailModal(g, renderLibrary);
      });
    });
  }

  searchEl.addEventListener("input", renderLibrary);
  if (platformEl) platformEl.addEventListener("change", renderLibrary);
  genreEl.addEventListener("change", renderLibrary);
  sortEl.addEventListener("change", renderLibrary);
  renderLibrary();
}

function openGameDetailModal(game, onUpdateCallback) {
  const modal = document.getElementById("gameDetailModal");
  const body = document.getElementById("gameDetailBody");
  const title = document.getElementById("gameDetailTitle");
  const actions = document.getElementById("detailModalActions");
  const avail = getGameAvailability(game);

  title.textContent = game.title;
  const embedUrl = toYouTubeEmbed(game.trailer);

  body.innerHTML = `
    <div class="grid-2" style="align-items:start;">
      <img src="${escapeGameHtml(game.cover)}" alt="${escapeGameHtml(game.title)}" style="border-radius:12px; width:100%; max-height:360px; object-fit:cover;">
      <div>
        <div style="display:flex; gap:0.5rem; margin-bottom:0.75rem; flex-wrap:wrap;">
          <span class="tag tag-new">${escapeGameHtml(game.genre)}</span>
          <span class="tag tag-popular">${Number(game.sizeGB)} GB</span>
          ${avail.ps4 ? '<span class="tag tag-ps4">Available on PS4</span>' : ""}
          ${avail.pc ? '<span class="tag tag-pc">Available on PC</span>' : ""}
          ${!avail.ps4 && !avail.pc ? '<span class="tag tag-unavail">Currently Unavailable</span>' : ""}
        </div>
        <p style="color:var(--text-muted); margin-bottom:1rem;">${escapeGameHtml(game.description)}</p>
        ${game.screenshots && game.screenshots.length ? `
          <h4 style="margin-bottom:0.5rem; font-family:var(--font-sub);">Screenshots</h4>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
            ${game.screenshots.map(s => `<img src="${escapeGameHtml(s)}" alt="Screenshot" style="border-radius:8px;">`).join("")}
          </div>
        ` : ""}
      </div>
    </div>
    ${embedUrl ? `
      <h4 style="margin-top:1.25rem; font-family:var(--font-sub);">Official Trailer</h4>
      <div class="video-wrap">
        <iframe src="${escapeGameHtml(embedUrl)}" title="${escapeGameHtml(game.title)} Trailer" allowfullscreen></iframe>
      </div>
    ` : ""}
  `;

  actions.innerHTML = "";

  function makeSelectBtn(platform, label, btnClass) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn ${btnClass} btn-sm`;
    btn.innerHTML = `<i class="fa-solid fa-hard-drive"></i> ${label}`;
    btn.addEventListener("click", () => {
      const current = getPreselectedIds(platform);
      if (!current.includes(game.id)) current.push(game.id);
      savePreselectedIds(platform, current);
      showToast(`"${game.title}" saved for your ${platform.toUpperCase()} Drive!`);
      modal.classList.remove("open");
      body.innerHTML = "";
      if (onUpdateCallback) onUpdateCallback();
      setTimeout(() => { window.location.href = `hard-drives.html?platform=${platform}`; }, 700);
    });
    return btn;
  }

  if (avail.ps4) actions.appendChild(makeSelectBtn("ps4", "Select for PS4 Drive", "btn-primary"));
  if (avail.pc) actions.appendChild(makeSelectBtn("pc", "Select for PC Drive", "btn-magenta"));

  if (!avail.ps4 && !avail.pc) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-outline btn-sm";
    btn.disabled = true;
    btn.textContent = "Currently Unavailable";
    actions.appendChild(btn);
  }

  modal.classList.add("open");
}

document.addEventListener("DOMContentLoaded", () => {
  initGamesLibraryPage();
  const detailModal = document.getElementById("gameDetailModal");
  document.getElementById("closeDetailModalBtn")?.addEventListener("click", () => {
    detailModal.classList.remove("open");
    document.getElementById("gameDetailBody").innerHTML = "";
  });
  detailModal?.addEventListener("click", (e) => {
    if (e.target === detailModal) {
      detailModal.classList.remove("open");
      document.getElementById("gameDetailBody").innerHTML = "";
    }
  });
});