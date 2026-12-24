/**
 * Kunci aplikasi dengan sidik jari / wajah / kunci layar HP (WebAuthn).
 * HP sendiri yang memeriksa; hanya ID kredensial yang disimpan di aplikasi.
 * Ini kunci lokal di perangkat. Data di server tetap dijaga oleh PIN.
 */
const CREDENTIAL_KEY = 'rbe_app_lock_credential';

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

export async function biometricSupported(): Promise<boolean> {
  try {
    return Boolean(
      await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable()
    );
  } catch {
    return false;
  }
}

export const hasBiometricRegistered = () => Boolean(localStorage.getItem(CREDENTIAL_KEY));

/** Meminta sidik jari untuk mendaftar. Melempar Error jika dibatalkan. */
export async function registerBiometric(label: string): Promise<void> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'Speak Now English Course' },
      user: { id: randomBytes(16), name: label, displayName: label },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('Pendaftaran sidik jari dibatalkan.');
  localStorage.setItem(CREDENTIAL_KEY, btoa(String.fromCharCode(...new Uint8Array(credential.rawId))));
}

/** Meminta sidik jari untuk membuka. Melempar Error jika gagal atau dibatalkan. */
export async function verifyBiometric(): Promise<void> {
  const saved = localStorage.getItem(CREDENTIAL_KEY);
  if (!saved) throw new Error('Sidik jari belum didaftarkan.');
  const result = await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: [
        { type: 'public-key', id: Uint8Array.from(atob(saved), (c) => c.charCodeAt(0)) },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  });
  if (!result) throw new Error('Sidik jari tidak dikenali.');
}
