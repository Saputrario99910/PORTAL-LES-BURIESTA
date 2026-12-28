import React, { useState } from 'react';
import { Bell, BellRing, Loader2 } from 'lucide-react';
import { isPushActive, subscribeUserToPush, unsubscribeUserFromPush } from '../../lib/pushNotification.ts';

export const AdminNotifButton: React.FC = () => {
  const [active, setActive] = useState(() => isPushActive('admin'));
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    const res = await (active ? unsubscribeUserFromPush('admin') : subscribeUserToPush('admin'));
    setBusy(false);
    if (res.success) setActive(!active);
    alert(res.message);
  };

  const Icon = busy ? Loader2 : active ? BellRing : Bell;
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className={`inline-flex items-center gap-1.5 min-h-10 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
        active ? 'bg-emerald-700 text-white border-emerald-800' : 'bg-slate-100 hover:bg-slate-200 text-blue-950 border-slate-300'
      }`}
    >
      <Icon className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
      <span>{active ? 'Notifikasi: Aktif' : 'Aktifkan Notifikasi'}</span>
    </button>
  );
};
