import React, { useState } from 'react';
import { BellRing, ChevronDown, X } from 'lucide-react';
import type { TuitionRecord } from '../types/index.ts';

const rupiah = (n: number) => 'Rp ' + n.toLocaleString('id-ID');

/**
 * Pengingat tagihan di halaman awal wali. Bisa disembunyikan menjadi satu baris kecil,
 * dan terbuka lagi sendiri jika ada tagihan baru atau sisanya berubah.
 */
export const BillReminder: React.FC<{ studentId: string; records: TuitionRecord[]; onOpen: () => void }> = ({
  studentId,
  records,
  onOpen,
}) => {
  // "menunggu" = bukti sudah dikirim, jadi tidak perlu diingatkan
  const unpaid = records.filter((r) => r.status === 'belum' || r.status === 'cicilan');
  const remaining = (r: TuitionRecord) => (r.status === 'cicilan' ? r.remaining_amount ?? r.amount : r.amount);
  const storageKey = `rbe_bill_hidden_${studentId}`;
  const signature = unpaid.map((r) => `${r.id}:${remaining(r)}`).sort().join('|');
  const [hidden, setHidden] = useState(() => localStorage.getItem(storageKey) || '');

  if (!unpaid.length) return null;

  const toggle = (value: string) => {
    localStorage.setItem(storageKey, value);
    setHidden(value);
  };

  if (hidden === signature) {
    return (
      <button
        type="button"
        onClick={() => toggle('')}
        className="w-full min-h-11 flex items-center justify-between gap-2 bg-rose-50 border border-rose-300 rounded-2xl px-4 text-sm font-bold text-rose-900"
      >
        <span className="flex items-center gap-2">
          <BellRing className="w-4 h-4" /> {unpaid.length} tagihan belum dibayar
        </span>
        <ChevronDown className="w-4 h-4" />
      </button>
    );
  }

  return (
    <section aria-label="Pengingat tagihan" className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="flex items-center gap-2 font-extrabold text-rose-950">
          <BellRing className="w-5 h-5 text-rose-600 shrink-0" /> Ada tagihan yang belum dibayar
        </h2>
        <button
          type="button"
          onClick={() => toggle(signature)}
          aria-label="Sembunyikan pengingat"
          className="-m-2 p-2 rounded-lg text-rose-700 hover:bg-rose-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <ul className="space-y-1">
        {unpaid.map((r) => (
          <li key={r.id} className="flex justify-between gap-3 text-sm font-semibold text-slate-800">
            <span>
              {r.title} · {r.period}
            </span>
            <span className="font-black whitespace-nowrap">{rupiah(remaining(r))}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onOpen} className="w-full min-h-12 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold">
        Lihat &amp; Bayar
      </button>
    </section>
  );
};
