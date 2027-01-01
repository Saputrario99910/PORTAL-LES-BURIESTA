/**
 * Jalankan eksporDataSupabase() dari editor saat akan pindah ke Supabase. Hasilnya file CSV
 * di folder Drive pribadi "Ekspor Supabase". Isinya data pribadi anak dan PIN: jangan dibagikan.
 */
var EXPORT_TABS = {
  "Data Akun Siswa": "siswa", "DAFTAR KELAS": "daftar_kelas", "SCORE SISWA": "nilai_lengkap", "SCORE": "nilai_panggilan",
  "Catatan Nilai": "catatan_nilai", "Tarif SPP": "tarif_spp", "Pembayaran SPP": "riwayat_pembayaran",
  "Bukti Pembayaran": "bukti_pembayaran", "Absensi Siswa": "absensi", "Foto Kegiatan": "foto", "Materi Pelajaran": "materi"
};
var BILL_COLUMNS = ["id", "student_id", "student_name", "student_class", "billing_title", "billing_month", "billing_type",
  "amount", "paid_amount", "remaining_amount", "status", "line_items", "payment_history"];

function toCsv(rows) {
  return rows.map(function (r) {
    return r.map(function (v) { return '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"'; }).join(",");
  }).join("\r\n");
}

function eksporDataSupabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var folder = DriveApp.createFolder("Ekspor Supabase " + Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd HHmm"));
  var save = function (name, rows) {
    folder.createFile(name + ".csv", toCsv(rows), "text/csv");
    Logger.log(name + ".csv: " + (rows.length - 1) + " baris");
  };
  Object.keys(EXPORT_TABS).forEach(function (tab) {
    var sheet = ss.getSheetByName(tab);
    if (sheet) save(EXPORT_TABS[tab], sheet.getDataRange().getDisplayValues());
    else Logger.log("Tab '" + tab + "' tidak ada, dilewati.");
  });
  var billSheet = ss.getSheetByName("Data Tagihan");
  if (billSheet) {
    save("tagihan", [BILL_COLUMNS].concat(readBills(billSheet).map(function (b) {
      return BILL_COLUMNS.map(function (k) { return typeof b[k] === "object" ? JSON.stringify(b[k]) : b[k]; });
    })));
  }
  Logger.log("Selesai: " + folder.getUrl());
}
