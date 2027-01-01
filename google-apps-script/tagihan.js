/**
 * Tagihan dan tarif SPP, disimpan di spreadsheet portal (khusus admin).
 * "Data Tagihan": satu baris per tagihan. Kolom A-I untuk dibaca, kolom J data lengkap untuk web.
 * "Tarif SPP": nominal per kelas (kolom A-B), pengaturan lain di D2.
 */
var BILL_HEADER = ["ID", "Nama Siswa", "Kelas", "Tagihan", "Periode", "Jumlah (Rp)", "Terbayar (Rp)", "Sisa (Rp)", "Status", "Data (jangan diubah)"];
var FEE_HEADER = ["Kelas", "SPP (Rp)", "", "Pengaturan (jangan diubah)"];

function parseJson(text) {
  try { return JSON.parse(text); } catch (e) { return null; }
}

function readBills(sheet) {
  return sheet.getDataRange().getDisplayValues().slice(1)
    .map(function (r) { return parseJson(r[9]); })
    .filter(function (b) { return b && b.id; });
}

function readRule(sheet) {
  var rows = sheet.getDataRange().getDisplayValues();
  var rule = rows[1] && parseJson(rows[1][3]);
  if (!rule) return null;
  // Nominal mengikuti isi kolom A-B, sehingga boleh diubah langsung di spreadsheet
  rule.class_amounts = {};
  rows.slice(1).forEach(function (r) {
    var amount = Number(String(r[1]).replace(/\D/g, ""));
    if (r[0] && amount) rule.class_amounts[r[0]] = amount;
  });
  return rule;
}

function writeRule(sheet, rule) {
  var start = rule.start || (readRule(sheet) || {}).start || ""; // bulan pertama tagihan otomatis, "yyyy-MM"
  var amounts = rule.class_amounts || {};
  var rows = Object.keys(amounts).map(function (name) {
    return [cleanCell(name), Number(amounts[name]) || 0];
  });
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).clearContent();
  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  sheet.getRange(2, 4).setValue(JSON.stringify({
    id: String(rule.id), title: String(rule.title), billing_type: String(rule.billing_type),
    default_amount: Number(rule.default_amount) || 0, active: true, auto: rule.auto === true, start: String(start),
    student_amounts: rule.student_amounts || {},
    extras: (rule.extras || []).map(function (e) {
      return { id: String(e.id), name: String(e.name).slice(0, 80), amount: Number(e.amount) || 0,
        class_name: String(e.class_name || ""), student_id: String(e.student_id || ""), start: String(e.start), months: Number(e.months) || 0 };
    })
  }));
}

// Tagihan dengan ID sama ditimpa, sisanya ditambahkan.
function upsertBills(sheet, bills) {
  var rowOf = {};
  sheet.getDataRange().getDisplayValues().forEach(function (r, i) { if (i) rowOf[r[0]] = i + 1; });
  var added = [];
  bills.forEach(function (b) {
    var id = String((b && b.id) || "");
    if (!/^[\w-]+$/.test(id)) return;
    var json = JSON.stringify(b);
    if (json.length > 45000) return;
    var row = [id, cleanCell(b.student_name), cleanCell(b.student_class), cleanCell(b.billing_title), cleanCell(b.billing_month),
      Number(b.amount) || 0, Number(b.paid_amount) || 0, Number(b.remaining_amount) || 0, cleanCell(b.status), json];
    if (rowOf[id]) sheet.getRange(rowOf[id], 1, 1, 5).setNumberFormat("@"); // "Desember 2026" jangan jadi tanggal
    if (rowOf[id]) sheet.getRange(rowOf[id], 1, 1, row.length).setValues([row]);
    else added.push(row);
  });
  if (added.length) {
    var start = sheet.getLastRow() + 1;
    sheet.getRange(start, 1, added.length, 5).setNumberFormat("@");
    sheet.getRange(start, 1, added.length, BILL_HEADER.length).setValues(added);
  }
}

var MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// SPP satu anak: yang diubah di web, lalu kolom SPP spreadsheet, lalu nominal kelas
function sppFor(rule, student) {
  var own = (rule.student_amounts || {})[student.id];
  return Number(own !== undefined ? own : student.spp || (rule.class_amounts || {})[student.class_level]) || 0;
}

// Komponen tagihan satu anak pada bulan "yyyy-MM": SPP + biaya tambahan yang masih berlaku
function monthlyItems(rule, student, month) {
  var count = function (ym) { var p = String(ym).split("-"); return Number(p[0]) * 12 + Number(p[1]); };
  var items = [];
  var add = function (id, kind, description, price) {
    if (price > 0) items.push({ id: id, kind: kind, description: description, quantity: 1, unit_price: price, line_total: price });
  };
  add("spp", "spp", "SPP", sppFor(rule, student));
  (rule.extras || []).forEach(function (e) {
    var passed = count(month) - count(e.start);
    var mine = e.student_id ? e.student_id === student.id : !e.class_name || e.class_name === student.class_level;
    if (mine && passed >= 0 && (!e.months || passed < e.months)) {
      add(e.id, "lainnya", e.name, Number(e.amount) || 0);
    }
  });
  return items;
}

/**
 * Tagihan bulan ini yang perlu dibuat atau diperbarui. Yang sudah dibayar, dicicil,
 * atau sudah dikirimi bukti tidak pernah diubah.
 */
function planMonthlyBills(rule, students, bills, month, hasProof) {
  var parts = month.split("-");
  var period = MONTH_NAMES[Number(parts[1]) - 1] + " " + parts[0];
  var changed = [];
  students.forEach(function (s) {
    var items = monthlyItems(rule, s, month);
    var total = items.reduce(function (sum, i) { return sum + i.line_total; }, 0);
    var id = "auto_" + month.replace("-", "") + "_" + String(s.id).replace(/[^\w-]/g, "");
    var old = bills.filter(function (b) { return b.id === id; })[0];
    if (!total) return;
    if (old) {
      if (old.status !== "menunggu" || Number(old.paid_amount) || hasProof(s, old)) return;
    } else if (bills.some(function (b) {
      // Sudah ditagih SPP secara manual di bulan ini
      return b.student_id === s.id && b.billing_month === period &&
        (b.billing_title === rule.title || (b.line_items || []).some(function (i) { return i.kind === "spp"; }));
    })) return;

    var bill = {
      id: id, auto: true, student_id: s.id, student_name: s.name, nickname: s.name.split(" ")[0],
      student_class: s.class_level, billing_title: rule.title, billing_month: period, billing_type: "bulanan",
      amount: total, total_amount: total, paid_amount: 0, remaining_amount: total, line_items: items,
      upload_date: "",
      proof_image_url: "", sender_bank: "Menunggu Pembayaran", sender_account_name: "-", status: "menunggu"
    };
    var same = old && ["student_name", "student_class", "billing_title", "upload_date", "amount", "line_items"]
      .every(function (k) { return JSON.stringify(old[k]) === JSON.stringify(bill[k]); });
    if (!same) changed.push(bill);
  });
  return changed;
}

function proofKeys() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Bukti Pembayaran");
  var keys = {};
  (sheet ? sheet.getDataRange().getDisplayValues().slice(1) : []).forEach(function (r) {
    keys[r[1].trim() + "|" + nameKey(r[3]) + "|" + String(r[4]).replace(/\D/g, "")] = true;
  });
  return keys;
}

// Sekali saja: tagihan SPP otomatis dinyalakan, mulai Januari 2027. Sesudah itu admin yang mengatur.
function startAutoBillingOnce() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("AUTO_BILLING_STARTED")) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getLogSheet("Tarif SPP", FEE_HEADER);
    var rule = readRule(sheet) || { id: "rec_spp", title: "SPP Bulanan", billing_type: "bulanan", default_amount: 0 };
    if (!rule.auto) {
      rule.auto = true;
      rule.start = "2027-01";
      writeRule(sheet, rule);
    }
    props.setProperty("AUTO_BILLING_STARTED", "1");
  } finally {
    lock.releaseLock();
  }
}

/**
 * Dipanggil saat admin atau wali membuka web: tagihan bulan ini muncul sendiri, mengikuti
 * daftar siswa dan tarif terbaru. Paling sering sekali per 10 menit.
 */
function ensureMonthlyBills() {
  var cache = CacheService.getScriptCache();
  if (cache.get("billsync")) return;
  startAutoBillingOnce();
  var feeSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Tarif SPP");
  var rule = feeSheet && readRule(feeSheet);
  if (!rule || !rule.auto) return;
  var students = syncStudents(); // di luar kunci: fungsi ini mengunci sendiri
  if (rule.start && Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM") < rule.start) {
    cache.put("billsync", "1", 600);
    return;
  }
  var events = [];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var billSheet = getLogSheet("Data Tagihan", BILL_HEADER);
    var proofs = proofKeys();
    var month = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM");
    var before = readBills(billSheet);
    var changed = planMonthlyBills(rule, students, before, month, function (s, b) {
      return proofs[s.token + "|" + nameKey(b.billing_month) + "|" + Number(b.amount)] === true;
    });
    upsertBills(billSheet, changed);
    events = billEvents(before, changed);
    cache.put("billsync", "1", 600);
  } finally {
    lock.releaseLock();
  }
  notifyParents(events); // di luar kunci: mengirim bisa memakan waktu
}

// Jalankan dari editor: siapa yang belum punya tagihan bulan ini, dan kenapa
function cekTagihan() {
  CacheService.getScriptCache().remove("billsync");
  ensureMonthlyBills();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var feeSheet = ss.getSheetByName("Tarif SPP");
  var rule = feeSheet && readRule(feeSheet);
  if (!rule || !rule.auto) return Logger.log("Tagihan otomatis MATI. Nyalakan di Pengaturan Tagihan / SPP.");
  var month = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM");
  var period = MONTH_NAMES[Number(month.split("-")[1]) - 1] + " " + month.split("-")[0];
  var billSheet = ss.getSheetByName("Data Tagihan");
  var billed = {};
  (billSheet ? readBills(billSheet) : []).forEach(function (b) { if (b.billing_month === period) billed[b.student_id] = true; });
  var students = syncStudents();
  var missing = students.filter(function (s) { return !billed[s.id]; });
  Logger.log(period + ": " + (students.length - missing.length) + " dari " + students.length + " siswa punya tagihan.");
  missing.forEach(function (s) {
    var total = monthlyItems(rule, s, month).length;
    Logger.log("BELUM: " + s.name + " (" + s.class_level + ") - " + (total ? "belum dibuat" : "SPP kosong atau 0"));
  });
}

// Tagihan milik satu anak untuk web wali. "menunggu" di admin berarti belum dibayar.
function parentTuition(student) {
  var id = student.row[0] || student.row[1];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var billSheet = ss.getSheetByName("Data Tagihan");
  if (!billSheet) return [];
  var proofSheet = ss.getSheetByName("Bukti Pembayaran");
  var proofs = {};
  (proofSheet ? proofSheet.getDataRange().getDisplayValues().slice(1) : []).forEach(function (r) {
    if (r[1].trim() === student.token) proofs[nameKey(r[3]) + "|" + String(r[4]).replace(/\D/g, "")] = true;
  });

  return readBills(billSheet)
    .filter(function (b) { return b.student_id === id; })
    .map(function (b) {
      var sent = proofs[nameKey(b.billing_month) + "|" + Number(b.amount)];
      var status = b.status === "lunas" || b.status === "cicilan" ? b.status : sent ? "menunggu" : "belum";
      return {
        id: b.id, student_id: id, title: b.billing_title, period: b.billing_month, amount: Number(b.amount) || 0,
        paid_amount: Number(b.paid_amount) || 0, remaining_amount: Number(b.remaining_amount) || 0,
        status: status,
        line_items: b.line_items || []
      };
    })
    .reverse(); // terbaru di atas
}

// Tab "Absensi Siswa": B Kelas, C Pertemuan, D Tanggal, E Topik, F Nama, G Status, H Catatan
function parentAttendance(student) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Absensi Siswa");
  if (!sheet) return [];
  var latest = {}; // pertemuan yang disimpan ulang: pakai catatan terakhir
  sheet.getDataRange().getDisplayValues().slice(1).forEach(function (r) {
    if (nameKey(r[5]) !== nameKey(student.name)) return;
    var key = r[1] + "|" + r[2] + "|" + r[3];
    delete latest[key];
    latest[key] = {
      id: key, student_id: student.token, week_number: Number(r[2]) || 1, date: r[3],
      topic: r[4] === "-" ? "" : r[4], status: String(r[6]).trim().toLowerCase(), teacher_note: r[7] === "-" ? "" : r[7]
    };
  });
  return Object.keys(latest).map(function (k) { return latest[k]; })
    .filter(function (a) { return ["hadir", "izin", "sakit", "alpa"].indexOf(a.status) !== -1; })
    .reverse().slice(0, 30);
}

function handleBillingAction(action, data) {
  if (action === "get_billing") ensureMonthlyBills();
  var events = [];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var billSheet = getLogSheet("Data Tagihan", BILL_HEADER);
    var feeSheet = getLogSheet("Tarif SPP", FEE_HEADER);
    if (action === "delete_bill") {
      var ids = billSheet.getDataRange().getDisplayValues().map(function (r) { return r[0]; });
      var at = ids.indexOf(String(data.id), 1); // baris 0 judul kolom
      if (at > 0) billSheet.deleteRow(at + 1);
      return { status: "success" };
    }
    if (action === "save_billing") {
      if (Array.isArray(data.bills)) {
        events = billEvents(readBills(billSheet), data.bills.filter(Boolean));
        upsertBills(billSheet, data.bills);
      }
      if (data.rule) {
        writeRule(feeSheet, data.rule);
        CacheService.getScriptCache().remove("billsync"); // tarif baru langsung dipakai
      }
      return { status: "success" };
    }
    return { status: "success", bills: readBills(billSheet), rule: readRule(feeSheet) };
  } finally {
    lock.releaseLock();
    notifyParents(events);
  }
}
