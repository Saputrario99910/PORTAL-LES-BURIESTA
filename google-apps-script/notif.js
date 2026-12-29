/**
 * Notifikasi HP untuk wali dan admin, plus ketukan harian agar proyek Supabase tidak dibekukan.
 * Kunci (PUSH_CONFIG, SUPABASE_CONFIG) ada di config.local.js yang tidak ikut ke GitHub.
 * SEKALI SAJA: jalankan setupNotifikasi() dari editor Apps Script lalu beri izin.
 */
var PUSH_HEADER = ["Waktu", "Peran", "Token Siswa", "Alamat HP", "Data (jangan diubah)"];
var PUSH_RELAY = "https://speak-now-course.vercel.app/api/push";

function setupNotifikasi() {
  getLogSheet("Notifikasi HP", PUSH_HEADER);
  UrlFetchApp.getRequest(PUSH_RELAY); // memunculkan izin akses internet
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "pingSupabase") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("pingSupabase").timeBased().everyDays(1).atHour(7).create();
  pingSupabase();
}

// Jadwal harian jam 7 pagi (dibuat oleh setupNotifikasi): terbitkan tagihan bulan ini, lalu ketuk Supabase
function pingSupabase() {
  try { ensureMonthlyBills(); } catch (err) { console.warn("Tagihan otomatis gagal: " + err); }
  if (typeof SUPABASE_CONFIG === "undefined") return;
  try {
    var res = UrlFetchApp.fetch(SUPABASE_CONFIG.url + "/rest/v1/students?select=id&limit=1", {
      headers: { apikey: SUPABASE_CONFIG.anonKey, Authorization: "Bearer " + SUPABASE_CONFIG.anonKey },
      muteHttpExceptions: true
    });
    console.log("Supabase menjawab: " + res.getResponseCode());
  } catch (err) {
    console.warn("Supabase tidak bisa dihubungi: " + err);
  }
}

function pushRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Notifikasi HP");
  if (!sheet) return [];
  return sheet.getDataRange().getDisplayValues().slice(1)
    .map(function (r, i) { return { row: i + 2, role: r[1], token: r[2], endpoint: r[3], subscription: parseJson(r[4]) }; })
    .filter(function (r) { return r.subscription; });
}

function removeRows(match) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Notifikasi HP");
    pushRows().filter(match).reverse().forEach(function (r) { sheet.deleteRow(r.row); });
  } finally {
    lock.releaseLock();
  }
}

function handlePushAction(action, data) {
  if (action === "push_key") {
    if (typeof PUSH_CONFIG === "undefined") return { status: "error", message: "Notifikasi belum disiapkan." };
    return { status: "success", public_key: PUSH_CONFIG.publicKey };
  }

  var role = data.role === "admin" ? "admin" : "wali";
  var token = role === "wali" ? String(data.token || "").trim() : "";
  var sub = data.subscription || {};
  var endpoint = String(sub.endpoint || data.endpoint || "");

  if (action === "unsubscribe_push") { // alamat HP hanya diketahui HP itu sendiri
    removeRows(function (r) { return r.endpoint === endpoint && r.role === role && r.token === token; });
    return { status: "success" };
  }

  if (role === "admin") {
    var denied = checkAdmin(data);
    if (denied) return { status: "unauthorized", message: denied };
  } else {
    var student = findStudent(token);
    if (!student || !student.pin || data.access_key !== accessKey(student.token, student.pin)) {
      return { status: "unauthorized", message: "SESI_BERAKHIR" };
    }
  }
  var keys = sub.keys || {};
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !keys.p256dh || !keys.auth) {
    return { status: "error", message: "Data notifikasi tidak lengkap." };
  }
  removeRows(function (r) { return r.endpoint === endpoint && r.role === role && r.token === token; });
  getLogSheet("Notifikasi HP", PUSH_HEADER).appendRow([
    Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm"), role, token, endpoint,
    JSON.stringify({ endpoint: endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) } })
  ]);
  return { status: "success" };
}

// Notifikasi tidak boleh menggagalkan penyimpanan data
function sendPush(messages) {
  if (typeof PUSH_CONFIG === "undefined" || !messages.length) return;
  try {
    var gone = [];
    for (var i = 0; i < messages.length; i += 100) {
      var res = UrlFetchApp.fetch(PUSH_RELAY, {
        method: "post", contentType: "application/json", muteHttpExceptions: true,
        payload: JSON.stringify({ vapid: PUSH_CONFIG, messages: messages.slice(i, i + 100) })
      });
      if (res.getResponseCode() === 200) gone = gone.concat(parseJson(res.getContentText()).gone || []);
      else console.warn("Notifikasi gagal: " + res.getResponseCode());
    }
    if (gone.length) removeRows(function (r) { return gone.indexOf(r.endpoint) !== -1; });
  } catch (err) {
    console.warn("Notifikasi gagal: " + err);
  }
}

function rupiah(n) {
  return "Rp" + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function notifyAdmin(title, body) {
  sendPush(pushRows().filter(function (r) { return r.role === "admin"; }).map(function (r) {
    return { subscription: r.subscription, title: title, body: body, url: "/admin" };
  }));
}

/** Kabar untuk wali dari perubahan tagihan: baru terbit, dicicil, atau lunas */
function billEvents(before, after) {
  var old = {};
  before.forEach(function (b) { old[b.id] = b; });
  var events = [];
  after.forEach(function (b) {
    var was = old[b.id];
    var label = b.billing_title + " " + b.billing_month + " (" + b.student_name + ")";
    if (b.status === "lunas") {
      if (!was || was.status !== "lunas") events.push({ id: b.student_id, title: "Pembayaran sudah diterima ✓", body: label + " LUNAS. Terima kasih." });
    } else if (b.status === "cicilan") {
      if (!was || Number(b.paid_amount) > Number(was.paid_amount || 0)) {
        events.push({ id: b.student_id, title: "Cicilan sudah diterima", body: label + ". Sisa " + rupiah(b.remaining_amount) + "." });
      }
    } else if (!was && b.status === "menunggu") {
      events.push({ id: b.student_id, title: "Tagihan baru", body: label + " " + rupiah(b.amount) + "." });
    }
  });
  return events;
}

function notifyParents(events) {
  if (!events.length) return;
  var rows = pushRows().filter(function (r) { return r.role === "wali"; });
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Data Akun Siswa");
  if (!rows.length || !sheet) return;
  var tokenOf = {}; // ID siswa di tagihan -> token akun
  sheet.getDataRange().getDisplayValues().slice(1).forEach(function (r) { tokenOf[r[0] || r[1]] = r[1].trim(); });
  var messages = [];
  events.forEach(function (e) {
    rows.forEach(function (r) {
      if (r.token && r.token === tokenOf[e.id]) messages.push({ subscription: r.subscription, title: e.title, body: e.body, url: "/" });
    });
  });
  sendPush(messages);
}

// Jalankan dari editor untuk mencari sebab notifikasi tidak muncul
function tesNotifikasi() {
  var rows = pushRows();
  console.log("HP terdaftar: " + rows.length + " (" + rows.map(function (r) { return r.role; }).join(", ") + ")");
  if (!rows.length) return;
  var res = UrlFetchApp.fetch(PUSH_RELAY, {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    payload: JSON.stringify({ vapid: PUSH_CONFIG, messages: rows.map(function (r) {
      return { subscription: r.subscription, title: "Tes notifikasi", body: "Kalau ini muncul, notifikasi sudah jalan.", url: "/" };
    }) })
  });
  console.log("Jawaban server: " + res.getResponseCode() + " " + res.getContentText().replace(/https:\/\/[^"]+/g, "(alamat HP)"));
}
