/* ==========================================================================
   JAY GAMING - GAMES.JS
   1. "Choose Your Games" Modal (for PS4 Hard Drives + Edit Games in Cart)
   2. Games Library Page (Browse, Filter, Detail Modal with YouTube Trailer)
   ========================================================================== */

const PRESELECT_KEY = "jay_preselected_games";

function getPreselectedIds() {
  try { return JSON.parse(localStorage.getItem(PRESELECT_KEY)) || []; }
  catch { return []; }
}

function savePreselectedIds(ids) {
  localStorage.setItem(PRESELECT_KEY, JSON.stringify([...new Set(ids)]));
}

// Converts standard YouTube URLs into safe embed URLs
function toYouTubeEmbed(url) {
  if (!url) return "";
  if (url.includes("/embed/")) return url;
  const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : url;
}

/* ==========================================================================
   PART A: "CHOOSE YOUR GAMES" MODAL (PS4 Hard Drives)
   ========================================================================== */
let pickerState = {
  product: null,
  variant: null,
  capacityGB: 320,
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
              <span id="storageUsedText">Used 0 GB of 320 GB</span>
              <span id="storageRemainText" style="color:var(--cyan)">320 GB remaining</span>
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
  const availableGames = games.filter(g => g.available === true);

  pickerState.product = product;
  pickerState.variant = variant;
  pickerState.capacityGB = variant.capacityGB || rule.capacityGB || 320;
  pickerState.maxGames = rule.maxGames || 99;
  pickerState.allGames = availableGames;
  pickerState.editingCartItemId = editingCartItemId;
  pickerState.emptyDrive = existingEmptyDrive;
  pickerState.selectedIds = new Set();

  // Pre-populate either existing cart games or pre-selected Games Library items (if they fit)
  const seedIds = existingGameIds || getPreselectedIds();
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
    genres.map(g => `<option value="${g}">${g}</option>`).join("");

  document.getElementById("pickerModalTitle").textContent = `Choose Games — ${variant.label} (${formatPeso(variant.price)})`;
  document.getElementById("pickerModalSub").textContent = `Select the games you want pre-installed on your PS4 drive.`;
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

  document.getElementById("storageUsedText").textContent = `Used ${used} GB of ${cap} GB`;
  document.getElementById("storageRemainText").textContent = `${remain} GB remaining`;
  document.getElementById("storageProgressFill").style.width = `${pct}%`;
  document.getElementById("maxGamesHint").textContent =
    `Selected: ${pickerState.selectedIds.size} / Max ${pickerState.maxGames} games for ${pickerState.variant.label}`;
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

  const used = getUsedGB();

  grid.innerHTML = list.map(g => {
    const isSelected = pickerState.selectedIds.has(g.id);
    const exceedsSpace = !isSelected && (used + g.sizeGB > pickerState.capacityGB);
    const exceedsMax = !isSelected && (pickerState.selectedIds.size >= pickerState.maxGames);
    const disabled = pickerState.emptyDrive || exceedsSpace || exceedsMax;

    return `
      <div class="game-card ${isSelected ? 'selected' : ''} ${disabled ? 'unavailable' : ''}" data-game-id="${g.id}">
        <div class="game-cover-wrap">
          <img src="${g.cover}" alt="${g.title}" loading="lazy">
          <div class="game-badges">
            ${g.isNew ? '<span class="tag tag-new">New</span>' : ''}
            ${g.isPopular ? '<span class="tag tag-popular">Popular</span>' : ''}
          </div>
          <input type="checkbox" ${isSelected ? 'checked' : ''} ${disabled ? 'disabled' : ''}
            style="position:absolute; top:8px; right:8px; width:20px; height:20px; accent-color:var(--green); pointer-events:none;">
        </div>
        <div class="game-info">
          <div class="game-title">${g.title}</div>
          <div class="game-meta">
            <span>${g.genre}</span>
            <span class="game-size">${g.sizeGB} GB</span>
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
      selectedGames: chosenGames,
      emptyDrive: pickerState.emptyDrive
    });
    savePreselectedIds([]); // Clear library pre-selections after adding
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
  const genreEl = document.getElementById("libGenre");
  const sortEl = document.getElementById("libSort");

  // Populate genres
  const genres = [...new Set(games.map(g => g.genre))].sort();
  genreEl.innerHTML = `<option value="all">All Genres</option>` + genres.map(g => `<option value="${g}">${g}</option>`).join("");

  function renderLibrary() {
    const q = searchEl.value.toLowerCase();
    const genre = genreEl.value;
    const sort = sortEl.value;
    const preselected = getPreselectedIds();

    let list = games.filter(g => {
      const matchText = g.title.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
      const matchGenre = genre === "all" || g.genre === genre;
      return matchText && matchGenre;
    });

    if (sort === "newest") list.sort((a, b) => (b.addedDate || "").localeCompare(a.addedDate || ""));
    if (sort === "size-asc") list.sort((a, b) => a.sizeGB - b.sizeGB);
    if (sort === "size-desc") list.sort((a, b) => b.sizeGB - a.sizeGB);
    if (sort === "az") list.sort((a, b) => a.title.localeCompare(b.title));

    grid.innerHTML = list.map(g => `
      <div class="game-card ${!g.available ? 'unavailable' : ''} ${preselected.includes(g.id) ? 'selected' : ''}" data-game-id="${g.id}">
        <div class="game-cover-wrap">
          <img src="${g.cover}" alt="${g.title}" loading="lazy">
          <div class="game-badges">
            ${!g.available ? '<span class="tag tag-unavail">Unavailable</span>' : ''}
            ${g.isNew ? '<span class="tag tag-new">New</span>' : ''}
            ${g.isPopular ? '<span class="tag tag-popular">Popular</span>' : ''}
          </div>
        </div>
        <div class="game-info">
          <div class="game-title">${g.title}</div>
          <div class="game-meta">
            <span>${g.genre}</span>
            <span class="game-size">${g.sizeGB} GB</span>
          </div>
        </div>
      </div>
    `).join("");

    grid.querySelectorAll(".game-card").forEach(card => {
      card.addEventListener("click", () => {
        const g = games.find(x => x.id === card.dataset.gameId);
        openGameDetailModal(g, renderLibrary);
      });
    });
  }

  searchEl.addEventListener("input", renderLibrary);
  genreEl.addEventListener("change", renderLibrary);
  sortEl.addEventListener("change", renderLibrary);
  renderLibrary();
}

function openGameDetailModal(game, onUpdateCallback) {
  const modal = document.getElementById("gameDetailModal");
  const body = document.getElementById("gameDetailBody");
  const title = document.getElementById("gameDetailTitle");
  const selectBtn = document.getElementById("selectForDriveBtn");

  title.textContent = game.title;
  const embedUrl = toYouTubeEmbed(game.trailer);

  body.innerHTML = `
    <div class="grid-2" style="align-items:start;">
      <img src="${game.cover}" alt="${game.title}" style="border-radius:12px; width:100%; max-height:360px; object-fit:cover;">
      <div>
        <div style="display:flex; gap:0.5rem; margin-bottom:0.75rem; flex-wrap:wrap;">
          <span class="tag tag-new">${game.genre}</span>
          <span class="tag tag-popular">${game.sizeGB} GB</span>
          ${!game.available ? '<span class="tag tag-unavail">Currently Unavailable</span>' : ''}
        </div>
        <p style="color:var(--text-muted); margin-bottom:1rem;">${game.description}</p>
        ${game.screenshots && game.screenshots.length ? `
          <h4 style="margin-bottom:0.5rem; font-family:var(--font-sub);">Screenshots</h4>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
            ${game.screenshots.map(s => `<img src="${s}" alt="Screenshot" style="border-radius:8px;">`).join("")}
          </div>
        ` : ''}
      </div>
    </div>
    ${embedUrl ? `
      <h4 style="margin-top:1.25rem; font-family:var(--font-sub);">Official Trailer</h4>
      <div class="video-wrap">
        <iframe src="${embedUrl}" title="${game.title} Trailer" allowfullscreen></iframe>
      </div>
    ` : ''}
  `;

  selectBtn.disabled = !game.available;
  selectBtn.onclick = () => {
    const current = getPreselectedIds();
    if (!current.includes(game.id)) current.push(game.id);
    savePreselectedIds(current);
    showToast(`"${game.title}" saved for your Hard Drive! Redirecting...`);
    modal.classList.remove("open");
    if (onUpdateCallback) onUpdateCallback();
    setTimeout(() => { window.location.href = "hard-drives.html"; }, 900);
  };

  modal.classList.add("open");
}

document.addEventListener("DOMContentLoaded", () => {
  initGamesLibraryPage();
  document.getElementById("closeDetailModalBtn")?.addEventListener("click", () => {
    document.getElementById("gameDetailModal").classList.remove("open");
    document.getElementById("gameDetailBody").innerHTML = ""; // Stop YouTube playback
  });
});