import React from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { ExtraFee, RecurringBillingRule } from '../../data/adminMockData.ts';

interface Props {
  rule: RecurringBillingRule;
  classNames: string[];
  onChange: (rule: RecurringBillingRule) => void;
}

const DURATIONS = [1, 2, 3, 4, 5, 6, 12, 0];
const rupiah = (n: number) => 'Rp ' + n.toLocaleString('id-ID');
const currentMonth = () => new Date().toLocaleDateString('sv-SE').slice(0, 7);

/** Bulan ke-n setelah "yyyy-MM", ditulis "Maret 2027" */
function monthLabel(start: string, offset: number) {
  const [y, m] = start.split('-').map(Number);
  return new Date(y, m - 1 + offset, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

function isActive(fee: ExtraFee, month: string) {
  const count = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
  const passed = count(month) - count(fee.start);
  return passed >= 0 && (!fee.months || passed < fee.months);
}

const input = 'px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white outline-hidden focus:border-emerald-600';

export const RecurringFeeForm: React.FC<Props> = ({ rule, classNames, onChange }) => {
  const extras = rule.extras || [];
  const month = currentMonth();

  const setFee = (id: string, patch: Partial<ExtraFee>) =>
    onChange({ ...rule, extras: extras.map((f) => (f.id === id ? { ...f, ...patch } : f)) });

  const addFee = (className: string) =>
    onChange({
      ...rule,
      extras: [
        ...extras,
        { id: `biaya_${Date.now()}`, name: '', amount: 0, class_name: className, start: month, months: 1 },
      ],
    });

  const feeRows = (className: string) => (
    <>
      {extras
        .filter((f) => f.class_name === className)
        .map((f) => (
          <div key={f.id} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap gap-2">
              <input
                className={`${input} w-full`}
                placeholder="Nama biaya, mis. Buku"
                aria-label="Nama biaya tambahan"
                value={f.name}
                onChange={(e) => setFee(f.id, { name: e.target.value })}
              />
              <input
                className={`${input} flex-1 min-w-0 font-mono`}
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                placeholder="Nominal"
                aria-label="Nominal biaya tambahan"
                value={f.amount || ''}
                onChange={(e) => setFee(f.id, { amount: Number(e.target.value) || 0 })}
              />
              <button
                type="button"
                aria-label="Hapus biaya tambahan"
                onClick={() => onChange({ ...rule, extras: extras.filter((x) => x.id !== f.id) })}
                className="p-2 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
              <span>Mulai</span>
              <input
                className={input}
                type="month"
                required
                value={f.start}
                onChange={(e) => setFee(f.id, { start: e.target.value })}
              />
              <span>selama</span>
              <select className={input} value={f.months} onChange={(e) => setFee(f.id, { months: Number(e.target.value) })}>
                {DURATIONS.map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? 'Terus-menerus' : n === 1 ? '1 bulan (sekali)' : `${n} bulan`}
                  </option>
                ))}
              </select>
              {f.start && (
                <span className="text-emerald-700">
                  {f.months === 0
                    ? 'tiap bulan'
                    : f.months === 1
                      ? `hanya ${monthLabel(f.start, 0)}`
                      : `s.d. ${monthLabel(f.start, f.months - 1)}`}
                </span>
              )}
            </div>
          </div>
        ))}
      <button
        type="button"
        onClick={() => addFee(className)}
        className="text-xs font-bold text-blue-800 flex items-center gap-1"
      >
        <Plus className="w-3.5 h-3.5" /> Tambah biaya {className ? 'kelas ini' : 'untuk semua kelas'}
      </button>
    </>
  );

  return (
    <div className="space-y-4">
      <label className="flex items-start gap-3 p-4 rounded-2xl border-2 border-emerald-400 bg-emerald-50 cursor-pointer">
        <input
          type="checkbox"
          className="w-5 h-5 mt-0.5 accent-emerald-600"
          checked={Boolean(rule.auto)}
          onChange={(e) => onChange({ ...rule, auto: e.target.checked })}
        />
        <span className="text-sm font-black text-emerald-950">
          Tagihan otomatis tiap bulan
          <span className="block text-xs font-medium text-emerald-900">
            Muncul sendiri setiap bulan, mengikuti daftar siswa di spreadsheet. Yang sudah dibayar tidak diubah.
          </span>
        </span>
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-bold text-slate-700">
        <label className="space-y-1">
          <span className="block">Nama tagihan</span>
          <input
            className={`${input} w-full`}
            required
            value={rule.title}
            onChange={(e) => onChange({ ...rule, title: e.target.value })}
          />
        </label>
        <label className="space-y-1">
          <span className="block">Jatuh tempo tiap tanggal</span>
          <input
            className={`${input} w-24`}
            type="number"
            min={1}
            max={28}
            required
            value={rule.due_day_of_month}
            onChange={(e) => onChange({ ...rule, due_day_of_month: Number(e.target.value) || 10 })}
          />
        </label>
      </div>

      {classNames.length === 0 && <p className="text-xs text-slate-500">Belum ada kelas.</p>}
      {classNames.map((name) => {
        const spp = rule.class_amounts?.[name] || 0;
        const total = extras
          .filter((f) => (!f.class_name || f.class_name === name) && f.start && isActive(f, month))
          .reduce((sum, f) => sum + f.amount, spp);
        return (
          <div key={name} className="border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-slate-900">{name}</span>
              <span className="text-xs font-black font-mono text-emerald-800">
                {total ? `${rupiah(total)} bulan ini` : 'belum ada tagihan'}
              </span>
            </div>
            <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
              <span>SPP per bulan (Rp)</span>
              <input
                className={`${input} w-32 font-mono`}
                type="number"
                min={0}
                step={5000}
                inputMode="numeric"
                placeholder="0"
                value={spp || ''}
                onChange={(e) =>
                  onChange({ ...rule, class_amounts: { ...rule.class_amounts, [name]: Number(e.target.value) || 0 } })
                }
              />
            </label>
            {feeRows(name)}
          </div>
        );
      })}

      <div className="border border-dashed border-slate-300 rounded-2xl p-3.5 space-y-2.5">
        <span className="block text-sm font-black text-slate-900">Biaya untuk semua kelas</span>
        {feeRows('')}
      </div>

      <button
        type="submit"
        className="w-full px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2"
      >
        <Check className="w-4 h-4" /> Simpan
      </button>
    </div>
  );
};
