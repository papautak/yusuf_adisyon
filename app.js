/* BEYTUŞ BURGER & BOWL — iPad POS & Adisyon Uygulaması */
(function () {
  "use strict";

  const STORAGE_KEY = "beytus_pos_state_v1";

  const DEFAULT_MENU = [
    { id: "m1", name: "Cheese burger", category: "Burgerler", price: 360, isManual: false },
    { id: "m2", name: "Beytuş Klasik", category: "Burgerler", price: 340, isManual: false },
    { id: "m3", name: "Trüf Mantarlı", category: "Burgerler", price: 350, isManual: false },
    { id: "m4", name: "Tavuk Burger", category: "Burgerler", price: 300, isManual: false },
    { id: "m5", name: "Tavuk Salata", category: "Salatalar", price: 280, isManual: false },
    { id: "m6", name: "Sky’s Special", category: "Salatalar", price: 350, isManual: false },
    { id: "m7", name: "Peynirli Salata", category: "Salatalar", price: 240, isManual: false },
    { id: "m8", name: "Baharatlı Patates", category: "Patatesler", price: 120, isManual: false },
    { id: "m9", name: "Cheddarlı Patates", category: "Patatesler", price: 180, isManual: false },
    { id: "m10", name: "Trüf Peynirli Patates", category: "Patatesler", price: 210, isManual: false },
    { id: "m11", name: "100 gr Köfte", category: "İlaveler", price: 180, isManual: false },
    { id: "m12", name: "100 gr Tavuk", category: "İlaveler", price: 110, isManual: false },
    { id: "m13", name: "Dilim Cheddar", category: "İlaveler", price: 30, isManual: false },
    { id: "m14", name: "Coca Cola", category: "İçecekler", price: 100, isManual: false },
    { id: "m15", name: "Cola Zero", category: "İçecekler", price: 100, isManual: false },
    { id: "m16", name: "Ice Tea Limon", category: "İçecekler", price: 100, isManual: false },
    { id: "m17", name: "Ice Tea Şeftali", category: "İçecekler", price: 100, isManual: false },
    { id: "m18", name: "Ayran", category: "İçecekler", price: 50, isManual: false },
    { id: "m19", name: "Su", category: "İçecekler", price: 20, isManual: false },
    { id: "m20", name: "Çay", category: "İçecekler", price: 20, isManual: false },
    { id: "m21", name: "Türk Kahvesi", category: "İçecekler", price: 70, isManual: false },
    { id: "m22", name: "Americano", category: "İçecekler", price: 100, isManual: false },
    { id: "m23", name: "Diğer", category: "Diğer", price: null, isManual: true }
  ];

  const CATEGORY_ORDER = ["Burgerler", "Salatalar", "Patatesler", "İlaveler", "İçecekler", "Diğer"];
  const CATEGORY_ICONS = {
    "Tümü": "📋",
    "Burgerler": "🍔",
    "Salatalar": "🥗",
    "Patatesler": "🍟",
    "İlaveler": "🧀",
    "İçecekler": "🥤",
    "Diğer": "➕"
  };

  const PAYMENT_TYPES = ["Nakit", "Kart / POS", "IBAN / Havale", "Online / Paket", "İkram"];

  const CATEGORY_COLORS = {
    "Burgerler": "#b84a27",
    "Salatalar": "#27794b",
    "Patatesler": "#c57c0a",
    "İlaveler": "#9c5124",
    "İçecekler": "#1d64b8",
    "Diğer": "#576574"
  };

  const PAYMENT_COLORS = {
    "Nakit": "#1b874b",
    "Kart / POS": "#1d5fbf",
    "IBAN / Havale": "#6d3ab7",
    "Online / Paket": "#d46519",
    "İkram": "#9a5b13"
  };

  // Uygulama Durumu
  const state = {
    settings: {
      scriptUrl: "",
      apiSecret: "",
      darkMode: false
    },
    menu: DEFAULT_MENU.slice(),
    selectedCategory: "Tümü",
    activeTab: "pos",

    // Aktif Sepet
    cart: [],
    cartNote: "",
    activeMode: { type: "new" }, // { type: "new" } | { type: "openTab", openTabId } | { type: "editOrder", orderId, date, orderNo, paymentType, time }

    // Açık Adisyonlar
    openTabs: [],

    // Günlere göre tamamlanmış siparişler: { "2026-12-24": [Order, ...] }
    ordersByDate: {},

    // E-Tablodan gelen tüm günlerin özet satırları
    remoteDailySummaries: [],

    // Çevrimdışı Senkronizasyon Kuyruğu: [{ op: "upsert", order } | { op: "delete", orderId }]
    syncQueue: [],
    isSyncing: false,
    lastSyncError: "",

    // Ekran filtreleri
    ordersViewDate: todayIso(),
    ordersPaymentFilter: "Tümü",
    ordersSearchQuery: "",
    reportViewDate: todayIso(),
    showZeroProducts: false,
    hourlyChartMode: "revenue"
  };

  // Modal geçici durumları
  let priceModalCtx = null; // { mode: "manualNew" | "overrideCart", cartIndex?, item? }
  let numpadBuffer = "0";
  let paymentChangeOrderCtx = null; // { date, orderId }

  // =========================================================================
  // YARDIMCI FONKSİYONLAR
  // =========================================================================

  function todayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function nowTimeStr() {
    const now = new Date();
    return (
      String(now.getHours()).padStart(2, "0") +
      ":" +
      String(now.getMinutes()).padStart(2, "0")
    );
  }

  function shiftIsoDate(iso, deltaDays) {
    const parts = iso.split("-").map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    dt.setDate(dt.getDate() + deltaDays);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatTrDateShort(iso) {
    if (!iso) return "";
    const p = iso.split("-");
    if (p.length !== 3) return iso;
    return `${p[2]}.${p[1]}.${p[0]}`;
  }

  function formatTrDateLong(iso) {
    if (!iso) return "";
    const parts = iso.split("-").map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    return dt.toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      weekday: "long"
    });
  }

  function formatTL(amount) {
    const n = Number(amount) || 0;
    return n.toLocaleString("tr-TR", { maximumFractionDigits: 0 }) + " ₺";
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 7);
    return `${prefix}-${Date.now()}-${rand}`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================================
  // DEPOLAMA (LOCALSTORAGE)
  // =========================================================================

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.settings) Object.assign(state.settings, parsed.settings);
      if (Array.isArray(parsed.menu) && parsed.menu.length > 0) state.menu = parsed.menu;
      if (Array.isArray(parsed.openTabs)) state.openTabs = parsed.openTabs;
      if (parsed.ordersByDate && typeof parsed.ordersByDate === "object") {
        state.ordersByDate = parsed.ordersByDate;
      }
      if (Array.isArray(parsed.remoteDailySummaries)) {
        state.remoteDailySummaries = parsed.remoteDailySummaries;
      }
      if (Array.isArray(parsed.syncQueue)) {
        state.syncQueue = parsed.syncQueue;
      }
    } catch (e) {
      console.warn("Yerel durum okunamadı:", e);
    }
  }

  function saveState() {
    try {
      const payload = {
        settings: state.settings,
        menu: state.menu,
        openTabs: state.openTabs,
        ordersByDate: state.ordersByDate,
        remoteDailySummaries: state.remoteDailySummaries,
        syncQueue: state.syncQueue
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn("Yerel durum kaydedilemedi:", e);
    }
  }

  function applyTheme() {
    document.body.classList.toggle("dark-theme", Boolean(state.settings.darkMode));
  }

  // =========================================================================
  // SİPARİŞ NUMARASI VE HESAPLAMALAR
  // =========================================================================

  function getOrdersForDate(iso) {
    if (!state.ordersByDate[iso]) state.ordersByDate[iso] = [];
    return state.ordersByDate[iso];
  }

  function getNextOrderNo(iso) {
    const list = getOrdersForDate(iso);
    let maxNo = 0;
    list.forEach(o => {
      const n = Number(o.orderNo) || 0;
      if (n > maxNo) maxNo = n;
    });
    return maxNo + 1;
  }

  function calcCartRawSubtotal(items) {
    return items.reduce((acc, it) => acc + (Number(it.qty) || 1) * (Number(it.unitPrice) || 0), 0);
  }

  function calcCartItemCount(items) {
    return items.reduce((acc, it) => acc + (Number(it.qty) || 1), 0);
  }

  // =========================================================================
  // RENDER: ÜST BAR VE KASA
  // =========================================================================

  function renderAll() {
    renderTopbar();
    renderCategories();
    renderProducts();
    renderCart();
    if (state.activeTab === "open") renderOpenTabsScreen();
    if (state.activeTab === "orders") renderOrdersScreen();
    if (state.activeTab === "report") renderReportScreen();
  }

  function renderTopbar() {
    const today = todayIso();
    const todayOrders = getOrdersForDate(today);
    const todayRev = todayOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    document.getElementById("todayQuickSummary").textContent =
      `Bugün: ${todayOrders.length} sipariş • ${formatTL(todayRev)}`;

    const openBadge = document.getElementById("openTabsBadge");
    if (state.openTabs.length > 0) {
      openBadge.textContent = String(state.openTabs.length);
      openBadge.classList.remove("hidden");
    } else {
      openBadge.classList.add("hidden");
    }

    document.getElementById("todayOrdersBadge").textContent = String(todayOrders.length);

    // Senkronizasyon durumu
    const dot = document.getElementById("syncDot");
    const label = document.getElementById("syncLabel");
    dot.className = "sync-dot";

    if (!state.settings.scriptUrl) {
      label.textContent = "Yerel Mod (E-Tablo Bağla)";
    } else if (state.isSyncing) {
      dot.classList.add("pending");
      label.textContent = "Senkronize Ediliyor...";
    } else if (state.syncQueue.length > 0) {
      dot.classList.add("pending");
      label.textContent = `${state.syncQueue.length} Bekleyen`;
    } else if (state.lastSyncError) {
      dot.classList.add("error");
      label.textContent = "Bağlantı Bekleniyor";
    } else {
      dot.classList.add("online");
      label.textContent = "E-Tablo Senkron";
    }
  }

  function renderCategories() {
    const bar = document.getElementById("categoryBar");
    const presentCats = [];
    CATEGORY_ORDER.forEach(c => {
      if (state.menu.some(m => m.category === c)) presentCats.push(c);
    });
    state.menu.forEach(m => {
      if (!presentCats.includes(m.category)) presentCats.push(m.category);
    });

    const allTabs = ["Tümü", ...presentCats];
    bar.innerHTML = allTabs
      .map(cat => {
        const icon = CATEGORY_ICONS[cat] || "🍽️";
        const active = state.selectedCategory === cat ? "active" : "";
        return `<button type="button" class="cat-pill ${active}" data-cat="${escapeHtml(cat)}">
          <span>${icon}</span><span>${escapeHtml(cat)}</span>
        </button>`;
      })
      .join("");
  }

  function renderProducts() {
    const grid = document.getElementById("productGrid");
    const filtered =
      state.selectedCategory === "Tümü"
        ? state.menu
        : state.menu.filter(m => m.category === state.selectedCategory);

    // Sepetteki ürün adetlerini hesapla
    const cartCounts = {};
    state.cart.forEach(c => {
      cartCounts[c.baseName || c.name] = (cartCounts[c.baseName || c.name] || 0) + c.qty;
    });

    grid.innerHTML = filtered
      .map((item, index) => {
        const inCartQty = cartCounts[item.name] || 0;
        const priceLabel = item.isManual || item.price === null ? "Manuel ₺" : formatTL(item.price);
        return `<button type="button" class="product-tile ${inCartQty > 0 ? "in-cart" : ""}" data-cat="${escapeHtml(item.category)}" data-menu-idx="${state.menu.indexOf(item)}">
          ${inCartQty > 0 ? `<span class="tile-qty-badge">×${inCartQty}</span>` : ""}
          <span class="tile-cat-tag">${escapeHtml(item.category)}</span>
          <span class="tile-name">${escapeHtml(item.name)}</span>
          <span class="tile-price">${priceLabel}</span>
        </button>`;
      })
      .join("");
  }

  function renderCart() {
    const today = todayIso();
    const banner = document.getElementById("cartModeBanner");
    const bannerText = document.getElementById("cartModeText");
    const cartTitle = document.getElementById("cartTitle");
    const cartDateLabel = document.getElementById("cartDateLabel");
    const parkBtn = document.getElementById("parkOrderBtn");

    if (state.activeMode.type === "openTab") {
      const tab = state.openTabs.find(t => t.id === state.activeMode.openTabId);
      const label = tab ? tab.label : "Açık Adisyon";
      banner.classList.remove("hidden");
      bannerText.textContent = `⏳ Açık Adisyon: ${label}`;
      cartTitle.textContent = label;
      cartDateLabel.textContent = tab ? `Açılış: ${tab.openedAt}` : formatTrDateShort(today);
      parkBtn.textContent = "💾 Adisyonu Güncelle & Bekletmeye Devam Et";
    } else if (state.activeMode.type === "editOrder") {
      banner.classList.remove("hidden");
      bannerText.textContent = `✏️ Sipariş #${state.activeMode.orderNo} Düzenleniyor`;
      cartTitle.textContent = `Sipariş #${state.activeMode.orderNo} (${state.activeMode.paymentType})`;
      cartDateLabel.textContent = `${formatTrDateShort(state.activeMode.date)} • ${state.activeMode.time || ""}`;
      parkBtn.textContent = `💾 Değişiklikleri Kaydet (${state.activeMode.paymentType})`;
    } else {
      banner.classList.add("hidden");
      cartTitle.textContent = `Yeni Sipariş #${getNextOrderNo(today)}`;
      cartDateLabel.textContent = formatTrDateLong(today);
      parkBtn.textContent = "⏳ Açık Adisyona Al (Sonra Öde)";
    }

    const noteInput = document.getElementById("orderNoteInput");
    if (document.activeElement !== noteInput) {
      noteInput.value = state.cartNote;
    }

    const container = document.getElementById("cartItems");
    if (state.cart.length === 0) {
      container.innerHTML = `<div class="cart-empty">
        <div class="cart-empty-icon">🍔</div>
        <div><strong>Sepet boş</strong></div>
        <div class="small">Soldaki ürün butonlarına dokunarak sipariş ekleyin.</div>
      </div>`;
    } else {
      container.innerHTML = state.cart
        .map((it, idx) => {
          const lineTotal = it.qty * it.unitPrice;
          const hasOverride = it.listPrice !== null && it.listPrice !== undefined && it.listPrice !== it.unitPrice;
          return `<div class="cart-row">
            <div class="cart-row-info">
              <div class="cart-row-name">${escapeHtml(it.name)}</div>
              <div class="cart-row-meta">
                ${hasOverride ? `<span class="old-price">${formatTL(it.listPrice)}</span>` : ""}
                <button type="button" class="price-edit-chip" data-edit-price="${idx}" title="Birim fiyatı değiştir / indirim yap">
                  🏷️ ${formatTL(it.unitPrice)}
                </button>
                <span class="cart-row-line-total">= ${formatTL(lineTotal)}</span>
              </div>
            </div>
            <div class="qty-controls">
              <button type="button" class="qty-btn minus" data-qty-minus="${idx}" aria-label="Azalt">−</button>
              <span class="qty-val">${it.qty}</span>
              <button type="button" class="qty-btn plus" data-qty-plus="${idx}" aria-label="Artır">+</button>
            </div>
          </div>`;
        })
        .join("");
    }

    const count = calcCartItemCount(state.cart);
    const subtotal = calcCartRawSubtotal(state.cart);
    document.getElementById("cartItemCount").textContent = `${count} ürün`;
    document.getElementById("cartTotalAmount").textContent = formatTL(subtotal);
  }

  // =========================================================================
  // SEPET VE SİPARİŞ İŞLEMLERİ
  // =========================================================================

  function handleMenuTileTap(menuIndex) {
    const item = state.menu[menuIndex];
    if (!item) return;

    if (item.isManual || item.price === null) {
      openPriceModalForManualNew(item);
      return;
    }

    // Aynı ürün ve standart fiyattan varsa adedini artır
    const existing = state.cart.find(
      c => c.name === item.name && c.unitPrice === item.price && !c.isCustomManual
    );
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({
        baseName: item.name,
        name: item.name,
        category: item.category,
        listPrice: item.price,
        unitPrice: item.price,
        qty: 1,
        isCustomManual: false
      });
    }
    renderProducts();
    renderCart();
  }

  function clearCartToNew() {
    state.cart = [];
    state.cartNote = "";
    state.activeMode = { type: "new" };
    document.getElementById("orderNoteInput").value = "";
    renderAll();
  }

  function completeCartWithPayment(paymentType) {
    if (state.cart.length === 0) {
      showToast("Önce sepete en az bir ürün ekleyin.");
      return;
    }

    state.cartNote = document.getElementById("orderNoteInput").value.trim();
    const isEditOrder = state.activeMode.type === "editOrder";
    const wasOpenTab = state.activeMode.type === "openTab" ? state.activeMode.openTabId : null;

    const targetDate = isEditOrder ? state.activeMode.date : todayIso();
    const orderId = isEditOrder ? state.activeMode.orderId : generateId("ORD");
    const orderNo = isEditOrder ? state.activeMode.orderNo : getNextOrderNo(targetDate);
    const timeStr = isEditOrder ? (state.activeMode.time || nowTimeStr()) : nowTimeStr();

    const preparedItems = state.cart.map(c => {
      const lineTotal = paymentType === "İkram" ? 0 : c.qty * c.unitPrice;
      return {
        name: c.name,
        category: c.category,
        qty: c.qty,
        listPrice: c.listPrice,
        unitPrice: c.unitPrice,
        lineTotal: lineTotal
      };
    });

    const total = paymentType === "İkram" ? 0 : preparedItems.reduce((s, i) => s + i.lineTotal, 0);

    // Açık adisyondan geldiyse ve adisyon etiketi varsa nota ekleyebiliriz (not boşsa)
    let finalNote = state.cartNote;
    if (wasOpenTab) {
      const openObj = state.openTabs.find(t => t.id === wasOpenTab);
      if (openObj && !finalNote && openObj.label) {
        finalNote = openObj.label;
      }
      state.openTabs = state.openTabs.filter(t => t.id !== wasOpenTab);
    }

    const orderObj = {
      id: orderId,
      date: targetDate,
      orderNo: orderNo,
      time: timeStr,
      paymentType: paymentType,
      note: finalNote,
      items: preparedItems,
      total: total,
      synced: false
    };

    const dayList = getOrdersForDate(targetDate);
    const existingIdx = dayList.findIndex(o => o.id === orderId);
    if (existingIdx >= 0) {
      dayList[existingIdx] = orderObj;
    } else {
      dayList.push(orderObj);
    }

    enqueueUpsertOrder(orderObj);

    const backupCart = state.cart.map(x => ({ ...x }));
    const backupNote = finalNote;

    clearCartToNew();
    saveState();
    renderAll();
    flushSyncQueue();

    if (isEditOrder) {
      showToast(`Sipariş #${orderNo} güncellendi • ${formatTL(total)} (${paymentType})`);
    } else {
      showToast(
        `✓ Sipariş #${orderNo} kaydedildi • ${formatTL(total)} (${paymentType})`,
        "Geri Al",
        () => undoOrderCreation(targetDate, orderId, backupCart, backupNote)
      );
    }
  }

  function undoOrderCreation(dateIso, orderId, backupCart, backupNote) {
    const list = getOrdersForDate(dateIso);
    state.ordersByDate[dateIso] = list.filter(o => o.id !== orderId);
    enqueueDeleteOrder(orderId);

    state.cart = backupCart;
    state.cartNote = backupNote;
    state.activeMode = { type: "new" };
    document.getElementById("orderNoteInput").value = backupNote;

    saveState();
    renderAll();
    flushSyncQueue();
    showToast("Son sipariş geri alındı ve sepete yüklendi.");
  }

  // =========================================================================
  // AÇIK ADİSYON (PARK / SONRA ÖDE) İŞLEMLERİ
  // =========================================================================

  function handleParkButtonTap() {
    if (state.cart.length === 0) {
      showToast("Açık adisyona almak için önce ürün ekleyin.");
      return;
    }
    state.cartNote = document.getElementById("orderNoteInput").value.trim();

    // Mevcut siparişi düzenleme modundaysa aynı ödeme tipiyle kaydet
    if (state.activeMode.type === "editOrder") {
      completeCartWithPayment(state.activeMode.paymentType || "Nakit");
      return;
    }

    // Zaten açık adisyon düzenleniyorsa doğrudan güncelle
    if (state.activeMode.type === "openTab") {
      const tab = state.openTabs.find(t => t.id === state.activeMode.openTabId);
      if (tab) {
        tab.items = state.cart.map(c => ({ ...c }));
        tab.note = state.cartNote;
        tab.updatedAt = nowTimeStr();
        clearCartToNew();
        saveState();
        renderAll();
        showToast(`⏳ "${tab.label}" açık adisyonu güncellendi.`);
        return;
      }
    }

    // Yeni açık adisyon modalını aç
    document.getElementById("parkLabelInput").value = state.cartNote || "";
    document.querySelectorAll(".spot-btn").forEach(b => b.classList.remove("selected"));
    openModal("parkModal");
    setTimeout(() => document.getElementById("parkLabelInput").focus(), 60);
  }

  function confirmParkNewTab() {
    const rawLabel = document.getElementById("parkLabelInput").value.trim();
    const label = rawLabel || `Açık Adisyon #${state.openTabs.length + 1}`;
    const newTab = {
      id: generateId("TAB"),
      label: label,
      openedAt: nowTimeStr(),
      date: todayIso(),
      note: state.cartNote,
      items: state.cart.map(c => ({ ...c }))
    };
    state.openTabs.push(newTab);
    closeModal("parkModal");
    clearCartToNew();
    saveState();
    renderAll();
    showToast(`⏳ "${label}" açık adisyonlara eklendi.`);
  }

  function loadOpenTabIntoCart(tabId) {
    const tab = state.openTabs.find(t => t.id === tabId);
    if (!tab) return;
    state.cart = tab.items.map(c => ({ ...c }));
    state.cartNote = tab.note || "";
    state.activeMode = { type: "openTab", openTabId: tab.id };
    document.getElementById("orderNoteInput").value = state.cartNote;
    switchTab("pos");
  }

  function settleOpenTabDirectly(tabId, paymentType) {
    const tab = state.openTabs.find(t => t.id === tabId);
    if (!tab) return;
    const today = todayIso();
    const orderNo = getNextOrderNo(today);
    const preparedItems = tab.items.map(c => ({
      name: c.name,
      category: c.category,
      qty: c.qty,
      listPrice: c.listPrice,
      unitPrice: c.unitPrice,
      lineTotal: paymentType === "İkram" ? 0 : c.qty * c.unitPrice
    }));
    const total = paymentType === "İkram" ? 0 : preparedItems.reduce((s, i) => s + i.lineTotal, 0);
    const combinedNote = [tab.label, tab.note].filter(Boolean).join(" - ");

    const orderObj = {
      id: generateId("ORD"),
      date: today,
      orderNo: orderNo,
      time: nowTimeStr(),
      paymentType: paymentType,
      note: combinedNote,
      items: preparedItems,
      total: total,
      synced: false
    };

    getOrdersForDate(today).push(orderObj);
    state.openTabs = state.openTabs.filter(t => t.id !== tabId);
    if (state.activeMode.type === "openTab" && state.activeMode.openTabId === tabId) {
      clearCartToNew();
    }

    enqueueUpsertOrder(orderObj);
    saveState();
    renderAll();
    flushSyncQueue();
    showToast(`✓ "${tab.label}" kapatıldı -> Sipariş #${orderNo} (${formatTL(total)} • ${paymentType})`);
  }

  function cancelOpenTab(tabId) {
    const tab = state.openTabs.find(t => t.id === tabId);
    if (!tab) return;
    if (!confirm(`"${tab.label}" açık adisyonunu iptal etmek istediğinize emin misiniz?`)) return;
    state.openTabs = state.openTabs.filter(t => t.id !== tabId);
    if (state.activeMode.type === "openTab" && state.activeMode.openTabId === tabId) {
      clearCartToNew();
    }
    saveState();
    renderAll();
    showToast(`"${tab.label}" iptal edildi.`);
  }

  function renderOpenTabsScreen() {
    const grid = document.getElementById("openTabsGrid");
    if (state.openTabs.length === 0) {
      grid.innerHTML = `<div class="report-card" style="grid-column: 1 / -1; text-align:center; padding: 36px;">
        <div style="font-size:38px; margin-bottom:8px;">⏳</div>
        <h3>Şu an ödeme bekleyen açık adisyon yok</h3>
        <p class="muted">Kasada ürünleri seçip "Açık Adisyona Al" butonuna dokunarak müşterinin hesabını açık tutabilirsiniz.</p>
      </div>`;
      return;
    }

    grid.innerHTML = state.openTabs
      .map(tab => {
        const total = calcCartRawSubtotal(tab.items);
        const itemsHtml = tab.items
          .map(
            it => `<div class="open-tab-item-line">
              <span><strong>${it.qty}×</strong> ${escapeHtml(it.name)}</span>
              <span>${formatTL(it.qty * it.unitPrice)}</span>
            </div>`
          )
          .join("");

        return `<div class="open-tab-card">
          <div class="open-tab-top">
            <div>
              <div class="open-tab-title">${escapeHtml(tab.label)}</div>
              <div class="open-tab-time">Açılış: ${escapeHtml(tab.openedAt)}</div>
            </div>
            <div class="open-tab-total">${formatTL(total)}</div>
          </div>
          <div class="open-tab-items">${itemsHtml}</div>
          ${tab.note ? `<div class="order-note-text">📝 ${escapeHtml(tab.note)}</div>` : ""}
          <div class="open-tab-actions">
            <button type="button" class="primary-btn" data-open-edit="${escapeHtml(tab.id)}">➕ Ürün Ekle / Düzenle</button>
            <button type="button" class="ghost-danger-btn" data-open-cancel="${escapeHtml(tab.id)}">🗑️ İptal Et</button>
          </div>
          <div class="open-tab-pay-row">
            <button type="button" class="pay-btn pay-cash" data-open-pay="${escapeHtml(tab.id)}" data-paytype="Nakit">💵 Nakit</button>
            <button type="button" class="pay-btn pay-card" data-open-pay="${escapeHtml(tab.id)}" data-paytype="Kart / POS">💳 Kart</button>
            <button type="button" class="pay-btn pay-iban" data-open-pay="${escapeHtml(tab.id)}" data-paytype="IBAN / Havale">🏦 IBAN</button>
          </div>
        </div>`;
      })
      .join("");
  }

  // =========================================================================
  // NUMPAD MODAL (MANUEL FİYAT & İNDİRİM)
  // =========================================================================

  function openPriceModalForManualNew(menuItem) {
    priceModalCtx = { mode: "manualNew", item: menuItem };
    numpadBuffer = "0";
    document.getElementById("priceModalTitle").textContent = "Diğer / Manuel Ürün Ekle";
    document.getElementById("customItemNameGroup").classList.remove("hidden");
    document.getElementById("customItemNameInput").value = "";
    document.getElementById("discountChipsRow").innerHTML = "";
    updateNumpadDisplay();
    openModal("priceModal");
  }

  function openPriceModalForCartItem(cartIndex) {
    const cartItem = state.cart[cartIndex];
    if (!cartItem) return;
    priceModalCtx = { mode: "overrideCart", cartIndex: cartIndex };
    numpadBuffer = String(Math.round(cartItem.unitPrice));
    document.getElementById("priceModalTitle").textContent = `${cartItem.name} — Birim Fiyat`;
    document.getElementById("customItemNameGroup").classList.add("hidden");

    const base = cartItem.listPrice || cartItem.unitPrice;
    const chips = [];
    if (base > 0) {
      chips.push({ label: `Liste (${base} ₺)`, price: base });
      if (base > 20) chips.push({ label: `-20 ₺ (${base - 20})`, price: base - 20 });
      if (base > 40) chips.push({ label: `-40 ₺ (${base - 40})`, price: base - 40 });
      if (base > 50) chips.push({ label: `-50 ₺ (${base - 50})`, price: base - 50 });
    }
    document.getElementById("discountChipsRow").innerHTML = chips
      .map(
        c =>
          `<button type="button" class="chip-btn" data-preset-price="${c.price}">${escapeHtml(c.label)}</button>`
      )
      .join("");

    updateNumpadDisplay();
    openModal("priceModal");
  }

  function updateNumpadDisplay() {
    const n = Number(numpadBuffer) || 0;
    document.getElementById("numpadDisplay").textContent = n.toLocaleString("tr-TR");
  }

  function handleNumpadKey(key) {
    if (key === "C") {
      numpadBuffer = "0";
    } else if (key === "BACK") {
      numpadBuffer = numpadBuffer.length > 1 ? numpadBuffer.slice(0, -1) : "0";
    } else {
      if (numpadBuffer === "0") {
        numpadBuffer = key;
      } else if (numpadBuffer.length < 6) {
        numpadBuffer += key;
      }
    }
    updateNumpadDisplay();
  }

  function confirmPriceModal() {
    if (!priceModalCtx) return;
    const price = Math.max(0, Number(numpadBuffer) || 0);

    if (priceModalCtx.mode === "manualNew") {
      const desc = document.getElementById("customItemNameInput").value.trim();
      state.cart.push({
        baseName: "Diğer",
        name: "Diğer",
        category: "Diğer",
        listPrice: null,
        unitPrice: price,
        qty: 1,
        isCustomManual: true,
        itemDesc: desc
      });
      if (desc) {
        const curNote = document.getElementById("orderNoteInput").value.trim();
        state.cartNote = [curNote, desc].filter(Boolean).join(", ");
        document.getElementById("orderNoteInput").value = state.cartNote;
      }
    } else if (priceModalCtx.mode === "overrideCart") {
      const target = state.cart[priceModalCtx.cartIndex];
      if (target) {
        target.unitPrice = price;
      }
    }

    closeModal("priceModal");
    renderProducts();
    renderCart();
  }

  // =========================================================================
  // SİPARİŞLER EKRANI (DÜZENLE / ÖDEME DEĞİŞTİR / SİL)
  // =========================================================================

  function renderOrdersScreen() {
    document.getElementById("ordersDateInput").value = state.ordersViewDate;

    // Ödeme filtre butonları
    const allFilters = ["Tümü", ...PAYMENT_TYPES];
    document.getElementById("ordersFilterBar").innerHTML = allFilters
      .map(f => {
        const active = state.ordersPaymentFilter === f ? "active" : "";
        return `<button type="button" class="cat-pill ${active}" data-order-filter="${escapeHtml(f)}">${escapeHtml(f)}</button>`;
      })
      .join("");

    const dayOrders = getOrdersForDate(state.ordersViewDate)
      .slice()
      .sort((a, b) => (Number(b.orderNo) || 0) - (Number(a.orderNo) || 0));

    const q = state.ordersSearchQuery.toLowerCase().trim();
    const filtered = dayOrders.filter(ord => {
      if (state.ordersPaymentFilter !== "Tümü" && ord.paymentType !== state.ordersPaymentFilter) {
        return false;
      }
      if (!q) return true;
      const inNo = String(ord.orderNo).includes(q);
      const inNote = String(ord.note || "").toLowerCase().includes(q);
      const inItems = ord.items.some(it => it.name.toLowerCase().includes(q));
      return inNo || inNote || inItems;
    });

    const listEl = document.getElementById("ordersList");
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="report-card" style="text-align:center; padding: 32px;">
        <div style="font-size:34px; margin-bottom:6px;">🧾</div>
        <h3>${formatTrDateShort(state.ordersViewDate)} tarihinde gösterilecek sipariş bulunamadı</h3>
        <p class="muted small">Tarihi değiştirebilir veya E-Tablo bağlıysa "Yenile" butonuna basabilirsiniz.</p>
      </div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map(ord => {
        const itemsSummary = ord.items
          .map(it => `${it.qty}× ${it.name}`)
          .join(", ");

        let syncText = "📱 Yerel";
        if (state.settings.scriptUrl) {
          syncText = ord.synced ? "✓ E-Tabloda" : "⏳ Senkron Bekliyor";
        }

        return `<div class="order-card">
          <div class="order-main">
            <div class="order-top-row">
              <span class="order-no-badge">#${ord.orderNo}</span>
              ${ord.time ? `<span class="order-time">🕒 ${escapeHtml(ord.time)}</span>` : ""}
              <span class="pay-tag" data-pay="${escapeHtml(ord.paymentType)}">${escapeHtml(ord.paymentType)}</span>
              <span class="sync-tag">${syncText}</span>
            </div>
            <div class="order-items-text">${escapeHtml(itemsSummary)}</div>
            ${ord.note ? `<div class="order-note-text">📝 ${escapeHtml(ord.note)}</div>` : ""}
          </div>
          <div class="order-right">
            <div class="order-total-val">${formatTL(ord.total)}</div>
            <div class="order-btn-group">
              <button type="button" class="small-btn" data-change-pay="${escapeHtml(ord.id)}">💳 Ödeme</button>
              <button type="button" class="small-btn" data-edit-order="${escapeHtml(ord.id)}">✏️ Düzenle</button>
              <button type="button" class="ghost-danger-btn" data-delete-order="${escapeHtml(ord.id)}">Sil</button>
            </div>
          </div>
        </div>`;
      })
      .join("");
  }

  function openPaymentChangeModal(dateIso, orderId) {
    const list = getOrdersForDate(dateIso);
    const ord = list.find(o => o.id === orderId);
    if (!ord) return;
    paymentChangeOrderCtx = { date: dateIso, orderId: orderId };
    document.getElementById("paymentChangeTitle").textContent =
      `Sipariş #${ord.orderNo} — Ödeme Tipi (${ord.paymentType})`;
    openModal("paymentChangeModal");
  }

  function applyPaymentTypeChange(newPaymentType) {
    if (!paymentChangeOrderCtx) return;
    const list = getOrdersForDate(paymentChangeOrderCtx.date);
    const ord = list.find(o => o.id === paymentChangeOrderCtx.orderId);
    if (!ord) return;

    ord.paymentType = newPaymentType;
    ord.items.forEach(it => {
      it.lineTotal = newPaymentType === "İkram" ? 0 : it.qty * it.unitPrice;
    });
    ord.total = newPaymentType === "İkram" ? 0 : ord.items.reduce((s, i) => s + i.lineTotal, 0);
    ord.synced = false;

    closeModal("paymentChangeModal");
    enqueueUpsertOrder(ord);
    saveState();
    renderAll();
    flushSyncQueue();
    showToast(`Sipariş #${ord.orderNo} ödeme tipi "${newPaymentType}" olarak güncellendi.`);
  }

  function loadCompletedOrderIntoCart(dateIso, orderId) {
    const ord = getOrdersForDate(dateIso).find(o => o.id === orderId);
    if (!ord) return;
    state.cart = ord.items.map(it => {
      const menuMatch = state.menu.find(m => m.name === it.name);
      return {
        baseName: it.name,
        name: it.name,
        category: it.category,
        listPrice: menuMatch && menuMatch.price !== null ? menuMatch.price : it.unitPrice,
        unitPrice: it.unitPrice,
        qty: it.qty,
        isCustomManual: it.name === "Diğer"
      };
    });
    state.cartNote = ord.note || "";
    state.activeMode = {
      type: "editOrder",
      orderId: ord.id,
      date: ord.date,
      orderNo: ord.orderNo,
      paymentType: ord.paymentType,
      time: ord.time
    };
    document.getElementById("orderNoteInput").value = state.cartNote;
    switchTab("pos");
  }

  function deleteCompletedOrder(dateIso, orderId) {
    const list = getOrdersForDate(dateIso);
    const ord = list.find(o => o.id === orderId);
    if (!ord) return;
    if (!confirm(`Sipariş #${ord.orderNo} (${formatTL(ord.total)}) kaydını silmek istediğinize emin misiniz?`)) {
      return;
    }
    state.ordersByDate[dateIso] = list.filter(o => o.id !== orderId);
    enqueueDeleteOrder(orderId);
    saveState();
    renderAll();
    flushSyncQueue();
    showToast(`Sipariş #${ord.orderNo} silindi.`);
  }

  // =========================================================================
  // GÜN SONU RAPORU (TEK GÜN İNCELEME + TÜM GÜNLER GEÇMİŞİ)
  // =========================================================================

  function computeDayReport(dateIso) {
    const orders = getOrdersForDate(dateIso);
    const orderCount = orders.length;
    let itemCount = 0;
    let totalRevenue = 0;
    let ikramItems = 0;
    let ikramOrders = 0;
    let ikramMenuValue = 0;
    let maxOrder = null;

    const byPayment = {
      "Nakit": 0,
      "Kart / POS": 0,
      "IBAN / Havale": 0,
      "Online / Paket": 0,
      "İkram": 0
    };

    const paymentOrderCounts = {
      "Nakit": 0,
      "Kart / POS": 0,
      "IBAN / Havale": 0,
      "Online / Paket": 0,
      "İkram": 0
    };

    const hourly = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      orders: 0,
      items: 0,
      revenue: 0
    }));
    let ordersWithTimeCount = 0;

    const byCategory = {};
    CATEGORY_ORDER.forEach(c => {
      byCategory[c] = { category: c, qty: 0, revenue: 0 };
    });

    const byProduct = {};
    state.menu.forEach(m => {
      byProduct[m.name] = {
        name: m.name,
        category: m.category,
        qty: 0,
        revenue: 0
      };
    });

    orders.forEach(ord => {
      const rev = Number(ord.total) || 0;
      totalRevenue += rev;
      if (byPayment[ord.paymentType] === undefined) byPayment[ord.paymentType] = 0;
      byPayment[ord.paymentType] += rev;

      if (paymentOrderCounts[ord.paymentType] === undefined) paymentOrderCounts[ord.paymentType] = 0;
      paymentOrderCounts[ord.paymentType] += 1;

      if (ord.paymentType === "İkram") {
        ikramOrders += 1;
      } else if (!maxOrder || rev > maxOrder.total) {
        maxOrder = { orderNo: ord.orderNo, total: rev, time: ord.time || "", itemCount: 0 };
      }

      // Saatlik analiz
      let parsedHour = null;
      if (ord.time) {
        const m = String(ord.time).trim().match(/^(\d{1,2}):(\d{2})/);
        if (m) {
          const hh = Number(m[1]);
          if (hh >= 0 && hh <= 23) parsedHour = hh;
        }
      }
      if (parsedHour !== null) {
        ordersWithTimeCount += 1;
        hourly[parsedHour].orders += 1;
        hourly[parsedHour].revenue += rev;
      }

      let ordQtySum = 0;
      ord.items.forEach(it => {
        const q = Number(it.qty) || 0;
        const unitP = Number(it.unitPrice) || 0;
        const lineRev = ord.paymentType === "İkram" ? 0 : (it.lineTotal !== undefined ? Number(it.lineTotal) : q * unitP);
        itemCount += q;
        ordQtySum += q;

        if (parsedHour !== null) {
          hourly[parsedHour].items += q;
        }

        if (ord.paymentType === "İkram") {
          ikramItems += q;
          const menuFallback = state.menu.find(m => m.name === it.name);
          const refPrice = unitP > 0 ? unitP : (menuFallback && menuFallback.price ? Number(menuFallback.price) : 0);
          ikramMenuValue += q * refPrice;
        }

        const cat = it.category || "Diğer";
        if (!byCategory[cat]) byCategory[cat] = { category: cat, qty: 0, revenue: 0 };
        byCategory[cat].qty += q;
        byCategory[cat].revenue += lineRev;

        if (!byProduct[it.name]) {
          byProduct[it.name] = { name: it.name, category: cat, qty: 0, revenue: 0 };
        }
        byProduct[it.name].qty += q;
        byProduct[it.name].revenue += lineRev;
      });

      if (maxOrder && maxOrder.orderNo === ord.orderNo && ord.paymentType !== "İkram") {
        maxOrder.itemCount = ordQtySum;
      }
    });

    return {
      date: dateIso,
      orderCount,
      itemCount,
      totalRevenue,
      avgOrder: orderCount > 0 ? totalRevenue / orderCount : 0,
      byPayment,
      paymentOrderCounts,
      ikramItems,
      ikramOrders,
      ikramMenuValue,
      maxOrder,
      hourly,
      ordersWithTimeCount,
      categories: Object.values(byCategory),
      products: Object.values(byProduct)
    };
  }

  function computeAllDailySummaries() {
    const map = {};

    // Önce E-Tablodan gelen özetleri ekle
    state.remoteDailySummaries.forEach(rs => {
      map[rs.date] = {
        date: rs.date,
        orderCount: Number(rs.orderCount) || 0,
        itemCount: Number(rs.itemCount) || 0,
        totalRevenue: Number(rs.totalRevenue) || 0,
        byPayment: rs.byPayment || {}
      };
    });

    // Yerelde sipariş listesi yüklü olan günlerde yerel güncel hesabı kullan
    Object.keys(state.ordersByDate).forEach(dateIso => {
      const list = state.ordersByDate[dateIso];
      if (list && list.length > 0) {
        const rep = computeDayReport(dateIso);
        map[dateIso] = {
          date: dateIso,
          orderCount: rep.orderCount,
          itemCount: rep.itemCount,
          totalRevenue: rep.totalRevenue,
          byPayment: rep.byPayment
        };
      }
    });

    return Object.values(map).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  function renderReportScreen() {
    const dateIso = state.reportViewDate;
    document.getElementById("reportDateInput").value = dateIso;
    document.getElementById("reportHumanDate").textContent = formatTrDateLong(dateIso);

    const rep = computeDayReport(dateIso);

    document.getElementById("kpiTotalRevenue").textContent = formatTL(rep.totalRevenue);
    document.getElementById("kpiOrderCount").textContent = String(rep.orderCount);
    document.getElementById("kpiItemCount").textContent = String(rep.itemCount);
    document.getElementById("kpiAvgOrder").textContent = formatTL(Math.round(rep.avgOrder));

    document.getElementById("kpiPayCash").textContent = formatTL(rep.byPayment["Nakit"] || 0);
    document.getElementById("kpiPayCard").textContent = formatTL(rep.byPayment["Kart / POS"] || 0);
    document.getElementById("kpiPayIban").textContent = formatTL(rep.byPayment["IBAN / Havale"] || 0);
    document.getElementById("kpiPayOnline").textContent = formatTL(rep.byPayment["Online / Paket"] || 0);
    document.getElementById("kpiPayIkram").textContent = `${rep.ikramItems} adet`;

    // Yeni Görsel Grafikler ve Akıllı İçgörüler
    const summaries = computeAllDailySummaries();
    renderInsightsStrip(rep);
    renderCategoryDonut(rep);
    renderPaymentDonut(rep);
    renderHourlyChart(rep);
    renderTopProductsChart(rep);
    renderDailyTrendChart(summaries, dateIso);

    // Kategori tablosu
    const catBody = document.getElementById("categoryReportBody");
    catBody.innerHTML = rep.categories
      .map(c => {
        const pct = rep.totalRevenue > 0 ? (c.revenue / rep.totalRevenue) * 100 : 0;
        return `<tr>
          <td><strong>${escapeHtml(c.category)}</strong></td>
          <td class="num">${c.qty}</td>
          <td class="num">${formatTL(c.revenue)}</td>
          <td class="num">
            <div class="bar-wrap">
              <span>%${pct.toFixed(1)}</span>
              <div class="mini-bar"><div class="mini-bar-fill" style="width:${Math.min(100, pct)}%"></div></div>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    document.getElementById("categoryReportFoot").innerHTML = `<tr>
      <td>TOPLAM</td>
      <td class="num">${rep.itemCount}</td>
      <td class="num">${formatTL(rep.totalRevenue)}</td>
      <td class="num">%100</td>
    </tr>`;

    // Ürün tablosu
    const prodList = rep.products
      .filter(p => state.showZeroProducts || p.qty > 0)
      .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty);

    const prodBody = document.getElementById("productReportBody");
    if (prodList.length === 0) {
      prodBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:18px;" class="muted">Bu tarihte henüz ürün satışı yok.</td></tr>`;
    } else {
      prodBody.innerHTML = prodList
        .map(p => {
          const pct = rep.totalRevenue > 0 ? (p.revenue / rep.totalRevenue) * 100 : 0;
          return `<tr>
            <td><strong>${escapeHtml(p.name)}</strong></td>
            <td>${escapeHtml(p.category)}</td>
            <td class="num">${p.qty}</td>
            <td class="num">${formatTL(p.revenue)}</td>
            <td class="num">%${pct.toFixed(1)}</td>
          </tr>`;
        })
        .join("");
    }

    // Tüm günler geçmişi
    const histBody = document.getElementById("dailyHistoryBody");
    if (summaries.length === 0) {
      histBody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:16px;" class="muted">Henüz kayıtlı gün bulunmuyor.</td></tr>`;
    } else {
      histBody.innerHTML = summaries
        .map(s => {
          const isSelected = s.date === dateIso ? "selected-day-row" : "";
          const bp = s.byPayment || {};
          return `<tr class="${isSelected}" data-inspect-date="${escapeHtml(s.date)}">
            <td><strong>${formatTrDateShort(s.date)}</strong></td>
            <td class="num">${s.orderCount}</td>
            <td class="num">${s.itemCount}</td>
            <td class="num">${formatTL(bp["Nakit"] || 0)}</td>
            <td class="num">${formatTL(bp["Kart / POS"] || 0)}</td>
            <td class="num">${formatTL(bp["IBAN / Havale"] || 0)}</td>
            <td class="num">${formatTL(bp["Online / Paket"] || 0)}</td>
            <td class="num"><strong>${formatTL(s.totalRevenue)}</strong></td>
            <td class="num"><button type="button" class="small-btn" data-inspect-date="${escapeHtml(s.date)}">İncele</button></td>
          </tr>`;
        })
        .join("");
    }
  }

  function buildSvgDonutHtml(segments, centerTopText, centerMainText) {
    const r = 54;
    const circumference = 2 * Math.PI * r;
    const total = segments.reduce((s, seg) => s + (Number(seg.value) || 0), 0);

    if (total <= 0) {
      return `<div class="donut-svg-wrap">
        <svg class="donut-svg" viewBox="0 0 140 140">
          <circle cx="70" cy="70" r="${r}" fill="none" stroke="var(--border)" stroke-width="20"></circle>
        </svg>
        <div class="donut-center-label">
          <span class="donut-center-top">${escapeHtml(centerTopText)}</span>
          <span class="donut-center-val">0 ₺</span>
        </div>
      </div>`;
    }

    let accOffset = 0;
    const activeSegs = segments.filter(s => s.value > 0);
    const gapPx = activeSegs.length > 1 ? 2.2 : 0;

    const circles = activeSegs
      .map(seg => {
        const ratio = seg.value / total;
        const arcLen = Math.max(0, ratio * circumference - gapPx);
        const dashArray = `${arcLen.toFixed(2)} ${(circumference - arcLen).toFixed(2)}`;
        const dashOffset = (-accOffset).toFixed(2);
        accOffset += ratio * circumference;
        return `<circle
          cx="70"
          cy="70"
          r="${r}"
          fill="none"
          stroke="${seg.color}"
          stroke-width="20"
          stroke-dasharray="${dashArray}"
          stroke-dashoffset="${dashOffset}"
        ></circle>`;
      })
      .join("");

    return `<div class="donut-svg-wrap">
      <svg class="donut-svg" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="var(--surface-alt)" stroke-width="20"></circle>
        ${circles}
      </svg>
      <div class="donut-center-label">
        <span class="donut-center-top">${escapeHtml(centerTopText)}</span>
        <span class="donut-center-val">${escapeHtml(centerMainText)}</span>
      </div>
    </div>`;
  }

  function renderInsightsStrip(rep) {
    const el = document.getElementById("insightsStrip");
    if (rep.orderCount === 0) {
      el.innerHTML = "";
      return;
    }

    const byQty = rep.products.filter(p => p.qty > 0).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue);
    const byRev = rep.products.filter(p => p.revenue > 0).sort((a, b) => b.revenue - a.revenue || b.qty - a.qty);

    const topQtyProd = byQty[0];
    const topRevProd = byRev[0];

    // En yoğun saat
    let peakHourObj = null;
    rep.hourly.forEach(h => {
      if (h.orders > 0 && (!peakHourObj || h.revenue > peakHourObj.revenue || (h.revenue === peakHourObj.revenue && h.orders > peakHourObj.orders))) {
        peakHourObj = h;
      }
    });

    // Burger yan ürün & içecek eşleşme oranı
    const burgerCat = rep.categories.find(c => c.category === "Burgerler");
    const saladCat = rep.categories.find(c => c.category === "Salatalar");
    const friesCat = rep.categories.find(c => c.category === "Patatesler");
    const drinkCat = rep.categories.find(c => c.category === "İçecekler");

    const mainCount = (burgerCat ? burgerCat.qty : 0) + (saladCat ? saladCat.qty : 0);
    const friesQty = friesCat ? friesCat.qty : 0;
    const drinkQty = drinkCat ? drinkCat.qty : 0;
    const friesRate = mainCount > 0 ? Math.round((friesQty / mainCount) * 100) : 0;
    const drinkRate = mainCount > 0 ? Math.round((drinkQty / mainCount) * 100) : 0;

    const topQtyShare = topQtyProd && rep.itemCount > 0 ? Math.round((topQtyProd.qty / rep.itemCount) * 100) : 0;
    const topRevShare = topRevProd && rep.totalRevenue > 0 ? Math.round((topRevProd.revenue / rep.totalRevenue) * 100) : 0;

    const peakText = peakHourObj
      ? `${String(peakHourObj.hour).padStart(2, "0")}:00 – ${String(peakHourObj.hour).padStart(2, "0")}:59`
      : (rep.maxOrder ? `Sipariş #${rep.maxOrder.orderNo}` : "—");
    const peakSub = peakHourObj
      ? `${peakHourObj.orders} sipariş • ${formatTL(peakHourObj.revenue)}${rep.maxOrder ? ` (Rekor: #${rep.maxOrder.orderNo} ${formatTL(rep.maxOrder.total)})` : ""}`
      : (rep.maxOrder ? `En yüksek tek adisyon: ${formatTL(rep.maxOrder.total)}` : "Saat bilgisi yok");

    el.innerHTML = `
      <div class="insight-card">
        <span class="insight-tag">🥇 Adet Lideri</span>
        <span class="insight-main">${topQtyProd ? escapeHtml(topQtyProd.name) : "—"}</span>
        <span class="insight-sub">${topQtyProd ? `${topQtyProd.qty} adet satıldı (ürünlerin %${topQtyShare}'i)` : "Satış yok"}</span>
      </div>
      <div class="insight-card">
        <span class="insight-tag">💎 Ciro Şampiyonu</span>
        <span class="insight-main">${topRevProd ? escapeHtml(topRevProd.name) : "—"}</span>
        <span class="insight-sub">${topRevProd ? `${formatTL(topRevProd.revenue)} (%${topRevShare} ciro payı)` : "Ciro yok"}</span>
      </div>
      <div class="insight-card">
        <span class="insight-tag">🔥 Pik Saat &amp; Rekor</span>
        <span class="insight-main">${escapeHtml(peakText)}</span>
        <span class="insight-sub">${escapeHtml(peakSub)}</span>
      </div>
      <div class="insight-card">
        <span class="insight-tag">🍟 Yan Ürün &amp; İçecek Eşleşmesi</span>
        <span class="insight-main">${mainCount} Ana Ürün (Burger/Salata)</span>
        <div class="attach-pills">
          <span class="attach-pill">🍟 %${friesRate} Patates (${friesQty})</span>
          <span class="attach-pill">🥤 %${drinkRate} İçecek (${drinkQty})</span>
        </div>
      </div>
    `;
  }

  function renderCategoryDonut(rep) {
    const wrap = document.getElementById("categoryDonutWrap");
    const segments = rep.categories.map(c => ({
      name: c.category,
      qty: c.qty,
      value: c.revenue,
      color: CATEGORY_COLORS[c.category] || "#8f4b37"
    }));

    const activeCount = segments.filter(s => s.value > 0 || s.qty > 0).length;
    const svgHtml = buildSvgDonutHtml(
      segments,
      activeCount > 0 ? `${activeCount} Kategori` : "Veri Yok",
      formatTL(rep.totalRevenue)
    );

    const legendRows = segments
      .filter(s => s.value > 0 || s.qty > 0)
      .sort((a, b) => b.value - a.value)
      .map(s => {
        const pct = rep.totalRevenue > 0 ? ((s.value / rep.totalRevenue) * 100).toFixed(1) : "0.0";
        return `<div class="legend-row">
          <div class="legend-left">
            <span class="legend-dot" style="background:${s.color}"></span>
            <span class="legend-name">${escapeHtml(s.name)}</span>
            <span class="legend-meta">(${s.qty} ad.)</span>
          </div>
          <div class="legend-right">
            ${formatTL(s.value)}<span class="legend-pct">%${pct}</span>
          </div>
        </div>`;
      })
      .join("");

    wrap.innerHTML = `
      ${svgHtml}
      <div class="donut-legend">
        ${legendRows || `<div class="muted small">Bu tarihte henüz kategori satışı bulunmuyor.</div>`}
      </div>
    `;
  }

  function renderPaymentDonut(rep) {
    const wrap = document.getElementById("paymentDonutWrap");
    const paidMethods = ["Nakit", "Kart / POS", "IBAN / Havale", "Online / Paket"];
    const segments = paidMethods.map(m => ({
      name: m,
      orders: rep.paymentOrderCounts[m] || 0,
      value: rep.byPayment[m] || 0,
      color: PAYMENT_COLORS[m] || "#576574"
    }));

    const paidOrdersTotal = segments.reduce((s, x) => s + x.orders, 0);
    const svgHtml = buildSvgDonutHtml(
      segments,
      `${paidOrdersTotal} Ücretli`,
      formatTL(rep.totalRevenue)
    );

    const legendRows = segments
      .map(s => {
        const pct = rep.totalRevenue > 0 ? ((s.value / rep.totalRevenue) * 100).toFixed(1) : "0.0";
        return `<div class="legend-row">
          <div class="legend-left">
            <span class="legend-dot" style="background:${s.color}"></span>
            <span class="legend-name">${escapeHtml(s.name)}</span>
            <span class="legend-meta">(${s.orders} sip.)</span>
          </div>
          <div class="legend-right">
            ${formatTL(s.value)}<span class="legend-pct">%${pct}</span>
          </div>
        </div>`;
      })
      .join("");

    const ikramBox = `<div class="ikram-callout-box">
      <span>🎁 İkram: ${rep.ikramOrders} sipariş (${rep.ikramItems} ürün)</span>
      <span>Menü Değeri: ${formatTL(rep.ikramMenuValue)}</span>
    </div>`;

    wrap.innerHTML = `
      ${svgHtml}
      <div class="donut-legend">
        ${legendRows}
        ${ikramBox}
      </div>
    `;
  }

  function renderHourlyChart(rep) {
    const wrap = document.getElementById("hourlyChartWrap");
    const sub = document.getElementById("hourlyPeakSubtitle");
    const mode = state.hourlyChartMode; // "revenue" | "orders"

    document.querySelectorAll("#hourlyMetricSwitch .seg-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.hourlyMode === mode);
    });

    if (rep.ordersWithTimeCount === 0) {
      sub.textContent = "Saat damgalı sipariş bekleniyor";
      wrap.innerHTML = `<div class="chart-empty-note">Bu tarihteki siparişlerde saat kaydı bulunmuyor. iPad POS'tan girilen yeni siparişlere saat otomatik eklenir.</div>`;
      return;
    }

    // Aktif saat aralığını belirle (varsayılan 12:00 - 22:00, daha erken/geç satış varsa genişlet)
    let minH = 12;
    let maxH = 22;
    rep.hourly.forEach(h => {
      if (h.orders > 0) {
        if (h.hour < minH) minH = h.hour;
        if (h.hour > maxH) maxH = h.hour;
      }
    });

    const visibleHours = rep.hourly.slice(minH, maxH + 1);
    let maxVal = 0;
    let peakHour = -1;
    visibleHours.forEach(h => {
      const v = mode === "revenue" ? h.revenue : h.orders;
      if (v > maxVal) {
        maxVal = v;
        peakHour = h.hour;
      }
    });

    if (peakHour >= 0 && maxVal > 0) {
      const pk = rep.hourly[peakHour];
      sub.textContent = `🔥 En yoğun dilim: ${String(peakHour).padStart(2, "0")}:00 (${pk.orders} sipariş • ${formatTL(pk.revenue)})`;
    } else {
      sub.textContent = "Saat dilimlerine göre satış temposu";
    }

    wrap.innerHTML = visibleHours
      .map(h => {
        const val = mode === "revenue" ? h.revenue : h.orders;
        const heightPct = maxVal > 0 ? Math.max(val > 0 ? 7 : 0, (val / maxVal) * 100) : 0;
        const isPeak = h.hour === peakHour && val > 0;
        const topLabel = val > 0
          ? (mode === "revenue" ? `${Math.round(val).toLocaleString("tr-TR")}₺` : `${val}`)
          : "";
        return `<div class="hour-col ${isPeak ? "is-peak" : ""}" data-hour-info="${h.hour}">
          <span class="hour-val-top">${isPeak ? "🔥 " : ""}${escapeHtml(topLabel)}</span>
          <div class="hour-bar-track">
            <div class="hour-bar-fill ${val === 0 ? "zero" : ""}" style="height:${heightPct}%"></div>
          </div>
          <span class="hour-label">${String(h.hour).padStart(2, "0")}</span>
        </div>`;
      })
      .join("");
  }

  function renderTopProductsChart(rep) {
    const wrap = document.getElementById("topProductsChartWrap");
    const sold = rep.products
      .filter(p => p.qty > 0)
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 8);

    if (sold.length === 0) {
      wrap.innerHTML = `<div class="chart-empty-note">Bu tarihte henüz ürün satışı yok.</div>`;
      return;
    }

    const maxQty = sold[0].qty || 1;
    const medals = ["🥇", "🥈", "🥉"];

    wrap.innerHTML = sold
      .map((p, idx) => {
        const rankBadge = idx < 3 ? medals[idx] : `${idx + 1}.`;
        const widthPct = Math.max(8, (p.qty / maxQty) * 100);
        const color = CATEGORY_COLORS[p.category] || "#8f4b37";
        return `<div class="podium-row">
          <div class="podium-top">
            <span class="podium-rank-name">
              <span>${rankBadge}</span>
              <span>${escapeHtml(p.name)}</span>
            </span>
            <span class="podium-stats">
              <span class="podium-qty-badge">${p.qty} adet</span>
              <span>${formatTL(p.revenue)}</span>
            </span>
          </div>
          <div class="podium-track">
            <div class="podium-fill" style="width:${widthPct}%; background:${color};"></div>
          </div>
        </div>`;
      })
      .join("");
  }

  function renderDailyTrendChart(summaries, selectedDateIso) {
    const wrap = document.getElementById("dailyTrendChartWrap");
    const sub = document.getElementById("dailyTrendSubtitle");

    if (!summaries || summaries.length === 0) {
      wrap.innerHTML = `<div class="chart-empty-note">Günlük trend grafiği için henüz kayıtlı iş günü bulunmuyor.</div>`;
      return;
    }

    // Son 14 iş gününü eskiden yeniye (soldan sağa) sırala
    const recent = summaries.slice(0, 14).reverse();
    const maxRev = Math.max(...recent.map(d => Number(d.totalRevenue) || 0), 1);
    const avgRev = recent.reduce((s, d) => s + (Number(d.totalRevenue) || 0), 0) / recent.length;
    const avgBottomPx = 28 + Math.round((avgRev / maxRev) * 132);

    sub.textContent = `Son ${recent.length} iş günü ortalaması: ${formatTL(Math.round(avgRev))} • Sütuna dokunarak o günü açın`;

    const avgLineHtml = recent.length > 1
      ? `<div class="trend-avg-line" style="bottom:${avgBottomPx}px">
          <span class="trend-avg-tag">Ort: ${formatTL(Math.round(avgRev))}</span>
        </div>`
      : "";

    const colsHtml = recent
      .map(d => {
        const rev = Number(d.totalRevenue) || 0;
        const hPct = maxRev > 0 ? Math.max(rev > 0 ? 6 : 0, (rev / maxRev) * 100) : 0;
        const isSel = d.date === selectedDateIso ? "selected" : "";
        const shortDate = d.date.slice(8, 10) + "." + d.date.slice(5, 7);
        return `<div class="trend-col ${isSel}" data-inspect-date="${escapeHtml(d.date)}" title="${formatTrDateShort(d.date)}: ${formatTL(rev)}">
          <span class="trend-val">${Math.round(rev).toLocaleString("tr-TR")}₺</span>
          <div class="trend-bar-wrap">
            <div class="trend-bar-fill" style="height:${hPct}%"></div>
          </div>
          <span class="trend-date">${escapeHtml(shortDate)}</span>
        </div>`;
      })
      .join("");

    wrap.innerHTML = avgLineHtml + colsHtml;
  }

  function copyWhatsappSummary() {
    const rep = computeDayReport(state.reportViewDate);
    const soldProds = rep.products
      .filter(p => p.qty > 0)
      .sort((a, b) => b.qty - a.qty)
      .map(p => `• ${p.name}: ${p.qty} adet (${formatTL(p.revenue)})`)
      .join("\n");

    const text = [
      `🍔 *BEYTUŞ BURGER & BOWL — GÜN SONU RAPORU*`,
      `📅 Tarih: ${formatTrDateShort(rep.date)}`,
      `────────────────────`,
      `💰 *Toplam Ciro:* ${formatTL(rep.totalRevenue)}`,
      `🧾 *Sipariş Sayısı:* ${rep.orderCount} (Ort: ${formatTL(Math.round(rep.avgOrder))})`,
      `📦 *Satılan Ürün:* ${rep.itemCount} adet`,
      `────────────────────`,
      `💵 Nakit: ${formatTL(rep.byPayment["Nakit"] || 0)}`,
      `💳 Kart / POS: ${formatTL(rep.byPayment["Kart / POS"] || 0)}`,
      `🏦 IBAN / Havale: ${formatTL(rep.byPayment["IBAN / Havale"] || 0)}`,
      `🛵 Online / Paket: ${formatTL(rep.byPayment["Online / Paket"] || 0)}`,
      `🎁 İkram: ${rep.ikramItems} adet`,
      soldProds ? `────────────────────\n*Ürün Dağılımı:*\n${soldProds}` : ""
    ]
      .filter(Boolean)
      .join("\n");

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("📋 Gün sonu özeti kopyalandı (WhatsApp'a yapıştırabilirsiniz)."),
        () => fallbackCopyText(text)
      );
    } else {
      fallbackCopyText(text);
    }
  }

  function fallbackCopyText(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast("📋 Gün sonu özeti kopyalandı.");
  }

  // =========================================================================
  // GOOGLE APPS SCRIPT SENKRONİZASYON (OFFLINE-SAFE QUEUE)
  // =========================================================================

  function enqueueUpsertOrder(orderObj) {
    // Aynı sipariş için bekleyen eski upsert varsa güncelle
    state.syncQueue = state.syncQueue.filter(
      q => !(q.op === "upsert" && q.order && q.order.id === orderObj.id)
    );
    state.syncQueue.push({ op: "upsert", order: JSON.parse(JSON.stringify(orderObj)) });
  }

  function enqueueDeleteOrder(orderId) {
    const hadUnsyncedOnly = state.syncQueue.some(
      q => q.op === "upsert" && q.order && q.order.id === orderId
    );
    state.syncQueue = state.syncQueue.filter(
      q => !((q.op === "upsert" && q.order && q.order.id === orderId) || (q.op === "delete" && q.orderId === orderId))
    );
    if (!hadUnsyncedOnly || state.settings.scriptUrl) {
      state.syncQueue.push({ op: "delete", orderId: orderId });
    }
  }

  async function apiPost(payload) {
    const url = (state.settings.scriptUrl || "").trim();
    if (!url) throw new Error("Script URL ayarlı değil.");
    const body = Object.assign({}, payload, { secret: state.settings.apiSecret || "" });

    // Content-Type: text/plain ile CORS OPTIONS preflight engellenir (Google Apps Script uyumluluğu)
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      redirect: "follow"
    });
    const data = await resp.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || "E-Tablo yanıt hatası.");
    }
    return data;
  }

  async function apiGet(params) {
    const base = (state.settings.scriptUrl || "").trim();
    if (!base) throw new Error("Script URL ayarlı değil.");
    const u = new URL(base);
    Object.keys(params || {}).forEach(k => u.searchParams.set(k, params[k]));
    if (state.settings.apiSecret) {
      u.searchParams.set("secret", state.settings.apiSecret);
    }
    const resp = await fetch(u.toString(), { method: "GET", redirect: "follow" });
    const data = await resp.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || "E-Tablo okuma hatası.");
    }
    return data;
  }

  async function flushSyncQueue() {
    if (!state.settings.scriptUrl || state.isSyncing || state.syncQueue.length === 0) {
      renderTopbar();
      return;
    }

    state.isSyncing = true;
    renderTopbar();

    try {
      while (state.syncQueue.length > 0) {
        const item = state.syncQueue[0];
        if (item.op === "upsert") {
          await apiPost({ action: "saveOrder", order: item.order });
          markLocalOrderSynced(item.order.date, item.order.id);
        } else if (item.op === "delete") {
          await apiPost({ action: "deleteOrder", orderId: item.orderId });
        }
        state.syncQueue.shift();
        saveState();
      }
      state.lastSyncError = "";
    } catch (err) {
      state.lastSyncError = String(err && err.message ? err.message : err);
      console.warn("Senkronizasyon ertelendi:", state.lastSyncError);
    } finally {
      state.isSyncing = false;
      saveState();
      renderAll();
    }
  }

  function markLocalOrderSynced(dateIso, orderId) {
    const list = state.ordersByDate[dateIso];
    if (!list) return;
    const found = list.find(o => o.id === orderId);
    if (found) found.synced = true;
  }

  async function bootstrapFromSheet(targetDateIso, showFeedbackToast) {
    if (!state.settings.scriptUrl) return;
    await flushSyncQueue();

    const reqDate = targetDateIso || todayIso();
    const data = await apiGet({ action: "bootstrap", date: reqDate });

    if (Array.isArray(data.menu) && data.menu.length > 0) {
      state.menu = data.menu;
    }
    if (Array.isArray(data.dailySummaries)) {
      state.remoteDailySummaries = data.dailySummaries;
    }
    if (Array.isArray(data.orders)) {
      mergeRemoteOrdersForDate(reqDate, data.orders);
    }

    state.lastSyncError = "";
    saveState();
    renderAll();
    if (showFeedbackToast) {
      showToast(`✓ "${data.sheetName || "E-Tablo"}" ile senkronize edildi.`);
    }
    return data;
  }

  async function fetchDateFromSheet(dateIso, notifyUser) {
    if (!state.settings.scriptUrl) {
      if (notifyUser) showToast("E-Tablo bağlı değil, yerel kayıtlar gösteriliyor.");
      return;
    }
    try {
      await flushSyncQueue();
      const data = await apiGet({ action: "day", date: dateIso });
      if (Array.isArray(data.dailySummaries)) {
        state.remoteDailySummaries = data.dailySummaries;
      }
      if (Array.isArray(data.orders)) {
        mergeRemoteOrdersForDate(dateIso, data.orders);
      }
      // Ayrıca E-Tablodaki Gün Sonu Özeti B5 tarihini de seçilen güne güncelle (arka planda)
      apiPost({ action: "setReportDate", date: dateIso }).catch(() => {});
      saveState();
      renderAll();
      if (notifyUser) showToast(`✓ ${formatTrDateShort(dateIso)} verileri E-Tablodan güncellendi.`);
    } catch (err) {
      if (notifyUser) showToast("E-Tablodan veri çekilemedi: " + (err.message || err));
    }
  }

  function mergeRemoteOrdersForDate(dateIso, remoteOrders) {
    // Henüz gönderilmemiş yerel siparişleri koru
    const pendingIds = new Set(
      state.syncQueue
        .filter(q => q.op === "upsert" && q.order && q.order.date === dateIso)
        .map(q => q.order.id)
    );
    const deletedIds = new Set(
      state.syncQueue.filter(q => q.op === "delete").map(q => q.orderId)
    );

    const localUnsynced = (state.ordersByDate[dateIso] || []).filter(o => pendingIds.has(o.id));
    const cleanedRemote = remoteOrders
      .filter(ro => !pendingIds.has(ro.id) && !deletedIds.has(ro.id))
      .map(ro => Object.assign({}, ro, { synced: true }));

    state.ordersByDate[dateIso] = [...cleanedRemote, ...localUnsynced].sort(
      (a, b) => (Number(a.orderNo) || 0) - (Number(b.orderNo) || 0)
    );
  }

  // =========================================================================
  // 23.12.2026 GERÇEK ÖRNEK VERİSİNİ YÜKLEME (TEST İÇİN)
  // =========================================================================

  function loadDec23SampleData() {
    const sampleDate = "2026-12-23";
    const rawOrders = [
      { no: 1, time: "13:26", pay: "IBAN / Havale", note: "Anılcan Kurt - Garanti Havale", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 2, time: "13:34", pay: "IBAN / Havale", note: "", items: [["Peynirli Salata", "Salatalar", 1, 240]] },
      { no: 3, time: "13:45", pay: "İkram", note: "Enes", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 4, time: "13:46", pay: "İkram", note: "Enes", items: [["Coca Cola", "İçecekler", 1, 100]] },
      { no: 5, time: "14:05", pay: "Nakit", note: "İçerenköy Rize sokak no 8 a 34638 pvr clinic Beyza", items: [["Tavuk Burger", "Burgerler", 2, 300], ["Ayran", "İçecekler", 2, 50]] },
      { no: 6, time: "14:22", pay: "IBAN / Havale", note: "", items: [["Tavuk Burger", "Burgerler", 2, 300]] },
      { no: 7, time: "14:40", pay: "İkram", note: "", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 8, time: "15:02", pay: "Nakit", note: "", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 9, time: "15:18", pay: "İkram", note: "Turan Yusuf", items: [["Trüf Mantarlı", "Burgerler", 1, 350], ["Su", "İçecekler", 2, 20]] },
      { no: 10, time: "15:35", pay: "Nakit", note: "", items: [["Beytuş Klasik", "Burgerler", 1, 340]] },
      { no: 11, time: "16:00", pay: "Nakit", note: "", items: [["Tavuk Burger", "Burgerler", 1, 300], ["Coca Cola", "İçecekler", 2, 100]] },
      { no: 12, time: "16:15", pay: "İkram", note: "Utkan", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 13, time: "16:40", pay: "Nakit", note: "", items: [["Cheese burger", "Burgerler", 1, 360], ["Coca Cola", "İçecekler", 1, 100], ["Çay", "İçecekler", 2, 20], ["Baharatlı Patates", "Patatesler", 1, 120]] },
      { no: 14, time: "17:05", pay: "Nakit", note: "", items: [["Baharatlı Patates", "Patatesler", 1, 120]] },
      { no: 15, time: "17:20", pay: "Nakit", note: "", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 16, time: "17:35", pay: "Nakit", note: "", items: [["Çay", "İçecekler", 2, 20]] },
      { no: 17, time: "18:00", pay: "Nakit", note: "Douro ile ödendi", items: [["Cheese burger", "Burgerler", 2, 360]] },
      { no: 18, time: "18:25", pay: "Nakit", note: "", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 19, time: "18:50", pay: "Nakit", note: "", items: [["Cheese burger", "Burgerler", 1, 360]] },
      { no: 20, time: "19:15", pay: "Nakit", note: "", items: [["Cheese burger", "Burgerler", 1, 360], ["Çay", "İçecekler", 1, 20], ["Baharatlı Patates", "Patatesler", 2, 120]] },
      { no: 21, time: "19:45", pay: "IBAN / Havale", note: "", items: [["Trüf Mantarlı", "Burgerler", 1, 350], ["100 gr Köfte", "İlaveler", 1, 180]] },
      { no: 22, time: "20:10", pay: "Nakit", note: "", items: [["Ice Tea Şeftali", "İçecekler", 1, 100]] },
      { no: 23, time: "20:35", pay: "Nakit", note: "", items: [["Trüf Mantarlı", "Burgerler", 2, 350], ["Ayran", "İçecekler", 2, 50]] },
      { no: 24, time: "21:05", pay: "Nakit", note: "Merdonun 340₺ borcu var", items: [["Baharatlı Patates", "Patatesler", 1, 100], ["Ayran", "İçecekler", 1, 40]] }
    ];

    state.ordersByDate[sampleDate] = rawOrders.map(ro => {
      const items = ro.items.map(arr => ({
        name: arr[0],
        category: arr[1],
        qty: arr[2],
        unitPrice: arr[3],
        lineTotal: ro.pay === "İkram" ? 0 : arr[2] * arr[3]
      }));
      const total = ro.pay === "İkram" ? 0 : items.reduce((s, i) => s + i.lineTotal, 0);
      return {
        id: `SAMPLE-20261223-${ro.no}`,
        date: sampleDate,
        orderNo: ro.no,
        time: ro.time,
        paymentType: ro.pay,
        note: ro.note,
        items: items,
        total: total,
        synced: false
      };
    });

    state.reportViewDate = sampleDate;
    state.ordersViewDate = sampleDate;
    saveState();
    closeModal("settingsModal");
    switchTab("report");
    showToast("📥 23.12.2026 tarihli 24 sipariş (7.870 ₺) örnek olarak yüklendi.");
  }

  // =========================================================================
  // MODAL, TAB VE TOAST YARDIMCILARI
  // =========================================================================

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-screen").forEach(sec => {
      sec.classList.toggle("active", sec.id === `tab-${tabName}`);
    });
    renderAll();
  }

  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  function showToast(message, actionLabel, actionFn) {
    const container = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<span>${escapeHtml(message)}</span>`;

    if (actionLabel && typeof actionFn === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-undo-btn";
      btn.textContent = actionLabel;
      btn.addEventListener("click", () => {
        el.remove();
        actionFn();
      });
      el.appendChild(btn);
    }

    container.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, actionLabel ? 6000 : 3200);
  }

  // =========================================================================
  // EVENT LISTENERS (OLAY DİNLEYİCİLERİ)
  // =========================================================================

  function bindEvents() {
    // Ana sekme geçişleri
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Kategori seçimi
    document.getElementById("categoryBar").addEventListener("click", e => {
      const pill = e.target.closest("[data-cat]");
      if (!pill) return;
      state.selectedCategory = pill.dataset.cat;
      renderCategories();
      renderProducts();
    });

    // Ürün butonuna tıklama
    document.getElementById("productGrid").addEventListener("click", e => {
      const tile = e.target.closest("[data-menu-idx]");
      if (!tile) return;
      handleMenuTileTap(Number(tile.dataset.menuIdx));
    });

    // Sepet satır içi kontroller (+, -, fiyat değiştir)
    document.getElementById("cartItems").addEventListener("click", e => {
      const plusBtn = e.target.closest("[data-qty-plus]");
      if (plusBtn) {
        const idx = Number(plusBtn.dataset.qtyPlus);
        if (state.cart[idx]) {
          state.cart[idx].qty += 1;
          renderProducts();
          renderCart();
        }
        return;
      }

      const minusBtn = e.target.closest("[data-qty-minus]");
      if (minusBtn) {
        const idx = Number(minusBtn.dataset.qtyMinus);
        if (state.cart[idx]) {
          state.cart[idx].qty -= 1;
          if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
          renderProducts();
          renderCart();
        }
        return;
      }

      const editPriceBtn = e.target.closest("[data-edit-price]");
      if (editPriceBtn) {
        openPriceModalForCartItem(Number(editPriceBtn.dataset.editPrice));
      }
    });

    // Not girişi ve hazır not çipleri
    document.getElementById("orderNoteInput").addEventListener("input", e => {
      state.cartNote = e.target.value;
    });

    document.getElementById("quickNoteChips").addEventListener("click", e => {
      const chip = e.target.closest("[data-note]");
      if (!chip) return;
      const input = document.getElementById("orderNoteInput");
      const cur = input.value.trim();
      const add = chip.dataset.note;
      input.value = cur ? `${cur} - ${add}` : add;
      state.cartNote = input.value;
      input.focus();
    });

    // Sepeti temizle & düzenleme modundan çık
    document.getElementById("clearCartBtn").addEventListener("click", () => {
      if (state.cart.length === 0 && state.activeMode.type === "new") return;
      clearCartToNew();
    });

    document.getElementById("exitEditModeBtn").addEventListener("click", () => {
      clearCartToNew();
    });

    // Açık adisyona al / güncelle
    document.getElementById("parkOrderBtn").addEventListener("click", handleParkButtonTap);

    // 5 Ödeme butonu
    document.querySelector(".cart-actions").addEventListener("click", e => {
      const payBtn = e.target.closest("[data-pay]");
      if (!payBtn) return;
      completeCartWithPayment(payBtn.dataset.pay);
    });

    // Açık adisyon modalı
    document.getElementById("presetSpotsGrid").addEventListener("click", e => {
      const btn = e.target.closest("[data-spot]");
      if (!btn) return;
      document.querySelectorAll(".spot-btn").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      const inp = document.getElementById("parkLabelInput");
      const cur = inp.value.trim();
      inp.value = cur && !cur.startsWith("Masa") && !cur.startsWith("Karavan") && !cur.startsWith("Paket")
        ? `${btn.dataset.spot} - ${cur}`
        : btn.dataset.spot;
    });

    document.getElementById("confirmParkBtn").addEventListener("click", confirmParkNewTab);

    // Açık adisyonlar ekranı işlemleri
    document.getElementById("goToPosFromOpenBtn").addEventListener("click", () => switchTab("pos"));
    document.getElementById("openTabsGrid").addEventListener("click", e => {
      const editBtn = e.target.closest("[data-open-edit]");
      if (editBtn) {
        loadOpenTabIntoCart(editBtn.dataset.openEdit);
        return;
      }
      const cancelBtn = e.target.closest("[data-open-cancel]");
      if (cancelBtn) {
        cancelOpenTab(cancelBtn.dataset.openCancel);
        return;
      }
      const payBtn = e.target.closest("[data-open-pay]");
      if (payBtn) {
        settleOpenTabDirectly(payBtn.dataset.openPay, payBtn.dataset.paytype);
      }
    });

    // Numpad modalı
    document.getElementById("numpadGrid").addEventListener("click", e => {
      const keyBtn = e.target.closest("[data-key]");
      if (!keyBtn) return;
      handleNumpadKey(keyBtn.dataset.key);
    });

    document.getElementById("discountChipsRow").addEventListener("click", e => {
      const chip = e.target.closest("[data-preset-price]");
      if (!chip) return;
      numpadBuffer = String(Math.max(0, Number(chip.dataset.presetPrice) || 0));
      updateNumpadDisplay();
    });

    document.getElementById("confirmPriceModalBtn").addEventListener("click", confirmPriceModal);

    // Siparişler ekranı tarih & filtreleme
    document.getElementById("ordersPrevDayBtn").addEventListener("click", () => {
      state.ordersViewDate = shiftIsoDate(state.ordersViewDate, -1);
      renderOrdersScreen();
      fetchDateFromSheet(state.ordersViewDate, false);
    });
    document.getElementById("ordersNextDayBtn").addEventListener("click", () => {
      state.ordersViewDate = shiftIsoDate(state.ordersViewDate, 1);
      renderOrdersScreen();
      fetchDateFromSheet(state.ordersViewDate, false);
    });
    document.getElementById("ordersTodayBtn").addEventListener("click", () => {
      state.ordersViewDate = todayIso();
      renderOrdersScreen();
      fetchDateFromSheet(state.ordersViewDate, false);
    });
    document.getElementById("ordersDateInput").addEventListener("change", e => {
      if (e.target.value) {
        state.ordersViewDate = e.target.value;
        renderOrdersScreen();
        fetchDateFromSheet(state.ordersViewDate, false);
      }
    });
    document.getElementById("ordersRefreshBtn").addEventListener("click", () => {
      fetchDateFromSheet(state.ordersViewDate, true);
    });
    document.getElementById("ordersSearchInput").addEventListener("input", e => {
      state.ordersSearchQuery = e.target.value;
      renderOrdersScreen();
    });
    document.getElementById("ordersFilterBar").addEventListener("click", e => {
      const btn = e.target.closest("[data-order-filter]");
      if (!btn) return;
      state.ordersPaymentFilter = btn.dataset.orderFilter;
      renderOrdersScreen();
    });

    document.getElementById("ordersList").addEventListener("click", e => {
      const payBtn = e.target.closest("[data-change-pay]");
      if (payBtn) {
        openPaymentChangeModal(state.ordersViewDate, payBtn.dataset.changePay);
        return;
      }
      const editBtn = e.target.closest("[data-edit-order]");
      if (editBtn) {
        loadCompletedOrderIntoCart(state.ordersViewDate, editBtn.dataset.editOrder);
        return;
      }
      const delBtn = e.target.closest("[data-delete-order]");
      if (delBtn) {
        deleteCompletedOrder(state.ordersViewDate, delBtn.dataset.deleteOrder);
      }
    });

    document.getElementById("changePayList").addEventListener("click", e => {
      const btn = e.target.closest("[data-newpay]");
      if (!btn) return;
      applyPaymentTypeChange(btn.dataset.newpay);
    });

    // Gün Sonu Raporu kontrolleri
    document.getElementById("reportPrevDayBtn").addEventListener("click", () => {
      state.reportViewDate = shiftIsoDate(state.reportViewDate, -1);
      renderReportScreen();
      fetchDateFromSheet(state.reportViewDate, false);
    });
    document.getElementById("reportNextDayBtn").addEventListener("click", () => {
      state.reportViewDate = shiftIsoDate(state.reportViewDate, 1);
      renderReportScreen();
      fetchDateFromSheet(state.reportViewDate, false);
    });
    document.getElementById("reportTodayBtn").addEventListener("click", () => {
      state.reportViewDate = todayIso();
      renderReportScreen();
      fetchDateFromSheet(state.reportViewDate, false);
    });
    document.getElementById("reportDateInput").addEventListener("change", e => {
      if (e.target.value) {
        state.reportViewDate = e.target.value;
        renderReportScreen();
        fetchDateFromSheet(state.reportViewDate, false);
      }
    });
    document.getElementById("refreshReportBtn").addEventListener("click", () => {
      fetchDateFromSheet(state.reportViewDate, true);
    });
    document.getElementById("copyWhatsappReportBtn").addEventListener("click", copyWhatsappSummary);
    document.getElementById("showZeroProductsToggle").addEventListener("change", e => {
      state.showZeroProducts = e.target.checked;
      renderReportScreen();
    });

    document.getElementById("hourlyMetricSwitch").addEventListener("click", e => {
      const btn = e.target.closest("[data-hourly-mode]");
      if (!btn) return;
      state.hourlyChartMode = btn.dataset.hourlyMode;
      renderReportScreen();
    });

    document.getElementById("hourlyChartWrap").addEventListener("click", e => {
      const col = e.target.closest("[data-hour-info]");
      if (!col) return;
      const h = Number(col.dataset.hourInfo);
      const rep = computeDayReport(state.reportViewDate);
      const slot = rep.hourly[h];
      if (slot) {
        const hh = String(h).padStart(2, "0");
        showToast(`🕒 ${hh}:00–${hh}:59 arası: ${slot.orders} sipariş • ${slot.items} ürün • ${formatTL(slot.revenue)}`);
      }
    });

    document.getElementById("dailyTrendChartWrap").addEventListener("click", e => {
      const col = e.target.closest("[data-inspect-date]");
      if (!col) return;
      const dt = col.dataset.inspectDate;
      state.reportViewDate = dt;
      renderReportScreen();
      fetchDateFromSheet(dt, false);
    });

    document.getElementById("dailyHistoryBody").addEventListener("click", e => {
      const rowOrBtn = e.target.closest("[data-inspect-date]");
      if (!rowOrBtn) return;
      const dt = rowOrBtn.dataset.inspectDate;
      state.reportViewDate = dt;
      renderReportScreen();
      fetchDateFromSheet(dt, false);
      document.querySelector("#tab-report .screen-container").scrollTo({ top: 0, behavior: "smooth" });
    });

    // Ayarlar & Senkronizasyon
    const openSettings = () => {
      document.getElementById("scriptUrlInput").value = state.settings.scriptUrl || "";
      document.getElementById("apiSecretInput").value = state.settings.apiSecret || "";
      document.getElementById("connectionFeedback").classList.add("hidden");
      openModal("settingsModal");
    };

    document.getElementById("openSettingsBtn").addEventListener("click", openSettings);
    document.getElementById("syncStatusBtn").addEventListener("click", () => {
      if (!state.settings.scriptUrl) {
        openSettings();
      } else {
        bootstrapFromSheet(todayIso(), true).catch(err => {
          showToast("Senkronizasyon hatası: " + (err.message || err));
        });
      }
    });

    document.getElementById("saveSettingsBtn").addEventListener("click", async () => {
      const fb = document.getElementById("connectionFeedback");
      state.settings.scriptUrl = document.getElementById("scriptUrlInput").value.trim();
      state.settings.apiSecret = document.getElementById("apiSecretInput").value.trim();
      saveState();
      renderTopbar();

      if (!state.settings.scriptUrl) {
        fb.className = "connection-feedback ok";
        fb.textContent = "Yerel mod kaydedildi (E-Tablo bağlantısı kapatıldı).";
        fb.classList.remove("hidden");
        return;
      }

      fb.className = "connection-feedback";
      fb.textContent = "E-Tabloya bağlanılıyor...";
      fb.classList.remove("hidden");

      try {
        const res = await bootstrapFromSheet(todayIso(), false);
        fb.className = "connection-feedback ok";
        fb.textContent = `✓ Bağlantı başarılı! Tablo: "${res.sheetName}" (${res.menu.length} ürün yüklendi)`;
      } catch (err) {
        fb.className = "connection-feedback err";
        fb.textContent = "Bağlantı kurulamadı: " + (err.message || err);
      }
    });

    document.getElementById("syncMenuBtn").addEventListener("click", async () => {
      if (!state.settings.scriptUrl) {
        showToast("Önce Google Apps Script URL adresini kaydedin.");
        return;
      }
      try {
        const res = await bootstrapFromSheet(todayIso(), true);
        const fb = document.getElementById("connectionFeedback");
        fb.className = "connection-feedback ok";
        fb.textContent = `✓ Menü güncellendi (${res.menu.length} ürün).`;
        fb.classList.remove("hidden");
      } catch (err) {
        showToast("Menü çekilemedi: " + (err.message || err));
      }
    });

    document.getElementById("forceSyncQueueBtn").addEventListener("click", async () => {
      await flushSyncQueue();
      showToast(
        state.syncQueue.length === 0
          ? "✓ Bekleyen tüm siparişler E-Tabloya gönderildi."
          : `${state.syncQueue.length} sipariş hala bağlantı bekliyor.`
      );
    });

    document.getElementById("toggleThemeBtn").addEventListener("click", () => {
      state.settings.darkMode = !state.settings.darkMode;
      applyTheme();
      saveState();
    });

    document.getElementById("loadSampleDec23Btn").addEventListener("click", loadDec23SampleData);

    document.getElementById("clearLocalDataBtn").addEventListener("click", () => {
      if (!confirm("iPad önbelleğindeki yerel siparişler ve açık adisyonlar temizlensin mi? (Google E-Tablodaki kayıtlarınız silinmez.)")) {
        return;
      }
      state.openTabs = [];
      state.ordersByDate = {};
      state.remoteDailySummaries = [];
      state.syncQueue = [];
      clearCartToNew();
      saveState();
      closeModal("settingsModal");
      renderAll();
      showToast("Yerel önbellek temizlendi.");
    });

    // Tüm modal kapatma butonları
    document.querySelectorAll("[data-close]").forEach(btn => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
      backdrop.addEventListener("click", e => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
    });

    // İnternet geri geldiğinde otomatik senkronizasyon
    window.addEventListener("online", () => {
      flushSyncQueue();
    });
  }

  // =========================================================================
  // BAŞLATMA (INIT)
  // =========================================================================

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  function init() {
    loadState();
    applyTheme();
    bindEvents();
    renderAll();
    registerServiceWorker();

    if (state.settings.scriptUrl) {
      bootstrapFromSheet(todayIso(), false).catch(() => {});
    }

    // Bekleyen kuyruk varsa her 20 saniyede bir sessizce tekrar dene
    setInterval(() => {
      if (state.settings.scriptUrl && state.syncQueue.length > 0 && navigator.onLine) {
        flushSyncQueue();
      }
    }, 20000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
