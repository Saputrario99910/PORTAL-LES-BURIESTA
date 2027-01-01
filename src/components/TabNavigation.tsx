import React from 'react';
import {
  CalendarCheck,
  BookOpen,
  Image,
  WalletCards,
  Award,
} from 'lucide-react';

export type ActiveTabType = 'attendance' | 'exam_results' | 'learning_plan' | 'gallery' | 'tuition';

interface TabNavigationProps {
  activeTab: ActiveTabType;
  onChangeTab: (tab: ActiveTabType) => void;
  unpaidCount: number;
  showLessons: boolean;
  newCounts: Partial<Record<ActiveTabType, number>>;
}

export const TabNavigation: React.FC<TabNavigationProps> = ({
  activeTab,
  onChangeTab,
  unpaidCount,
  showLessons,
  newCounts,
}) => {
  const tabs = [
    {
      id: 'attendance' as ActiveTabType,
      title: 'Absen',
      desc: 'Kehadiran anak',
      color: 'from-emerald-400 to-emerald-600',
      icon: CalendarCheck,
    },
    {
      id: 'exam_results' as ActiveTabType,
      title: 'Nilai',
      desc: 'Hasil ujian',
      color: 'from-orange-400 to-orange-600',
      icon: Award,
    },
    {
      id: 'learning_plan' as ActiveTabType,
      title: 'Pelajaran',
      desc: 'Yang dipelajari',
      color: 'from-sky-400 to-blue-600',
      icon: BookOpen,
    },
    {
      id: 'gallery' as ActiveTabType,
      title: 'Foto',
      desc: 'Kegiatan di kelas',
      color: 'from-fuchsia-400 to-purple-600',
      icon: Image,
    },
    {
      id: 'tuition' as ActiveTabType,
      title: 'Bayar SPP',
      desc: 'Tagihan les',
      color: 'from-rose-400 to-rose-600',
      icon: WalletCards,
    },
  ];

  // Balon merah: SPP menghitung yang belum dibayar, menu lain menghitung yang baru
  const visibleTabs = tabs
    .filter((t) => t.id !== 'learning_plan' || showLessons)
    .map((t) => ({ ...t, badge: (t.id === 'tuition' ? unpaidCount : newCounts[t.id]) || 0 }));

  // Helper fungsi untuk menggulir halaman tepat ke awal konten tab baru
  const handleTabClick = (tabId: ActiveTabType) => {
    onChangeTab(tabId);

    // Beri sedikit jeda rendering DOM agar komponen konten siap, lalu scroll halus tepat ke area konten
    setTimeout(() => {
      const contentSection = document.getElementById('tab-content-area');
      if (contentSection) {
        // Ambil posisi absolut terhadap viewport dikurangi tinggi header sticky (sekitar 70px)
        const elementPosition = contentSection.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = elementPosition - 75;

        window.scrollTo({
          top: offsetPosition > 0 ? offsetPosition : 0,
          behavior: 'smooth',
        });
      }
    }, 50);
  };

  return (
    <>
      {/* 1. Menu besar berwarna */}
      <h2 className="text-lg font-extrabold text-[#0f1447] mb-2">Mau lihat apa?</h2>
      <div className="grid grid-cols-2 gap-3">
        {visibleTabs.map((tab, i) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              data-tour={`tab-${tab.id}`}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              aria-pressed={isActive}
              style={{ animationDelay: `${i * 70}ms` }}
              className={`rise relative flex items-center gap-3 p-3 rounded-3xl bg-white text-left shadow-md border-4 active:scale-95 transition-transform ${visibleTabs.length % 2 ? 'last:col-span-2' : ''} ${
                isActive ? 'border-[#0f1447]' : 'border-transparent'
              }`}
            >
              <span className={`shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br ${tab.color} text-white flex items-center justify-center`}>
                <Icon className="w-6 h-6" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-extrabold text-[#0f1447] leading-tight">{tab.title}</span>
                <span className="block text-xs font-medium text-slate-600">{tab.desc}</span>
              </span>
              {tab.badge > 0 && (
                <span className="absolute -top-2 -right-1 bg-rose-600 text-white text-xs font-black px-2 py-0.5 rounded-full">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 2. Fixed Bottom Navigation Bar Khusus Tampilan Layar HP (Mobile App Experience) */}
      <nav
        aria-label="Navigasi Utama HP"
        data-tour="bottom-nav"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t-2 border-slate-200 shadow-2xl px-2 py-1.5"
      >
        <div className="max-w-md mx-auto flex items-center justify-around gap-1">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                className={`flex-1 min-w-0 py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition-all ${
                  isActive
                    ? 'text-blue-900 font-extrabold bg-blue-50/90 scale-105'
                    : 'text-slate-500 hover:text-slate-900 font-bold'
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`w-6 h-6 transition-transform ${
                      isActive ? 'stroke-[2.5] text-blue-900' : ''
                    }`}
                  />
                  {tab.badge > 0 && (
                    <span className="absolute -top-2 -right-3 min-w-5 h-5 px-1 flex items-center justify-center bg-rose-600 text-white text-[11px] font-black leading-none rounded-full ring-2 ring-white">
                      {tab.badge > 9 ? '9+' : tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-xs truncate mt-0.5 font-bold">
                  {tab.title}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
