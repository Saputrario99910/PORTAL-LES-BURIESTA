/** Notifikasi HP. Langganan tiap HP disimpan di spreadsheet lewat Apps Script. */
import { pushRequest } from '../services/sheetsAuth.ts';

export type PushRole = 'wali' | 'admin';

const flag = (role: PushRole, token = '') => `rbe_push_${role}_${token}`;

export const isPushNotificationSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const isPushActive = (role: PushRole, token?: string) =>
  isPushNotificationSupported() && Notification.permission === 'granted' && localStorage.getItem(flag(role, token)) === '1';

function toBytes(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(window.atob(padded), (c) => c.charCodeAt(0));
}

const sameKey = (current: ArrayBuffer | null, wanted: Uint8Array) =>
  !!current && new Uint8Array(current).join() === wanted.join();

export async function subscribeUserToPush(role: PushRole, token?: string): Promise<{ success: boolean; message: string }> {
  if (!isPushNotificationSupported()) {
    return { success: false, message: 'HP ini belum bisa menerima notifikasi. Di iPhone, pasang dulu web ini ke Layar Utama lalu buka dari ikonnya.' };
  }
  try {
    // Harus diminta paling awal: iPhone hanya mengizinkan langsung dari tombol yang ditekan
    if ((await Notification.requestPermission()) !== 'granted') {
      return { success: false, message: 'Izin notifikasi belum diberikan. Aktifkan di pengaturan HP untuk web ini.' };
    }
    const { public_key } = await pushRequest('push_key', {});
    const serverKey = toBytes(public_key!);
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !sameKey(subscription.options.applicationServerKey, serverKey)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
    await pushRequest('subscribe_push', { role, token, subscription: subscription.toJSON() });
    localStorage.setItem(flag(role, token), '1');
    return { success: true, message: 'Notifikasi aktif di HP ini.' };
  } catch (err) {
    console.warn('Gagal mengaktifkan notifikasi:', err);
    return { success: false, message: 'Notifikasi gagal diaktifkan. Coba lagi sebentar lagi.' };
  }
}

export async function unsubscribeUserFromPush(role: PushRole, token?: string): Promise<{ success: boolean; message: string }> {
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) await pushRequest('unsubscribe_push', { role, token, endpoint: subscription.endpoint });
    localStorage.removeItem(flag(role, token));
    return { success: true, message: 'Notifikasi dimatikan di HP ini.' };
  } catch (err) {
    console.warn('Gagal mematikan notifikasi:', err);
    return { success: false, message: 'Gagal mematikan notifikasi. Periksa internet Anda.' };
  }
}
