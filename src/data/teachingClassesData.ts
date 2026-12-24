import { getCachedStudents } from '../services/sheetsAuth.ts';

export interface ClassStudentInfo {
  id: string;
  token?: string;
  name: string;
  nickname: string;
  class_id: string;
  class_name?: string;
  pin?: string;
}

export interface TeachingClass {
  id: string;
  name: string;
  level: string;
  schedule: string;
  room: string;
  total_meetings: number;
  students_count: number;
  students: ClassStudentInfo[];
  colorBadge: string;
}

/** Kelas dibentuk dari daftar siswa di spreadsheet */
export function getTeachingClasses(): TeachingClass[] {
  const classes = new Map<string, TeachingClass>();
  getCachedStudents().forEach((s) => {
    const name = s.class_name || s.class_level;
    if (!name) return;
    const cls = classes.get(name) || {
      id: name,
      name,
      level: s.class_level,
      schedule: s.schedule,
      room: 'Kelas',
      total_meetings: 12,
      students_count: 0,
      students: [],
      colorBadge: 'bg-blue-100 text-blue-900 border-blue-300',
    };
    cls.students.push({ id: s.id, token: s.token, name: s.name, nickname: s.nickname, class_id: name, class_name: name });
    cls.students_count = cls.students.length;
    classes.set(name, cls);
  });
  return Array.from(classes.values());
}
