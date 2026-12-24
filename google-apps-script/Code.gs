/**
 * BEYTUŞ BURGER & BOWL — POS & SÜREKLİ ADİSYON BACKEND (Google Apps Script)
 *
 * Kurulum Özeti:
 * 1. Google E-Tablonuzda Uzantılar > Apps Script menüsünü açın.
 * 2. Bu kodun tamamını Code.gs içine yapıştırıp kaydedin (Ctrl+S).
 * 3. Yukarıdaki fonksiyon listesinden "kurulumYap" seçip Çalıştır'a basın (ilk seferde izin verin).
 * 4. Sağ üstten Dağıt > Yeni dağıtım > Tür: Web uygulaması:
 *      - Şu kişi olarak çalıştır: Ben (Me)
 *      - Erişimi olanlar: Herkes (Anyone)
 *    Dağıt'a basıp verilen Web Uygulaması URL'sini iPad uygulamasındaki Ayarlar ekranına yapıştırın.
 */

// İsteğe bağlı güvenlik anahtarı. Değiştirirseniz iPad uygulamasındaki Ayarlar > Gizli Anahtar alanına da aynısını yazın.
// Boş bırakırsanız ("") anahtar kontrolü yapılmaz.
const API_SECRET = "";

const SHEET_NAMES = {
  SUMMARY: "Gün Sonu Özeti",
  HISTORY: "Günlük Geçmiş",
  LOG: "Adisyon Kayıtları",
  MENU: "Fiyat Listesi",
  LEGACY_LOG: "Günlük Adisyon"
};

const DEFAULT_MENU = [
  ["Cheese burger", "Burgerler", 360],
  ["Beytuş Klasik", "Burgerler", 340],
  ["Trüf Mantarlı", "Burgerler", 350],
  ["Tavuk Burger", "Burgerler", 300],
  ["Tavuk Salata", "Salatalar", 280],
  ["Sky’s Special", "Salatalar", 350],
  ["Peynirli Salata", "Salatalar", 240],
  ["Baharatlı Patates", "Patatesler", 120],
  ["Cheddarlı Patates", "Patatesler", 180],
  ["Trüf Peynirli Patates", "Patatesler", 210],
  ["100 gr Köfte", "İlaveler", 180],
  ["100 gr Tavuk", "İlaveler", 110],
  ["Dilim Cheddar", "İlaveler", 30],
  ["Coca Cola", "İçecekler", 100],
  ["Cola Zero", "İçecekler", 100],
  ["Ice Tea Limon", "İçecekler", 100],
  ["Ice Tea Şeftali", "İçecekler", 100],
  ["Ayran", "İçecekler", 50],
  ["Su", "İçecekler", 20],
  ["Çay", "İçecekler", 20],
  ["Türk Kahvesi", "İçecekler", 70],
  ["Americano", "İçecekler", 100],
  ["Diğer", "Diğer", "Manuel"]
];

const CATEGORIES = ["Burgerler", "Salatalar", "Patatesler", "İlaveler", "İçecekler", "Diğer"];
const PAYMENT_TYPES = ["Nakit", "Kart / POS", "Online / Paket", "IBAN / Havale", "İkram"];

/**
 * E-Tablo açıldığında üst menüye "🍔 Beytuş POS" menüsünü ekler.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🍔 Beytuş POS")
    .addItem("Tabloyu ve Grafikleri Hazırla / Güncelle", "kurulumYap")
    .addItem("Sadece Grafikleri Yenile", "grafikleriOlustur")
    .addItem("Eski 'Günlük Adisyon' Sekmesini Aktar", "eskiSekmeyiAktar")
    .addToUi();
}

/**
 * Sürekli (tek dosya) E-Tablo yapısını kurar ve varsa eski 'Günlük Adisyon' verilerini koruyarak aktarır.
 */
function kurulumYap() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Europe/Istanbul";

  ensureMenuSheet_(ss);
  ensureLogSheet_(ss);

  // Eğer eski "Günlük Adisyon" sekmesi varsa ve "Adisyon Kayıtları" henüz boşsa otomatik aktar
  const logSheet = ss.getSheetByName(SHEET_NAMES.LOG);
  const legacySheet = ss.getSheetByName(SHEET_NAMES.LEGACY_LOG);
  if (legacySheet && logSheet.getLastRow() <= 6) {
    migrateLegacySheet_(ss, legacySheet, logSheet, tz);
  }

  ensureSummarySheet_(ss, tz);
  ensureHistorySheet_(ss);

  // Sekme sıralaması: Gün Sonu Özeti | Günlük Geçmiş | Adisyon Kayıtları | Fiyat Listesi
  const desiredOrder = [SHEET_NAMES.SUMMARY, SHEET_NAMES.HISTORY, SHEET_NAMES.LOG, SHEET_NAMES.MENU];
  desiredOrder.forEach((name, idx) => {
    const sh = ss.getSheetByName(name);
    if (sh) {
      ss.setActiveSheet(sh);
      ss.moveActiveSheet(idx + 1);
    }
  });
  ss.setActiveSheet(ss.getSheetByName(SHEET_NAMES.SUMMARY));
}

/**
 * Manuel tetiklenebilen eski sekme aktarma yardımcısı.
 */
function eskiSekmeyiAktar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Europe/Istanbul";
  const legacySheet = ss.getSheetByName(SHEET_NAMES.LEGACY_LOG);
  if (!legacySheet) {
    SpreadsheetApp.getUi().alert("Bu dosyada 'Günlük Adisyon' adlı eski sekme bulunamadı.");
    return;
  }
  ensureLogSheet_(ss);
  const logSheet = ss.getSheetByName(SHEET_NAMES.LOG);
  const count = migrateLegacySheet_(ss, legacySheet, logSheet, tz);
  SpreadsheetApp.getUi().alert(count + " satır 'Adisyon Kayıtları' sekmesine aktarıldı.");
}

// ============================================================================
// HTTP ENDPOINTS (iPad PWA <-> Google Sheets)
// ============================================================================

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    checkAuth_(params.secret || "");

    const action = params.action || "bootstrap";
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSheetsExistQuick_(ss);

    if (action === "ping") {
      return jsonResponse_({ ok: true, name: ss.getName(), serverTime: new Date().toISOString() });
    }

    if (action === "bootstrap") {
      const tz = ss.getSpreadsheetTimeZone() || "Europe/Istanbul";
      const requestedDate = params.date || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
      return jsonResponse_(buildBootstrapPayload_(ss, tz, requestedDate));
    }

    if (action === "day") {
      const tz = ss.getSpreadsheetTimeZone() || "Europe/Istanbul";
      const requestedDate = params.date || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
      const allData = readAllOrders_(ss, tz);
      return jsonResponse_({
        ok: true,
        date: requestedDate,
        orders: allData.orders.filter(o => o.date === requestedDate),
        dailySummaries: allData.dailySummaries
      });
    }

    return jsonResponse_({ ok: false, error: "Bilinmeyen GET action: " + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (lockErr) {
    return jsonResponse_({ ok: false, error: "Tablo şu an meşgul, lütfen tekrar deneyin." });
  }

  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const body = JSON.parse(raw);
    checkAuth_(body.secret || "");

    const action = body.action || "";
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tz = ss.getSpreadsheetTimeZone() || "Europe/Istanbul";
    ensureSheetsExistQuick_(ss);

    if (action === "saveOrder") {
      const saved = upsertOrder_(ss, tz, body.order);
      return jsonResponse_({ ok: true, order: saved });
    }

    if (action === "saveBatch") {
      const orders = Array.isArray(body.orders) ? body.orders : [];
      const results = orders.map(ord => upsertOrder_(ss, tz, ord));
      return jsonResponse_({ ok: true, count: results.length, orders: results });
    }

    if (action === "importBulkOrders") {
      const orders = Array.isArray(body.orders) ? body.orders : [];
      const imported = bulkImportOrdersFast_(ss, tz, orders);
      return jsonResponse_(Object.assign({ ok: true }, imported));
    }

    if (action === "deleteOrder") {
      const deleted = deleteOrderById_(ss, body.orderId);
      return jsonResponse_({ ok: true, deletedRows: deleted, orderId: body.orderId });
    }

    if (action === "setReportDate") {
      if (body.date) {
        const sumSheet = ss.getSheetByName(SHEET_NAMES.SUMMARY);
        if (sumSheet) {
          sumSheet.getRange("B5").setValue(isoToSheetDate_(body.date, tz)).setNumberFormat("dd.mm.yyyy");
        }
      }
      return jsonResponse_({ ok: true });
    }

    if (action === "bootstrap") {
      const requestedDate = body.date || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
      return jsonResponse_(buildBootstrapPayload_(ss, tz, requestedDate));
    }

    return jsonResponse_({ ok: false, error: "Bilinmeyen POST action: " + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

// ============================================================================
// CORE READ / WRITE OPERATIONS
// ============================================================================

function checkAuth_(providedSecret) {
  if (API_SECRET && String(API_SECRET).trim() !== "") {
    if (String(providedSecret || "").trim() !== String(API_SECRET).trim()) {
      throw new Error("Yetkisiz erişim: Gizli anahtar eşleşmiyor.");
    }
  }
}

function ensureSheetsExistQuick_(ss) {
  const tz = ss.getSpreadsheetTimeZone() || "Europe/Istanbul";
  if (!ss.getSheetByName(SHEET_NAMES.MENU)) ensureMenuSheet_(ss);
  if (!ss.getSheetByName(SHEET_NAMES.LOG)) ensureLogSheet_(ss);
  if (!ss.getSheetByName(SHEET_NAMES.SUMMARY)) ensureSummarySheet_(ss, tz);
  if (!ss.getSheetByName(SHEET_NAMES.HISTORY)) ensureHistorySheet_(ss);
}

function buildBootstrapPayload_(ss, tz, requestedDate) {
  const today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const menu = readMenu_(ss);
  const allData = readAllOrders_(ss, tz);
  const ordersForDate = allData.orders.filter(o => o.date === requestedDate);
  const todayOrders = requestedDate === today ? ordersForDate : allData.orders.filter(o => o.date === today);

  let maxTodayNo = 0;
  todayOrders.forEach(o => {
    const n = Number(o.orderNo) || 0;
    if (n > maxTodayNo) maxTodayNo = n;
  });

  return {
    ok: true,
    sheetName: ss.getName(),
    sheetUrl: ss.getUrl(),
    today: today,
    requestedDate: requestedDate,
    nextOrderNo: maxTodayNo + 1,
    menu: menu,
    orders: ordersForDate,
    dailySummaries: allData.dailySummaries
  };
}

function readMenu_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.MENU);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 6) return [];

  const values = sheet.getRange(6, 2, lastRow - 5, 3).getValues();
  const items = [];
  values.forEach((row, idx) => {
    const name = String(row[0] || "").trim();
    const category = String(row[1] || "Diğer").trim() || "Diğer";
    const rawPrice = row[2];
    if (!name) return;
    const isManual = String(rawPrice).toLowerCase().indexOf("manuel") !== -1 || name === "Diğer" || rawPrice === "";
    const price = isManual ? null : Number(rawPrice) || 0;
    items.push({
      id: "item_" + (idx + 1),
      name: name,
      category: category,
      price: price,
      isManual: isManual
    });
  });
  return items;
}

/**
 * 'Adisyon Kayıtları' sekmesindeki tüm satırları okuyup sipariş nesnelerine ve günlük özetlere dönüştürür.
 */
function readAllOrders_(ss, tz) {
  const sheet = ss.getSheetByName(SHEET_NAMES.LOG);
  if (!sheet) return { orders: [], dailySummaries: [] };

  const lastRow = sheet.getLastRow();
  if (lastRow < 7) return { orders: [], dailySummaries: [] };

  const values = sheet.getRange(7, 1, lastRow - 6, 12).getValues();
  const orderMap = {};
  const orderList = [];

  values.forEach((row, idx) => {
    const rawId = String(row[0] || "").trim();
    const rawDate = row[1];
    const orderNo = Number(row[2]) || 0;
    const rawTime = row[3];
    const productName = String(row[4] || "").trim();
    if (!productName && !rawId && !orderNo) return;

    const dateIso = cellToIsoDate_(rawDate, tz);
    if (!dateIso) return;

    const timeStr = cellToTimeStr_(rawTime, tz);
    const category = String(row[5] || "Diğer").trim() || "Diğer";
    const qty = Number(row[6]) || 1;
    const unitPrice = Number(row[7]) || 0;
    const paymentType = String(row[9] || "Nakit").trim() || "Nakit";
    const lineTotal = paymentType === "İkram" ? 0 : (row[8] !== "" && row[8] !== null ? Number(row[8]) : qty * unitPrice);
    const note = String(row[11] || "").trim();

    const key = rawId || ("MANUAL-" + dateIso + "-" + (orderNo || (idx + 1)));
    if (!orderMap[key]) {
      orderMap[key] = {
        id: key,
        date: dateIso,
        orderNo: orderNo || 1,
        time: timeStr,
        paymentType: paymentType,
        note: note,
        items: [],
        total: 0
      };
      orderList.push(orderMap[key]);
    }

    const ord = orderMap[key];
    if (!ord.note && note) ord.note = note;
    if (!ord.time && timeStr) ord.time = timeStr;
    ord.items.push({
      name: productName,
      category: category,
      qty: qty,
      unitPrice: unitPrice,
      lineTotal: lineTotal
    });
    ord.total += lineTotal;
  });

  // Günlük özetleri hesapla
  const dayMap = {};
  orderList.forEach(ord => {
    if (!dayMap[ord.date]) {
      dayMap[ord.date] = {
        date: ord.date,
        orderCount: 0,
        itemCount: 0,
        totalRevenue: 0,
        byPayment: {
          "Nakit": 0,
          "Kart / POS": 0,
          "Online / Paket": 0,
          "IBAN / Havale": 0,
          "İkram": 0
        },
        ikramItemCount: 0
      };
    }
    const d = dayMap[ord.date];
    d.orderCount += 1;
    d.totalRevenue += ord.total;
    if (d.byPayment[ord.paymentType] === undefined) {
      d.byPayment[ord.paymentType] = 0;
    }
    d.byPayment[ord.paymentType] += ord.total;

    ord.items.forEach(it => {
      d.itemCount += it.qty;
      if (ord.paymentType === "İkram") {
        d.ikramItemCount += it.qty;
      }
    });
  });

  const dailySummaries = Object.keys(dayMap)
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map(k => dayMap[k]);

  return { orders: orderList, dailySummaries: dailySummaries };
}

/**
 * Siparişi ekler veya aynı Sipariş ID zaten varsa günceller (idempotent - çevrimdışı tekrar gönderimlerde çift kayıt yapmaz).
 */
function upsertOrder_(ss, tz, order) {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    throw new Error("Geçersiz sipariş verisi: ürün listesi boş.");
  }

  const sheet = ss.getSheetByName(SHEET_NAMES.LOG);
  const dateIso = order.date || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const sheetDate = isoToSheetDate_(dateIso, tz);
  const orderId = String(order.id || ("ORD-" + new Date().getTime())).trim();
  const paymentType = String(order.paymentType || "Nakit").trim();
  const timeStr = String(order.time || Utilities.formatDate(new Date(), tz, "HH:mm")).trim();
  const note = String(order.note || "").trim();

  // Mevcut aynı ID'li satırlar varsa önce sil (ve varsa eski orderNo'yu koru)
  let existingOrderNo = null;
  const lastRow = sheet.getLastRow();
  if (lastRow >= 7) {
    const idCol = sheet.getRange(7, 1, lastRow - 6, 3).getValues();
    for (let i = idCol.length - 1; i >= 0; i--) {
      if (String(idCol[i][0] || "").trim() === orderId) {
        if (existingOrderNo === null && Number(idCol[i][2])) {
          existingOrderNo = Number(idCol[i][2]);
        }
        sheet.deleteRow(i + 7);
      }
    }
  }

  // Günlük sipariş numarasını belirle
  let orderNo = Number(order.orderNo) || existingOrderNo || 0;
  if (!orderNo) {
    orderNo = getNextOrderNoForDate_(sheet, dateIso, tz);
  }

  // Sipariş toplamını hesapla
  let orderTotal = 0;
  const preparedRows = order.items.map(item => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const lineTotal = paymentType === "İkram" ? 0 : qty * unitPrice;
    orderTotal += lineTotal;
    return {
      name: String(item.name || "Diğer").trim(),
      category: String(item.category || "Diğer").trim(),
      qty: qty,
      unitPrice: unitPrice,
      lineTotal: lineTotal,
      itemNote: String(item.note || "").trim()
    };
  });

  const rowsToWrite = preparedRows.map((it, idx) => {
    const combinedNote = [idx === 0 ? note : "", it.itemNote].filter(Boolean).join(" — ");
    return [
      orderId,
      sheetDate,
      orderNo,
      timeStr,
      it.name,
      it.category,
      it.qty,
      it.unitPrice,
      it.lineTotal,
      paymentType,
      idx === 0 ? orderTotal : "",
      combinedNote
    ];
  });

  const insertStartRow = Math.max(7, sheet.getLastRow() + 1);
  const targetRange = sheet.getRange(insertStartRow, 1, rowsToWrite.length, 12);

  // Saat sütununun (D) metin olarak kalmasını sağla
  sheet.getRange(insertStartRow, 4, rowsToWrite.length, 1).setNumberFormat("@");
  targetRange.setValues(rowsToWrite);

  // Biçimlendirmeler
  sheet.getRange(insertStartRow, 2, rowsToWrite.length, 1).setNumberFormat("dd.mm.yyyy");
  sheet.getRange(insertStartRow, 3, rowsToWrite.length, 1).setNumberFormat("0");
  sheet.getRange(insertStartRow, 7, rowsToWrite.length, 1).setNumberFormat("0");
  sheet.getRange(insertStartRow, 8, rowsToWrite.length, 2).setNumberFormat("#,##0");
  sheet.getRange(insertStartRow, 11, rowsToWrite.length, 1).setNumberFormat("#,##0");

  // Eğer bugünün siparişiyse Gün Sonu Özeti'ndeki seçili tarihi de bugüne çek
  const todayIso = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  if (dateIso === todayIso) {
    const sumSheet = ss.getSheetByName(SHEET_NAMES.SUMMARY);
    if (sumSheet) {
      sumSheet.getRange("B5").setValue(sheetDate).setNumberFormat("dd.mm.yyyy");
    }
  }

  return {
    id: orderId,
    date: dateIso,
    orderNo: orderNo,
    time: timeStr,
    paymentType: paymentType,
    total: orderTotal,
    note: note,
    items: preparedRows
  };
}

function deleteOrderById_(ss, orderId) {
  const targetId = String(orderId || "").trim();
  if (!targetId) return 0;
  const sheet = ss.getSheetByName(SHEET_NAMES.LOG);
  if (!sheet) return 0;
  const lastRow = sheet.getLastRow();
  if (lastRow < 7) return 0;

  const ids = sheet.getRange(7, 1, lastRow - 6, 1).getValues();
  let deleted = 0;
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0] || "").trim() === targetId) {
      sheet.deleteRow(i + 7);
      deleted++;
    }
  }
  return deleted;
}

function getNextOrderNoForDate_(logSheet, dateIso, tz) {
  const lastRow = logSheet.getLastRow();
  if (lastRow < 7) return 1;
  const vals = logSheet.getRange(7, 2, lastRow - 6, 2).getValues();
  let maxNo = 0;
  vals.forEach(r => {
    if (cellToIsoDate_(r[0], tz) === dateIso) {
      const n = Number(r[1]) || 0;
      if (n > maxNo) maxNo = n;
    }
  });
  return maxNo + 1;
}

// ============================================================================
// SHEET BUILDERS, COLORBLIND-SAFE VIVID THEME & MIGRATION
// ============================================================================

const CB_THEME = {
  PRIMARY: "#0052FF",      // Elektrik Kraliyet Mavisi
  PRIMARY_DARK: "#002B80", // Koyu Kobalt Lacivert
  VIOLET: "#7209B7",       // Elektrik Mor
  GOLD_BG: "#FFD60A",      // Parlak Siber Sarı (Tarih seçici vurgu)
  SOFT_BG: "#DCE8FF",      // Açık Buz Mavisi vurgu
  INK: "#091124",          // Yüksek kontrast koyu mürekkep
  CAT_COLORS: ["#FF5400", "#00B4D8", "#FFB703", "#E6007A", "#0052FF", "#7209B7"]
};

function applyCategoryAndPaymentRules_(sheet, catRanges, payRanges) {
  const rules = [];
  const catStyles = [
    { text: "Burgerler", bg: "#FF5400", fg: "#FFFFFF" },
    { text: "Salatalar", bg: "#00B4D8", fg: "#061826" },
    { text: "Patatesler", bg: "#FFB703", fg: "#091124" },
    { text: "İlaveler", bg: "#E6007A", fg: "#FFFFFF" },
    { text: "İçecekler", bg: "#0052FF", fg: "#FFFFFF" },
    { text: "Diğer", bg: "#7209B7", fg: "#FFFFFF" }
  ];
  const payStyles = [
    { text: "Nakit", bg: "#0052FF", fg: "#FFFFFF" },
    { text: "Kart / POS", bg: "#FFB703", fg: "#091124" },
    { text: "IBAN / Havale", bg: "#E6007A", fg: "#FFFFFF" },
    { text: "Online / Paket", bg: "#00C4FF", fg: "#061826" },
    { text: "İkram", bg: "#7209B7", fg: "#FFFFFF" }
  ];

  if (catRanges && catRanges.length > 0) {
    catStyles.forEach(st => {
      rules.push(
        SpreadsheetApp.newConditionalFormatRule()
          .whenTextEqualTo(st.text)
          .setBackground(st.bg)
          .setFontColor(st.fg)
          .setBold(true)
          .setRanges(catRanges)
          .build()
      );
    });
  }

  if (payRanges && payRanges.length > 0) {
    payStyles.forEach(st => {
      rules.push(
        SpreadsheetApp.newConditionalFormatRule()
          .whenTextEqualTo(st.text)
          .setBackground(st.bg)
          .setFontColor(st.fg)
          .setBold(true)
          .setRanges(payRanges)
          .build()
      );
    });
  }

  sheet.setConditionalFormatRules(rules);
}

function ensureMenuSheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAMES.MENU);
  const isNew = !sheet;
  if (isNew) {
    sheet = ss.insertSheet(SHEET_NAMES.MENU);
  }

  sheet.getRange("B2:D2").merge().setValue("BEYTUŞ BURGER & BOWL — ÜRÜN VE FİYAT LİSTESİ")
    .setFontWeight("bold").setFontSize(13).setFontColor(CB_THEME.PRIMARY);
  sheet.getRange("B3:D3").merge().setValue("Bilgi: Buradaki ürün ve fiyat değişiklikleri iPad POS uygulamasına ve raporlara yansır. Geçmiş siparişlerin fiyatları bozulmaz.")
    .setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.INK).setFontSize(10).setWrap(true);

  sheet.getRange("B5:D5").setValues([["Ürün Adı", "Kategori", "Birim Fiyat (₺)"]])
    .setBackground(CB_THEME.PRIMARY).setFontColor("#FFFFFF").setFontWeight("bold");

  if (isNew || sheet.getLastRow() < 6) {
    sheet.getRange(6, 2, DEFAULT_MENU.length, 3).setValues(DEFAULT_MENU);
    sheet.getRange(6, 4, DEFAULT_MENU.length - 1, 1).setNumberFormat("#,##0");
  }

  sheet.setColumnWidth(2, 220);
  sheet.setColumnWidth(3, 140);
  sheet.setColumnWidth(4, 130);
  sheet.setFrozenRows(5);

  applyCategoryAndPaymentRules_(sheet, [sheet.getRange("C6:C60")], []);
  return sheet;
}

function ensureLogSheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAMES.LOG);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.LOG);
  }

  sheet.getRange("A2:L2").merge().setValue("BEYTUŞ BURGER & BOWL — SÜREKLİ ADİSYON KAYITLARI")
    .setFontWeight("bold").setFontSize(14).setFontColor(CB_THEME.PRIMARY);
  sheet.getRange("A3:L3").merge().setValue("Bu sekme iPad POS uygulamasından gelen tüm siparişleri tarih bazlı sürekli olarak kaydeder. Tek bir günün raporunu görmek için 'Gün Sonu Özeti' sekmesinden tarih seçin.")
    .setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.INK).setFontSize(10);

  const headers = [[
    "Sipariş ID",
    "Tarih",
    "Sipariş No",
    "Saat",
    "Ürün Adı",
    "Kategori",
    "Adet",
    "Birim Fiyat (₺)",
    "Satır Tutarı (₺)",
    "Ödeme Tipi",
    "Sipariş Toplamı (₺)",
    "Not / Açıklama"
  ]];
  sheet.getRange("A6:L6").setValues(headers)
    .setBackground(CB_THEME.PRIMARY).setFontColor("#FFFFFF").setFontWeight("bold");

  const widths = [145, 105, 85, 70, 195, 120, 65, 115, 120, 130, 130, 260];
  widths.forEach((w, idx) => sheet.setColumnWidth(idx + 1, w));
  sheet.setFrozenRows(6);

  const maxR = Math.max(1000, sheet.getMaxRows());
  applyCategoryAndPaymentRules_(
    sheet,
    [sheet.getRange(7, 6, maxR - 6, 1)],
    [sheet.getRange(7, 10, maxR - 6, 1)]
  );
  return sheet;
}

function ensureSummarySheet_(ss, tz) {
  let sheet = ss.getSheetByName(SHEET_NAMES.SUMMARY);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.SUMMARY);
  } else {
    sheet.clear();
  }

  const menuItems = readMenu_(ss);
  const itemsToRender = menuItems.length > 0
    ? menuItems
    : DEFAULT_MENU.map(r => ({ name: r[0], category: r[1], price: r[2] }));

  // Son kayıtlı tarihi veya bugünü seçili tarih olarak ata
  let initialDateIso = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const logSheet = ss.getSheetByName(SHEET_NAMES.LOG);
  if (logSheet && logSheet.getLastRow() >= 7) {
    const lastDateVal = logSheet.getRange(logSheet.getLastRow(), 2).getValue();
    const parsed = cellToIsoDate_(lastDateVal, tz);
    if (parsed) initialDateIso = parsed;
  }

  sheet.getRange("B2:I2").merge().setValue("BEYTUŞ BURGER & BOWL — GÜN SONU ÖZETİ (TEK GÜN İNCELEME)")
    .setFontWeight("bold").setFontSize(14).setFontColor(CB_THEME.PRIMARY);
  sheet.getRange("B3:I3").merge().setValue("İpucu: B5 hücresindeki sarı tarih kutusuna çift tıklayarak takvimden istediğiniz günü seçebilir ve o günün tüm detay raporunu inceleyebilirsiniz.")
    .setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.INK).setFontSize(10);

  // Üst KPI Başlıkları
  sheet.getRange("B4:F4").setValues([[
    "Seçili Gün Tarihi",
    "Toplam Sipariş Sayısı",
    "Toplam Satılan Ürün Adedi",
    "Günlük Toplam Ciro (₺)",
    "Ortalama Sipariş Tutarı (₺)"
  ]]).setBackground(CB_THEME.PRIMARY).setFontColor("#FFFFFF").setFontWeight("bold");

  const dateCell = sheet.getRange("B5");
  dateCell.setValue(isoToSheetDate_(initialDateIso, tz))
    .setNumberFormat("dd.mm.yyyy")
    .setBackground(CB_THEME.GOLD_BG)
    .setFontColor(CB_THEME.INK)
    .setFontWeight("bold")
    .setHorizontalAlignment("center");
  const dateRule = SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build();
  dateCell.setDataValidation(dateRule);

  sheet.getRange("C5").setFormula(
    `=IF($B$5="", 0, IFERROR(COUNTUNIQUE(ARRAYFORMULA(FILTER(IF('${SHEET_NAMES.LOG}'!$A$7:$A<>"", '${SHEET_NAMES.LOG}'!$A$7:$A, "M-"&'${SHEET_NAMES.LOG}'!$C$7:$C), '${SHEET_NAMES.LOG}'!$B$7:$B=$B$5, '${SHEET_NAMES.LOG}'!$E$7:$E<>""))), 0))`
  ).setNumberFormat("0");
  sheet.getRange("D5").setFormula(
    `=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$G$7:$G, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5), 0))`
  ).setNumberFormat("0");
  sheet.getRange("E5").setFormula(
    `=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5), 0))`
  ).setNumberFormat("#,##0").setFontWeight("bold").setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.PRIMARY_DARK);
  sheet.getRange("F5").setFormula("=IFERROR(E5/C5, 0)").setNumberFormat("#,##0.00");

  // Ödeme Dağılımı (Her ödeme kanalı kendi yüksek kontrast renk başlığıyla!)
  sheet.getRange("B6").setValue("Nakit Ciro (₺)").setBackground("#0052FF").setFontColor("#FFFFFF").setFontWeight("bold");
  sheet.getRange("C6").setValue("Kart / POS Ciro (₺)").setBackground("#FFB703").setFontColor("#091124").setFontWeight("bold");
  sheet.getRange("D6").setValue("Online / Paket Ciro (₺)").setBackground("#00C4FF").setFontColor("#061826").setFontWeight("bold");
  sheet.getRange("E6").setValue("IBAN / Havale Ciro (₺)").setBackground("#E6007A").setFontColor("#FFFFFF").setFontWeight("bold");
  sheet.getRange("F6").setValue("İkram Ürün Adedi").setBackground("#7209B7").setFontColor("#FFFFFF").setFontWeight("bold");

  sheet.getRange("B7").setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$J$7:$J, "Nakit"), 0))`).setNumberFormat("#,##0").setFontWeight("bold");
  sheet.getRange("C7").setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$J$7:$J, "Kart / POS"), 0))`).setNumberFormat("#,##0").setFontWeight("bold");
  sheet.getRange("D7").setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$J$7:$J, "Online / Paket"), 0))`).setNumberFormat("#,##0").setFontWeight("bold");
  sheet.getRange("E7").setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$J$7:$J, "IBAN / Havale"), 0))`).setNumberFormat("#,##0").setFontWeight("bold");
  sheet.getRange("F7").setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$G$7:$G, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$J$7:$J, "İkram"), 0))`).setNumberFormat("0").setFontWeight("bold");

  // Kategori Bazlı Satış Özeti
  sheet.getRange("B9:F9").merge().setValue("KATEGORİ BAZLI SATIŞ ÖZETİ")
    .setFontWeight("bold").setFontColor(CB_THEME.PRIMARY_DARK).setBackground(CB_THEME.SOFT_BG);
  sheet.getRange("B10:F10").setValues([["Kategori", "Satılan Adet", "Toplam Ciro (₺)", "Ciro Payı (%)", "Görsel Pay"]])
    .setBackground(CB_THEME.PRIMARY).setFontColor("#FFFFFF").setFontWeight("bold");

  CATEGORIES.forEach((cat, idx) => {
    const r = 11 + idx;
    const barColor = CB_THEME.CAT_COLORS[idx] || CB_THEME.PRIMARY;
    sheet.getRange(r, 2).setValue(cat);
    sheet.getRange(r, 3).setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$G$7:$G, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$F$7:$F, B${r}), 0))`).setNumberFormat("0");
    sheet.getRange(r, 4).setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$F$7:$F, B${r}), 0))`).setNumberFormat("#,##0");
    sheet.getRange(r, 5).setFormula(`=IFERROR(D${r}/$D$17, 0)`).setNumberFormat("0.0%");
    sheet.getRange(r, 6).setFormula(`=IF($D$17<=0, "", SPARKLINE(D${r}, {"charttype","bar";"max",$D$17;"color1","${barColor}"}))`);
  });

  sheet.getRange("B17").setValue("TOPLAM").setFontWeight("bold");
  sheet.getRange("C17").setFormula("=SUM(C11:C16)").setNumberFormat("0").setFontWeight("bold");
  sheet.getRange("D17").setFormula("=SUM(D11:D16)").setNumberFormat("#,##0").setFontWeight("bold");
  sheet.getRange("E17").setFormula("=IFERROR(SUM(E11:E16), 0)").setNumberFormat("0.0%").setFontWeight("bold");
  sheet.getRange("B17:F17").setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.INK);

  // Ürün Bazlı Detaylı Satış Raporu
  sheet.getRange("B19:I19").merge().setValue("ÜRÜN BAZLI DETAYLI SATIŞ RAPORU")
    .setFontWeight("bold").setFontColor(CB_THEME.PRIMARY_DARK).setBackground(CB_THEME.SOFT_BG);
  sheet.getRange("B20:I20").setValues([[
    "Ürün Adı",
    "Kategori",
    "Güncel Birim Fiyat (₺)",
    "Satılan Adet",
    "Toplam Ciro (₺)",
    "Adet Payı (%)",
    "Ciro Payı (%)",
    "Görsel Ciro Barı"
  ]]).setBackground(CB_THEME.PRIMARY).setFontColor("#FFFFFF").setFontWeight("bold");

  const startRow = 21;
  const totalRow = startRow + itemsToRender.length;
  itemsToRender.forEach((_, idx) => {
    const r = startRow + idx;
    const menuRow = 6 + idx;
    sheet.getRange(r, 2).setFormula(`='${SHEET_NAMES.MENU}'!B${menuRow}`);
    sheet.getRange(r, 3).setFormula(`='${SHEET_NAMES.MENU}'!C${menuRow}`);
    sheet.getRange(r, 4).setFormula(`='${SHEET_NAMES.MENU}'!D${menuRow}`).setNumberFormat("#,##0");
    sheet.getRange(r, 5).setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$G$7:$G, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$E$7:$E, B${r}), 0))`).setNumberFormat("0");
    sheet.getRange(r, 6).setFormula(`=IF($B$5="", 0, IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, $B$5, '${SHEET_NAMES.LOG}'!$E$7:$E, B${r}), 0))`).setNumberFormat("#,##0");
    sheet.getRange(r, 7).setFormula(`=IFERROR(E${r}/$E$${totalRow}, 0)`).setNumberFormat("0.0%");
    sheet.getRange(r, 8).setFormula(`=IFERROR(F${r}/$F$${totalRow}, 0)`).setNumberFormat("0.0%");
    sheet.getRange(r, 9).setFormula(`=IF($F$${totalRow}<=0, "", SPARKLINE(F${r}, {"charttype","bar";"max",MAX($F$${startRow}:$F$${totalRow - 1});"color1","#FF5400"}))`);
  });

  sheet.getRange(totalRow, 2).setValue("GENEL TOPLAM").setFontWeight("bold");
  sheet.getRange(totalRow, 5).setFormula(`=SUM(E${startRow}:E${totalRow - 1})`).setNumberFormat("0").setFontWeight("bold");
  sheet.getRange(totalRow, 6).setFormula(`=SUM(F${startRow}:F${totalRow - 1})`).setNumberFormat("#,##0").setFontWeight("bold");
  sheet.getRange(totalRow, 7).setFormula(`=IFERROR(SUM(G${startRow}:G${totalRow - 1}), 0)`).setNumberFormat("0.0%").setFontWeight("bold");
  sheet.getRange(totalRow, 8).setFormula(`=IFERROR(SUM(H${startRow}:H${totalRow - 1}), 0)`).setNumberFormat("0.0%").setFontWeight("bold");
  sheet.getRange(totalRow, 2, 1, 8).setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.INK);

  const colWidths = [30, 210, 150, 155, 130, 155, 115, 115, 150];
  colWidths.forEach((w, i) => sheet.setColumnWidth(i + 1, w));

  applyCategoryAndPaymentRules_(
    sheet,
    [sheet.getRange("B11:B16"), sheet.getRange(startRow, 3, itemsToRender.length, 1)],
    []
  );

  buildSummaryCharts_(sheet, itemsToRender.length);
  return sheet;
}

function ensureHistorySheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAMES.HISTORY);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.HISTORY);
  } else {
    sheet.clear();
  }

  sheet.getRange("B2:J2").merge().setValue("BEYTUŞ BURGER & BOWL — GÜNLÜK CİRO GEÇMİŞİ (TÜM GÜNLER)")
    .setFontWeight("bold").setFontSize(14).setFontColor(CB_THEME.PRIMARY);
  sheet.getRange("B3:J3").merge().setValue("Kaydedilen her iş günü burada en yeniden eskiye doğru otomatik listelenir.")
    .setBackground(CB_THEME.SOFT_BG).setFontColor(CB_THEME.INK).setFontSize(10);

  sheet.getRange("B5:J5").setValues([[
    "Tarih",
    "Sipariş Sayısı",
    "Satılan Ürün",
    "Nakit (₺)",
    "Kart / POS (₺)",
    "Online / Paket (₺)",
    "IBAN / Havale (₺)",
    "İkram Adet",
    "Günlük Toplam Ciro (₺)"
  ]]).setBackground(CB_THEME.PRIMARY).setFontColor("#FFFFFF").setFontWeight("bold");

  // Ödeme başlıklarını da kendi yüksek kontrast rengiyle vurgula
  sheet.getRange("E5").setBackground("#0052FF").setFontColor("#FFFFFF");
  sheet.getRange("F5").setBackground("#FFB703").setFontColor("#091124");
  sheet.getRange("G5").setBackground("#00C4FF").setFontColor("#061826");
  sheet.getRange("H5").setBackground("#E6007A").setFontColor("#FFFFFF");
  sheet.getRange("I5").setBackground("#7209B7").setFontColor("#FFFFFF");
  sheet.getRange("J5").setBackground("#FF5400").setFontColor("#FFFFFF");

  // B6 otomatik benzersiz tarihleri sıralar
  sheet.getRange("B6").setFormula(
    `=IFERROR(SORT(UNIQUE(FILTER('${SHEET_NAMES.LOG}'!B7:B, '${SHEET_NAMES.LOG}'!B7:B<>"")), 1, FALSE), "")`
  );

  // İlk 400 iş günü için özet formülleri
  const maxDays = 400;
  const formulas = [];
  for (let i = 0; i < maxDays; i++) {
    const r = 6 + i;
    formulas.push([
      `=IF(B${r}="", "", IFERROR(COUNTUNIQUE(ARRAYFORMULA(FILTER(IF('${SHEET_NAMES.LOG}'!$A$7:$A<>"", '${SHEET_NAMES.LOG}'!$A$7:$A, "M-"&'${SHEET_NAMES.LOG}'!$C$7:$C), '${SHEET_NAMES.LOG}'!$B$7:$B=B${r}, '${SHEET_NAMES.LOG}'!$E$7:$E<>""))), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$G$7:$G, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}, '${SHEET_NAMES.LOG}'!$J$7:$J, "Nakit"), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}, '${SHEET_NAMES.LOG}'!$J$7:$J, "Kart / POS"), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}, '${SHEET_NAMES.LOG}'!$J$7:$J, "Online / Paket"), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}, '${SHEET_NAMES.LOG}'!$J$7:$J, "IBAN / Havale"), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$G$7:$G, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}, '${SHEET_NAMES.LOG}'!$J$7:$J, "İkram"), 0))`,
      `=IF(B${r}="", "", IFERROR(SUMIFS('${SHEET_NAMES.LOG}'!$I$7:$I, '${SHEET_NAMES.LOG}'!$B$7:$B, B${r}), 0))`
    ]);
  }

  sheet.getRange(6, 3, maxDays, 8).setFormulas(formulas);
  sheet.getRange(6, 2, maxDays, 1).setNumberFormat("dd.mm.yyyy");
  sheet.getRange(6, 3, maxDays, 2).setNumberFormat("0");
  sheet.getRange(6, 5, maxDays, 4).setNumberFormat("#,##0");
  sheet.getRange(6, 9, maxDays, 1).setNumberFormat("0");
  sheet.getRange(6, 10, maxDays, 1).setNumberFormat("#,##0").setFontWeight("bold");
  sheet.setFrozenRows(5);

  const widths = [30, 120, 115, 110, 125, 125, 135, 135, 100, 165];
  widths.forEach((w, i) => sheet.setColumnWidth(i + 1, w));
  buildHistoryChart_(sheet);
  return sheet;
}

/**
 * Gün Sonu Özeti ve Günlük Geçmiş sekmelerindeki gömülü Google E-Tablo grafiklerini oluşturur/yeniler.
 */
function grafikleriOlustur() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sumSheet = ss.getSheetByName(SHEET_NAMES.SUMMARY);
  const histSheet = ss.getSheetByName(SHEET_NAMES.HISTORY);
  const menuCount = Math.max(DEFAULT_MENU.length, readMenu_(ss).length);
  if (sumSheet) buildSummaryCharts_(sumSheet, menuCount);
  if (histSheet) buildHistoryChart_(histSheet);
}

function buildSummaryCharts_(sheet, productCount) {
  try {
    sheet.getCharts().forEach(c => sheet.removeChart(c));

    // 1. Kategori Bazlı Ciro Halka (Donut) Grafiği (Renk Körlüğü Dostu Patlayan Palet)
    const catChart = sheet.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(sheet.getRange("B10:B16"))
      .addRange(sheet.getRange("D10:D16"))
      .setNumHeaders(1)
      .setOption("title", "Kategori Bazlı Ciro Dağılımı (₺)")
      .setOption("pieHole", 0.45)
      .setOption("colors", CB_THEME.CAT_COLORS)
      .setOption("width", 470)
      .setOption("height", 285)
      .setPosition(4, 11, 0, 0)
      .build();
    sheet.insertChart(catChart);

    // 2. Ödeme Kanalı Sütun Grafiği
    const payChart = sheet.newChart()
      .setChartType(Charts.ChartType.COLUMN)
      .addRange(sheet.getRange("B6:E7"))
      .setTransposeRowsAndColumns(true)
      .setNumHeaders(1)
      .setOption("title", "Ödeme Yöntemine Göre Ciro (₺)")
      .setOption("legend", { position: "none" })
      .setOption("colors", ["#0052FF"])
      .setOption("width", 470)
      .setOption("height", 255)
      .setPosition(19, 11, 0, 0)
      .build();
    sheet.insertChart(payChart);

    // 3. Ürün Bazlı Yatay Ciro Grafiği
    const prodChart = sheet.newChart()
      .setChartType(Charts.ChartType.BAR)
      .addRange(sheet.getRange(20, 2, productCount + 1, 1))
      .addRange(sheet.getRange(20, 6, productCount + 1, 1))
      .setNumHeaders(1)
      .setOption("title", "Ürün Bazlı Ciro Sıralaması (₺)")
      .setOption("legend", { position: "none" })
      .setOption("colors", ["#FF5400"])
      .setOption("width", 470)
      .setOption("height", 430)
      .setPosition(33, 11, 0, 0)
      .build();
    sheet.insertChart(prodChart);
  } catch (err) {
    Logger.log("Özet grafikleri oluşturulamadı: " + err);
  }
}

function buildHistoryChart_(sheet) {
  try {
    sheet.getCharts().forEach(c => sheet.removeChart(c));
    const trendChart = sheet.newChart()
      .setChartType(Charts.ChartType.COLUMN)
      .addRange(sheet.getRange("B5:B25"))
      .addRange(sheet.getRange("J5:J25"))
      .setNumHeaders(1)
      .setOption("title", "Günlük Toplam Ciro Trendi (₺)")
      .setOption("legend", { position: "none" })
      .setOption("colors", ["#0052FF"])
      .setOption("width", 520)
      .setOption("height", 330)
      .setPosition(5, 12, 0, 0)
      .build();
    sheet.insertChart(trendChart);
  } catch (err) {
    Logger.log("Geçmiş grafiği oluşturulamadı: " + err);
  }
}

/**
 * Geçmiş günlerin siparişlerini tek bir toplu yazma işlemiyle hızlı ve tekrarsız (idempotent) aktarır.
 */
function bulkImportOrdersFast_(ss, tz, orders) {
  const sheet = ss.getSheetByName(SHEET_NAMES.LOG);
  const existingIds = new Set();
  const lastRow = sheet.getLastRow();
  if (lastRow >= 7) {
    const ids = sheet.getRange(7, 1, lastRow - 6, 1).getValues();
    ids.forEach(r => {
      const id = String(r[0] || "").trim();
      if (id) existingIds.add(id);
    });
  }

  const outRows = [];
  let addedOrders = 0;
  let skippedOrders = 0;

  orders.forEach((ord, ordIdx) => {
    if (!ord || !Array.isArray(ord.items) || ord.items.length === 0) return;
    const dateIso = ord.date || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
    const orderNo = Number(ord.orderNo) || (ordIdx + 1);
    const orderId = String(ord.id || ("IMPORT-" + dateIso.replace(/-/g, "") + "-" + orderNo)).trim();

    if (existingIds.has(orderId)) {
      skippedOrders++;
      return;
    }
    existingIds.add(orderId);
    addedOrders++;

    const sheetDate = isoToSheetDate_(dateIso, tz);
    const timeStr = String(ord.time || "").trim();
    const paymentType = String(ord.paymentType || "Nakit").trim() || "Nakit";
    const note = String(ord.note || "").trim();

    let orderTotal = 0;
    const prepared = ord.items.map(it => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
      const lineTotal = paymentType === "İkram" ? 0 : qty * unitPrice;
      orderTotal += lineTotal;
      return {
        name: String(it.name || "Diğer").trim(),
        category: String(it.category || "Diğer").trim(),
        qty: qty,
        unitPrice: unitPrice,
        lineTotal: lineTotal,
        itemNote: String(it.note || "").trim()
      };
    });

    prepared.forEach((it, idx) => {
      const combinedNote = [idx === 0 ? note : "", it.itemNote].filter(Boolean).join(" — ");
      outRows.push([
        orderId,
        sheetDate,
        orderNo,
        timeStr,
        it.name,
        it.category,
        it.qty,
        it.unitPrice,
        it.lineTotal,
        paymentType,
        idx === 0 ? orderTotal : "",
        combinedNote
      ]);
    });
  });

  if (outRows.length > 0) {
    const startRow = Math.max(7, sheet.getLastRow() + 1);
    sheet.getRange(startRow, 4, outRows.length, 1).setNumberFormat("@");
    sheet.getRange(startRow, 1, outRows.length, 12).setValues(outRows);
    sheet.getRange(startRow, 2, outRows.length, 1).setNumberFormat("dd.mm.yyyy");
    sheet.getRange(startRow, 3, outRows.length, 1).setNumberFormat("0");
    sheet.getRange(startRow, 7, outRows.length, 1).setNumberFormat("0");
    sheet.getRange(startRow, 8, outRows.length, 2).setNumberFormat("#,##0");
    sheet.getRange(startRow, 11, outRows.length, 1).setNumberFormat("#,##0");
  }

  return { addedOrders: addedOrders, addedRows: outRows.length, skippedOrders: skippedOrders };
}

/**
 * Mevcut 23.12.2026 'Günlük Adisyon' sekmesindeki kayıtları yeni sürekli 'Adisyon Kayıtları' sekmesine aktarır.
 */
function migrateLegacySheet_(ss, legacySheet, logSheet, tz) {
  const rawDayDate = legacySheet.getRange("C3").getValue();
  const dateIso = cellToIsoDate_(rawDayDate, tz) || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const sheetDate = isoToSheetDate_(dateIso, tz);

  const lastRow = legacySheet.getLastRow();
  if (lastRow < 7) return 0;

  // B7:L... aralığı: B=Sipariş No, C=Saat, D=Ürün Adı, E=Kategori, F=Adet, G=Manuel Fiyat, H=Birim Fiyat, I=Satır Tutarı, J=Ödeme Tipi, K=Sipariş Toplamı, L=Not
  const rows = legacySheet.getRange(7, 2, lastRow - 6, 11).getValues();
  const out = [];

  rows.forEach((r, idx) => {
    const orderNo = Number(r[0]) || 0;
    const product = String(r[2] || "").trim();
    if (!orderNo && !product) return;

    const timeStr = cellToTimeStr_(r[1], tz);
    const category = String(r[3] || "Diğer").trim() || "Diğer";
    const qty = Number(r[4]) || 1;
    const unitPrice = Number(r[6]) || Number(r[5]) || 0;
    const paymentType = String(r[8] || "Nakit").trim() || "Nakit";
    const lineTotal = paymentType === "İkram" ? 0 : (r[7] !== "" && r[7] !== null ? Number(r[7]) : qty * unitPrice);
    const orderTotal = r[9] !== "" && r[9] !== null ? Number(r[9]) : "";
    const note = String(r[10] || "").trim();
    const orderId = "LEGACY-" + dateIso.replace(/-/g, "") + "-" + String(orderNo || (idx + 1));

    out.push([
      orderId,
      sheetDate,
      orderNo || (idx + 1),
      timeStr,
      product,
      category,
      qty,
      unitPrice,
      lineTotal,
      paymentType,
      orderTotal,
      note
    ]);
  });

  if (out.length > 0) {
    const startRow = Math.max(7, logSheet.getLastRow() + 1);
    logSheet.getRange(startRow, 4, out.length, 1).setNumberFormat("@");
    logSheet.getRange(startRow, 1, out.length, 12).setValues(out);
    logSheet.getRange(startRow, 2, out.length, 1).setNumberFormat("dd.mm.yyyy");
    logSheet.getRange(startRow, 8, out.length, 2).setNumberFormat("#,##0");
    logSheet.getRange(startRow, 11, out.length, 1).setNumberFormat("#,##0");
  }
  return out.length;
}

// ============================================================================
// DATE & RESPONSE UTILITIES
// ============================================================================

function isoToSheetDate_(isoStr, tz) {
  const clean = String(isoStr || "").trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    const nowIso = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
    return isoToSheetDate_(nowIso, tz);
  }
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d, 12, 0, 0));
  const rawOffset = Utilities.formatDate(probe, tz, "Z"); // örn. "+0300"
  const formattedOffset = rawOffset.slice(0, 3) + ":" + rawOffset.slice(3);
  return new Date(m[1] + "-" + m[2] + "-" + m[3] + "T00:00:00" + formattedOffset);
}

function cellToIsoDate_(val, tz) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, "yyyy-MM-dd");
  }
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[1] + "-" + isoMatch[2] + "-" + isoMatch[3];
  const trMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (trMatch) {
    const dd = ("0" + trMatch[1]).slice(-2);
    const mm = ("0" + trMatch[2]).slice(-2);
    return trMatch[3] + "-" + mm + "-" + dd;
  }
  return "";
}

function cellToTimeStr_(val, tz) {
  if (val === null || val === undefined || val === "") return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, "HH:mm");
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (m) return ("0" + m[1]).slice(-2) + ":" + m[2];
  return s;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
