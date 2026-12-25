import React, { useState } from 'react';
import { AdminDashboard } from './AdminDashboard.tsx';
import { TutorDashboard } from '../tutor/TutorDashboard.tsx';
import { ADMIN_PASSWORD_KEY, getAdminPassword } from '../../lib/supabase.ts';
import { adminLogin, useSpreadsheetAuth } from '../../services/sheetsAuth.ts';

import {
  enableAdminBiometric,
  hasAdminBiometric,
  passwordFromFingerprint,
  removeAdminBiometric,
} from '../../lib/adminBiometric.ts';
import { biometricSupported } from '../../lib/appLock.ts';
import { fetchSheetStudents } from '../../services/sheetsAuth.ts';

interface AdminAreaProps {
  path: string;
  onNavigate: (path: string) => void;
}

export default function AdminArea({ path, onNavigate }: AdminAreaProps) {
  // Password diperiksa di Apps Script, jadi gerbang ini hanya ada di mode spreadsheet
  const [allowed, setAllowed] = useState(() => !useSpreadsheetAuth || Boolean(getAdminPassword()));
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  // Daftar siswa harus sudah ada sebelum menu admin dibuka
  const [studentsReady, setStudentsReady] = useState(!useSpreadsheetAuth);
  React.useEffect(() => {
    if (!allowed || !useSpreadsheetAuth) return;
    fetchSheetStudents()
      .catch((e) => alert('Daftar siswa gagal dimuat: ' + e.message))
      .finally(() => setStudentsReady(true));
  }, [allowed]);

  const [biometricOn, setBiometricOn] = useState(hasAdminBiometric);
  const [canUseBiometric, setCanUseBiometric] = useState(false);
  React.useEffect(() => {
    biometricSupported().then(setCanUseBiometric);
  }, []);

  const handleFingerprintLogin = async () => {
    setChecking(true);
    setError('');
    let saved = '';
    try {
      saved = await passwordFromFingerprint();
      await adminLogin(saved);
      sessionStorage.setItem(ADMIN_PASSWORD_KEY, saved);
      setAllowed(true);
    } catch (err) {
      const message = (err as Error).message;
      // Password sudah diganti: hapus simpanan lama
      if (saved && message === 'Password admin salah.') {
        removeAdminBiometric();
        setBiometricOn(false);
        setError('Password sudah diganti. Masuk dengan password baru.');
      } else {
        setError(saved ? message : 'Sidik jari gagal atau dibatalkan. Coba lagi atau pakai password.');
      }
    } finally {
      setChecking(false);
    }
  };

  const toggleBiometric = async () => {
    if (biometricOn) {
      removeAdminBiometric();
      setBiometricOn(false);
      return;
    }
    try {
      await enableAdminBiometric(getAdminPassword());
      setBiometricOn(true);
      alert('Login sidik jari aktif di perangkat ini.');
    } catch (err) {
      const error = err as Error;
      alert(error.name === 'NotAllowedError' ? 'Dibatalkan. Login sidik jari tidak diaktifkan.' : error.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError('');
    try {
      await adminLogin(password);
      sessionStorage.setItem(ADMIN_PASSWORD_KEY, password);
      setAllowed(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_PASSWORD_KEY);
    setPassword('');
    setAllowed(false);
  };

  if (!allowed) {
    return (
      <div className="brand-portal app-bg min-h-screen flex items-center justify-center p-4">
        <form onSubmit={handleSubmit} className="bg-white rounded-3xl shadow-xl p-6 w-full max-w-sm space-y-4">
          <img src="/logo-full.png" alt="Speak Now English Course" className="w-full h-auto" />
          {biometricOn && (
            <button
              type="button"
              onClick={handleFingerprintLogin}
              disabled={checking}
              className="w-full min-h-[52px] rounded-xl border-2 border-blue-900 text-blue-900 font-extrabold disabled:opacity-50"
            >
              Masuk dengan Sidik Jari
            </button>
          )}
          {/* Nama pengguna tetap, agar browser bisa menawarkan simpan & isi otomatis password */}
          <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden />
          <label className="block font-extrabold text-slate-900">
            Password Admin
            <input
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="mt-1 w-full min-h-[48px] px-4 rounded-xl border-2 border-slate-300 font-bold"
            />
          </label>
          {error && <p role="alert" className="text-sm font-bold text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={checking || !password}
            className="w-full min-h-[48px] rounded-xl bg-blue-900 text-white font-extrabold disabled:opacity-50"
          >
            {checking ? 'Memeriksa...' : 'Masuk'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <>
      {path === '/tutor' ? (
        <TutorDashboard onNavigate={onNavigate} />
      ) : (
        <AdminDashboard onBackToPortal={() => onNavigate('/')} onNavigate={onNavigate} />
      )}
      {useSpreadsheetAuth && (
        <div className="fixed bottom-4 left-4 z-40 flex flex-wrap gap-2">
          <button data-tour="admin-logout"
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-lg"
          >
            Keluar Admin
          </button>
          {(canUseBiometric || biometricOn) && (
            <button
              type="button"
              onClick={toggleBiometric}
              className="px-4 py-2 rounded-full bg-white border-2 border-slate-900 text-slate-900 text-xs font-extrabold shadow-lg"
            >
              {biometricOn ? 'Matikan sidik jari' : 'Aktifkan login sidik jari'}
            </button>
          )}
        </div>
      )}
    </>
  );
}
