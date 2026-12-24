import React, { useState } from 'react';
import { AdminDashboard } from './AdminDashboard.tsx';
import { TutorDashboard } from '../tutor/TutorDashboard.tsx';
import { ADMIN_PASSWORD_KEY, getAdminPassword } from '../../lib/supabase.ts';
import { adminLogin, useSpreadsheetAuth } from '../../services/sheetsAuth.ts';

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
        <button
          type="button"
          onClick={handleLogout}
          className="fixed bottom-4 left-4 z-40 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-lg"
        >
          Keluar Admin
        </button>
      )}
    </>
  );
}
