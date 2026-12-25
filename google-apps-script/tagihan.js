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
  var amounts = rule.class_amounts || {};
  var rows = Object.keys(amounts).map(function (name) {
    return [cleanCell(name), Number(amounts[name]) || 0];
  });
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).clearContent();
  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  sheet.getRange(2, 4).setValue(JSON.stringify({
    id: String(rule.id), title: String(rule.title), billing_type: String(rule.billing_type),
    default_amount: Number(rule.default_amount) || 0, due_day_of_month: Number(rule.due_day_of_month) || 10, active: true
  }));
}

// Tagihan dengan ID sama ditimpa, sisanya ditambahkan. Tidak ada yang dihapus.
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
        due_date: String(b.upload_date || "").replace(/^Jatuh tempo:\s*/, ""), status: status,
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
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var billSheet = getLogSheet("Data Tagihan", BILL_HEADER);
    var feeSheet = getLogSheet("Tarif SPP", FEE_HEADER);
    if (action === "save_billing") {
      if (Array.isArray(data.bills)) upsertBills(billSheet, data.bills);
      if (data.rule) writeRule(feeSheet, data.rule);
      return { status: "success" };
    }
    return { status: "success", bills: readBills(billSheet), rule: readRule(feeSheet) };
  } finally {
    lock.releaseLock();
  }
}
