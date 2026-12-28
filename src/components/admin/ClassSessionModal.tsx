import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TeachingClass } from '../../data/teachingClassesData.ts';
import { fetchAttendance, setAttendance, ClassAttendance } from '../../services/sheetsAuth.ts';

interface ClassSessionModalProps {
  teachingClass: TeachingClass;
  onClose: () => void;
}

type Status = 'Hadir' | 'Izin';

/** Absensi sekali pencet: tekan Hadir atau Izin, langsung tersimpan */
export const ClassSessionModal: React.FC<ClassSessionModalProps> = ({ teachingClass, onClose }) => {
  const [date, setDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [topic, setTopic] = useState('');
  const [data, setData] = useState<ClassAttendance | null>(null);
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetchAttendance(teachingClass.name, date)
      .then((result) => active && setData(result))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [teachingClass.name, date]);

  /** Ubah status dan rekap di layar satu siswa */
  const apply = (key: string, status: Status | undefined) =>
    setData((prev) => {
      if (!prev) return prev;
      const total = { ...(prev.totals[key] || { Hadir: 0, Izin: 0 }) };
      const before = prev.today[key];
      if (before) total[before]--;
      if (status) total[status]++;
      const today = { ...prev.today };
      if (status) today[key] = status;
      else delete today[key];
      return { today, totals: { ...prev.totals, [key]: total } };
    });

  const press = async (name: string, status: Status) => {
    const key = name.replace(/\s+/g, ' ').trim().toLowerCase();
    const before = data?.today[key];
    if (saving[key] || before === status) return;
    setSaving((s) => ({ ...s, [key]: true }));
    setError('');
    apply(key, status);
    try {
      await setAttendance({ class_name: teachingClass.name, date, name, status, topic });
    } catch {
      apply(key, before);
      setError(`Absensi ${name} BELUM tersimpan. Periksa internet, lalu pencet lagi.`);
    } finally {
      setSaving((s) => ({ ...s, [key]: false }));
    }
  };

  const present = data ? Object.values(data.today).filter((s) => s === 'Hadir').length : 0;
  const excused = data ? Object.values(data.today).filter((s) => s === 'Izin').length : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl w-full max-w-md max-h-[92vh] flex flex-col shadow-2xl border-2 border-blue-900">
        <div className="p-4 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-900">Absensi {teachingClass.name}</h3>
            <button type="button" onClick={onClose} className="p-2 rounded-full bg-slate-100 text-slate-600" aria-label="Tutup">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="date"
              aria-label="Tanggal"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="rounded-xl border-2 border-slate-300 px-2 py-2 font-extrabold text-sm"
            />
            <input
              type="text"
              aria-label="Materi"
              placeholder="Materi (opsional)"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="flex-1 min-w-0 rounded-xl border-2 border-slate-300 px-2 py-2 font-bold text-sm"
            />
          </div>
          <p className="text-xs font-bold text-slate-600">
            Pencet Hadir atau Izin, langsung tersimpan. Hari ini: {present} hadir, {excused} izin.
          </p>
        </div>

        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {error && <p className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm font-bold">{error}</p>}
          {!data && !error && <p className="text-center font-bold text-slate-500">Memuat absensi...</p>}
          {data &&
            teachingClass.students.map((s) => {
              const key = s.name.replace(/\s+/g, ' ').trim().toLowerCase();
              const status = data.today[key];
              const total = data.totals[key];
              return (
                <div key={s.id} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900">{s.name}</p>
                    <p className="text-xs font-semibold text-slate-500">
                      {saving[key] ? 'Menyimpan...' : `Rekap: ${total?.Hadir || 0} hadir, ${total?.Izin || 0} izin`}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    {(['Hadir', 'Izin'] as Status[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={status === option}
                        onClick={() => press(s.name, option)}
                        className={`px-4 py-3 rounded-xl text-sm font-black border-2 active:scale-95 ${
                          status !== option
                            ? 'border-slate-300 text-slate-600'
                            : option === 'Hadir'
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-amber-500 border-amber-500 text-white'
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
