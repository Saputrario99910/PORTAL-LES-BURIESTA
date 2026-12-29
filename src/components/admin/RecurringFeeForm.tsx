import React, { useState } from 'react';
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { AdminPaymentVerification, AdminStudentOption, ExtraFee, RecurringBillingRule } from '../../data/adminMockData.ts';

interface Props {
  rule: RecurringBillingRule;
  students: AdminStudentOption[];
  payments: AdminPaymentVerification[];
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

export const RecurringFeeForm: React.FC<Props> = ({ rule, students, payments, onChange }) => {
  const extras = rule.extras || [];
  const own = rule.student_amounts || {};
  const month = currentMonth();
  const [openStudent, setOpenStudent] = useState<string>('');
  const [same, setSame] = useState<Record<string, string>>({});
  const classNames = [...new Set(students.map((s) => s.class_level))];

  // Sama dengan hitungan di server: diubah di sini, lalu kolom SPP spreadsheet, lalu nominal kelas
  const sppOf = (s: AdminStudentOption) => own[s.id] ?? (s.spp || rule.class_amounts?.[s.class_level] || 0);
  const totalOf = (s: AdminStudentOption) =>
    extras
      .filter((f) => (f.student_id ? f.student_id === s.id : !f.class_name || f.class_name === s.class_level))
      .filter((f) => f.start && isActive(f, month))
      .reduce((sum, f) => sum + f.amount, sppOf(s));

  const setOwn = (id: string, value: number | undefined) => {
    const next = { ...own };
    if (value === undefined) delete next[id];
    else next[id] = value;
    onChange({ ...rule, student_amounts: next });
  };

  const applyToClass = (className: string) => {
    const amount = Number(same[className]);
    if (!amount) return;
    const next = { ...own };
    students.filter((s) => s.class_level === className).forEach((s) => (next[s.id] = amount));
    onChange({ ...rule, student_amounts: next });
    setSame({ ...same, [className]: '' });
  };

  const setFee = (id: string, patch: Partial<ExtraFee>) =>
    onChange({ ...rule, extras: extras.map((f) => (f.id === id ? { ...f, ...patch } : f)) });

  const addFee = (className: string, studentId = '', name = '') =>
    onChange({
      ...rule,
      extras: [
        ...extras,
        { id: `biaya_${Date.now()}`, name, amount: 0, class_name: className, student_id: studentId, start: month, months: 1 },
      ],
    });

  const feeRows = (list: ExtraFee[]) =>
    list.map((f) => (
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
          <input className={input} type="month" required value={f.start} onChange={(e) => setFee(f.id, { start: e.target.value })} />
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
              {f.months === 0 ? 'tiap bulan' : f.months === 1 ? `hanya ${monthLabel(f.start, 0)}` : `s.d. ${monthLabel(f.start, f.months - 1)}`}
            </span>
          )}
        </div>
      </div>
    ));

  const addButton = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="text-xs font-bold text-blue-800 flex items-center gap-1">
      <Plus className="w-3.5 h-3.5" /> {label}
    </button>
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
            SPP diambil dari kolom SPP di spreadsheet. Ubah di sini hanya jika berbeda.
            {rule.start && ` Mulai ${new Date(`${rule.start}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}.`}
          </span>
        </span>
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-bold text-slate-700">
        <label className="space-y-1">
          <span className="block">Nama tagihan</span>
          <input className={`${input} w-full`} required value={rule.title} onChange={(e) => onChange({ ...rule, title: e.target.value })} />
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

      {classNames.length === 0 && <p className="text-xs text-slate-500">Belum ada siswa.</p>}
      {classNames.map((name) => {
        const list = students.filter((s) => s.class_level === name);
        const empty = list.filter((s) => !totalOf(s)).length;
        return (
          <details key={name} className="border border-slate-200 rounded-2xl">
            <summary className="p-3.5 flex items-center justify-between gap-2 cursor-pointer list-none">
              <span className="text-sm font-black text-slate-900">
                {name} <span className="text-xs text-slate-500">({list.length} siswa)</span>
              </span>
              <span className="flex items-center gap-2 text-xs font-bold">
                {empty > 0 && <span className="text-rose-700">{empty} belum ada SPP</span>}
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </span>
            </summary>
            <div className="px-3.5 pb-3.5 space-y-2.5">
              <div className="flex gap-2">
                <input
                  className={`${input} flex-1 min-w-0 font-mono`}
                  type="number"
                  min={0}
                  step={5000}
                  inputMode="numeric"
                  placeholder="SPP sama untuk sekelas"
                  aria-label={`SPP sama untuk ${name}`}
                  value={same[name] || ''}
                  onChange={(e) => setSame({ ...same, [name]: e.target.value })}
                />
                <button type="button" onClick={() => applyToClass(name)} className="px-3 rounded-xl bg-slate-900 text-white text-xs font-bold">
                  Samakan
                </button>
              </div>

              {list.map((s) => {
                const debts = payments.filter((p) => p.student_id === s.id && p.status !== 'lunas');
                const debt = debts.reduce((sum, p) => sum + (p.remaining_amount ?? p.amount), 0);
                const mine = extras.filter((f) => f.student_id === s.id);
                return (
                  <div key={s.id} className="border-t border-slate-100 pt-2 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button type="button" onClick={() => setOpenStudent(openStudent === s.id ? '' : s.id)} className="min-w-0 text-left">
                        <span className="block text-sm font-bold text-slate-900">{s.name}</span>
                        <span className="block text-xs font-semibold text-blue-800">
                          {openStudent === s.id ? 'Tutup rincian' : mine.length ? `${mine.length} biaya tambahan` : '+ tambahan / tunggakan'}
                        </span>
                        {debt > 0 && <span className="block text-xs font-bold text-rose-700">Belum dibayar {rupiah(debt)}</span>}
                      </button>
                      <input
                        className={`${input} w-28 shrink-0 font-mono text-right ${own[s.id] !== undefined ? 'border-amber-500' : ''}`}
                        type="number"
                        min={0}
                        step={5000}
                        inputMode="numeric"
                        placeholder="0"
                        aria-label={`SPP ${s.name}`}
                        value={sppOf(s) || (own[s.id] === 0 ? 0 : '')}
                        onChange={(e) => setOwn(s.id, e.target.value === '' ? undefined : Number(e.target.value))}
                      />
                    </div>
                    {own[s.id] !== undefined && s.spp ? (
                      <button type="button" onClick={() => setOwn(s.id, undefined)} className="block ml-auto text-xs font-bold text-amber-700">
                        Kembali ke spreadsheet ({rupiah(s.spp)})
                      </button>
                    ) : null}
                    {openStudent === s.id && (
                      <div className="space-y-2 bg-blue-50/60 rounded-xl p-2.5">
                        <p className="text-xs font-black text-slate-800">Tagihan bulan ini: {rupiah(totalOf(s))}</p>
                        {debts.map((p) => (
                          <p key={p.id} className="text-xs font-semibold text-rose-800">
                            {p.billing_month}: kurang {rupiah(p.remaining_amount ?? p.amount)} (sudah tercatat, tidak perlu ditambah lagi)
                          </p>
                        ))}
                        {feeRows(mine)}
                        <div className="flex flex-wrap gap-4">
                          {addButton('Tambah biaya', () => addFee('', s.id))}
                          {addButton('Tunggakan lama (belum tercatat)', () => addFee('', s.id, 'Tunggakan bulan lalu'))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="border-t border-slate-200 pt-2.5 space-y-2">
                {feeRows(extras.filter((f) => !f.student_id && f.class_name === name))}
                {addButton('Tambah biaya untuk sekelas', () => addFee(name))}
              </div>
            </div>
          </details>
        );
      })}

      <div className="border border-dashed border-slate-300 rounded-2xl p-3.5 space-y-2.5">
        <span className="block text-sm font-black text-slate-900">Biaya untuk semua kelas</span>
        {feeRows(extras.filter((f) => !f.student_id && !f.class_name))}
        {addButton('Tambah biaya untuk semua kelas', () => addFee(''))}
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
