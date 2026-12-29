import React, { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { remindBills } from '../../services/sheetsAuth.ts';

export const RemindBillsButton: React.FC = () => {
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!window.confirm('Kirim notifikasi pengingat ke semua wali yang tagihannya belum dibayar?')) return;
    setBusy(true);
    try {
      const { students, reached, sent } = await remindBills();
      if (!students) alert('Tidak ada tagihan yang belum dibayar.');
      else if (!sent) alert(`${students} anak punya tagihan, tetapi belum ada notifikasi yang terkirim. Wali perlu menekan Aktifkan Notifikasi, lalu coba lagi.`);
      else alert(`Terkirim ke ${reached} dari ${students} anak. Sisanya belum mengaktifkan notifikasi: gunakan Kirim Tagihan WA.`);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const Icon = busy ? Loader2 : Send;
  return (
    <button
      type="button"
      onClick={send}
      disabled={busy}
      className="inline-flex items-center gap-1.5 min-h-10 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-blue-950 text-xs sm:text-sm font-bold transition-colors disabled:opacity-60"
    >
      <Icon className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
      <span>{busy ? 'Mengirim...' : 'Ingatkan Tagihan'}</span>
    </button>
  );
};
