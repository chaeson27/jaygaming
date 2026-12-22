/* ==========================================================================
   KargaBytes - CART.JS
   Handles localStorage cart persistence, cart page rendering, editing games,
   and generating prefilled Messenger / Viber / WhatsApp order messages.
   ========================================================================== */

const CART_KEY = "jay_gaming_cart";

function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById("navCartCount");
  if (!badge) return;
  const totalItems = getCart().reduce((sum, item) => sum + (item.qty || 1), 0);
  badge.textContent = totalItems;
}

function addToCart(item) {
  const cart = getCart();
  // Drives with custom games are added as separate line items so users can customize each
  if (item.selectedGames && item.selectedGames.length > 0 || item.emptyDrive) {
    cart.push({ ...item, cartItemId: "ci-" + Date.now(), qty: 1 });
  } else {
    const existing = cart.find(c =>
      c.productId === item.productId &&
      c.variantLabel === item.variantLabel &&
      (!c.selectedGames || c.selectedGames.length === 0) &&
      !c.emptyDrive
    );
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({ ...item, cartItemId: "ci-" + Date.now(), qty: 1 });
    }
  }
  saveCart(cart);
  showToast(`Added "${item.name} (${item.variantLabel})" to cart!`);
}

function updateCartItemGames(cartItemId, selectedGames, emptyDrive) {
  const cart = getCart();
  const target = cart.find(i => i.cartItemId === cartItemId);
  if (target) {
    target.selectedGames = selectedGames;
    target.emptyDrive = emptyDrive;
    saveCart(cart);
    renderCartPage();
    showToast("Updated selected games!");
  }
}

function removeFromCart(cartItemId) {
  const cart = getCart().filter(i => i.cartItemId !== cartItemId);
  saveCart(cart);
  renderCartPage();
}

function changeQty(cartItemId, delta) {
  const cart = getCart();
  const item = cart.find(i => i.cartItemId === cartItemId);
  if (!item) return;
  item.qty = Math.max(1, (item.qty || 1) + delta);
  saveCart(cart);
  renderCartPage();
}

/* ---------- Cart Page Renderer (cart.html) ---------- */
function renderCartPage() {
  const listEl = document.getElementById("cartItemsContainer");
  const totalEl = document.getElementById("cartTotalAmount");
  if (!listEl || !totalEl) return;

  const cart = getCart();
  if (!cart.length) {
    listEl.innerHTML = `
      <div class="card" style="text-align:center; padding:2.5rem;">
        <i class="fa-solid fa-cart-arrow-down" style="font-size:2.5rem; color:var(--cyan); margin-bottom:1rem;"></i>
        <h3>Your cart is empty, lods!</h3>
        <p style="color:var(--text-muted); margin:0.5rem 0 1.25rem;">Browse our pre-loaded hard drives, consoles, or games library to get started.</p>
        <a href="hard-drives.html" class="btn btn-primary">Shop PS4 Hard Drives</a>
      </div>
    `;
    totalEl.textContent = formatPeso(0);
    return;
  }

  let grandTotal = 0;

  listEl.innerHTML = cart.map(item => {
    const subtotal = item.price * (item.qty || 1);
    grandTotal += subtotal;

    let gamesBlock = "";
    const isDriveWithGames =
      item.capacityGB &&
      (item.requiresGameSelection || item.productId === "ps4-hdd" || item.productId === "pc-hdd");

    if (isDriveWithGames) {
      const pLabel = item.platform === "pc" || item.productId === "pc-hdd" ? "PC" : "PS4";
      const usedGB = (item.selectedGames || []).reduce((s, g) => s + Number(g.sizeGB), 0);
      const pills = item.emptyDrive
        ? `<span class="game-pill">Empty Drive (No Games Requested)</span>`
        : (item.selectedGames || []).map(g => `<span class="game-pill">${g.title} (${g.sizeGB}GB)</span>`).join("");

      gamesBlock = `
        <div class="selected-games-box">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
            <strong>Selected ${pLabel} Games (${item.emptyDrive ? "0" : (item.selectedGames || []).length}) • ${usedGB} GB / ${item.capacityGB} GB</strong>
            <button type="button" class="btn btn-outline btn-sm edit-games-btn" data-id="${item.cartItemId}">
              <i class="fa-solid fa-pen"></i> Edit games
            </button>
          </div>
          <div class="selected-games-list">${pills || '<span style="color:var(--text-muted)">No games selected yet</span>'}</div>
        </div>
      `;
    }

    return `
      <div class="cart-item">
        <div class="cart-item-top">
          <div>
            <h3 style="font-size:1.05rem;">${item.name}</h3>
            <div style="color:var(--cyan); font-family:var(--font-sub); font-weight:700;">
              Option: ${item.variantLabel} • ${formatPeso(item.price)}
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm remove-btn" data-id="${item.cartItemId}" style="border-color:var(--red); color:var(--red);">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
        ${gamesBlock}
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <button type="button" class="variant-btn qty-minus" data-id="${item.cartItemId}">-</button>
            <strong style="min-width:24px; text-align:center;">${item.qty}</strong>
            <button type="button" class="variant-btn qty-plus" data-id="${item.cartItemId}">+</button>
          </div>
          <strong class="price-tag">${formatPeso(subtotal)}</strong>
        </div>
      </div>
    `;
  }).join("");

  totalEl.textContent = formatPeso(grandTotal);

  // Bind cart buttons
  listEl.querySelectorAll(".remove-btn").forEach(b => b.addEventListener("click", () => removeFromCart(b.dataset.id)));
  listEl.querySelectorAll(".qty-minus").forEach(b => b.addEventListener("click", () => changeQty(b.dataset.id, -1)));
  listEl.querySelectorAll(".qty-plus").forEach(b => b.addEventListener("click", () => changeQty(b.dataset.id, 1)));
  listEl.querySelectorAll(".edit-games-btn").forEach(b => {
    b.addEventListener("click", async () => {
      const target = getCart().find(i => i.cartItemId === b.dataset.id);
      if (!target || typeof openGamePickerModal !== "function") return;
      const data = await loadProductsData();
      const product = data.products.find(p => p.id === target.productId);
      if (!product) return;
      const variant = product.variants.find(v => v.label === target.variantLabel) || { label: target.variantLabel, price: target.price, capacityGB: target.capacityGB };
      openGamePickerModal({
        product,
        variant,
        editingCartItemId: target.cartItemId,
        existingGameIds: (target.selectedGames || []).map(g => g.id),
        existingEmptyDrive: target.emptyDrive
      });
    });
  });
}

/* ---------- Order Message Builder ---------- */
function buildOrderText() {
  const cart = getCart();
  if (!cart.length) return null;

  const name = (document.getElementById("custName")?.value || "").trim();
  const phone = (document.getElementById("custPhone")?.value || "").trim();
  const address = (document.getElementById("custAddress")?.value || "").trim();
  const notes = (document.getElementById("custNotes")?.value || "").trim();

  if (!name || !address) {
    showToast("Please enter your Name and Delivery Address first!");
    return null;
  }

  let total = 0;
  let lines = [
    `🎮 NEW ORDER - ${STORE_CONFIG.storeName.toUpperCase()}`,
    `-------------------------`,
    `👤 Name: ${name}`,
    `📱 Contact: ${phone || "N/A"}`,
    `📍 Address: ${address}`,
    notes ? `📝 Notes: ${notes}` : null,
    `-------------------------`,
    `🛒 ORDER ITEMS:`
  ].filter(Boolean);

  cart.forEach((item, idx) => {
    const sub = item.price * item.qty;
    total += sub;
    lines.push(`${idx + 1}. ${item.name} [${item.variantLabel}] x${item.qty} = ${formatPeso(sub)}`);
    const pLabel = item.platform === "pc" || item.productId === "pc-hdd" ? "PC" : "PS4";
    if (item.emptyDrive) {
      lines.push(`   ↳ ${pLabel} Games: Empty Drive (No games)`);
    } else if (item.selectedGames && item.selectedGames.length) {
      const gameNames = item.selectedGames.map(g => `${g.title} (${g.sizeGB}GB)`).join(", ");
      lines.push(`   ↳ ${pLabel} Games (${item.selectedGames.length}): ${gameNames}`);
    }
  });

  lines.push(`-------------------------`);
  lines.push(`💰 TOTAL: ${formatPeso(total)}`);
  lines.push(`Please confirm availability & shipping fee. Salamat!`);

  return lines.join("\n");
}

function initCartCheckoutButtons() {
  const btnMessenger = document.getElementById("orderMessengerBtn");
  const btnWhatsApp = document.getElementById("orderWhatsAppBtn");
  const btnViber = document.getElementById("orderViberBtn");
  const btnCopy = document.getElementById("copyOrderBtn");

  if (btnMessenger) {
    btnMessenger.addEventListener("click", () => {
      const text = buildOrderText();
      if (!text) return;
      navigator.clipboard?.writeText(text);
      showToast("Order copied! Paste in Messenger if it doesn't auto-fill.");
      window.open(`https://m.me/${STORE_CONFIG.messengerUsername}?text=${encodeURIComponent(text)}`, "_blank");
    });
  }

  if (btnWhatsApp) {
    btnWhatsApp.addEventListener("click", () => {
      const text = buildOrderText();
      if (!text) return;
      window.open(`https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(text)}`, "_blank");
    });
  }

  if (btnViber) {
    btnViber.addEventListener("click", () => {
      const text = buildOrderText();
      if (!text) return;
      navigator.clipboard?.writeText(text);
      window.open(`viber://forward?text=${encodeURIComponent(text)}`, "_blank");
    });
  }

  if (btnCopy) {
    btnCopy.addEventListener("click", () => {
      const text = buildOrderText();
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => {
        showToast("Order summary copied to clipboard!");
      });
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderCartPage();
  initCartCheckoutButtons();
});