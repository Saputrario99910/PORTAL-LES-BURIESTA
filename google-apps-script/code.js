/**
 * =========================================================================
 * GOOGLE APPS SCRIPT: SINKRONISASI DATABASE PORTAL WALI MURID
 * Rumah Belajar English
 * Satu Arah (One-Way Outbound Mirror): Supabase -> Google Sheets
 * =========================================================================
 */

// Shared secret key untuk mengotentikasi webhook request dari Portal RBE
var EXPECTED_WEBHOOK_SECRET = "rbe_sec_2026_wbk99";

/**
 * FUNGSI SETUP UTAMA: setupDatabaseMaster()
 * Menyiapkan semua tab:
 * 1. Data Akun Siswa
 * 2. Pembayaran SPP (dengan cicilan)
 * 3. Absensi Siswa (lengkap dengan nomor pertemuan 1, 2, 3, 4, 5, 6, dst)
 * 4. Nilai & Evaluasi Siswa (tugas, kuis, unit test)
 */
function setupDatabaseMaster() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. SETUP SHEET: Data Akun Siswa
  var studentSheet = ss.getSheetByName("Data Akun Siswa");
  if (!studentSheet) {
    studentSheet = ss.insertSheet("Data Akun Siswa");
  }
  if (studentSheet.getLastRow() === 0) { // jangan menimpa data yang sudah ada
    studentSheet.appendRow([
      "ID Siswa",
      "Token Link",
      "Nama Lengkap Siswa",
      "Panggilan",
      "Tingkat Kelas",
      "PIN (6 Digit)",
      "No. WhatsApp Guru/Wali",
      "Jadwal Les",
      "Nama Tutor"
    ]);
    studentSheet.getRange("A1:I1")
      .setFontWeight("bold")
      .setBackground("#fed7aa")
      .setFontColor("#7c2d12")
      .setHorizontalAlignment("center");
    studentSheet.setFrozenRows(1);

    studentSheet.appendRow([
      "st_1",
      "kenzo-404",
      "Kenzo Alfarizi Pratama",
      "Kenzo",
      "Kids A (Kelas 3-4 SD)",
      "123456",
      "6281234567890",
      "Selasa & Kamis · 15.30 - 17.00 WIB",
      "Miss Sarah Amalia, S.Pd."
    ]);
    studentSheet.appendRow([
      "st_2",
      "nadira-202",
      "Nadira Alya Putri",
      "Alya",
      "Kids A (Kelas 3-4 SD)",
      "654321",
      "6281234567890",
      "Selasa & Kamis · 15.30 - 17.00 WIB",
      "Miss Sarah Amalia, S.Pd."
    ]);
  }

  // 2. SETUP SHEET: Pembayaran SPP
  var paySheet = ss.getSheetByName("Pembayaran SPP");
  if (!paySheet) {
    paySheet = ss.insertSheet("Pembayaran SPP");
  }
  if (paySheet.getLastRow() === 0) { // jangan menimpa data yang sudah ada
    paySheet.appendRow([
      "Waktu Catat",
      "Nama Siswa",
      "Kelas",
      "Jenis Tagihan",
      "Periode / Bulan",
      "Total Tagihan (Rp)",
      "Nominal Bayar (Rp)",
      "Total Terbayar (Rp)",
      "Sisa Kekurangan (Rp)",
      "Status Tagihan",
      "Metode Pembayaran",
      "Tanggal Bayar"
    ]);
    paySheet.getRange("A1:L1")
      .setFontWeight("bold")
      .setBackground("#dbeafe")
      .setFontColor("#1e3a8a")
      .setHorizontalAlignment("center");
    paySheet.setFrozenRows(1);
  }

  // 3. SETUP SHEET: Absensi Siswa (Rekap per Pertemuan)
  var attSheet = ss.getSheetByName("Absensi Siswa");
  if (!attSheet) {
    attSheet = ss.insertSheet("Absensi Siswa");
  }
  if (attSheet.getLastRow() === 0) { // jangan menimpa data yang sudah ada
    attSheet.appendRow([
      "Waktu Catat",
      "Kelas",
      "Pertemuan Ke-",
      "Tanggal Kelas",
      "Topik Pembelajaran",
      "Nama Siswa",
      "Status Kehadiran",
      "Catatan Guru"
    ]);
    attSheet.getRange("A1:H1")
      .setFontWeight("bold")
      .setBackground("#dcfce7")
      .setFontColor("#14532d")
      .setHorizontalAlignment("center");
    attSheet.setFrozenRows(1);
  }

  // 4. SETUP SHEET: Nilai & Evaluasi Siswa
  var gradeSheet = ss.getSheetByName("Nilai & Evaluasi Siswa");
  if (!gradeSheet) {
    gradeSheet = ss.insertSheet("Nilai & Evaluasi Siswa");
  }
  if (gradeSheet.getLastRow() === 0) { // jangan menimpa data yang sudah ada
    gradeSheet.appendRow([
      "Waktu Catat",
      "Kelas",
      "Pertemuan Ke-",
      "Tanggal",
      "Nama Siswa",
      "Jenis Penilaian",
      "Judul / Topik Materi",
      "Nilai Angka",
      "Skor Maksimal",
      "Catatan / Evaluasi Guru"
    ]);
    gradeSheet.getRange("A1:J1")
      .setFontWeight("bold")
      .setBackground("#fef08a")
      .setFontColor("#713f12")
      .setHorizontalAlignment("center");
    gradeSheet.setFrozenRows(1);
  }

  return "Setup Database Master Lengkap Berhasil!";
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Kunci akses wali: diberikan setelah PIN benar, otomatis batal jika PIN diganti
function accessKey(token, pin) {
  var props = PropertiesService.getScriptProperties();
  var serverKey = props.getProperty("ACCESS_SIGNING_KEY");
  if (!serverKey) {
    serverKey = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("ACCESS_SIGNING_KEY", serverKey);
  }
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(token + "|" + pin, serverKey));
}

// Angka berawalan 0 sering dipotong oleh Sheets (012345 -> 12345)
function normalizePin(value) {
  var pin = String(value || "").trim();
  while (pin && pin.length < 6) pin = "0" + pin;
  return pin;
}

// Kolom tab "Data Akun Siswa": A ID, B Token, C Nama, D Panggilan, E Kelas,
// F PIN, G WhatsApp Guru, H Jadwal, I Tutor
function handleStudentAction(action, data) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa");
  if (!sheet) return { status: "error", message: "Tab 'Data Akun Siswa' tidak ditemukan." };

  var rows = sheet.getDataRange().getDisplayValues().slice(1);

  if (action === "list_students") { // hanya admin; PIN tidak pernah ikut dikirim
    if (clientSheetId()) return { status: "success", students: syncStudents() };
    var students = rows.filter(function (r) { return r[1] && r[2]; }).map(function (r) {
      return clientProfile(r).student;
    });
    return { status: "success", students: students };
  }

  if (action === "list_names") { // publik: nama dan kelas saja
    return { status: "success", students: listNames() };
  }

  var token = String(data.token || "").trim().toUpperCase();
  var cache = CacheService.getScriptCache();
  var failKey = "pinfail_" + token;
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= 5) {
    return { status: "success", valid: false, message: "Terlalu banyak percobaan. Coba lagi 10 menit lagi." };
  }

  for (var i = 0; i < rows.length; i++) {
    if (rows[i][1].trim().toUpperCase() !== token || !token) continue;

    var stored = normalizePin(rows[i][5]);
    var given = String(action === "update_pin" ? data.old_pin : data.pin);

    if (!stored || given !== stored) {
      cache.put(failKey, String(fails + 1), 600);
      return { status: "success", valid: false, message: "6-Digit PIN salah. Silakan periksa kembali." };
    }
    cache.remove(failKey);
    token = rows[i][1].trim();
    var profile = clientProfile(rows[i]);
    if (!profile) return { status: "success", valid: false, message: "Akun sudah tidak aktif. Hubungi admin les." };

    if (action === "update_pin") {
      if (!/^\d{6}$/.test(String(data.new_pin))) {
        return { status: "success", valid: false, message: "PIN baru harus 6 angka." };
      }
      if (String(data.new_pin) === stored) {
        return { status: "success", valid: false, message: "PIN baru harus berbeda dari PIN lama." };
      }
      sheet.getRange(i + 2, 6).setNumberFormat("@").setValue(String(data.new_pin));
      sheet.getRange(1, 14).setValue("PIN Diganti Wali");
      sheet.getRange(i + 2, 14).setValue(Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm"));
      return { status: "success", valid: true, message: "PIN berhasil diperbarui.", access_key: accessKey(token, String(data.new_pin)) };
    }
    return { status: "success", valid: true, message: "Verifikasi PIN berhasil.", access_key: accessKey(token, stored), student: profile.student };
  }
  return { status: "success", valid: false, message: "Data siswa tidak ditemukan." };
}

// Tab "Materi Pelajaran": A Tanggal, B Kelas, C Nama Materi, D Deskripsi
function handleMaterialAction(action, data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Materi Pelajaran");
  if (!sheet) {
    sheet = ss.insertSheet("Materi Pelajaran");
    sheet.appendRow(["Tanggal", "Kelas", "Nama Materi", "Deskripsi Singkat"]);
    sheet.getRange("A1:D1").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  if (action === "add_material") {
    // Awalan = + - @ diberi tanda petik agar tidak dianggap rumus
    var clean = function (v) {
      var text = String(v || "").trim().slice(0, 300);
      return /^[=+\-@]/.test(text) ? "'" + text : text;
    };
    if (!clean(data.class_name) || !clean(data.title)) {
      return { status: "error", message: "Kelas dan nama materi wajib diisi." };
    }
    var today = Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy");
    sheet.appendRow([today, clean(data.class_name), clean(data.title), clean(data.description)]);
    return { status: "success" };
  }

  var materials = sheet.getDataRange().getDisplayValues().slice(1)
    .filter(function (r) { return r[1] && r[2]; })
    .map(function (r) { return { date: r[0], class_name: r[1].trim(), title: r[2], description: r[3] }; })
    .reverse(); // terbaru di atas
  return { status: "success", materials: materials };
}

// Unggahan ke Google Drive. ID folder induk diisi di
// Project Settings > Script Properties dengan nama DRIVE_FOLDER_ID.
var MAX_IMAGE_CHARS = 4000000; // sekitar 3 MB gambar

function getUploadFolder(name) {
  var rootId = PropertiesService.getScriptProperties().getProperty("DRIVE_FOLDER_ID");
  if (!rootId) throw new Error("DRIVE_FOLDER_ID belum diisi di Script Properties.");
  // Boleh diisi ID saja atau link folder lengkap
  var fromLink = /folders\/([\w-]+)/.exec(rootId);
  var root = DriveApp.getFolderById(fromLink ? fromLink[1] : rootId.trim());
  // Cocokkan tanpa membedakan huruf besar/kecil agar tidak muncul folder ganda
  var folders = root.getFolders();
  while (folders.hasNext()) {
    var folder = folders.next();
    if (folder.getName().toLowerCase() === name.toLowerCase()) return folder;
  }
  return root.createFolder(name);
}

// Jalankan sekali dari editor untuk memberi izin Drive dan membuat sub-folder
function setupDrive() {
  getUploadFolder("Foto Kegiatan");
  getUploadFolder("Bukti Pembayaran");
}

function getLogSheet(name, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(header);
    sheet.getRange(1, 1, 1, header.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Awalan = + - @ diberi tanda petik agar tidak dianggap rumus
function cleanCell(v) {
  var text = String(v || "").trim().slice(0, 300);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function findStudent(token) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa");
  if (!sheet || !token) return null;
  var rows = sheet.getDataRange().getDisplayValues().slice(1);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][1].trim() === token) return { token: token, name: rows[i][2], pin: normalizePin(rows[i][5]), row: rows[i] };
  }
  return null;
}

function saveImage(folderName, dataUrl, fileName) {
  var match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ""));
  if (!match || match[2].length > MAX_IMAGE_CHARS) {
    throw new Error("File harus berupa foto dengan ukuran maksimal 3 MB.");
  }
  var safeName = String(fileName).replace(/[^\w .-]/g, "").slice(0, 80) + "." + match[1];
  var blob = Utilities.newBlob(Utilities.base64Decode(match[2]), "image/" + match[1], safeName);
  return getUploadFolder(folderName).createFile(blob);
}

function handleUploadAction(action, data) {
  var student = findStudent(String(data.token || "").trim());
  if (!student) return { status: "error", message: "Data siswa tidak ditemukan." };

  // Data milik anak hanya untuk wali yang PIN-nya sudah diperiksa (upload_photo: password admin)
  if (action !== "upload_photo" &&
      (!student.pin || data.access_key !== accessKey(student.token, student.pin))) {
    return { status: "unauthorized", message: "SESI_BERAKHIR" };
  }

  if (action === "my_profile") {
    var profile = clientProfile(student.row);
    if (!profile) return { status: "unauthorized", message: "SESI_BERAKHIR" };
    return { status: "success", student: profile.student, scores: profile.scores };
  }

  if (action === "my_records") {
    // Gagal membuat tagihan baru tidak boleh menutup data yang sudah ada
    try { ensureMonthlyBills(); } catch (err) { console.warn("Tagihan otomatis gagal: " + err); }
    return { status: "success", tuition: parentTuition(student), attendance: parentAttendance(student) };
  }

  var galleryHeader = ["Tanggal", "Token", "Nama Siswa", "Keterangan", "ID File"];
  var now = new Date();
  var stamp = Utilities.formatDate(now, "Asia/Jakarta", "yyyyMMdd-HHmmss");

  if (action === "list_gallery") {
    var photos = getLogSheet("Foto Kegiatan", galleryHeader).getDataRange().getDisplayValues().slice(1)
      .filter(function (r) { return r[1].trim() === student.token && r[4]; })
      .map(function (r) { return { date: r[0], caption: r[3], file_id: r[4] }; })
      .reverse();
    return { status: "success", photos: photos };
  }

  if (action === "upload_photo") {
    var photo = saveImage("Foto Kegiatan", data.image, stamp + " " + student.name);
    // Foto kegiatan harus bisa tampil di HP wali murid walau folder induk ditutup
    // Drive bisa menolak ini; foto tetap mengikuti akses folder induk
    try {
      photo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (err) {
      console.warn("Gagal mengatur akses foto: " + err);
    }
    getLogSheet("Foto Kegiatan", galleryHeader).appendRow([
      Utilities.formatDate(now, "Asia/Jakarta", "dd/MM/yyyy"),
      student.token, student.name, cleanCell(data.caption), photo.getId()
    ]);
    return { status: "success" };
  }

  // upload_proof: akses file mengikuti folder induk
  var proof = saveImage("Bukti Pembayaran", data.image, stamp + " " + student.name);
  getLogSheet("Bukti Pembayaran", [
    "Waktu", "Token", "Nama Siswa", "Periode", "Nominal (Rp)",
    "Tanggal Transfer", "4 Digit Rekening", "Nama Pengirim", "Link Bukti"
  ]).appendRow([
    Utilities.formatDate(now, "Asia/Jakarta", "dd/MM/yyyy HH:mm"),
    student.token, student.name, "'" + cleanCell(data.period).replace(/^'/, ""), cleanCell(data.amount),
    cleanCell(data.transfer_date), cleanCell(data.sender_last4), cleanCell(data.sender_name),
    proof.getUrl()
  ]);
  notifyAdmin("Bukti bayar baru", "Wali " + student.name + ": " + cleanCell(data.period).replace(/^'/, "") + ", " + rupiah(data.amount) + ". Mohon dicek.");
  return { status: "success" };
}

// Aksi khusus admin/tutor. Password diisi di Script Properties: ADMIN_PASSWORD
var ADMIN_ACTIONS = ["admin_login", "list_students", "get_scores", "save_scores", "add_material", "upload_photo", "absensi_baru",
  "catat_penilaian", "pembayaran_lunas", "catat_pembayaran", "get_billing", "save_billing", "delete_bill",
  "save_note", "get_attendance", "set_attendance", "remind_bills"];

// Mengembalikan pesan penolakan, atau null jika password benar
function checkAdmin(data) {
  var expected = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!expected) return "ADMIN_PASSWORD belum diisi di Script Properties.";
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get("adminfail") || 0);
  if (fails >= 10) return "Terlalu banyak percobaan. Coba lagi 10 menit lagi.";
  if (String(data.admin_password || "") !== expected) {
    cache.put("adminfail", String(fails + 1), 600);
    return "Password admin salah.";
  }
  cache.remove("adminfail");
  return null;
}

function doPost(e) {
  try {
    var rawData = e.postData.contents;
    var request = JSON.parse(rawData);
    var secret = request.secret;
    var action = request.action;
    var idempotencyKey = request.idempotency_key;
    var data = request.data || {};
    var timestamp = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

    // 1. AUTENTIKASI WEBHOOK DENGAN SHARED SECRET
    if (!secret || secret !== EXPECTED_WEBHOOK_SECRET) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        message: "Akses ditolak: Invalid or missing webhook secret."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (ADMIN_ACTIONS.indexOf(action) !== -1) {
      var denied = checkAdmin(data);
      if (denied) return jsonResponse({ status: "unauthorized", message: denied });
      if (action === "admin_login") return jsonResponse({ status: "success" });
    }

    // NOTIFIKASI HP
    if (action === "push_key" || action === "subscribe_push" || action === "unsubscribe_push") {
      return jsonResponse(handlePushAction(action, data));
    }

    if (action === "remind_bills") return jsonResponse(remindBills());

    // AKUN SISWA (mode sementara selama Supabase belum tersedia)
    if (action === "list_students" || action === "list_names" || action === "verify_pin" || action === "update_pin") {
      return jsonResponse(handleStudentAction(action, data));
    }

    // NILAI AKHIR UNIT (ditulis ke file klien)
    if (action === "get_scores" || action === "save_scores" || action === "save_note") {
      return jsonResponse(handleScoreAction(action, data));
    }

    // ABSENSI SEKALI PENCET
    if (action === "get_attendance" || action === "set_attendance") {
      return jsonResponse(handleAttendanceAction(action, data));
    }

    // TAGIHAN & TARIF SPP
    if (action === "get_billing" || action === "save_billing" || action === "delete_bill") {
      return jsonResponse(handleBillingAction(action, data));
    }

    // MATERI PELAJARAN (opsional)
    if (action === "list_materials" || action === "add_material") {
      return jsonResponse(handleMaterialAction(action, data));
    }

    // FOTO KEGIATAN & BUKTI PEMBAYARAN (Google Drive)
    if (action === "upload_photo" || action === "list_gallery" || action === "upload_proof" || action === "my_profile" || action === "my_records") {
      return jsonResponse(handleUploadAction(action, data));
    }

    // 2. CEK IDEMPOTENSI (Mencegah Baris Duplikat jika di-retry atau diklik ganda)
    if (idempotencyKey) {
      var cache = CacheService.getScriptCache();
      var cached = cache.get("idem_" + idempotencyKey);
      if (cached) {
        return ContentService.createTextOutput(JSON.stringify({
          status: "duplicate_ignored",
          message: "Transaksi duplikat diabaikan (idempotency key matched)."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      // Simpan kunci idempotensi selama 6 jam (21600 detik)
      cache.put("idem_" + idempotencyKey, "processed", 21600);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. SINKRONISASI PEMBAYARAN SPP & CICILAN
    if (action === "pembayaran_lunas" || action === "catat_pembayaran") {
      var sheet = ss.getSheetByName("Pembayaran SPP");
      if (!sheet) {
        setupDatabaseMaster();
        sheet = ss.getSheetByName("Pembayaran SPP");
      }

      var totalAmount = Number(data.total_amount || data.amount || 0);
      var paidThisTime = Number(data.amount || 0);
      var totalPaidSoFar = Number(data.paid_amount !== undefined ? data.paid_amount : totalAmount);
      var remaining = Number(data.remaining_amount !== undefined ? data.remaining_amount : (totalAmount - totalPaidSoFar));
      var statusTagihan = String(data.status || (remaining <= 0 ? "LUNAS" : "CICILAN")).toUpperCase();

      sheet.appendRow([
        timestamp,
        data.student_name || "-",
        data.class_level || "-",
        data.title || "SPP Reguler",
        data.period || "-",
        totalAmount,
        paidThisTime,
        totalPaidSoFar,
        remaining,
        statusTagihan,
        data.payment_method || "Transfer Bank / Cash",
        data.payment_date || timestamp
      ]);

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        message: "Data pembayaran & cicilan berhasil dicatat ke Google Sheets"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 2. SINKRONISASI ABSENSI KELAS (Support Batch Multi-Siswa & Nomor Pertemuan)
    if (action === "absensi_baru") {
      var attSheet = ss.getSheetByName("Absensi Siswa");
      if (!attSheet) {
        setupDatabaseMaster();
        attSheet = ss.getSheetByName("Absensi Siswa");
      }

      // Jika data dikirim berupa array records
      if (data.records && Array.isArray(data.records)) {
        for (var r = 0; r < data.records.length; r++) {
          var rec = data.records[r];
          attSheet.appendRow([
            timestamp,
            rec.class_name || data.class_name || "-",
            rec.meeting_number || data.meeting_number || 1,
            rec.date || timestamp,
            rec.topic || "-",
            rec.student_name || "-",
            rec.status || "Hadir",
            rec.teacher_note || "-"
          ]);
        }
      } else {
        attSheet.appendRow([
          timestamp,
          data.class_name || "-",
          data.meeting_number || 1,
          data.date || timestamp,
          data.topic || "-",
          data.student_name || "-",
          data.status || "Hadir",
          data.teacher_note || "-"
        ]);
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        message: "Data absensi berhasil masuk ke Google Sheets"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 3. SINKRONISASI PENILAIAN SISWA (Tugas, Kuis, Unit Test)
    if (action === "catat_penilaian") {
      var gradeSheet = ss.getSheetByName("Nilai & Evaluasi Siswa");
      if (!gradeSheet) {
        setupDatabaseMaster();
        gradeSheet = ss.getSheetByName("Nilai & Evaluasi Siswa");
      }

      if (data.records && Array.isArray(data.records)) {
        for (var g = 0; g < data.records.length; g++) {
          var gRec = data.records[g];
          gradeSheet.appendRow([
            timestamp,
            gRec.class_name || data.class_name || "-",
            gRec.meeting_number || data.meeting_number || 1,
            gRec.date || timestamp,
            gRec.student_name || "-",
            gRec.assessment_type || "Tugas",
            gRec.assessment_title || "-",
            gRec.score || 0,
            gRec.max_score || 100,
            gRec.teacher_feedback || "-"
          ]);
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        message: "Data nilai siswa berhasil masuk ke Google Sheets"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "ignored",
      message: "Action tidak dikenali"
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput("Webhook Portal Wali Murid Rumah Belajar English Aktif!");
}
