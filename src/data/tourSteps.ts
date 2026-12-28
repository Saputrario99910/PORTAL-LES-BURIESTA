import type { TourStep } from '../components/GuideTour.tsx';

export const parentTourSteps: TourStep[] = [
  { title: 'Selamat datang, Ayah/Bunda 👋', text: 'Ini panduan singkat isi portal. Bisa dilewati kapan saja.' },
  { target: 'child-switcher', title: 'Ganti / tambah anak', text: 'Punya lebih dari satu anak les? Pindah atau tambahkan di sini.' },
  { target: 'logout', title: 'Kunci / Keluar', text: 'Tekan untuk keluar akun. Jika Kunci App aktif, portal hanya dikunci.' },
  { target: 'pin-warning', title: 'Ganti PIN dulu', text: 'PIN dari admin sebaiknya diganti dengan PIN buatan sendiri. Ketuk kotak ini.' },
  { target: 'child-data', title: 'Data Ananda', text: 'Kelas, tanggal lahir, alamat, dan nomor WA. Jika ada yang keliru, hubungi admin.' },
  { target: 'tab-attendance', title: 'Absen', text: 'Catatan kehadiran anak di kelas.' },
  { target: 'tab-exam_results', title: 'Nilai', text: 'Nilai ujian akhir tiap unit.' },
  { target: 'tab-learning_plan', title: 'Pelajaran', text: 'Materi yang dipelajari di kelas.' },
  { target: 'tab-gallery', title: 'Foto', text: 'Foto kegiatan anak di kelas.' },
  { target: 'tab-tuition', title: 'Bayar SPP', text: 'Lihat tagihan les dan kirim foto bukti transfer.' },
  { target: 'bottom-nav', title: 'Menu cepat', text: 'Menu yang sama selalu ada di bawah layar.' },
  { target: 'chat-admin', title: 'Hubungi Admin', text: 'Langsung membuka WhatsApp admin les.' },
  { target: 'change-pin', title: 'Ganti PIN Masuk', text: 'Ubah 6 angka PIN kapan saja.' },
  { target: 'app-lock', title: 'Kunci App', text: 'Jika diaktifkan, portal minta kunci lagi saat dibuka kembali.' },
];

export const adminTourSteps: TourStep[] = [
  { title: 'Selamat datang di Halaman Admin', text: 'Ini panduan singkat tiap tombol. Bisa dilewati kapan saja.' },
  { target: 'billing-settings', title: 'Pengaturan Tagihan / SPP', text: 'SPP tiap anak diambil dari spreadsheet; tambahkan biaya atau tunggakan per anak. Tagihan bulanan muncul sendiri. Bisa juga buat tagihan khusus.' },
  { target: 'upload-photo', title: 'Upload Foto Kegiatan', text: 'Kirim foto kegiatan ke portal wali.' },
  { target: 'material', title: 'Isi Materi', text: 'Tulis materi yang dipelajari kelas. Boleh dikosongkan.' },
  { target: 'scores', title: 'Isi Nilai Unit', text: 'Pilih kelas dan unit, lalu isi nilai tiap siswa. Dipakai saat ujian akhir unit.' },
  { target: 'classes', title: 'Kelas & Absensi', text: 'Pilih kelas untuk mencatat kehadiran dan catatan guru.' },
  { target: 'finance', title: 'Ringkasan Keuangan', text: 'Total uang masuk dan sisa tagihan yang belum dibayar.' },
  { target: 'billing-list', title: 'Daftar Tagihan', text: 'Di sini: Kirim Tagihan WA ke wali, catat Cicil, atau tandai Lunas. Bisa disaring per kelas dan status.' },
  { target: 'admin-logout', title: 'Keluar Admin', text: 'Keluar dari halaman admin. Lakukan jika memakai HP orang lain.' },
];
