import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchClassScores, ClassScores } from '../../services/sheetsAuth.ts';

interface Props {
  classNames: string[];
  initialClass: string;
  onClose: () => void;
}

const LINE = '#2a78d6';
const W = 320;
const H = 130;
const LEFT = 28;
const RIGHT = 16;
const TOP = 18;
const BOTTOM = 20;

/** Garis nilai satu siswa. Skala sama untuk sekelas, supaya bisa dibandingkan. */
const Chart: React.FC<{ units: number[]; scores: Record<number, number>; min: number; name: string }> = ({
  units,
  scores,
  min,
  name,
}) => {
  const x = (i: number) =>
    units.length === 1 ? (LEFT + W - RIGHT) / 2 : LEFT + 8 + (i * (W - LEFT - RIGHT - 8)) / (units.length - 1);
  const y = (v: number) => TOP + ((100 - v) / (100 - min)) * (H - TOP - BOTTOM);
  const points = units.flatMap((u, i) => (scores[u] === undefined ? [] : [{ u, x: x(i), y: y(scores[u]), v: scores[u] }]));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={`Nilai ${name}: ${points.map((p) => `Unit ${p.u} nilai ${p.v}`).join(', ')}`}
    >
      {[min, (min + 100) / 2, 100].map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} stroke="#e2e8f0" />
          <text x={LEFT - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="#64748b">
            {Math.round(v)}
          </text>
        </g>
      ))}
      {units.map((u, i) => (
        <text key={u} x={x(i)} y={H - 5} textAnchor="middle" fontSize="9" fill="#64748b">
          U{u}
        </text>
      ))}
      <polyline
        points={points.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none"
        stroke={LINE}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {points.map((p) => (
        <g key={p.u}>
          <circle cx={p.x} cy={p.y} r="4" fill={LINE} stroke="#fff" strokeWidth="2" />
          <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">
            {p.v}
          </text>
        </g>
      ))}
    </svg>
  );
};

export const ScoreChartModal: React.FC<Props> = ({ classNames, initialClass, onClose }) => {
  const [className, setClassName] = useState(initialClass);
  const [data, setData] = useState<ClassScores | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetchClassScores(className)
      .then((result) => active && setData(result))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [className]);

  // Hanya unit yang sudah ada nilainya di kelas ini
  const units = (data?.units || []).filter((u) => data!.students.some((s) => s.scores[u] !== undefined));
  const all = (data?.students || []).flatMap((s) => units.map((u) => s.scores[u]).filter((v) => v !== undefined));
  const min = Math.max(0, Math.floor((Math.min(100, ...all) - 10) / 10) * 10);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
      <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl border-2 border-blue-900">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-900">Grafik Nilai per Siswa</h3>
            <button type="button" onClick={onClose} className="p-2 rounded-full bg-slate-100 text-slate-600" aria-label="Tutup">
              <X className="w-4 h-4" />
            </button>
          </div>
          <select
            aria-label="Kelas"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            className="w-full rounded-xl border-2 border-slate-300 px-2 py-2 font-extrabold text-sm"
          >
            {classNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
          {error && <p className="sm:col-span-2 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm font-bold">{error}</p>}
          {!data && !error && <p className="sm:col-span-2 text-center font-bold text-slate-500">Memuat nilai...</p>}
          {data && !units.length && (
            <p className="sm:col-span-2 text-center font-bold text-slate-500">Belum ada nilai di kelas ini.</p>
          )}
          {units.length > 0 &&
            data!.students.map((s) => {
              const values = units.map((u) => s.scores[u]).filter((v) => v !== undefined);
              const change = values.length > 1 ? values[values.length - 1] - values[values.length - 2] : null;
              const average = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
              return (
                <div key={s.name} className="border border-slate-200 rounded-2xl p-3">
                  <p className="text-sm font-black text-slate-900">{s.name}</p>
                  {values.length === 0 ? (
                    <p className="text-xs font-bold text-slate-500 mt-1">Belum ada nilai.</p>
                  ) : (
                    <>
                      <p className="text-xs font-bold text-slate-600">
                        Rata-rata {average}
                        {change !== null && (
                          <span className={change > 0 ? 'text-emerald-700' : change < 0 ? 'text-rose-700' : ''}>
                            {' · '}
                            {change > 0 ? `▲ Naik ${+change.toFixed(1)}` : change < 0 ? `▼ Turun ${+(-change).toFixed(1)}` : '● Tetap'}
                          </span>
                        )}
                      </p>
                      <Chart units={units} scores={s.scores} min={min} name={s.name} />
                    </>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
