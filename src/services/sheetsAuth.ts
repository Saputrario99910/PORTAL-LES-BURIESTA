/**
 * Mode sementara: akun & PIN siswa dibaca dari Google Spreadsheet lewat Apps Script.
 * Aktif jika VITE_PIN_SOURCE=spreadsheet. Hapus variabel itu untuk kembali ke Supabase.
 */
import { googleSheetsWebhookUrl, googleSheetsWebhookSecret, getAdminPassword } from '../lib/supabase.ts';
import { mockStudents } from '../data/mockData.ts'; // kosong; hanya untuk mode non-spreadsheet
import { Student, GalleryItem, UnitExamResult, TuitionRecord, AttendanceRecord } from '../types/index.ts';
import type { AdminPaymentVerification, RecurringBillingRule } from '../data/adminMockData.ts';

export const useSpreadsheetAuth =
  import.meta.env.VITE_PIN_SOURCE === 'spreadsheet' && Boolean(googleSheetsWebhookUrl);

const CACHE_KEY = 'rbe_sheet_students';
const ACCESS_PREFIX = 'rbe_access_';
export const SESSION_EXPIRED = 'SESI_BERAKHIR';

export const hasAccessKey = (token: string) => Boolean(localStorage.getItem(ACCESS_PREFIX + token));
export const clearAccessKeys = () =>
  Object.keys(localStorage)
    .filter((k) => k.startsWith(ACCESS_PREFIX))
    .forEach((k) => localStorage.removeItem(k));
const accessKeyFor = (token: string) => localStorage.getItem(ACCESS_PREFIX + token) || '';

async function callSheet(action: string, data: Record<string, unknown>) {
  const response = await fetch(googleSheetsWebhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action,
      secret: googleSheetsWebhookSecret,
      data: ['add_material', 'upload_photo', 'list_students', 'get_scores', 'save_scores', 'get_billing', 'save_billing', 'delete_bill', 'save_note', 'get_attendance', 'set_attendance', 'remind_bills'].includes(action)
        ? { ...data, admin_password: getAdminPassword() }
        : data,
    }),
  });
  const result = await response.json();
  if (result?.status !== 'success') {
    throw new Error(result?.message || 'Spreadsheet tidak merespons dengan benar.');
  }
  return result;
}

export interface ClassScores {
  units: number[];
  students: { name: string; missing: boolean; scores: Record<number, number>; notes?: Record<number, string> }[];
}

export async function saveScoreNote(name: string, unit: number, note: string): Promise<void> {
  await callSheet('save_note', { name, unit, note });
}

export interface ClassAttendance {
  today: Record<string, 'Hadir' | 'Izin'>; // kunci: nama huruf kecil
  totals: Record<string, { Hadir: number; Izin: number }>;
}

export async function fetchAttendance(className: string, date: string): Promise<ClassAttendance> {
  return callSheet('get_attendance', { class_name: className, date });
}

export async function setAttendance(data: { class_name: string; date: string; name: string; status: 'Hadir' | 'Izin'; topic: string }): Promise<void> {
  await callSheet('set_attendance', data);
}

export async function fetchClassScores(className: string): Promise<ClassScores> {
  return callSheet('get_scores', { class_name: className });
}

export async function saveClassScores(
  className: string,
  unit: number,
  scores: { name: string; score: string }[]
): Promise<{ saved: number; skipped: string[] }> {
  return callSheet('save_scores', { class_name: className, unit, scores });
}

export async function fetchBilling(): Promise<{ bills: AdminPaymentVerification[]; rule: RecurringBillingRule | null }> {
  return callSheet('get_billing', {});
}

export async function saveBilling(data: { bills?: AdminPaymentVerification[]; rule?: RecurringBillingRule }): Promise<void> {
  await callSheet('save_billing', data);
}

export async function deleteBill(id: string): Promise<void> {
  await callSheet('delete_bill', { id });
}

/** Langganan notifikasi HP; peran admin ikut membawa password admin */
export async function pushRequest(
  action: 'push_key' | 'subscribe_push' | 'unsubscribe_push',
  data: { role?: 'wali' | 'admin'; token?: string; subscription?: PushSubscriptionJSON; endpoint?: string }
): Promise<{ public_key?: string }> {
  return callSheet(action, {
    ...data,
    access_key: data.token ? accessKeyFor(data.token) : undefined,
    admin_password: data.role === 'admin' ? getAdminPassword() : undefined,
  });
}

export async function remindBills(): Promise<{ students: number; reached: number; sent: number }> {
  return callSheet('remind_bills', {});
}

/** Melempar Error jika password ditolak */
export async function adminLogin(password: string): Promise<void> {
  await callSheet('admin_login', { admin_password: password });
}

export async function sheetPinRequest(
  action: 'verify_pin' | 'update_pin',
  data: Record<string, string>
): Promise<{ success: boolean; message: string; student?: Student }> {
  try {
    const result = await callSheet(action, data);
    if (result.access_key) localStorage.setItem(ACCESS_PREFIX + data.token, result.access_key);
    return { success: result.valid === true, message: result.message, student: result.student && toStudent(result.student) };
  } catch (e) {
    console.warn('Gagal menghubungi spreadsheet:', e);
    return { success: false, message: 'Gagal terhubung ke spreadsheet.' };
  }
}

const toStudent = (row: Student) =>
  ({ ...row, class_id: row.class_level, class_name: row.class_level, avatar_url: '/logo-mark.png' }) as Student;

/** Web wali hanya menyimpan anak yang PIN-nya sudah diperiksa di HP ini */
const MINE_KEY = 'rbe_my_students';
export function getMyStudents(): Student[] {
  try {
    const saved = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
export const saveMyStudents = (list: Student[]) => localStorage.setItem(MINE_KEY, JSON.stringify(list));
export const clearMyStudents = () => localStorage.removeItem(MINE_KEY);

/** Daftar nama untuk layar login (tanpa data diri) */
export async function fetchNames(): Promise<Student[]> {
  const result = await callSheet('list_names', {});
  return result.students.map(toStudent);
}

export async function fetchMyProfile(token: string): Promise<{ student: Student; results: UnitExamResult[] }> {
  const data = await callSheet('my_profile', { token, access_key: accessKeyFor(token) });
  const student = toStudent(data.student);
  const results = data.scores.map((s: { unit: number; score: number; note?: string }) => ({
    id: `${token}-${s.unit}`,
    student_id: student.id,
    book_name: student.class_name,
    unit_number: s.unit,
    unit_title: `Unit ${s.unit}`,
    score: s.score,
    max_score: 100,
    date: '',
    strengths: '',
    teacher_feedback: s.note || '',
  }));
  return { student, results };
}

export async function fetchMyRecords(token: string): Promise<{ tuition: TuitionRecord[]; attendance: AttendanceRecord[] }> {
  return callSheet('my_records', { token, access_key: accessKeyFor(token) });
}

export function getCachedStudents(): Student[] {
  if (useSpreadsheetAuth) {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
      if (Array.isArray(cached) && cached.length > 0) return cached;
    } catch {
      // cache rusak, pakai data bawaan
    }
  }
  return mockStudents;
}

export async function fetchSheetStudents(): Promise<Student[]> {
  const result = await callSheet('list_students', {});
  const students: Student[] = result.students.map(toStudent);
  localStorage.setItem(CACHE_KEY, JSON.stringify(students));
  return students;
}

export interface LessonMaterial {
  date: string;
  class_name: string;
  title: string;
  description: string;
}

export async function fetchMaterials(): Promise<LessonMaterial[]> {
  const result = await callSheet('list_materials', {});
  return result.materials || [];
}

export async function addMaterial(className: string, title: string, description: string): Promise<void> {
  await callSheet('add_material', { class_name: className, title, description });
}

/** Perkecil foto HP sebelum diunggah (sisi terpanjang 1600px, JPEG) */
export function compressImage(file: File, maxSize = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File foto tidak bisa dibaca.'));
    };
    img.src = url;
  });
}

export async function uploadPhoto(token: string, caption: string, image: string): Promise<void> {
  await callSheet('upload_photo', { token, caption, image });
}

export async function uploadProof(data: Record<string, string>): Promise<void> {
  try {
    await callSheet('upload_proof', { ...data, access_key: accessKeyFor(data.token) });
  } catch (e) {
    if ((e as Error).message === SESSION_EXPIRED) {
      throw new Error('Sesi berakhir. Keluar akun, lalu masuk lagi dengan PIN.');
    }
    throw e;
  }
}

export async function fetchGallery(token: string): Promise<GalleryItem[]> {
  const result = await callSheet('list_gallery', { token, access_key: accessKeyFor(token) });
  return result.photos.map((p: { date: string; caption: string; file_id: string }) => ({
    id: p.file_id,
    student_id: token,
    title: p.caption,
    date: p.date,
    caption: p.caption,
    category: 'Kegiatan Kelas',
    image_url: `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.file_id)}&sz=w800`,
    photos: [`https://drive.google.com/thumbnail?id=${encodeURIComponent(p.file_id)}&sz=w1600`],
  }));
}
