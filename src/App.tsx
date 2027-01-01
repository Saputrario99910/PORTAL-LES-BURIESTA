import { GuideTour } from './components/GuideTour.tsx';
import { parentTourSteps } from './data/tourSteps.ts';
import React, { useState, useEffect } from 'react';
import {
  mockStudents,
  mockAttendanceRecords,
  mockGalleryItems,
  mockTuitionRecords,
  mockLearningPlans,
  mockUnitExamResults,
  courseBankAccounts,
  initialInstitutionConfig,
} from './data/mockData.ts';
import { useSpreadsheetAuth, getCachedStudents, getMyStudents, saveMyStudents, clearMyStudents, fetchMyProfile, fetchMyRecords, fetchMaterials, fetchGallery, hasAccessKey, clearAccessKeys, SESSION_EXPIRED, LessonMaterial } from './services/sheetsAuth.ts';
import { isPushActive, unsubscribeUserFromPush } from './lib/pushNotification.ts';
import { Student, TuitionRecord, InstitutionConfig, UnitExamResult, AttendanceRecord } from './types/index.ts';
import { StudentProfileHeader } from './components/StudentProfileHeader.tsx';
import { BillReminder } from './components/BillReminder.tsx';
import { useNewBadges } from './lib/useNewBadges.ts';
import { clearPrivateCache, readCache, writeCache } from './lib/deviceCache.ts';
import { TabNavigation, ActiveTabType } from './components/TabNavigation.tsx';
import { PinLockScreen } from './components/PinLockScreen.tsx';
import { biometricSupported, hasBiometricRegistered, registerBiometric } from './lib/appLock.ts';
import { AppLockScreen } from './components/AppLockScreen.tsx';
import { AttendanceTab } from './components/AttendanceTab.tsx';
import { ExamResultsTab } from './components/ExamResultsTab.tsx';
import { LearningPlanTab } from './components/LearningPlanTab.tsx';
import type { GalleryItem } from './types/index.ts';
import { GalleryTab } from './components/GalleryTab.tsx';
import { TuitionTab } from './components/TuitionTab.tsx';
import { ChildSwitcher } from './components/ChildSwitcher.tsx';

import { InstallPwaPromptModal } from './components/InstallPwaPromptModal.tsx';
import { ShieldCheck, Building2, Edit3, X, Check, LogOut } from 'lucide-react';

// VITE_APP_MODE: 'parent' = hanya web wali, 'admin' = hanya web admin, kosong = keduanya
const APP_MODE = import.meta.env.VITE_APP_MODE;
// Pada build wali, seluruh kode admin tidak ikut dibundel
const AdminArea =
  import.meta.env.VITE_APP_MODE === 'parent'
    ? null
    : React.lazy(() => import('./components/admin/AdminArea.tsx'));

// Dipakai selama daftar siswa belum termuat
const EMPTY_STUDENT = {
  id: '', token: '', name: '', nickname: '', class_id: '', class_name: '', class_level: '',
  avatar_url: '/logo-mark.png', schedule: '', teacher_name: '', teacher_whatsapp: '',
} as unknown as Student;

export default function App() {
  // Routing internal untuk /admin, /tutor, dan / (Portal Wali Murid)
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname;
    }
    return '/';
  });

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (path: string) => {
    // Di web admin, "kembali ke portal" membuka alamat web wali
    if (APP_MODE === 'admin' && path === '/' && import.meta.env.VITE_PARENT_URL) {
      window.location.href = import.meta.env.VITE_PARENT_URL;
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', path);
    }
    setCurrentPath(path);
  };

  // Konfigurasi Nama Lembaga & Logo
  const [institution, setInstitution] = useState<InstitutionConfig>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('rbe_institution_config');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // fallback
        }
      }
    }
    return initialInstitutionConfig;
  });

  const [showConfigModal, setShowConfigModal] = useState<boolean>(false);
  const [tempInstitutionName, setTempInstitutionName] = useState<string>(institution.name);
  const [tempInstitutionTagline, setTempInstitutionTagline] = useState<string>(institution.tagline);
  const [tempLogoUrl, setTempLogoUrl] = useState<string>(institution.logo_url);

  const handleSaveInstitutionConfig = () => {
    const updated: InstitutionConfig = {
      ...institution,
      name: tempInstitutionName.trim() || initialInstitutionConfig.name,
      tagline: tempInstitutionTagline.trim() || initialInstitutionConfig.tagline,
      logo_url: tempLogoUrl.trim(),
    };
    setInstitution(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem('rbe_institution_config', JSON.stringify(updated));
    }
    setShowConfigModal(false);
  };

  // Daftar siswa: dari spreadsheet (mode sementara) atau data bawaan
  const [students, setStudents] = useState<Student[]>(
    useSpreadsheetAuth ? getMyStudents : getCachedStudents
  );

  // Siswa Aktif (Identifikasi dari parameter ?token= atau sesi aktif)
  const [currentStudent, setCurrentStudent] = useState<Student>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token');
      if (token) {
        const found = students.find((s) => s.token === token);
        if (found) return found;
      }
      const activeId = localStorage.getItem('rbe_active_student_id');
      if (activeId) {
        const found = students.find((s) => s.id === activeId);
        if (found) return found;
      }
    }
    return students[0] || EMPTY_STUDENT;
  });

  // Daftar ID Siswa yang Terhubung / Unlocked di HP Ini (Multi-Child Session)
  const [unlockedStudentIds, setUnlockedStudentIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('rbe_unlocked_children_v2');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch {
          // fallback
        }
      }
    }
    // Belum ada anak terhubung sebelum PIN-nya diverifikasi
    return [];
  });

  // SISTEM LOGIN 1 KALI (Disimpan di Local Cache Browser Wali Murid)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      // Cek apakah wali murid untuk siswa ini sudah pernah login sebelumnya di HP ini
      const cachedAuth = localStorage.getItem(`rbe_auth_${currentStudent.id}`);
      // Login lama tanpa kunci akses harus memasukkan PIN sekali lagi
      return cachedAuth === 'true' && (!useSpreadsheetAuth || hasAccessKey(currentStudent.token));
    }
    return false;
  });

  const handleLoginSuccess = (student?: Student) => {
    markSessionUnlocked(); // baru saja memasukkan PIN
    handleAddNewChildSuccess(student || currentStudent);
  };

  // Fungsi Beralih Anak secara Instan Tanpa Login Ulang
  const handleSwitchChild = (selected: Student) => {
    setCurrentStudent(selected);
    if (typeof window !== 'undefined') {
      localStorage.setItem('rbe_active_student_id', selected.id);
      localStorage.setItem(`rbe_auth_${selected.id}`, 'true');
    }
    setIsAuthenticated(!useSpreadsheetAuth || hasAccessKey(selected.token));
  };

  // Callback saat anak baru berhasil dihubungkan via verifikasi PIN 1x
  const handleAddNewChildSuccess = (newChild: Student) => {
    setUnlockedStudentIds((prev) => {
      const next = Array.from(new Set([...prev, newChild.id]));
      if (typeof window !== 'undefined') {
        localStorage.setItem('rbe_unlocked_children_v2', JSON.stringify(next));
        localStorage.setItem(`rbe_auth_${newChild.id}`, 'true');
        localStorage.setItem('rbe_active_student_id', newChild.id);
      }
      return next;
    });
    if (useSpreadsheetAuth) {
      setStudents((prev) => {
        const next = [...prev.filter((s) => s.id !== newChild.id), newChild];
        saveMyStudents(next);
        return next;
      });
    }
    setCurrentStudent(newChild);
    setIsAuthenticated(true);
  };

  const handleLockOrLogout = () => {
    if (isAppLockEnabled && hasBiometricRegistered()) setIsSessionUnlocked(false);
    else handleLogout();
  };

  const handleLogout = () => {
    clearPrivateCache();
    if (typeof window !== 'undefined') {
      localStorage.removeItem(`rbe_auth_${currentStudent.id}`);
      // Keluar = semua anak di HP ini harus memasukkan PIN lagi
      unlockedStudentIds.forEach((id) => localStorage.removeItem(`rbe_auth_${id}`));
      localStorage.removeItem('rbe_unlocked_children_v2');
      // HP yang sudah keluar tidak lagi menerima kabar tagihan anak
      students.filter((s) => isPushActive('wali', s.token)).forEach((s) => void unsubscribeUserFromPush('wali', s.token));
      clearAccessKeys();
      clearMyStudents();
    }
    if (useSpreadsheetAuth) {
      setStudents([]);
      setCurrentStudent(EMPTY_STUDENT);
    }
    setUnlockedStudentIds([]);
    setIsAuthenticated(false);
    setIsSessionUnlocked(false);
  };

  // KUNCI APLIKASI OPSIONAL (APP LOCK: PIN / Biometrik saat portal dibuka kembali)
  const [isAppLockEnabled, setIsAppLockEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('rbe_app_lock_enabled') === 'true';
    }
    return false;
  });

  const [isSessionUnlocked, setIsSessionUnlocked] = useState<boolean>(false);

  // Kunci lagi jika aplikasi ditinggalkan lebih dari 1 menit
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) setIsSessionUnlocked(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const markSessionUnlocked = () => setIsSessionUnlocked(true);

  const handleToggleAppLock = () => setAppLock(!isAppLockEnabled);

  const setAppLock = async (next: boolean) => {
    if (next) {
      if (await biometricSupported()) {
        try {
          await registerBiometric(currentStudent.name);
        } catch {
          alert('Sidik jari belum didaftarkan, jadi Kunci App tidak diaktifkan.');
          return;
        }
      } else {
        alert('HP ini tidak mendukung sidik jari di browser. Kunci App memakai PIN 6 angka.');
      }
      markSessionUnlocked(); // jangan langsung mengunci saat baru diaktifkan
    }
    setIsAppLockEnabled(next);
    localStorage.setItem('rbe_app_lock_enabled', next ? 'true' : 'false');
  };

  // Fungsi Mengubah Foto Profil Siswa secara Dinamis
  const handleUpdateStudentAvatar = (newAvatarUrl: string) => {
    setCurrentStudent((prev) => {
      const updated = { ...prev, avatar_url: newAvatarUrl };
      if (typeof window !== 'undefined') {
        localStorage.setItem(`rbe_student_avatar_${prev.id}`, newAvatarUrl);
      }
      return updated;
    });
  };

  // Fungsi Callback setelah PIN Siswa berhasil diubah via RPC
  const [openPinSignal, setOpenPinSignal] = useState<number>(0);

  const handleUpdateStudentPin = (_newPin: string) => {
    setCurrentStudent((prev) => {
      // Hapus data cache plaintext PIN jika sebelumnya pernah tersimpan
      if (typeof window !== 'undefined') {
        localStorage.removeItem(`rbe_student_pin_${prev.id}`);
      }
      if (useSpreadsheetAuth) {
        saveMyStudents(getMyStudents().map((s) => (s.id === prev.id ? { ...s, pin_changed: true } : s)));
        setStudents((list) => list.map((s) => (s.id === prev.id ? { ...s, pin_changed: true } : s)));
      }
      return { ...prev, pin_updated_at: new Date().toISOString(), pin_changed: true };
    });
  };

  // State Tab Aktif & Arah Geser untuk Animasi Slide Kiri/Kanan
  const tabOrder: ActiveTabType[] = ['attendance', 'exam_results', 'learning_plan', 'gallery', 'tuition'];
  const [activeTab, setActiveTab] = useState<ActiveTabType>('attendance');
  const [slideDirection, setSlideDirection] = useState<'right' | 'left'>('right');

  const handleChangeTab = (nextTab: ActiveTabType) => {
    const currentIndex = tabOrder.indexOf(activeTab);
    const nextIndex = tabOrder.indexOf(nextTab);
    // Jika nomor tab berikutnya lebih besar, geser dari kanan; jika lebih kecil, geser dari kiri
    setSlideDirection(nextIndex >= currentIndex ? 'right' : 'left');
    markSeen(nextTab);
    setActiveTab(nextTab);
  };

  const [recordsRetry, setRecordsRetry] = useState(0);

  // Daftar isi tiap menu dari server, per anak, untuk balon "ada yang baru"
  const [fresh, setFresh] = useState<Record<string, string[]>>({});
  const noteFresh = (token: string, tab: string, ids: string[]) => setFresh((prev) => ({ ...prev, [`${token}:${tab}`]: ids }));

  // Materi pelajaran (opsional): menu hanya muncul jika ada isinya
  const [materials, setMaterials] = useState<LessonMaterial[] | null>(null);
  useEffect(() => {
    if (!useSpreadsheetAuth || !isAuthenticated) return;
    fetchMaterials()
      .then(setMaterials)
      .catch((e) => console.warn('Gagal memuat materi:', e));
  }, [isAuthenticated, recordsRetry]);
  const classMaterials = (materials || []).filter((m) => m.class_name === currentStudent.class_name);

  // Foto kegiatan asli dari Drive (mode spreadsheet)
  const [driveGallery, setDriveGallery] = useState<GalleryItem[]>([]);
  useEffect(() => {
    setDriveGallery([]);
    if (!useSpreadsheetAuth || !isAuthenticated) return;
    let active = true;
    setDriveGallery(readCache<GalleryItem[]>(`rbe_gallery_${currentStudent.token}`) || []);
    fetchGallery(currentStudent.token)
      .then((items) => {
        if (!active) return;
        setDriveGallery(items);
        noteFresh(currentStudent.token, 'gallery', items.map((i) => i.id));
        writeCache(`rbe_gallery_${currentStudent.token}`, items);
      })
      .catch((e) => {
        // PIN sudah diganti di tempat lain: minta masuk lagi
        if (active && e.message === SESSION_EXPIRED) setIsAuthenticated(false);
        else console.warn('Gagal memuat foto:', e);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentStudent.token, recordsRetry]);

  // Profil & nilai terbaru dari spreadsheet (mode spreadsheet)
  const [sheetResults, setSheetResults] = useState<UnitExamResult[]>([]);
  useEffect(() => {
    setSheetResults([]);
    if (!useSpreadsheetAuth || !isAuthenticated) return;
    let active = true;
    fetchMyProfile(currentStudent.token)
      .then(({ student, results }) => {
        if (!active) return;
        setSheetResults(results);
        noteFresh(currentStudent.token, 'exam_results', results.map((r) => `${r.id}:${r.score}`));
        setCurrentStudent((prev) => ({ ...prev, ...student, avatar_url: prev.avatar_url }));
        setStudents((prev) => {
          const next = prev.map((s) => (s.token === student.token ? { ...s, ...student } : s));
          saveMyStudents(next);
          return next;
        });
      })
      .catch((e) => {
        if (active && e.message === SESSION_EXPIRED) setIsAuthenticated(false);
        else console.warn('Gagal memuat nilai:', e);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentStudent.token, recordsRetry]);

  // Tagihan & absensi anak dari spreadsheet (mode spreadsheet). null = sedang dimuat
  const [records, setRecords] = useState<{ tuition: TuitionRecord[]; attendance: AttendanceRecord[] } | null>(null);
  const [recordsFailed, setRecordsFailed] = useState(false);
  useEffect(() => {
    setRecordsFailed(false);
    if (!useSpreadsheetAuth || !isAuthenticated) return setRecords(null);
    let active = true;
    // Tampilkan simpanan di HP dulu, lalu ganti dengan data terbaru
    const saved = readCache<{ tuition: TuitionRecord[]; attendance: AttendanceRecord[] }>(`rbe_records_${currentStudent.token}`);
    setRecords(saved);
    fetchMyRecords(currentStudent.token)
      .then((data) => {
        if (!active) return;
        setRecords(data);
        writeCache(`rbe_records_${currentStudent.token}`, data);
        noteFresh(currentStudent.token, 'attendance', data.attendance.map((a) => `${a.id}:${a.status}`));
      })
      .catch((e) => {
        if (active && e.message === SESSION_EXPIRED) setIsAuthenticated(false);
        else if (active && !saved) setRecordsFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentStudent.token, recordsRetry]);

  // Aplikasi yang lama di latar belakang: ambil ulang saat dibuka lagi, agar tagihan baru muncul
  useEffect(() => {
    let hiddenAt = 0;
    const onChange = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) setRecordsRetry((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  // State Status Pembayaran Iuran
  const [tuitionRecords, setTuitionRecords] = useState<TuitionRecord[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(`rbe_tuition_v2_${currentStudent.id}`);
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // fallback
        }
      }
    }
    return mockTuitionRecords.filter((t) => t.student_id === currentStudent.id);
  });

  // Sinkronisasi data iuran ketika profil anak berganti
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(`rbe_tuition_v2_${currentStudent.id}`);
      if (saved) {
        try {
          setTuitionRecords(JSON.parse(saved));
          return;
        } catch {
          // fallback
        }
      }
    }
    setTuitionRecords(mockTuitionRecords.filter((t) => t.student_id === currentStudent.id));
  }, [currentStudent.id]);

  // Data filter per siswa aktif
  const studentAttendance = mockAttendanceRecords.filter((a) => a.student_id === currentStudent.id);
  const studentExamResults = mockUnitExamResults.filter((e) => e.student_id === currentStudent.id);
  const studentGallery = mockGalleryItems.filter((g) => g.student_id === currentStudent.id);

  const handleUpdateTuition = (updated: TuitionRecord) => {
    if (useSpreadsheetAuth) {
      // Status resmi ada di server; ini hanya tampilan sementara setelah kirim bukti
      setRecords((prev) => prev && { ...prev, tuition: prev.tuition.map((item) => (item.id === updated.id ? updated : item)) });
      return;
    }
    setTuitionRecords((prev) => {
      const next = prev.map((item) => (item.id === updated.id ? updated : item));
      if (typeof window !== 'undefined') {
        localStorage.setItem(`rbe_tuition_v2_${currentStudent.id}`, JSON.stringify(next));
      }
      return next;
    });
  };

  const shownTuition = useSpreadsheetAuth ? records?.tuition || [] : tuitionRecords;
  const { counts: newCounts, markSeen } = useNewBadges(currentStudent.token, {
    attendance: fresh[`${currentStudent.token}:attendance`],
    exam_results: fresh[`${currentStudent.token}:exam_results`],
    learning_plan: materials && classMaterials.map((m) => `${m.date}:${m.title}`),
    gallery: fresh[`${currentStudent.token}:gallery`],
  });
  const unpaidCount = shownTuition.filter((t) => t.status === 'belum' || t.status === 'cicilan').length;

  // Rute admin & tutor (tidak tersedia di build web wali)
  if (AdminArea && (APP_MODE === 'admin' || currentPath === '/admin' || currentPath === '/tutor')) {
    return (
      <React.Suspense fallback={<p className="p-6 text-center font-bold">Memuat...</p>}>
        <AdminArea path={currentPath} onNavigate={navigateTo} />
      </React.Suspense>
    );
  }

  if (!useSpreadsheetAuth && students.length === 0) {
    return (
      <div className="brand-portal app-bg min-h-screen flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl p-6 w-full max-w-sm text-center space-y-3">
          <img src="/logo-full.png" alt="Speak Now English Course" className="w-full h-auto" />
          <p className="font-extrabold text-slate-900">
            Data siswa belum tersedia. Silakan hubungi admin les.
          </p>
        </div>
      </div>
    );
  }

  // JIKA BELUM LOGIN: Tampilkan Layar Kunci 6-Digit PIN (Dengan Pilihan Kelas & Nama Siswa)
  if (!isAuthenticated) {
    return (
      <PinLockScreen
        currentStudent={currentStudent}
        allStudents={students}
        onSelectStudent={(selected) => setCurrentStudent(selected)}
        onSuccess={handleLoginSuccess}
      />
    );
  }

  // JIKA SUDAH LOGIN NAMUN APP LOCK DIAKTIFKAN OLEH WALI MURID & BELUM DI-UNLOCK:
  if (isAuthenticated && isAppLockEnabled && !isSessionUnlocked) {
    return (
      <AppLockScreen
        currentStudent={currentStudent}
        onUnlockSuccess={markSessionUnlocked}
        onLogout={handleLogout}
      />
    );
  }

  // JIKA SUDAH LOGIN: Tampilkan Portal Belajar Siswa
  return (
    <div className="brand-portal app-bg min-h-screen text-slate-900 pb-28 sm:pb-36">
      {/* Top Bar Header Resmi Lembaga */}
      <header className="sticky top-0 z-30 bg-white text-blue-950 shadow-md border-b-4 border-amber-500">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          {/* Logo & Judul Lembaga */}
          <div className="flex items-center gap-3">
            {institution.logo_url ? (
              <img
                src={institution.logo_url}
                alt={`Logo ${institution.name}`}
                className="w-11 h-11 object-contain"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-blue-950 flex items-center justify-center font-black text-xl shadow-sm">
                {institution.short_name.charAt(0) || 'R'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-lg font-black tracking-tight leading-tight">
                  {institution.name}
                </h1>
              </div>
              <span className="text-xs font-semibold text-slate-500 hidden sm:block">
                {institution.badge_text}
              </span>
            </div>
          </div>

          {/* Sisi Kanan: Child Switcher, Pemilih Tema & Tombol Keluar Akun */}
          <div className="flex items-center gap-2">
            <div data-tour="child-switcher">
            <ChildSwitcher
              currentStudent={currentStudent}
              allStudents={students}
              unlockedStudentIds={unlockedStudentIds}
              onSelectStudent={handleSwitchChild}
              onAddNewChildSuccess={handleAddNewChildSuccess}
            />
            </div>
            <button
              type="button"
              data-tour="logout"
              onClick={handleLockOrLogout}
              className="p-2 rounded-xl bg-blue-900/80 hover:bg-rose-900 text-white transition-colors"
              title="Kunci / Keluar Akun"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4 text-slate-300 hover:text-white" />
            </button>
          </div>
        </div>
      </header>

      {/* Kontainer Utama Mobile-First */}
      <main className="w-full max-w-2xl mx-auto px-3 sm:px-6 pt-5 space-y-6 overflow-x-hidden">
        {useSpreadsheetAuth && currentStudent.pin_changed === false && (
          <button
            type="button"
            data-tour="pin-warning"
            onClick={() => setOpenPinSignal((n) => n + 1)}
            className="w-full text-left bg-amber-100 border-2 border-amber-500 rounded-2xl p-4"
          >
            <span className="block font-extrabold text-amber-950">⚠️ PIN Anda belum diganti</span>
            <span className="block text-sm font-semibold text-amber-900">Ketuk di sini untuk membuat PIN sendiri.</span>
          </button>
        )}

        <BillReminder
          key={currentStudent.id}
          studentId={currentStudent.id}
          records={shownTuition}
          onOpen={() => {
            handleChangeTab('tuition');
            setTimeout(() => document.getElementById('tab-content-area')?.scrollIntoView({ behavior: 'smooth' }), 100);
          }}
        />

        {/* Sorotan utama: logo lembaga */}
        <div className="rise bg-white rounded-[2rem] shadow-xl overflow-hidden text-center">
          <div className="px-6 pt-6 pb-4">
            <img
              src="/logo-full.png"
              alt="Speak Now English Course"
              className="w-full max-w-sm h-auto mx-auto"
            />
          </div>
          <div className="bg-gradient-to-r from-[#0f1447] via-[#2c347c] to-[#cb3a3c] text-white px-5 py-4">
            <p className="text-base font-semibold">Halo, Ayah/Bunda 👋</p>
            <p className="text-xl font-extrabold leading-snug">{currentStudent.name}</p>
            <p className="text-sm font-medium mt-1">Jadwal les: {currentStudent.schedule}</p>
          </div>
        </div>

        {currentStudent.details && (
          <details data-tour="child-data" className="bg-white rounded-2xl border-2 border-slate-200 p-4">
            <summary className="font-extrabold text-slate-900 cursor-pointer">Data Ananda</summary>
            <dl className="mt-3 space-y-2">
              {[
                ['Kelas', currentStudent.class_name],
                ['Tempat, tanggal lahir', [currentStudent.details.birth_place, currentStudent.details.birth_date].filter(Boolean).join(', ')],
                ['Alamat', currentStudent.details.address],
                ['No. WA wali', currentStudent.details.parent_whatsapp],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-bold text-slate-500">{label}</dt>
                  <dd className="text-sm font-semibold text-slate-900">{value || 'Belum diisi'}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-slate-500">Ada yang keliru? Hubungi admin les.</p>
          </details>
        )}

        {/* 2. Navigasi Bar Tab (Bottom Bar di HP + Top Segmen di Desktop) */}
        <section aria-label="Menu Pilihan Informasi">
          <TabNavigation
            activeTab={activeTab}
            onChangeTab={handleChangeTab}
            unpaidCount={unpaidCount}
            newCounts={newCounts}
            showLessons={classMaterials.length > 0}
          />
        </section>

        {/* 3. Konten Tab Terpilih dengan Efek Sentuhan Geser Kiri-Kanan Halus */}
        <section
          id="tab-content-area"
          key={activeTab}
          className={`pt-1 scroll-mt-20 ${
            slideDirection === 'right' ? 'tab-slide-right' : 'tab-slide-left'
          }`}
        >
          {useSpreadsheetAuth && !records && (activeTab === 'attendance' || activeTab === 'tuition') && (
            <div className="bg-white rounded-2xl border-2 border-slate-200 p-6 text-center font-bold text-slate-600">
              {recordsFailed ? (
                <button type="button" onClick={() => setRecordsRetry((n) => n + 1)} className="underline">
                  Gagal memuat. Ketuk untuk coba lagi.
                </button>
              ) : (
                'Memuat...'
              )}
            </div>
          )}
          {activeTab === 'attendance' && (!useSpreadsheetAuth || records) && (
            <AttendanceTab records={useSpreadsheetAuth ? records!.attendance : studentAttendance} />
          )}
          {activeTab === 'exam_results' && (
            <ExamResultsTab results={useSpreadsheetAuth ? sheetResults : studentExamResults} studentName={currentStudent.nickname} />
          )}
          {activeTab === 'learning_plan' && (
            <LearningPlanTab materials={classMaterials} />
          )}
          {activeTab === 'gallery' && <GalleryTab items={driveGallery.length > 0 ? driveGallery : studentGallery} />}
          {activeTab === 'tuition' && (!useSpreadsheetAuth || records) && (
            <TuitionTab
              student={currentStudent}
              records={shownTuition}
              bankAccounts={courseBankAccounts}
              onUpdateRecord={handleUpdateTuition}
            />
          )}
        </section>

        {/* 4. Profil Anak (Dengan Fitur Upload Ganti Foto & Ganti PIN Mandiri) */}
        <section aria-label="Profil Siswa">
          <StudentProfileHeader
            student={currentStudent}
            onUpdateAvatar={handleUpdateStudentAvatar}
            onUpdatePin={handleUpdateStudentPin}
            openPinSignal={openPinSignal}
            isAppLockEnabled={isAppLockEnabled}
            onToggleAppLock={handleToggleAppLock}
          />
        </section>
      </main>

      {/* Modal Pengaturan Nama Lembaga & Logo */}
      {showConfigModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center"
          onClick={() => setShowConfigModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border-2 border-amber-400 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-black text-lg">
                <Building2 className="w-5 h-5 text-amber-500" />
                <span>Pengaturan Identitas Lembaga</span>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 font-medium">
              Ubah nama lembaga dan tautan logo sesuai merek lembaga kursus Anda kapan saja.
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-black text-slate-800 block mb-1">
                  Nama Lembaga Belajar:
                </label>
                <input
                  type="text"
                  value={tempInstitutionName}
                  onChange={(e) => setTempInstitutionName(e.target.value)}
                  className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold text-sm focus:border-blue-900 focus:outline-none"
                  placeholder="Contoh: Speak Now English Course"
                />
              </div>

              <div>
                <label className="text-xs font-black text-slate-800 block mb-1">
                  Slogan / Tagline Lembaga:
                </label>
                <input
                  type="text"
                  value={tempInstitutionTagline}
                  onChange={(e) => setTempInstitutionTagline(e.target.value)}
                  className="w-full p-3 rounded-xl border-2 border-slate-300 font-medium text-sm focus:border-blue-900 focus:outline-none"
                  placeholder="Contoh: Membangun Kepercayaan Diri Berbahasa Inggris"
                />
              </div>

              <div>
                <label className="text-xs font-black text-slate-800 block mb-1">
                  URL / Path Logo Lembaga (Opsional):
                </label>
                <input
                  type="text"
                  value={tempLogoUrl}
                  onChange={(e) => setTempLogoUrl(e.target.value)}
                  className="w-full p-3 rounded-xl border-2 border-slate-300 font-medium text-sm focus:border-blue-900 focus:outline-none"
                  placeholder="Contoh: https://... atau kosongkan untuk ikon bawaan"
                />
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveInstitutionConfig}
                className="flex-1 py-3 rounded-xl bg-blue-900 hover:bg-blue-950 text-white font-black text-sm shadow-md flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4 text-amber-300" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <GuideTour storageKey="rbe_tour_parent_v1" steps={parentTourSteps} />

      {/* Banner PWA 1-Klik Install ke Layar HP */}
      <InstallPwaPromptModal />
    </div>
  );
}
