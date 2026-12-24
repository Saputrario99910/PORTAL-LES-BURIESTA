/**
 * Mode sementara: akun & PIN siswa dibaca dari Google Spreadsheet lewat Apps Script.
 * Aktif jika VITE_PIN_SOURCE=spreadsheet. Hapus variabel itu untuk kembali ke Supabase.
 */
import { googleSheetsWebhookUrl, googleSheetsWebhookSecret, getAdminPassword } from '../lib/supabase.ts';
import { mockStudents } from '../data/mockData.ts';
import { Student, GalleryItem } from '../types/index.ts';

export const useSpreadsheetAuth =
  import.meta.env.VITE_PIN_SOURCE === 'spreadsheet' && Boolean(googleSheetsWebhookUrl);

const CACHE_KEY = 'rbe_sheet_students';

async function callSheet(action: string, data: Record<string, string>) {
  const response = await fetch(googleSheetsWebhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action,
      secret: googleSheetsWebhookSecret,
      data: ['add_material', 'upload_photo'].includes(action)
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

/** Melempar Error jika password ditolak */
export async function adminLogin(password: string): Promise<void> {
  await callSheet('admin_login', { admin_password: password });
}

export async function sheetPinRequest(
  action: 'verify_pin' | 'update_pin',
  data: Record<string, string>
): Promise<{ success: boolean; message: string }> {
  try {
    const result = await callSheet(action, data);
    return { success: result.valid === true, message: result.message };
  } catch (e) {
    console.warn('Gagal menghubungi spreadsheet:', e);
    return { success: false, message: 'Gagal terhubung ke spreadsheet.' };
  }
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
  const students: Student[] = result.students.map((row: Student) => {
    // Token yang sama dengan data contoh mempertahankan id-nya agar tab lain tetap terisi
    const known = mockStudents.find((s) => s.token === row.token);
    return {
      ...row,
      id: known?.id || row.id,
      class_id: known?.class_id || row.class_level,
      class_name: known?.class_name || row.class_level,
      avatar_url: known?.avatar_url || '/icon.svg',
    } as Student;
  });
  if (students.length > 0) localStorage.setItem(CACHE_KEY, JSON.stringify(students));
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
  await callSheet('upload_proof', data);
}

export async function fetchGallery(token: string): Promise<GalleryItem[]> {
  const result = await callSheet('list_gallery', { token });
  return result.photos.map((p: { date: string; caption: string; file_id: string }) => ({
    id: p.file_id,
    student_id: token,
    title: p.caption,
    date: p.date,
    caption: p.caption,
    category: 'Kegiatan Kelas',
    image_url: `https://drive.google.com/thumbnail?id=${encodeURIComponent(p.file_id)}&sz=w1600`,
  }));
}
