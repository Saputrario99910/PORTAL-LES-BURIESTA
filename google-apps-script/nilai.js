/**
 * Menggabungkan tab SCORE SISWA (nama lengkap) dan SCORE (nama panggilan, tanpa judul kelas).
 * Nama panggilan hanya dipakai jika menunjuk tepat satu siswa di kelasnya. Sisanya masuk
 * tab "Samakan Nama" untuk diisi manual. Jika angkanya berbeda, SCORE SISWA yang dipakai.
 */
function wordsOf(name) {
  return nameKey(name).split(/[^a-z']+/).filter(String);
}

// Cocok jika semua kata panggilan ada sebagai kata utuh di nama lengkap
function nickMatches(nick, names) {
  var exact = names.filter(function (n) { return nameKey(n) === nameKey(nick); });
  if (exact.length) return exact;
  var parts = wordsOf(nick);
  if (!parts.length) return [];
  var find = function (test) {
    return names.filter(function (n) {
      var words = wordsOf(n);
      return parts.every(function (p) { return words.some(function (w) { return test(w, p); }); });
    });
  };
  var whole = find(function (w, p) { return w === p; });
  if (whole.length) return whole;
  // Potongan nama (mis. "Danis" dari "Ramadanish"), minimal 4 huruf
  return find(function (w, p) { return p.length >= 4 && w.indexOf(p) !== -1; });
}

function unitScores(header, row) {
  var scores = {};
  for (var c = 2; c < row.length; c++) {
    var unit = /unit\s*(\d+)/i.exec(header[c] || "");
    var text = String(row[c]).trim().replace(",", ".");
    if (unit && text && !isNaN(Number(text))) scores[unit[1]] = Number(text);
  }
  return scores;
}

// Blok tab SCORE dipisahkan oleh baris judul kolom "No | Nama | ..."
function readNickBlocks(ss) {
  var sheet = ss.getSheetByName("SCORE");
  var blocks = [], current = null;
  (sheet ? sheet.getDataRange().getDisplayValues() : []).forEach(function (r) {
    var first = String(r[0]).trim();
    if (first.toUpperCase() === "NO") {
      current = { header: r, rows: [] };
      blocks.push(current);
    } else if (current && /^\d+([.,]0)?$/.test(first) && nameKey(r[1])) {
      current.rows.push(r);
    }
  });
  return blocks;
}

// Pilihan manual di tab "Samakan Nama": nama panggilan + kelas -> nama lengkap
function manualNames() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Samakan Nama");
  var map = {};
  if (sheet) {
    sheet.getDataRange().getDisplayValues().slice(1).forEach(function (r) {
      if (nameKey(r[2])) map[nameKey(r[0]) + "|" + nameKey(r[1])] = nameKey(r[2]);
    });
  }
  return map;
}

// Kolom D "Panggilan" di Data Akun Siswa, hanya yang sudah diubah dari bawaan (kata pertama nama),
// agar kata pertama yang otomatis tidak mengalahkan pencocokan nama. Hasil: panggilan -> [nama]
function editedNicknames() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa");
  var map = {};
  (sheet ? sheet.getDataRange().getDisplayValues().slice(1) : []).forEach(function (r) {
    var nick = nameKey(r[3]);
    if (!nick || nick === nameKey(String(r[2]).trim().split(/\s+/)[0])) return;
    (map[nick] = map[nick] || []).push(nameKey(r[2]));
  });
  return map;
}

function mergeScores(ss) {
  var students = readBlocks(ss, "DAFTAR KELAS");
  var classes = {};
  students.forEach(function (s) {
    (classes[s.class_name] = classes[s.class_name] || []).push(s.name);
  });

  var result = {}, unsure = [], conflicts = 0;
  students.forEach(function (s) { result[nameKey(s.name)] = { student: s, scores: {} }; });
  readBlocks(ss, "SCORE SISWA").forEach(function (s) {
    var item = result[nameKey(s.name)];
    if (item) item.scores = unitScores(s.header, s.row);
  });

  var manual = manualNames();
  var aliases = editedNicknames();
  var blocks = readNickBlocks(ss);
  // Berapa blok memakai nama pendek yang sama
  var usage = {};
  blocks.forEach(function (b) {
    b.rows.forEach(function (r) { usage[nameKey(r[1])] = (usage[nameKey(r[1])] || 0) + 1; });
  });
  // Siswa yang panggilannya ditulis sama di Data Akun Siswa, dibatasi pada daftar nama tertentu
  var byAlias = function (nick, names) {
    var owners = aliases[nameKey(nick)] || [];
    return names.filter(function (n) { return owners.indexOf(nameKey(n)) !== -1; });
  };
  var lookup = function (nick, names) {
    var found = byAlias(nick, names);
    return found.length ? found : nickMatches(nick, names);
  };
  var everyone = students.map(function (s) { return s.name; });

  blocks.forEach(function (block) {
    // Kelas blok ini = kelas dengan nama cocok terbanyak; minimal separuh dan dua kali kelas lain, agar tidak asal tebak
    var ranked = Object.keys(classes).map(function (name) {
      var hits = block.rows.filter(function (r) { return lookup(r[1], classes[name]).length; }).length;
      return { name: name, hits: hits };
    }).sort(function (a, b) { return b.hits - a.hits; });
    var best = ranked[0];
    var sure = best && best.hits >= block.rows.length * 0.5 && (!ranked[1] || best.hits >= ranked[1].hits * 2);

    var targets = block.rows.map(function (r) {
      if (!sure) {
        // Kelas tidak jelas: hanya panggilan yang menunjuk satu anak dan muncul di satu blok saja
        var direct = byAlias(r[1], everyone);
        return direct.length === 1 && usage[nameKey(r[1])] === 1 ? nameKey(direct[0]) : null;
      }
      var chosen = manual[nameKey(r[1]) + "|" + nameKey(best.name)];
      var found = chosen
        ? classes[best.name].filter(function (n) { return nameKey(n) === chosen; })
        : lookup(r[1], classes[best.name]);
      return found.length === 1 ? nameKey(found[0]) : null;
    });

    block.rows.forEach(function (r, i) {
      var scores = unitScores(block.header, r);
      if (!Object.keys(scores).length) return;
      var target = targets[i];
      // Dua nama panggilan menunjuk anak yang sama: keduanya diragukan
      if (!target || targets.indexOf(target) !== targets.lastIndexOf(target)) {
        unsure.push([String(r[1]).trim(), sure ? best.name : "(kelas tidak jelas)"]);
        return;
      }
      Object.keys(scores).forEach(function (unit) {
        var existing = result[target].scores[unit];
        if (existing === undefined) result[target].scores[unit] = scores[unit];
        else if (existing !== scores[unit]) conflicts++;
      });
    });
  });
  return { result: result, unsure: unsure, conflicts: conflicts };
}

// Tab "Rekap Nilai" (hasil gabungan) dan "Samakan Nama" (yang perlu diisi manual)
function buildScoreSummary() {
  var merged = mergeScores(SpreadsheetApp.openById(clientSheetId()));
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var rows = [["Nama Lengkap", "Kelas"]];
  for (var u = 1; u <= 12; u++) rows[0].push("Unit " + u);
  Object.keys(merged.result).forEach(function (key) {
    var item = merged.result[key];
    var row = [cleanCell(item.student.name), cleanCell(item.student.class_name)];
    for (var n = 1; n <= 12; n++) row.push(item.scores[n] === undefined ? "" : item.scores[n]);
    rows.push(row);
  });
  var summary = ss.getSheetByName("Rekap Nilai") || ss.insertSheet("Rekap Nilai");
  summary.clearContents();
  summary.getRange(1, 1, rows.length, 14).setValues(rows);

  var names = ss.getSheetByName("Samakan Nama") || ss.insertSheet("Samakan Nama");
  var listed = {};
  names.getDataRange().getDisplayValues().forEach(function (r) { listed[nameKey(r[0]) + "|" + nameKey(r[1])] = true; });
  if (names.getLastRow() === 0 || !listed["nama di score|kelas"]) {
    names.appendRow(["Nama di SCORE", "Kelas", "Isi Nama Lengkap (sama persis dengan Daftar Kelas)"]);
  }
  merged.unsure.forEach(function (u) {
    if (!listed[nameKey(u[0]) + "|" + nameKey(u[1])]) names.appendRow([cleanCell(u[0]), cleanCell(u[1]), ""]);
  });
  Logger.log("Rekap selesai. Nama perlu diisi manual: " + merged.unsure.length + ", angka berbeda: " + merged.conflicts);
}

// JALANKAN dari editor: membuat file terpisah berisi nama dan PIN untuk klien
function buatDaftarPin() {
  var source = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa").getDataRange().getDisplayValues().slice(1);
  var active = {};
  syncStudents().forEach(function (s) { active[s.token] = s; });
  source = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa").getDataRange().getDisplayValues().slice(1);

  var rows = source.filter(function (r) { return active[r[1].trim()]; }).map(function (r) {
    return [cleanCell(r[4]), cleanCell(r[2]), normalizePin(r[5]), r[13] ? "Sudah diganti wali" : "PIN awal"];
  }).sort(function (a, b) { return a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]); });
  rows.unshift(["Kelas", "Nama Siswa", "PIN", "Keterangan"]);

  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("PIN_FILE_ID");
  var file = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create("Daftar PIN Wali - Speak Now");
  props.setProperty("PIN_FILE_ID", file.getId());
  var sheet = file.getSheets()[0];
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, 4).setNumberFormat("@").setValues(rows);
  sheet.getRange(1, 1, 1, 4).setFontWeight("bold");
  sheet.setFrozenRows(1);
  Logger.log("File daftar PIN: " + file.getUrl());
}

/**
 * Pengisian nilai dari halaman admin. Menulis HANYA ke sel nilai di tab SCORE SISWA
 * milik klien (akun skrip harus menjadi Editor di file itu).
 */
function scoreColumns(header) {
  var columns = {};
  header.forEach(function (title, c) {
    var unit = /unit\s*(\d+)/i.exec(title || "");
    if (unit) columns[unit[1]] = c + 1;
  });
  return columns;
}

// Baris siswa di SCORE SISWA untuk satu kelas, lengkap dengan nomor barisnya
function scoreRows(sheet, className) {
  var found = {}, header = [], current = "";
  sheet.getDataRange().getDisplayValues().forEach(function (r, i) {
    var first = String(r[0]).trim();
    if (/^\d+([.,]0)?$/.test(first)) {
      if (current === className && nameKey(r[1])) found[nameKey(r[1])] = { row: i + 1, header: header };
    } else if (first.toUpperCase() === "NO") {
      header = r;
    } else if (first) {
      current = first.replace(/\s*\(.*\)\s*$/, "").trim();
    }
  });
  return found;
}

var NOTE_HEADER = ["Nama Siswa", "Unit", "Catatan Guru", "Diperbarui"];

// Catatan guru per siswa per unit: { namaKecil: { unit: catatan } }
function readNotes() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Catatan Nilai");
  var notes = {};
  (sheet ? sheet.getDataRange().getDisplayValues().slice(1) : []).forEach(function (r) {
    var key = nameKey(r[0]);
    (notes[key] = notes[key] || {})[r[1]] = r[2];
  });
  return notes;
}

function saveNote(data) {
  var name = cleanCell(data.name);
  var unit = Number(data.unit);
  if (!name || !(unit >= 1 && unit <= 99)) return { status: "error", message: "Nama siswa dan unit wajib diisi." };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getLogSheet("Catatan Nilai", NOTE_HEADER);
    var rows = sheet.getDataRange().getDisplayValues();
    var at = rows.length + 1;
    for (var i = 1; i < rows.length; i++) {
      if (nameKey(rows[i][0]) === nameKey(name) && Number(rows[i][1]) === unit) { at = i + 1; break; }
    }
    sheet.getRange(at, 1, 1, 4).setNumberFormat("@").setValues([[name, String(unit), cleanCell(data.note),
      Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm")]]);
    return { status: "success" };
  } finally {
    lock.releaseLock();
  }
}

function handleScoreAction(action, data) {
  if (action === "save_note") return saveNote(data);
  var ss = SpreadsheetApp.openById(clientSheetId());
  var className = String(data.class_name || "");
  var sheet = ss.getSheetByName("SCORE SISWA");
  var rows = scoreRows(sheet, className);
  var keys = Object.keys(rows);
  // Melihat nilai tetap bisa untuk kelas yang hanya ada di tab SCORE; menyimpan tidak
  if (!keys.length && action !== "get_scores") return { status: "error", message: "Kelas ini belum ada di tab SCORE SISWA." };
  var columns = keys.length ? scoreColumns(rows[keys[0]].header) : {};

  if (action === "get_scores") {
    var merged = mergeScores(ss).result;
    var notes = readNotes();
    var students = readBlocks(ss, "DAFTAR KELAS")
      .filter(function (s) { return s.class_name === className; })
      .map(function (s) {
        var item = merged[nameKey(s.name)];
        return { name: s.name, scores: item ? item.scores : {}, notes: notes[nameKey(s.name)] || {}, missing: !rows[nameKey(s.name)] };
      });
    var units = {};
    Object.keys(columns).forEach(function (u) { units[u] = true; });
    students.forEach(function (s) { Object.keys(s.scores).forEach(function (u) { units[u] = true; }); });
    return { status: "success", units: Object.keys(units).map(Number).sort(function (a, b) { return a - b; }), students: students };
  }

  var column = columns[String(data.unit)];
  if (!column) return { status: "error", message: "Unit itu tidak ada untuk kelas ini." };
  var entries = data.scores || [];
  var invalid = entries.some(function (e) {
    var n = Number(e.score);
    return e.score !== "" && (isNaN(n) || n < 0 || n > 100);
  });
  if (invalid) return { status: "error", message: "Nilai harus angka 0 sampai 100." };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var saved = 0, skipped = [];
    entries.forEach(function (e) {
      var target = rows[nameKey(e.name)];
      if (!target) return skipped.push(String(e.name));
      sheet.getRange(target.row, column).setValue(e.score === "" ? "" : Number(e.score));
      saved++;
    });
    return { status: "success", saved: saved, skipped: skipped };
  } catch (err) {
    if (/permission|izin|akses/i.test(String(err))) {
      return { status: "error", message: "Belum bisa menyimpan: akun Anda harus menjadi Editor di file klien." };
    }
    throw err;
  } finally {
    lock.releaseLock();
  }
}
