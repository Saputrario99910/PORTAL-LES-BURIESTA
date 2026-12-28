/**
 * Absensi sekali pencet. Tab "Absensi Siswa": A Waktu, B Kelas, C Pertemuan, D Tanggal,
 * E Topik, F Nama, G Status, H Catatan. Satu anak satu baris per tanggal.
 */
var ATTENDANCE_HEADER = ["Waktu", "Kelas", "Pertemuan", "Tanggal", "Topik", "Nama Siswa", "Status", "Catatan"];

// Status pada tanggal itu dan rekap seluruh pertemuan kelas
function summarizeAttendance(rows, className, date) {
  var latest = {};
  rows.forEach(function (r) {
    if (r[1] === className) latest[nameKey(r[5]) + "|" + r[3]] = r;
  });
  var today = {}, totals = {};
  Object.keys(latest).forEach(function (key) {
    var r = latest[key], name = nameKey(r[5]), status = String(r[6]).trim();
    if (status !== "Hadir" && status !== "Izin") return;
    totals[name] = totals[name] || { Hadir: 0, Izin: 0 };
    totals[name][status]++;
    if (r[3] === date) today[name] = status;
  });
  return { today: today, totals: totals };
}

// Tanggal yang sama memakai nomor pertemuan yang sama, tanggal baru lanjut ke nomor berikutnya
function meetingNumber(rows, className, date) {
  var highest = 0;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][1] !== className) continue;
    if (rows[i][3] === date) return Number(rows[i][2]) || 1;
    highest = Math.max(highest, Number(rows[i][2]) || 0);
  }
  return highest + 1;
}

function handleAttendanceAction(action, data) {
  var className = cleanCell(data.class_name);
  var date = String(data.date || "");
  if (!className || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { status: "error", message: "Kelas atau tanggal tidak benar." };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getLogSheet("Absensi Siswa", ATTENDANCE_HEADER);
    var rows = sheet.getDataRange().getDisplayValues().slice(1);
    if (action === "set_attendance") {
      var name = cleanCell(data.name);
      if (!name || (data.status !== "Hadir" && data.status !== "Izin")) return { status: "error", message: "Data absensi tidak lengkap." };
      var at = rows.length + 2;
      for (var i = 0; i < rows.length; i++) {
        if (rows[i][1] === className && rows[i][3] === date && nameKey(rows[i][5]) === nameKey(name)) at = i + 2;
      }
      var row = [Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm"), className,
        String(meetingNumber(rows, className, date)), date, cleanCell(data.topic) || "-", name, data.status, "-"];
      sheet.getRange(at, 1, 1, row.length).setNumberFormat("@").setValues([row]);
      return { status: "success" };
    }
    var summary = summarizeAttendance(rows, className, date);
    return { status: "success", today: summary.today, totals: summary.totals };
  } finally {
    lock.releaseLock();
  }
}
