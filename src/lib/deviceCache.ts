// Simpanan di HP wali agar halaman langsung terisi. Dihapus saat keluar akun.
const PREFIXES = ['rbe_records_', 'rbe_gallery_'];

export function readCache<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

export function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // penyimpanan penuh: cukup tanpa simpanan
  }
}

export function clearPrivateCache() {
  Object.keys(localStorage)
    .filter((k) => PREFIXES.some((p) => k.startsWith(p)))
    .forEach((k) => localStorage.removeItem(k));
  if ('caches' in window) void caches.delete('rbe-media');
}
