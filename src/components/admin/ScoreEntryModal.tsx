import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchClassScores, saveClassScores, ClassScores } from '../../services/sheetsAuth.ts';

interface ScoreEntryModalProps {
  classNames: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Nilai akhir unit: pilih kelas dan unit, isi angka dari atas ke bawah */
export const ScoreEntryModal: React.FC<ScoreEntryModalProps> = ({ classNames, onClose, onSaved }) => {
  const [className, setClassName] = useState<string>(classNames[0] || '');
  const [unit, setUnit] = useState<number>(1);
  const [data, setData] = useState<ClassScores | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetchClassScores(className)
      .then((result) => {
        if (!active) return;
        setData(result);
        setUnit((prev) => (result.units.includes(prev) ? prev : result.units[0]));
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [className]);

  const stored = (name: string) => String(data?.students.find((s) => s.name === name)?.scores[unit] ?? '');
  useEffect(() => {
    setInputs(Object.fromEntries((data?.students || []).map((s) => [s.name, String(s.scores[unit] ?? '')])));
  }, [data, unit]);

  // Hanya yang diubah yang dikirim
  const changed = Object.entries(inputs).filter(([name, value]) => value !== stored(name));

  const confirmDiscard = () => changed.length === 0 || confirm('Nilai yang belum disimpan akan hilang. Lanjutkan?');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changed.length) return;
    setSaving(true);
    setError('');
    try {
      const result = await saveClassScores(
        className,
        unit,
        changed.map(([name, score]) => ({ name, score }))
      );
      const skipped = result.skipped.length ? ` Belum tersimpan: ${result.skipped.join(', ')}.` : '';
      onSaved(`${result.saved} nilai Unit ${unit} tersimpan.${skipped}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Enter di keyboard HP pindah ke siswa berikutnya, bukan langsung menyimpan
  const nextOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const boxes = Array.from(e.currentTarget.form!.querySelectorAll<HTMLInputElement>('input:not(:disabled)'));
    boxes[boxes.indexOf(e.currentTarget) + 1]?.focus();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl border-2 border-blue-900"
      >
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-900">Isi Nilai Unit</h3>
            <button
              type="button"
              onClick={() => confirmDiscard() && onClose()}
              className="p-2 rounded-full bg-slate-100 text-slate-600"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              aria-label="Kelas"
              value={className}
              onChange={(e) => confirmDiscard() && setClassName(e.target.value)}
              className="col-span-2 rounded-xl border-2 border-slate-300 px-2 py-2 font-extrabold text-sm"
            >
              {classNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Unit"
              value={unit}
              onChange={(e) => confirmDiscard() && setUnit(Number(e.target.value))}
              className="rounded-xl border-2 border-slate-300 px-2 py-2 font-extrabold text-sm"
            >
              {(data?.units || []).map((u) => (
                <option key={u} value={u}>
                  Unit {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {error && <p className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm font-bold">{error}</p>}
          {!data && !error && <p className="text-center font-bold text-slate-500">Memuat daftar siswa...</p>}
          {data?.students.map((s, i) => (
            <label key={s.name} className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-900">
                {i + 1}. {s.name}
                {s.missing && <span className="block text-xs text-rose-600">Belum ada di tab SCORE SISWA</span>}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                step="any"
                enterKeyHint="next"
                disabled={s.missing}
                value={inputs[s.name] ?? ''}
                onChange={(e) => setInputs((prev) => ({ ...prev, [s.name]: e.target.value }))}
                onKeyDown={nextOnEnter}
                className="w-20 shrink-0 rounded-xl border-2 border-slate-300 px-2 py-2 text-center text-lg font-black focus:border-blue-900 focus:outline-none disabled:bg-slate-100"
              />
            </label>
          ))}
        </div>

        <div className="p-4 border-t border-slate-200">
          <button
            type="submit"
            disabled={saving || changed.length === 0}
            className="w-full py-3 rounded-xl bg-blue-900 text-white font-black disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : changed.length ? `Simpan Nilai (${changed.length})` : 'Simpan Nilai'}
          </button>
        </div>
      </form>
    </div>
  );
};
