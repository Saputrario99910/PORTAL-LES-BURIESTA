import React, { useEffect, useLayoutEffect, useState } from 'react';

export interface TourStep {
  target?: string; // nilai atribut data-tour; kosong = kartu pembuka di tengah
  title: string;
  text: string;
}

const find = (target: string) => document.querySelector<HTMLElement>(`[data-tour="${target}"]`);

/** Panduan sorot, hanya muncul sekali per perangkat dan boleh dilewati */
export const GuideTour: React.FC<{ storageKey: string; steps: TourStep[] }> = ({ storageKey, steps }) => {
  const [list, setList] = useState<TourStep[]>([]);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (localStorage.getItem(storageKey)) return;
    // Tunggu isi halaman tampil; fitur yang tidak ada di layar ini dilewati
    const timer = setTimeout(() => setList(steps.filter((s) => !s.target || find(s.target))), 700);
    return () => clearTimeout(timer);
  }, [storageKey]);

  const step = list[index];

  useLayoutEffect(() => {
    if (!step) return;
    const element = step.target ? find(step.target) : null;
    if (!element) {
      setBox(null);
      return;
    }
    // Bagian yang tinggi digulir ke atas agar judulnya terlihat
    const tall = element.offsetHeight > window.innerHeight * 0.45;
    element.scrollIntoView({ block: tall ? 'start' : 'center' });
    if (tall) window.scrollBy(0, -90);
    const measure = () => setBox(element.getBoundingClientRect());
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);

  if (!step) return null;

  const close = () => {
    localStorage.setItem(storageKey, '1');
    setList([]);
    window.scrollTo(0, 0);
  };

  // Sorotan dibatasi agar selalu tersisa ruang untuk kartu penjelasan
  const height = window.innerHeight;
  const top = box ? Math.max(6, box.top - 6) : 0;
  const bottom = box ? Math.min(height - 6, box.bottom + 6, top + height * 0.5) : 0;
  const cardAtTop = Boolean(box) && (top + bottom) / 2 > height / 2;
  const last = index === list.length - 1;

  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Panduan penggunaan">
      {box ? (
        <div
          className="fixed rounded-2xl border-4 border-amber-400 pointer-events-none"
          style={{
            top,
            left: Math.max(4, box.left - 6),
            width: Math.min(window.innerWidth - 8, box.width + 12),
            height: Math.max(0, bottom - top),
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.75)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-950/75" />
      )}

      <div
        className={`fixed left-3 right-3 mx-auto max-w-sm max-h-[45vh] overflow-y-auto bg-white text-slate-900 rounded-3xl shadow-2xl p-5 ${
          !box ? 'top-1/2 -translate-y-1/2' : cardAtTop ? 'top-3' : 'bottom-3'
        }`}
      >
        <p className="text-xs font-bold text-slate-500">
          {index + 1} dari {list.length}
        </p>
        <h2 className="text-lg font-extrabold text-[#0f1447] leading-tight mt-0.5">{step.title}</h2>
        <p className="text-sm font-medium mt-1.5">{step.text}</p>
        <div className="flex items-center justify-between gap-2 mt-4">
          <button type="button" onClick={close} className="text-sm font-bold text-slate-500 underline py-2">
            Lewati
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-bold"
              >
                Kembali
              </button>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => (last ? close() : setIndex(index + 1))}
              className="px-5 py-2 rounded-xl bg-[#0f1447] text-white text-sm font-bold"
            >
              {last ? 'Selesai' : 'Lanjut'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
