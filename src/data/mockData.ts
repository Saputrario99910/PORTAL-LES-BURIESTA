import {
  Student,
  AttendanceRecord,
  GalleryItem,
  TuitionRecord,
  BankAccount,
  LearningPlanItem,
  UnitExamResult,
  BookCurriculum,
  InstitutionConfig,
} from '../types/index.ts';

// 6. Konfigurasi Lembaga Belajar (Mudah disesuaikan nama dan logonya kapan saja)
export const initialInstitutionConfig: InstitutionConfig = {
  name: 'Speak Now English Course',
  tagline: 'Membangun Kepercayaan Diri Berbahasa Inggris Sejak Dini',
  short_name: 'SNEC',
  logo_url: '/logo-mark.png', // Kosong = gunakan logo inisial, atau isi path gambar / URL
  badge_text: 'Portal Resmi Wali Murid',
  address: '',
  phone: '',
};

export const mockStudents: Student[] = [];

// 1. Data Hasil Ujian Unit Test Murid (Untuk Grafik dan Nilai Asli)
export const mockUnitExamResults: UnitExamResult[] = [];

// 3. Silabus Rencana Belajar Multi-Pertemuan per Buku
export const mockBookCurriculum: BookCurriculum[] = [];

// 8 Minggu Terakhir Absensi Kenzo
export const mockAttendanceRecords: AttendanceRecord[] = [];

// 4. Galeri Hasil Belajar & Multi-Foto Kegiatan (Contoh: Cooking Class dengan 10 Foto)
export const mockGalleryItems: GalleryItem[] = [];

// 3 Bulan Terakhir Iuran
export const mockTuitionRecords: TuitionRecord[] = [];

// Data Rekening Lembaga Les
export const courseBankAccounts: BankAccount[] = [
  {
    bank_name: 'BCA',
    account_number: '0183283453',
    account_holder: 'Khalif Rahmi Riesta Fauzi',
    instructions: 'Setelah transfer, kirim buktinya lewat tombol Upload Bukti di atas.',
  },
];

// Data Rencana Belajar (Legacy 4 Pertemuan kompatibel)
export const mockLearningPlans: LearningPlanItem[] = [];
