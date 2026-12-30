import { InvoiceLineItem } from '../types/index.ts';

export interface AdminPaymentVerification {
  auto?: boolean; // dibuat oleh tagihan otomatis
  id: string;
  student_id: string;
  student_name: string;
  nickname: string;
  class_name?: string; // misal: Kids A, Kids B, Teens 1, Teens 2
  student_class: string;
  billing_title?: string;
  billing_month: string;
  billing_type?: 'bulanan' | 'per_pertemuan' | 'lainnya';
  amount: number; // Total tagihan asli
  total_amount?: number;
  paid_amount?: number; // Jumlah yang sudah dibayar
  remaining_amount?: number; // Sisa kekurangan tagihan
  line_items?: InvoiceLineItem[];
  upload_date: string;
  proof_image_url: string;
  sender_bank: string;
  sender_account_name: string;
  status: 'menunggu' | 'lunas' | 'cicilan';
  verified_at?: string;
  payment_history?: {
    date: string;
    amount: number;
    method?: string;
    note?: string;
  }[];
}

export interface AdminStudentOption {
  id: string;
  name: string;
  class_name?: string;
  class_level: string;
  spp?: number; // dari kolom SPP spreadsheet
}

// 10 Siswa Indonesia dengan Status Pembayaran Menunggu Verifikasi & Contoh Cicilan
export const initialAdminPayments: AdminPaymentVerification[] = [];

// Konfigurasi Default Tagihan Rutin Lembaga
export interface RecurringBillingRule {
  id: string;
  title: string;
  billing_type: 'bulanan' | 'per_pertemuan' | 'lainnya';
  default_amount: number;
  class_amounts?: Record<string, number>; // SPP per kelas
  student_amounts?: Record<string, number>; // SPP per anak yang diubah di web
  active: boolean;
  auto?: boolean; // tagihan bulanan dibuat sendiri oleh server
  start?: string; // bulan pertama tagihan otomatis, "yyyy-MM"
  extras?: ExtraFee[];
}

export interface ExtraFee {
  id: string;
  name: string;
  amount: number;
  class_name: string; // '' = semua kelas
  student_id?: string; // diisi jika hanya untuk satu anak
  start: string; // yyyy-MM
  months: number; // 0 = terus-menerus
}

export const initialRecurringBillingRules: RecurringBillingRule[] = [];

// Opsi Siswa untuk Form Dropdown Galeri & Tagihan Baru
export const adminStudentOptions: AdminStudentOption[] = [];
