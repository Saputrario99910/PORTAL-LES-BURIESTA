import React, { useState, useEffect } from 'react';
import { Student } from '../types/index.ts';
import {
  Lock,
  Delete,
  PhoneCall,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Loader2,
  Users,
  GraduationCap,
  ChevronDown,
} from 'lucide-react';
import { verifyStudentPin } from '../services/apiService.ts';
import { useSpreadsheetAuth } from '../services/sheetsAuth.ts';

interface PinLockScreenProps {
  currentStudent: Student;
  allStudents: Student[];
  onSelectStudent: (student: Student) => void;
  onSuccess: (student?: Student) => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  currentStudent,
  allStudents,
  onSelectStudent,
  onSuccess,
}) => {
  const [pin, setPin] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isError, setIsError] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  // Mode spreadsheet: tanpa daftar nama, wali mengetik kode siswa
  const [code, setCode] = useState<string>(
    () => (new URLSearchParams(window.location.search).get('token') || currentStudent.token).toUpperCase()
  );

  const keypadRef = React.useRef<HTMLDivElement>(null);
  // Tombol Lanjut / Enter setelah mengetik kode: pindah ke keypad PIN
  const goToPin = () => {
    if (!/^SN[A-Z0-9]{4}$/.test(code.trim())) {
      setErrorMessage('Kode Siswa diawali SN, contoh SN7K2Q (bukan angka PIN).');
      return;
    }
    setErrorMessage('');
    (document.activeElement as HTMLElement | null)?.blur();
    keypadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Di laptop, PIN juga bisa diketik dengan keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (/^\d$/.test(e.key)) handleDigitPress(e.key);
      else if (e.key === 'Backspace') handleBackspace();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Ambil daftar unik rombel / nama kelas (misal: Kids A, Kids B, Teens 1, Teens 2)
  const classOptions = Array.from(
    new Set(allStudents.map((s) => s.class_name || s.class_level))
  );
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>(
    currentStudent.class_name || currentStudent.class_level || classOptions[0] || 'all'
  );

  const currentClass = currentStudent.class_name || currentStudent.class_level;
  useEffect(() => {
    setSelectedClassFilter(currentClass);
  }, [currentClass]);

  // Filter siswa berdasarkan kelas yang dipilih
  const filteredStudents = allStudents.filter((s) =>
    selectedClassFilter === 'all'
      ? true
      : (s.class_name === selectedClassFilter || s.class_level === selectedClassFilter)
  );

  const handleClassChange = (newClass: string) => {
    setSelectedClassFilter(newClass);
    const firstStudentInClass = allStudents.find(
      (s) => s.class_name === newClass || s.class_level === newClass
    );
    if (firstStudentInClass) {
      onSelectStudent(firstStudentInClass);
      setPin('');
      setErrorMessage('');
    }
  };

  const handleStudentChange = (studentId: string) => {
    const chosen = allStudents.find((s) => s.id === studentId);
    if (chosen) {
      onSelectStudent(chosen);
      setPin('');
      setErrorMessage('');
    }
  };

  const handleDigitPress = (digit: string) => {
    if (pin.length >= 6 || isLoading) return;
    const newPin = pin + digit;
    setPin(newPin);
    setErrorMessage('');
    setIsError(false);

    if (newPin.length === 6) {
      validatePin(newPin);
    }
  };

  const handleBackspace = () => {
    if (isLoading) return;
    setPin((prev) => prev.slice(0, -1));
    setErrorMessage('');
    setIsError(false);
  };

  const handleClear = () => {
    if (isLoading) return;
    setPin('');
    setErrorMessage('');
    setIsError(false);
  };

  const validatePin = async (inputPin: string) => {
    setIsLoading(true);

    try {
      // Verifikasi PIN secara aman ke server Supabase RPC (bcrypt)
      if (useSpreadsheetAuth && !code.trim()) {
        setIsLoading(false);
        handleFailedPin('Isi Kode Siswa dahulu.');
        return;
      }
      const res = await verifyStudentPin(useSpreadsheetAuth ? code.trim() : currentStudent.token, inputPin);

      if (res.success) {
        setIsError(false);
        setIsLoading(false);
        onSuccess(res.student);
      } else {
        setIsLoading(false);
        handleFailedPin(res.message || 'PIN 6-digit salah. Silakan coba lagi.');
      }
    } catch {
      setIsLoading(false);
      handleFailedPin('Terjadi kendala koneksi verifikasi PIN.');
    }
  };

  const handleFailedPin = (msg: string) => {
    setIsError(true);
    setErrorMessage(msg);

    setTimeout(() => {
      setPin('');
    }, 600);
  };

  const handleContactTeacher = () => {
    const text = encodeURIComponent(
      `Halo Admin Les, saya wali dari ${currentStudent.name || `siswa dengan kode ${code}`}. Saya lupa 6-digit PIN untuk masuk ke Portal Belajar. Mohon bantuannya ya.`
    );
    window.open(`https://wa.me/${currentStudent.teacher_whatsapp || ''}?text=${text}`, '_blank');
  };

  return (
    <div className="app-bg min-h-screen flex items-center justify-center p-3 sm:p-6 select-none">
      <div className="rise w-full max-w-md lg:max-w-4xl bg-white/95 text-[#0f1447] rounded-[2rem] shadow-2xl overflow-hidden lg:grid lg:grid-cols-2 border-t-8 border-[#cb3a3c]">
      {/* Bagian Atas: Pilihan Kelas & Siswa */}
      <header className="px-5 pt-5 pb-3 sm:px-8 sm:pt-7 text-center space-y-4 w-full lg:border-r lg:border-slate-200">
        <img
          src="/logo-full.png"
          alt="Speak Now English Course"
          className="w-full max-w-[340px] h-auto mx-auto rounded-2xl"
        />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
          Portal Wali Murid
        </p>

        {useSpreadsheetAuth ? (
          <div className="space-y-2 text-left">
            <label htmlFor="student-code" className="block text-sm font-bold text-[#0f1447]">
              1. Ketik Kode Siswa
            </label>
            <input
              id="student-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20));
                setErrorMessage('');
              }}
              placeholder="Contoh: SN7K2Q"
              enterKeyHint="next"
              onKeyDown={(e) => e.key === 'Enter' && goToPin()}
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              className="w-full bg-slate-50 border-2 border-slate-300 rounded-xl px-3 py-3 text-center text-2xl font-black tracking-widest text-[#0f1447] focus:border-[#0f1447] focus:outline-none"
            />
            <button
              type="button"
              onClick={goToPin}
              className="w-full min-h-[48px] rounded-xl bg-[#0f1447] text-white font-extrabold text-base"
            >
              Lanjut
            </button>
            <p className="text-sm font-medium text-slate-600 text-center">
              2. Tekan <strong className="text-[#cb3a3c]">6-Digit PIN</strong> Anda. Kode dan PIN diberikan oleh admin les.
            </p>
          </div>
        ) : (
        <>
        {/* Pemilih Kelas & Siswa (Dropdown Bersih & Elegan) */}
        <div className="space-y-3 text-left">
          <div>
            <label className="block text-sm font-bold text-[#0f1447] mb-1 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-[#cb3a3c]" />
              <span>1. Pilih kelas anak</span>
            </label>
            <div className="relative">
              <select
                value={selectedClassFilter}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-3 text-base font-bold text-[#0f1447] focus:border-[#0f1447] focus:outline-none appearance-none cursor-pointer pr-8"
              >
                {classOptions.map((cls) => {
                  const studentCount = allStudents.filter(
                    (s) => s.class_name === cls || s.class_level === cls
                  ).length;
                  return (
                    <option key={cls} value={cls}>
                      {cls} ({studentCount} Siswa)
                    </option>
                  );
                })}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#0f1447] mb-1 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#cb3a3c]" />
              <span>2. Pilih nama anak</span>
            </label>
            <div className="relative">
              <select
                value={currentStudent.id}
                onChange={(e) => handleStudentChange(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-3 text-base font-black text-[#0f1447] focus:border-[#0f1447] focus:outline-none appearance-none cursor-pointer pr-8"
              >
                {filteredStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.nickname})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Info Siswa Terpilih & Avatar */}
        <div className="pt-1">
          <div className="relative inline-block mx-auto">
            <img
              src={currentStudent.avatar_url}
              alt={currentStudent.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#0f1447] mx-auto"
              onError={(e) => {
                (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  currentStudent.name
                )}&background=0F2942&color=fff&size=128`;
              }}
            />
            <div className="absolute -bottom-1 -right-1 bg-[#cb3a3c] text-white p-1 rounded-full shadow">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>

          <h2 className="text-lg sm:text-xl font-black text-[#0f1447] mt-2 leading-tight">
            {currentStudent.name}
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            3. Tekan <strong className="text-[#cb3a3c]">6-Digit PIN</strong> Anda
          </p>
        </div>
        </>
        )}
      </header>

      <div ref={keypadRef} className="flex flex-col justify-center px-5 pb-6 sm:px-8 lg:py-7">
      {/* Bagian Tengah: Indikator 6 Digit PIN */}
      <main className="py-2 text-center space-y-3 max-w-xs mx-auto w-full">
        {/* 6 Lingkaran PIN */}
        <div
          className={`flex items-center justify-center gap-3 sm:gap-4 py-1 ${
            isError ? 'animate-shake' : ''
          }`}
          aria-label={`PIN terisi ${pin.length} dari 6 digit`}
        >
          {[0, 1, 2, 3, 4, 5].map((index) => {
            const isFilled = index < pin.length;
            return (
              <div
                key={index}
                className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full transition-all duration-200 border-2 ${
                  isError
                    ? 'bg-[#cb3a3c] border-[#cb3a3c] scale-110'
                    : isFilled
                    ? 'bg-[#0f1447] border-[#0f1447] scale-110'
                    : 'bg-white border-slate-300'
                }`}
              />
            );
          })}
        </div>

        {/* Pesan Kesalahan atau Indikator Loading */}
        <div className="min-h-[26px] flex items-center justify-center">
          {isLoading ? (
            <div className="flex items-center gap-2 text-xs font-bold text-[#0f1447]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memverifikasi PIN...</span>
            </div>
          ) : errorMessage ? (
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#a82b2d] bg-red-50 border border-red-200 px-3 py-1 rounded-xl">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}
        </div>
      </main>

      {/* Bagian Bawah: Keypad Numerik Sentuh Besar */}
      <footer className="max-w-xs sm:max-w-sm mx-auto w-full space-y-3">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              disabled={isLoading}
              onClick={() => handleDigitPress(num)}
              className="h-14 sm:h-16 rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-[#0f1447] active:text-white border border-slate-200 text-2xl sm:text-3xl font-black text-[#0f1447] active:scale-95 transition-all flex items-center justify-center cursor-pointer disabled:opacity-50"
              aria-label={`Angka ${num}`}
            >
              {num}
            </button>
          ))}

          {/* Tombol Hapus Semua */}
          <button
            type="button"
            disabled={isLoading || pin.length === 0}
            onClick={handleClear}
            className="h-14 sm:h-16 rounded-2xl hover:bg-slate-100 text-xs sm:text-sm font-extrabold text-slate-500 active:scale-95 transition-all flex items-center justify-center disabled:opacity-30 cursor-pointer"
          >
            Hapus
          </button>

          {/* Angka 0 */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => handleDigitPress('0')}
            className="h-14 sm:h-16 rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-[#0f1447] active:text-white border border-slate-200 text-2xl sm:text-3xl font-black text-[#0f1447] active:scale-95 transition-all flex items-center justify-center cursor-pointer disabled:opacity-50"
            aria-label="Angka 0"
          >
            0
          </button>

          {/* Tombol Backspace */}
          <button
            type="button"
            disabled={isLoading || pin.length === 0}
            onClick={handleBackspace}
            className="h-14 sm:h-16 rounded-2xl hover:bg-red-50 active:bg-red-100 text-[#cb3a3c] active:scale-95 transition-all flex items-center justify-center disabled:opacity-30 cursor-pointer"
            aria-label="Hapus satu angka"
          >
            <Delete className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Bantuan Lupa PIN */}
        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={handleContactTeacher}
            className="inline-flex items-center gap-1.5 text-xs text-[#cb3a3c] hover:text-[#a82b2d] font-bold underline transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Lupa PIN? Hubungi Admin Les (WhatsApp)</span>
          </button>
        </div>
      </footer>
      </div>
      </div>
    </div>
  );
};
