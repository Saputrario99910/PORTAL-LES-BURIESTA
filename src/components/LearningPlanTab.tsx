import React from 'react';
import { BookOpen } from 'lucide-react';
import type { LessonMaterial } from '../services/sheetsAuth.ts';

export const LearningPlanTab: React.FC<{ materials: LessonMaterial[] }> = ({ materials }) => (
  <div className="space-y-3">
    <h3 className="text-xl font-black text-slate-900">Materi Pelajaran</h3>
    {materials.map((item, i) => (
      <div key={`${item.title}-${i}`} className="flex gap-3 bg-white rounded-3xl p-4 shadow-md">
        <span className="shrink-0 w-11 h-11 rounded-2xl bg-blue-900 text-white flex items-center justify-center">
          <BookOpen className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h4 className="text-base font-black text-slate-900 break-words">{item.title}</h4>
          {item.description && (
            <p className="text-sm text-slate-700 break-words">{item.description}</p>
          )}
          <span className="text-xs text-slate-500">{item.date}</span>
        </div>
      </div>
    ))}
  </div>
);
