/**
 * Spreadsheet milik klien dipakai sebagai sumber nama, kelas, dan nilai. HANYA DIBACA.
 * ID-nya ada di config.local.js (tidak masuk Git). Kode siswa dan PIN disimpan di
 * tab "Data Akun Siswa" milik portal.
 */
function clientSheetId() {
  return typeof CLIENT_SHEET_ID === "string" ? CLIENT_SHEET_ID : "";
}

// Sesudah salinDataKlien() dijalankan, semua data dibaca dan ditulis di spreadsheet portal sendiri
function dataSheets() {
  return PropertiesService.getScriptProperties().getProperty("DATA_LOKAL")
    ? SpreadsheetApp.getActiveSpreadsheet()
    : SpreadsheetApp.openById(clientSheetId());
}

var DATA_TABS = ["DAFTAR KELAS", "SCORE SISWA", "SCORE"];

// JALANKAN SEKALI dari editor: menyalin tab dari file klien, lalu memutus hubungannya
function salinDataKlien() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("DATA_LOKAL")) {
    Logger.log("Sudah pernah disalin. Data sekarang ada di spreadsheet portal.");
    return;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var source = SpreadsheetApp.openById(clientSheetId());
    var target = SpreadsheetApp.getActiveSpreadsheet();
    DATA_TABS.forEach(function (name) {
      var from = source.getSheetByName(name);
      if (!from) throw new Error("Tab '" + name + "' tidak ada di file klien.");
      var old = target.getSheetByName(name);
      if (old) target.deleteSheet(old); // sisa percobaan yang gagal
      var copy = from.copyTo(target).setName(name);
      var values = from.getDataRange().getValues(); // nilai saja, tanpa rumus
      copy.getRange(1, 1, values.length, values[0].length).setValues(values);
    });
    var before = readBlocks(source, "DAFTAR KELAS").length;
    var after = readBlocks(target, "DAFTAR KELAS").length;
    if (before !== after) throw new Error("Jumlah siswa salinan (" + after + ") beda dengan aslinya (" + before + "). Belum diputus.");

    // Tab cermin IMPORTRANGE lama tidak dipakai lagi
    Object.keys(MIRROR_TABS).forEach(function (name) {
      var mirror = target.getSheetByName(name);
      if (mirror) target.deleteSheet(mirror);
    });
    props.setProperty("DATA_LOKAL", new Date().toISOString());
    CacheService.getScriptCache().removeAll(["names2", "billsync"]);
    Logger.log(after + " siswa disalin. Web sekarang hanya memakai spreadsheet portal.");
  } finally {
    lock.releaseLock();
  }
}

function nameKey(name) {
  return String(name || "").replace(/\s+/g, " ").trim().toLowerCase();
}

// Susunan tab: baris judul kelas "Nama Kelas (Jadwal)", baris "No | Nama | ...", lalu siswa bernomor
function readBlocks(ss, tabName) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error("Tab '" + tabName + "' tidak ditemukan di spreadsheet klien.");
  var found = [], className = "", schedule = "", header = [];
  sheet.getDataRange().getDisplayValues().forEach(function (r) {
    var first = String(r[0]).trim();
    if (/^\d+([.,]0)?$/.test(first)) {
      if (className && nameKey(r[1])) {
        found.push({ name: String(r[1]).replace(/\s+/g, " ").trim(), class_name: className, schedule: schedule, header: header, row: r });
      }
    } else if (first.toUpperCase() === "NO") {
      header = r;
    } else if (first) {
      var match = /^(.*?)\s*\((.*)\)\s*$/.exec(first);
      className = match ? match[1].trim() : first;
      schedule = match ? match[2].trim() : "";
    }
  });
  return found;
}

// Isi kolom daftar kelas dicari lewat judulnya, karena klien bisa menambah atau menggeser kolom
function column(s, title) {
  for (var i = 0; i < s.header.length; i++) {
    if (title.test(String(s.header[i]).trim())) return String(s.row[i] || "").trim();
  }
  return "";
}

// Tempat lahir, tanggal lahir, alamat, No WA wali
function biodata(s) {
  return [/^tempat/i, /^tanggal lahir/i, /^alamat/i, /\bwa\b/i].map(function (title) { return cleanCell(column(s, title)); });
}

// SPP per anak. Nilai di luar akal (mis. nomor HP salah kolom) diabaikan
function sppAmount(s) {
  var amount = Number(column(s, /^spp/i).replace(/\D/g, ""));
  return amount >= 1000 && amount <= 2000000 ? amount : 0;
}

// PIN = tanggal lahir 2 angka tanggal, bulan, tahun: "23 November 2017" -> "231117"
function birthPin(text) {
  var m = /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i.exec(String(text).trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 31) return "";
  var month = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"]
    .indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  if (!month) return "";
  var two = function (n) { return ("0" + n).slice(-2); };
  return two(m[1]) + two(month) + two(m[3]);
}

function randomFrom(alphabet, length) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
  var text = "";
  for (var i = 0; i < length; i++) text += alphabet.charAt((bytes[i] + 256) % alphabet.length);
  return text;
}

/**
 * Menambahkan siswa baru dari spreadsheet klien (kode + PIN acak) dan memperbarui kelas/jadwal.
 * Tidak pernah menghapus baris.
 * PIN mengikuti tanggal lahir, kecuali sudah diganti wali. Mengembalikan daftar siswa yang aktif.
 */
function syncStudents() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var client = readBlocks(dataSheets(), "DAFTAR KELAS");
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa");
    var rows = sheet.getDataRange().getDisplayValues();
    var byName = {}, usedCodes = {};
    for (var i = 1; i < rows.length; i++) {
      byName[nameKey(rows[i][2])] = i;
      usedCodes[rows[i][1].trim()] = true;
    }

    sheet.getRange(1, 10, 1, 4).setValues([["Tempat Lahir", "Tanggal Lahir", "Alamat", "No. WA Wali"]]).setFontWeight("bold");

    var active = [], added = [], seen = {};
    client.forEach(function (s) {
      var key = nameKey(s.name);
      if (seen[key]) return; // nama kembar: hanya satu akun, agar data tidak tertukar diam-diam
      seen[key] = true;

      var index = byName[key];
      var code, row;
      var pin = birthPin(column(s, /^tanggal lahir/i));
      if (index === undefined) {
        do { code = "SN" + randomFrom("23456789ABCDEFGHJKLMNPQRSTUVWXYZ", 4); } while (usedCodes[code]);
        usedCodes[code] = true;
        row = [code, code, s.name, s.name.split(" ")[0], s.class_name, pin || randomFrom("0123456789", 6), "", s.schedule, ""].concat(biodata(s));
        added.push(row);
      } else {
        row = rows[index];
        // PIN yang sudah diganti sendiri oleh wali (kolom N) tidak ditimpa
        if (pin && !row[13] && normalizePin(row[5]) !== pin) sheet.getRange(index + 1, 6).setNumberFormat("@").setValue(pin);
        if (row[4] !== s.class_name) sheet.getRange(index + 1, 5).setValue(cleanCell(s.class_name));
        if (row[7] !== s.schedule) sheet.getRange(index + 1, 8).setValue(cleanCell(s.schedule));
        var bio = biodata(s);
        if (bio.some(function (v, n) { return v !== String(row[9 + n] || ""); })) {
          sheet.getRange(index + 1, 10, 1, 4).setNumberFormat("@").setValues([bio]);
        }
      }
      active.push({
        id: row[0] || row[1], token: row[1].trim(), name: s.name, nickname: row[3],
        class_level: s.class_name, teacher_whatsapp: ADMIN_CONTACT.teacher_whatsapp, schedule: s.schedule, teacher_name: ADMIN_CONTACT.teacher_name,
        parent_whatsapp: column(s, /\bwa\b/i), // untuk tombol kirim tagihan (admin saja)
        spp: sppAmount(s)
      });
    });

    if (added.length) {
      var range = sheet.getRange(sheet.getLastRow() + 1, 1, added.length, 13);
      range.setNumberFormat("@");
      range.setValues(added.map(function (r) {
        return r.map(function (v) { return cleanCell(v); });
      }));
    }
    saveSpp(sheet, active);
    return active;
  } finally {
    lock.releaseLock();
  }
}

// Admin les: sapaan dan nomor WA untuk tombol "Hubungi Admin" di web wali
var ADMIN_CONTACT = { teacher_name: "Mam Riesta", teacher_whatsapp: "628992924913" };

// Salinan SPP dari file klien ke kolom O "Data Akun Siswa" (sumbernya tetap file klien)
function saveSpp(sheet, students) {
  var last = sheet.getLastRow();
  if (last < 2) return;
  var sppOf = {};
  students.forEach(function (s) { sppOf[nameKey(s.name)] = s.spp || ""; });
  var rows = sheet.getRange(2, 1, last - 1, 15).getDisplayValues();
  var next = rows.map(function (r) {
    var key = nameKey(r[2]);
    return [sppOf.hasOwnProperty(key) ? sppOf[key] : r[14]];
  });
  if (next.every(function (v, i) { return String(v[0]) === rows[i][14]; })) return;
  sheet.getRange(1, 15).setValue("SPP (Rp)").setFontWeight("bold");
  sheet.getRange(2, 15, next.length, 1).setValues(next);
}

// Untuk layar login: hanya kode, nama, dan kelas. Tanpa data diri.
function listNames() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get("names2");
  if (cached) return JSON.parse(cached);

  var rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa").getDataRange().getDisplayValues().slice(1);
  var codes = {};
  rows.forEach(function (r) { if (r[1]) codes[nameKey(r[2])] = r[1].trim(); });
  var names = readBlocks(dataSheets(), "DAFTAR KELAS")
    .filter(function (s) { return codes[nameKey(s.name)]; })
    .map(function (s) { return { id: codes[nameKey(s.name)], token: codes[nameKey(s.name)], name: s.name, class_level: s.class_name,
      teacher_name: ADMIN_CONTACT.teacher_name, teacher_whatsapp: ADMIN_CONTACT.teacher_whatsapp }; });
  cache.put("names2", JSON.stringify(names), 300);
  return names;
}

// Profil dan nilai satu siswa. null jika sudah tidak ada di daftar klien.
function clientProfile(row) {
  var profile = {
    id: row[0] || row[1], token: row[1].trim(), name: row[2], nickname: row[3],
    class_level: row[4], teacher_whatsapp: ADMIN_CONTACT.teacher_whatsapp, schedule: row[7], teacher_name: ADMIN_CONTACT.teacher_name,
    pin_changed: Boolean(row[13]) // kolom N, diisi saat wali mengganti PIN
  };
  if (!clientSheetId()) return { student: profile, scores: [] };

  var ss = dataSheets();
  var key = nameKey(row[2]);
  var matches = function (s) { return nameKey(s.name) === key; };
  var entry = readBlocks(ss, "DAFTAR KELAS").filter(matches)[0];
  if (!entry) return null;
  profile.name = entry.name;
  profile.class_level = entry.class_name;
  profile.schedule = entry.schedule;
  // Data diri hanya lewat jalur yang sudah memeriksa PIN, tidak lewat daftar siswa admin
  var bio = biodata(entry);
  profile.details = { birth_place: bio[0], birth_date: bio[1], address: bio[2], parent_whatsapp: bio[3] };

  var merged = mergeScores(ss).result[key];
  var notes = readNotes()[key] || {};
  var scores = Object.keys(merged ? merged.scores : {})
    .map(Number)
    .sort(function (a, b) { return a - b; })
    .map(function (unit) { return { unit: unit, score: merged.scores[unit], note: notes[unit] || "" }; });
  return { student: profile, scores: scores };
}

// Tab salinan hidup dari file klien: isinya berubah sendiri saat klien mengedit.
// Jangan mengetik di tab ini, karena akan memutus salinannya.
var MIRROR_TABS = { "Nilai (Score Siswa)": "SCORE SISWA", "Nilai (Score)": "SCORE" };

function linkScoreTabs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(MIRROR_TABS).forEach(function (name) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    sheet.getRange(1, 1).setFormula('=IMPORTRANGE("' + clientSheetId() + '", "\'' + MIRROR_TABS[name] + '\'!A1:Z500")');
  });
}

// JALANKAN SEKALI dari editor: memberi izin membaca spreadsheet klien dan membuat kode + PIN
function setupKlien() {
  var count = syncStudents().length;
  if (!PropertiesService.getScriptProperties().getProperty("DATA_LOKAL")) linkScoreTabs();
  buildScoreSummary();
  Logger.log(count + " siswa siap. Kode dan PIN ada di tab 'Data Akun Siswa'.");
}
