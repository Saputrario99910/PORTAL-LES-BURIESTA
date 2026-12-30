import React, { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { AdminPaymentVerification } from '../../data/adminMockData.ts';
import { buildRecap, periodsOf, recapCsv, recapHtml, rupiah } from './recap.ts';

export const RecapModal: React.FC<{ payments: AdminPaymentVerification[]; onClose: () => void }> = ({ payments, onClose }) => {
  const periods = periodsOf(payments);
  const thisMonth = new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const [chosen, setPeriod] = useState('');
  const period = chosen || (periods.includes(thisMonth) ? thisMonth : periods[0] || '');
  const recap = buildRecap(payments, period);

  const downloadCsv = () => {
    const url = URL.createObjectURL(new Blob([recapCsv(recap)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap-Speak-Now-${period.replace(/\s+/g, '-')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Dicetak lewat bingkai tersembunyi: tidak terkena pemblokir pop-up
  const print = () => {
    document.getElementById('recap-print')?.remove();
    const frame = document.createElement('iframe');
    frame.id = 'recap-print';
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    };
    frame.srcdoc = recapHtml(recap, window.location.origin);
    document.body.appendChild(frame);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
      <div role="dialog" aria-label="Rekap Bulanan" className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
          <h3 className="text-lg font-black">Rekap Bulanan</h3>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-2 rounded-xl text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!period ? (
          <p className="p-6 text-sm text-slate-600">Belum ada tagihan untuk direkap.</p>
        ) : (
          <div className="p-5 overflow-y-auto space-y-4">
            <label className="block text-xs font-bold text-slate-700">
              Bulan tagihan
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
              >
                {periods.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>

            <dl className="divide-y divide-slate-100 border border-slate-200 rounded-2xl text-sm">
              {[
                ['Total tagihan', rupiah(recap.total.amount)],
                ['Sudah diterima', rupiah(recap.total.paid)],
                ['Belum dibayar', rupiah(recap.total.remaining)],
                ['Siswa lunas / belum', `${recap.paidStudents} / ${recap.unpaidStudents}`],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 px-4 py-2.5">
                  <dt className="text-slate-600 font-medium">{label}</dt>
                  <dd className="font-black text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-1 text-xs">
              {recap.classes.map((c) => (
                <div key={c.name} className="flex justify-between gap-3">
                  <span className="font-bold text-slate-800">{c.name}</span>
                  <span className="text-slate-600">
                    masuk {rupiah(c.total.paid)} dari {rupiah(c.total.amount)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" onClick={print} className="min-h-12 rounded-xl bg-blue-900 hover:bg-blue-950 text-white font-extrabold text-sm flex items-center justify-center gap-2">
                <Printer className="w-4 h-4" /> Cetak / Simpan PDF
              </button>
              <button type="button" onClick={downloadCsv} className="min-h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2">
                <Download className="w-4 h-4" /> Unduh Excel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
