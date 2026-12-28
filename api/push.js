/**
 * Pengirim notifikasi HP. Dipanggil oleh Apps Script, yang membawa kunci VAPID-nya sendiri,
 * sehingga tidak ada rahasia yang disimpan di Vercel: tanpa kunci privat, pesan ditolak layanan push.
 */
import * as webpush from 'web-push';

// Hanya layanan push resmi, agar fungsi ini tidak bisa dipakai menghubungi alamat lain
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/;

const allowed = (endpoint) => {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.test(url.hostname);
  } catch {
    return false;
  }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  const { vapid, messages } = req.body || {};
  if (!vapid?.publicKey || !vapid?.privateKey || !Array.isArray(messages) || messages.length > 100) {
    return res.status(400).json({ error: 'Permintaan tidak lengkap.' });
  }

  const gone = [];
  let sent = 0;
  await Promise.all(
    messages.map(async ({ subscription, title, body, url }) => {
      if (!allowed(subscription?.endpoint)) return;
      try {
        await webpush.sendNotification(subscription, JSON.stringify({ title, body, url }), {
          vapidDetails: { subject: 'https://speak-now-course.vercel.app', ...vapid },
          TTL: 60 * 60 * 24 * 3,
          timeout: 8000,
        });
        sent += 1;
      } catch (err) {
        // 404/410: HP sudah mencabut izin atau memasang ulang
        if (err.statusCode === 404 || err.statusCode === 410) gone.push(subscription.endpoint);
        else console.warn('Gagal kirim notifikasi:', err.statusCode || err.message);
      }
    })
  );
  return res.status(200).json({ sent, gone });
}
