/**
 * Login admin dengan sidik jari (opsional).
 * Password disimpan terenkripsi di perangkat ini. Kunci pembukanya hanya keluar dari
 * HP/laptop setelah sidik jari diperiksa (WebAuthn PRF). Server tetap memeriksa password.
 */
const STORE_KEY = 'rbe_admin_biometric';
const PRF_SALT = new TextEncoder().encode('speak-now-admin-login-v1');

const toBase64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const UNSUPPORTED = 'Perangkat ini belum mendukung login sidik jari. Gunakan password.';

export const hasAdminBiometric = () => Boolean(localStorage.getItem(STORE_KEY));
export const removeAdminBiometric = () => localStorage.removeItem(STORE_KEY);

/** Meminta sidik jari, lalu mengembalikan kunci enkripsi milik kredensial tersebut */
async function keyFromFingerprint(credentialId: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [{ type: 'public-key', id: credentialId }],
      userVerification: 'required',
      timeout: 60000,
      extensions: { prf: { eval: { first: PRF_SALT } } } as any,
    },
  })) as PublicKeyCredential | null;
  const secret = (assertion?.getClientExtensionResults() as any)?.prf?.results?.first;
  if (!secret) throw new Error(UNSUPPORTED);
  return crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function enableAdminBiometric(password: string): Promise<void> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'Speak Now English Course' },
      user: {
        id: new TextEncoder().encode('speak-now-admin'),
        name: 'admin',
        displayName: 'Admin Speak Now',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60000,
      extensions: { prf: {} } as any,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('Pendaftaran sidik jari dibatalkan.');
  if (!(credential.getClientExtensionResults() as any)?.prf?.enabled) throw new Error(UNSUPPORTED);

  const id = new Uint8Array(credential.rawId);
  const key = await keyFromFingerprint(id);
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(password));
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({ id: toBase64(id.buffer), iv: toBase64(iv.buffer), data: toBase64(data) })
  );
}

export async function passwordFromFingerprint(): Promise<string> {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (!saved) throw new Error('Login sidik jari belum diaktifkan.');
  const key = await keyFromFingerprint(fromBase64(saved.id));
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(saved.iv) },
    key,
    fromBase64(saved.data)
  );
  return new TextDecoder().decode(plain);
}
