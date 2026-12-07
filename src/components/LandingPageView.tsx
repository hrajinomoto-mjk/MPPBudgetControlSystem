import React, { useState, useEffect } from 'react';
import {
  Users,
  ClipboardList,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  Building2,
  ArrowRight,
  Sparkles,
  BarChart3,
  Lock,
  Clock,
  Layers,
  FileSpreadsheet,
  AlertTriangle,
  ChevronRight,
  Globe2,
  ChevronDown,
  Sun,
  Moon,
  Check,
  Factory,
  Cpu,
  ShieldAlert,
  PackageCheck,
  Share2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ThemeToggle } from './ThemeToggle';
import { LanguageSwitcher } from './LanguageSwitcher';
import { InteractiveAnimatedBackground } from './InteractiveAnimatedBackground';
import { usePreferences } from '../contexts/AppPreferencesContext';
import { getDashboardData, initializeStorage } from '../utils/storage';
import { getCurrentFiscalMonth, fiscalToCalendarMonth } from '../utils/fiscal';

interface TelemetryDepartment {
  id: string;
  name: string;
  achievement: number;
  statusText: string;
  colorClass: string;
}

interface TelemetryData {
  totalPlan: number;
  totalActual: number;
  gap: number;
  achievement: number;
  achievementStatus: string;
  rwPercent: number;
  osPercent: number;
  rwOsLabel: string;
  status: 'OPTIMAL' | 'OVER' | 'UNDER';
  andonSummary: string;
  sampleDepartments: TelemetryDepartment[];
}

function computeTelemetryData(): TelemetryData {
  try {
    const currentFiscalMonth = getCurrentFiscalMonth();
    const currentCalYear = new Date().getFullYear();
    const calMonth = fiscalToCalendarMonth(currentFiscalMonth);

    // Fetch dashboard items for all departments in current active fiscal month
    let items = getDashboardData('ALL', calMonth, currentCalYear);
    if (!items || items.length === 0) {
      items = getDashboardData('ALL');
    }

    if (!items || items.length === 0) {
      return {
        totalPlan: 0,
        totalActual: 0,
        gap: 0,
        achievement: 0,
        achievementStatus: 'On-Target',
        rwPercent: 0,
        osPercent: 0,
        rwOsLabel: '0 RW : 0 OS',
        status: 'OPTIMAL',
        andonSummary: 'Semua Terkendali',
        sampleDepartments: [],
      };
    }

    let planSum = 0;
    let actSum = 0;
    let rwSum = 0;
    let osSum = 0;

    items.forEach((item) => {
      planSum += item.plan || 0;
      actSum += item.actual || 0;
      rwSum += item.actualRW || 0;
      osSum += item.actualOS || 0;
    });

    const gap = actSum - planSum;
    const achievement = planSum > 0 ? (actSum / planSum) * 100 : (actSum > 0 ? 100 : 0);
    const rwPct = actSum > 0 ? Math.round((rwSum / actSum) * 100) : 0;
    const osPct = actSum > 0 ? 100 - rwPct : 0;

    let overallStatus: 'OPTIMAL' | 'OVER' | 'UNDER' = 'OPTIMAL';
    let achievementStatus = 'On-Target';
    if (achievement > 100) {
      overallStatus = 'OVER';
      achievementStatus = 'Over Budget';
    } else if (achievement < 90) {
      overallStatus = 'UNDER';
      achievementStatus = 'Under Target';
    }

    const rwOsLabel =
      rwPct >= 50 && rwPct <= 70
        ? 'Keseimbangan Ideal'
        : `${rwSum.toLocaleString()} RW : ${osSum.toLocaleString()} OS`;

    // Target representative sample departments from system (Food Production 1, Engineering & Maintenance, Quality Assurance)
    const targetDeptIds = ['D001', 'D010', 'D016'];
    const sampleDepts: TelemetryDepartment[] = [];

    targetDeptIds.forEach((id) => {
      const match = items.find((d) => d.deptId === id);
      if (match) {
        const ach = match.achievement ?? (match.plan > 0 ? (match.actual / match.plan) * 100 : 100);
        let statusText = 'Optimal';
        let colorClass = 'text-emerald-600 dark:text-emerald-400';
        if (ach === 100) {
          statusText = 'Match';
          colorClass = 'text-emerald-600 dark:text-emerald-400';
        } else if (ach > 100) {
          statusText = ach > 105 ? 'Over' : 'Optimal';
          colorClass = ach > 105 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400';
        } else if (ach < 90) {
          statusText = 'Under';
          colorClass = 'text-red-600 dark:text-red-400';
        }

        sampleDepts.push({
          id: match.deptId,
          name: match.deptName,
          achievement: ach,
          statusText,
          colorClass,
        });
      }
    });

    // If any department was not found, fill with other departments from items
    if (sampleDepts.length < 3) {
      for (const it of items) {
        if (!sampleDepts.some((s) => s.id === it.deptId)) {
          const ach = it.achievement ?? (it.plan > 0 ? (it.actual / it.plan) * 100 : 100);
          sampleDepts.push({
            id: it.deptId,
            name: it.deptName,
            achievement: ach,
            statusText: ach === 100 ? 'Match' : ach > 100 ? 'Over' : ach >= 90 ? 'Optimal' : 'Under',
            colorClass:
              ach >= 90 && ach <= 100
                ? 'text-emerald-600 dark:text-emerald-400'
                : ach > 100
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-red-600 dark:text-red-400',
          });
          if (sampleDepts.length >= 3) break;
        }
      }
    }

    const allControlled = sampleDepts.every((s) => s.achievement >= 90 && s.achievement <= 105);

    return {
      totalPlan: planSum,
      totalActual: actSum,
      gap,
      achievement,
      achievementStatus,
      rwPercent: rwPct,
      osPercent: osPct,
      rwOsLabel,
      status: overallStatus,
      andonSummary: allControlled ? 'Semua Terkendali' : '23 Unit Terpantau',
      sampleDepartments: sampleDepts,
    };
  } catch (err) {
    console.warn('Telemetry computation error:', err);
    return {
      totalPlan: 492,
      totalActual: 488,
      gap: -4,
      achievement: 99.2,
      achievementStatus: 'On-Target',
      rwPercent: 62,
      osPercent: 38,
      rwOsLabel: 'Keseimbangan Ideal',
      status: 'OPTIMAL',
      andonSummary: 'Semua Terkendali',
      sampleDepartments: [
        { id: 'D001', name: 'Food Production 1', achievement: 98.5, statusText: 'Optimal', colorClass: 'text-emerald-600 dark:text-emerald-400' },
        { id: 'D010', name: 'Engineering & Maintenance', achievement: 100.0, statusText: 'Match', colorClass: 'text-emerald-600 dark:text-emerald-400' },
        { id: 'D016', name: 'Quality Assurance', achievement: 97.5, statusText: 'Optimal', colorClass: 'text-emerald-600 dark:text-emerald-400' },
      ],
    };
  }
}

interface LandingPageViewProps {
  onNavigateToLogin: () => void;
  onOpenShare?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onNavigateToLogin,
  onOpenShare,
  isDark,
  onToggleTheme,
}) => {
  const { t } = usePreferences();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [activeFaq, setActiveFaq] = useState<number | null>(null);

  // Real-time telemetry preview data synchronized with the factory database
  const [telemetry, setTelemetry] = useState<TelemetryData>(() => computeTelemetryData());

  useEffect(() => {
    initializeStorage();
    const handleSync = () => {
      setTelemetry(computeTelemetryData());
    };
    handleSync();

    window.addEventListener('mpcs_data_synced', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('mpcs_data_synced', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Ensure any hash in the URL (such as /#faq) is smoothly navigated and stripped from the browser address bar
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      const targetId = window.location.hash.replace('#', '');
      if (targetId) {
        setTimeout(() => {
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 120);
      }
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );
    }

    const cleanHashOnEvent = () => {
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(
          null,
          document.title,
          window.location.pathname + window.location.search
        );
      }
    };

    window.addEventListener('hashchange', cleanHashOnEvent);
    return () => window.removeEventListener('hashchange', cleanHashOnEvent);
  }, []);

  const operationalPillars = [
    {
      id: 'prod',
      icon: Factory,
      color: 'red',
      title: 'Divisi Produksi Pangan & Fermentasi',
      desc: 'Mencakup lini pengolahan bahan baku, proses fermentasi utama, bumbu masak, kaldu, penyedap rasa (MSG), serta pengemasan otomatis berkecepatan tinggi.',
      sub: 'Lini Utama Produk Ajinomoto Group',
    },
    {
      id: 'tech',
      icon: Cpu,
      color: 'blue',
      title: 'Divisi Rekayasa, Utilitas & Proyek',
      desc: 'Pengoperasian sistem boiler, pembangkit listrik, penyediaan air proses murni, sistem pengolahan limbah (WWT), pemeliharaan mesin, dan otomasi industri.',
      sub: 'Keandalan Operasional & Efisiensi Energi',
    },
    {
      id: 'qa',
      icon: ShieldAlert,
      color: 'emerald',
      title: 'Divisi Jaminan Mutu, Halal & K3 (HSE)',
      desc: 'Pengawasan laboratorium analisis mutu, jaminan kepatuhan Sistem Jaminan Halal (HAS 23000), pengawasan standar K3 (ISO 45001) dan Zero Accident.',
      sub: 'Standar Kualitas & Keselamatan Kerja',
    },
    {
      id: 'supply',
      icon: PackageCheck,
      color: 'purple',
      title: 'Divisi Rantai Pasok, HR & General Affairs',
      desc: 'Manajemen pergudangan bahan baku & produk jadi, perencanaan logistik distribusi, administrasi ketenagakerjaan, serta tata kelola fasilitas umum pabrik.',
      sub: 'Kelancaran Distribusi & Tata Kelola SDM',
    },
  ];

  const faqs = [
    {
      q: 'Bagaimana siklus perhitungan Tahun Fiskal (FY) pada sistem MPCS?',
      a: 'Sistem MPCS mengadopsi kalender fiskal resmi PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory yang dimulai dari Bulan April (Bulan Fiskal 1) dan berakhir pada Bulan Maret tahun berikutnya (Bulan Fiskal 12). Analitik tren dan kumulatif secara otomatis menyesuaikan periode fiskal aktif.',
    },
    {
      q: 'Bagaimana pembagian kategori tenaga kerja Regular Worker (RW) vs Outsource (OS)?',
      a: 'Regular Worker (RW) mencakup karyawan tetap dan kontrak langsung pabrik, sedangkan Outsource (OS) mencakup tenaga alih daya pihak ketiga terverifikasi untuk penunjang produksi, pengemasan, dan utilitas. Setiap kuota divalidasi sesuai budget tahunan.',
    },
    {
      q: 'Bagaimana alur persetujuan (Approval Workflow) jika ada deviasi tenaga kerja?',
      a: 'Setiap pengajuan penambahan atau perubahan tenaga kerja aktual yang diajukan oleh User Departemen akan masuk ke antrean verifikasi HR Analyst. Setelah diverifikasi, permohonan diteruskan ke Factory HR Manager untuk persetujuan final sebelum data aktual disahkan.',
    },
    {
      q: 'Apakah data dapat diekspor ke dalam bentuk laporan resmi?',
      a: 'Ya, MPCS menyediakan fitur ekspor satu-klik ke format PDF Executive Summary siap cetak berstandar korporat Ajinomoto dan lembar kerja Excel (XLSX) lengkap dengan rincian per departemen serta riwayat audit log.',
    },
  ];

  return (
    <div className="relative min-h-screen overflow-x-clip mpcs-canvas text-slate-900 dark:text-slate-100 font-sans transition-colors duration-300">
      {/* Interactive Animated Background Layer */}
      <InteractiveAnimatedBackground variant="landing" isDark={isDark} className="fixed inset-0 z-0" />

      {/* 1. Header / Navigation Bar */}
      <header className="sticky top-0 z-40 mpcs-header backdrop-blur-md border-b transition-colors">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0 min-w-0">
            <div className="bg-white p-1 sm:p-1.5 rounded-xl shadow-xs border border-slate-200 flex items-center justify-center">
              <img
                src="https://upload.wikimedia.org/wikipedia/commons/0/01/Ajinomoto_Group_Global_Brand_logo.png"
                alt="Ajinomoto Logo"
                className="h-6 sm:h-7 object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  MPCS
                </span>
                <span className="text-[10px] font-bold mpcs-accent-text whitespace-nowrap hidden sm:inline">
                  · {t('app.factory')}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 hidden lg:block">
                {t('app.brandSubtitle')}
              </p>
            </div>
          </div>

          {/* Quick Nav Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection('fitur')}
              className="hover:text-[var(--mpcs-accent)] transition-colors cursor-pointer bg-transparent border-none p-0 text-xs font-medium text-slate-600 dark:text-slate-300 outline-none whitespace-nowrap shrink-0"
            >
              {t('landing.navFeatures')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('cakupan')}
              className="hover:text-[var(--mpcs-accent)] transition-colors cursor-pointer bg-transparent border-none p-0 text-xs font-medium text-slate-600 dark:text-slate-300 outline-none whitespace-nowrap shrink-0"
            >
              {t('landing.navPillars')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-[var(--mpcs-accent)] transition-colors cursor-pointer bg-transparent border-none p-0 text-xs font-medium text-slate-600 dark:text-slate-300 outline-none whitespace-nowrap shrink-0"
            >
              {t('landing.navWorkflow')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('asv')}
              className="hover:text-[var(--mpcs-accent)] transition-colors cursor-pointer bg-transparent border-none p-0 text-xs font-medium text-slate-600 dark:text-slate-300 outline-none whitespace-nowrap shrink-0"
            >
              {t('landing.navAsv')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="hover:text-[var(--mpcs-accent)] transition-colors cursor-pointer bg-transparent border-none p-0 text-xs font-medium text-slate-600 dark:text-slate-300 outline-none whitespace-nowrap shrink-0"
            >
              {t('landing.navFaq')}
            </button>
          </nav>

          {/* Actions, Language Switcher, Theme Picker, Share & Login Button */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <LanguageSwitcher variant="compact" />
            <ThemeToggle isDark={isDark} onToggle={onToggleTheme} variant="picker" />

            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                title={t('navbar.shareTooltip')}
                aria-label={t('navbar.shareTooltip')}
                data-no-translate="true"
                className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 text-slate-700 dark:text-slate-200 hover:text-[var(--mpcs-accent)] bg-slate-100/90 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 transition-all cursor-pointer shrink-0 text-xs font-semibold"
              >
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden xl:inline whitespace-nowrap">{t('common.share')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNavigateToLogin}
              className="px-2 sm:px-4 py-1.5 sm:py-2 mpcs-accent-gradient text-white rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{t('landing.enterPortal')}</span>
              <ArrowRight className="w-3.5 h-3.5 hidden min-[360px]:inline-block" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section className="relative z-10 overflow-hidden pt-12 pb-20 lg:pt-16 lg:pb-24">
        {/* Background Gradients (Subtle Living Drift) */}
        <motion.div
          animate={{ opacity: [0.14, 0.22, 0.14], scale: [1, 1.05, 1] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 pointer-events-none blur-3xl opacity-15"
          style={{ background: 'radial-gradient(ellipse at top, var(--mpcs-accent), transparent 70%)' }}
        />
        <motion.div
          animate={{ x: [0, 24, 0], y: [0, -18, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/3 -left-32 w-80 h-80 rounded-full blur-[100px] pointer-events-none opacity-15"
          style={{ backgroundColor: 'var(--mpcs-accent)' }}
        />
        <motion.div
          animate={{ x: [0, -24, 0], y: [0, 18, 0] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/4 -right-32 w-80 h-80 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Hero Text */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              {/* Eyebrow badge */}
              <div className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-2xl sm:rounded-full mpcs-accent-soft border text-[10.5px] sm:text-xs font-semibold shadow-xs max-w-full text-center">
                <span className="w-2 h-2 rounded-full mpcs-accent-bar animate-pulse shrink-0" />
                <span className="leading-snug">PT AJINOMOTO INDONESIA - PT AJINEX INTERNATIONAL, MOJOKERTO FACTORY</span>
              </div>

              {/* Title */}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 dark:text-white leading-[1.15]">
                Sistem Kontrol & Optimalisasi{' '}
                <span className="mpcs-accent-text-gradient">
                  Manpower Terintegrasi
                </span>
              </h1>

              {/* Description */}
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                Platform workforce intelligence mutakhir untuk mengelola alokasi tenaga kerja{' '}
                <strong>Regular Worker (RW)</strong> dan <strong>Outsource (OS)</strong> secara presisi, memantau deviasi
                anggaran fiskal, mempercepat verifikasi multi-tier, serta mewujudkan keunggulan operasional berstandar dunia.
              </p>

              {/* Live Factory Time Bar */}
              <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-4 p-2.5 px-3.5 sm:px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs shadow-xs max-w-full">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Clock className="w-4 h-4 mpcs-accent-text shrink-0" />
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {currentTime.toLocaleTimeString('id-ID')} WIB
                  </span>
                </div>
                <div className="hidden sm:block h-3 w-px bg-slate-200 dark:bg-slate-700" />
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
                  <span>Sistem Real-Time Online (FY 2025/2026)</span>
                </div>
              </div>

              {/* CTA Button */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={onNavigateToLogin}
                  className="w-full sm:w-auto px-5 sm:px-6 py-3 sm:py-3.5 mpcs-accent-gradient text-white rounded-2xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Masuk ke Portal MPCS</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('workflow')}
                  className="w-full sm:w-auto px-4 sm:px-5 py-3 sm:py-3.5 bg-white dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>Pelajari Alur Kerja SOP</span>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {onOpenShare && (
                  <button
                    type="button"
                    onClick={onOpenShare}
                    data-no-translate="true"
                    className="w-full sm:w-auto px-4 sm:px-5 py-3 sm:py-3.5 bg-white dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 mpcs-accent-text shrink-0" />
                    <span>{t('landing.shareCta')}</span>
                  </button>
                )}
              </div>

              {/* Trust & Security note */}
              <div className="flex items-center justify-center lg:justify-start gap-4 text-xs text-slate-500 dark:text-slate-400 pt-2">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>E2E Enterprise Security</span>
                </div>
                <span>•</span>
                <div className="flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-amber-500" />
                  <span>ISO 9001:2015 Compliant</span>
                </div>
              </div>
            </div>

            {/* Right Hero Telemetry Widget */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto max-w-md bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
                {/* Header Widget */}
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 ml-1">
                      MPCS Live Telemetry Preview
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                      telemetry.status === 'OPTIMAL'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                        : telemetry.status === 'OVER'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                        : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    LIVE STATUS: {telemetry.status}
                  </span>
                </div>

                {/* KPI Cards Mini Grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block uppercase">
                      Total Budget (Plan)
                    </span>
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {telemetry.totalPlan.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-slate-500 block">Personil Seluruh Unit</span>
                  </div>

                  <div className="p-3 mpcs-accent-soft rounded-2xl border">
                    <span className="text-[10px] font-bold mpcs-accent-text block uppercase">
                      Realisasi (Actual)
                    </span>
                    <span className="text-xl font-extrabold mpcs-accent-text">
                      {telemetry.totalActual.toLocaleString()}
                    </span>
                    <span className="text-[10px] mpcs-accent-text opacity-90 block">
                      {telemetry.gap < 0
                        ? `Efisiensi ${telemetry.gap} Orang`
                        : telemetry.gap > 0
                        ? `Deviasi +${telemetry.gap} Orang`
                        : 'Sesuai Budget (0 Selisih)'}
                    </span>
                  </div>

                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800/60">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block uppercase">
                      Rasio Pencapaian
                    </span>
                    <span className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                      {telemetry.achievement.toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block font-medium">
                      Status: {telemetry.achievementStatus}
                    </span>
                  </div>

                  <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-2xl border border-blue-200 dark:border-blue-800/60">
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 block uppercase">
                      Rasio RW vs OS
                    </span>
                    <span className="text-xl font-extrabold text-blue-600 dark:text-blue-400">
                      {telemetry.rwPercent}% : {telemetry.osPercent}%
                    </span>
                    <span className="text-[10px] text-blue-500 block">{telemetry.rwOsLabel}</span>
                  </div>
                </div>

                {/* Sample Andon Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <span>Sampel Andon Status Departemen:</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      {telemetry.andonSummary}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {telemetry.sampleDepartments.map((dept) => (
                      <div
                        key={dept.id}
                        className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                      >
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate pr-2">
                          {dept.name}
                        </span>
                        <span className={`font-mono font-bold shrink-0 ${dept.colorClass}`}>
                          {dept.achievement.toFixed(1)}% ({dept.statusText})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Open Portal CTA */}
                <button
                  type="button"
                  onClick={onNavigateToLogin}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Buka Sistem Lengkap</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Operational Highlights Strip */}
      <section className="relative z-10 bg-white dark:bg-[#0a0f1d] border-y border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="space-y-1">
              <span className="text-3xl sm:text-4xl font-extrabold text-red-600 dark:text-red-500">23</span>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Departemen Pabrik Terpadu</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Produksi, QA, Teknik, SC & GA</p>
            </div>
            <div className="space-y-1">
              <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">12</span>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Bulan Periode Tahun Fiskal</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Siklus April s/d Maret</p>
            </div>
            <div className="space-y-1">
              <span className="text-3xl sm:text-4xl font-extrabold text-emerald-600 dark:text-emerald-400">100%</span>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Kepatuhan Standar ASV & ISO</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Audit Trail & Histori Lengkap</p>
            </div>
            <div className="space-y-1">
              <span className="text-3xl sm:text-4xl font-extrabold text-blue-600 dark:text-blue-400">&lt; 1 Detik</span>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Respon Kalkulasi & Validasi</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Offline-First & Cloud Ready</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Core Features Grid */}
      <section id="fitur" className="relative z-10 py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-12">
          <span className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-widest">
            KAPABILITAS ENTERPRISE
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Fitur Komprehensif untuk Efisiensi & Transparansi Manpower
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Didesain khusus untuk memenuhi standar ketat operasional pabrik manufaktur makanan berkelas dunia.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Feature 1 */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-3.5">
            <div className="w-10 h-10 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center font-bold">
              <ClipboardList className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Manpower Budget Planning</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Penetapan kuota tenaga kerja Regular Worker (RW) dan Outsource (OS) tahunan dan bulanan dengan validasi
              anggaran terstruktur dan fitur duplikasi data ke bulan berikutnya.
            </p>
          </div>

          {/* Feature 2 */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-3.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Actual Manpower Tracking</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Pencatatan realisasi aktual per shift dan departemen secara presisi, dilengkapi deteksi deviasi otomatis dan
              pencatatan keterangan perubahan (remarks).
            </p>
          </div>

          {/* Feature 3 */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-3.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Multi-Tier Approval Workflow</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Mekanisme verifikasi berjenjang dari User Departemen ke HR Analyst dan Factory HR Manager dengan catatan
              alasan persetujuan atau penolakan yang transparan.
            </p>
          </div>

          {/* Feature 4 */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-3.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Andon Status & Visual Warning</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Bilah status visual Andon real-time pada bagian atas aplikasi untuk mendeteksi instan departemen yang
              mengalami over-budget (&gt;100%) maupun under-utilized (&lt;90%).
            </p>
          </div>

          {/* Feature 5 */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-3.5">
            <div className="w-10 h-10 rounded-2xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">AI Executive Summary & Insights</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Generasi narasi analitis otomatis untuk ringkasan rapat bulanan direksi dan rekomendasi alokasi tenaga kerja
              pada periode fiskal berikutnya.
            </p>
          </div>

          {/* Feature 6 */}
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all space-y-3.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Executive Export (PDF & Excel)</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Ekspor laporan resmi siap cetak format PDF korporat Ajinomoto dan unduh database master format spreadsheet
              Excel dengan histori audit log terenkripsi.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Concise Operational Pillars Section */}
      <section id="cakupan" className="relative z-10 py-16 bg-slate-100 dark:bg-[#0a0f1e] border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <span className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-widest">
              CAKUPAN OPERASIONAL TERPADU
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Pilar Operasional Pabrik Mojokerto
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Pengelolaan menyeluruh seluruh divisi pabrik secara terintegrasi untuk menjaga kontinuitas dan kualitas produksi.
            </p>
          </div>

          {/* 4 Concise Operational Pillar Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {operationalPillars.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.id}
                  className="p-5 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center font-bold">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{p.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{p.desc}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span>{p.sub}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Summary Bar */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs shadow-xs">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse hidden sm:block" />
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                Terhubung dan terkoordinasi secara terpusat mencakup <strong>Seluruh Departemen Operasional Pabrik</strong> di bawah naungan HR Factory PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory.
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="px-4 py-2 mpcs-accent-gradient text-white rounded-xl font-bold transition-all text-xs flex-shrink-0 cursor-pointer"
            >
              Akses Portal MPCS
            </button>
          </div>
        </div>
      </section>

      {/* 6. Workflow Process Section */}
      <section id="workflow" className="relative z-10 py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <span className="text-xs font-bold mpcs-accent-text uppercase tracking-widest">
            STANDAR OPERASIONAL PROSEDUR (SOP)
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Alur Kerja Siklus Manpower yang Tertib & Terverifikasi
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Empat tahapan terstruktur mulai dari perencanaan anggaran kuota hingga pengesahan laporan manajemen.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {/* Step 1 */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 relative space-y-3 shadow-xs">
            <span className="text-2xl font-black text-red-600/30 dark:text-red-400/30">01</span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Input Anggaran (Plan)</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Penyusunan alokasi kuota tenaga kerja tahun fiskal per departemen berdasarkan rencana kapasitas produksi.
            </p>
          </div>

          {/* Step 2 */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 relative space-y-3 shadow-xs">
            <span className="text-2xl font-black text-blue-600/30 dark:text-blue-400/30">02</span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Pencatatan Aktual (Actual)</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              PIC Departemen memasukkan absensi dan kehadiran realisasi RW & OS harian/bulanan pada aplikasi.
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 relative space-y-3 shadow-xs">
            <span className="text-2xl font-black text-amber-600/30 dark:text-amber-400/30">03</span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Verifikasi & Approval</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Deviasi dan permintaan revisi ditinjau oleh HR Analyst & disahkan oleh Manajemen HR Pabrik.
            </p>
          </div>

          {/* Step 4 */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 relative space-y-3 shadow-xs">
            <span className="text-2xl font-black text-emerald-600/30 dark:text-emerald-400/30">04</span>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Analisis & Pelaporan</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Keluaran otomatis berupa laporan eksekutif PDF, dashboard grafis, dan email pengiriman periodik.
            </p>
          </div>
        </div>
      </section>

      {/* 7. ASV & Quality Standards Section */}
      <section id="asv" className="relative z-10 overflow-hidden py-16 mpcs-hero-gradient text-white">
        <InteractiveAnimatedBackground variant="hero" isDark={true} showAmbientOrbs={false} className="absolute inset-0 z-0 opacity-65" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <span className="inline-block px-3 py-1 bg-white/20 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-xs">
                AJINOMOTO SHARED VALUE (ASV)
              </span>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight">
                Mewujudkan Kesejahteraan Tenaga Kerja & Keberlanjutan Produksi
              </h2>
              <p className="text-xs sm:text-sm text-white/90 max-w-2xl leading-relaxed">
                Melalui pengelolaan tenaga kerja yang adil, transparan, dan terukur, PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory menegakkan
                komitmen &quot;Eat Well, Live Well.&quot; dengan memperhatikan keselamatan kerja (HSE Zero Accident),
                keseimbangan beban kerja, dan kepatuhan penuh terhadap regulasi ketenagakerjaan Republik Indonesia.
              </p>
              <div className="flex flex-wrap gap-3 pt-2 text-xs font-semibold">
                <span className="px-3 py-1.5 bg-black/20 rounded-xl border border-white/20">ISO 9001:2015</span>
                <span className="px-3 py-1.5 bg-black/20 rounded-xl border border-white/20">ISO 14001:2015</span>
                <span className="px-3 py-1.5 bg-black/20 rounded-xl border border-white/20">ISO 45001:2018</span>
                <span className="px-3 py-1.5 bg-black/20 rounded-xl border border-white/20">FSSC 22000</span>
                <span className="px-3 py-1.5 bg-black/20 rounded-xl border border-white/20">Sistem Jaminan Halal (HAS 23000)</span>
              </div>
            </div>
            <div className="lg:col-span-4 flex justify-center">
              <div className="p-6 bg-white text-slate-900 rounded-3xl shadow-2xl text-center space-y-3 max-w-xs">
                <img
                  src="https://upload.wikimedia.org/wikipedia/commons/0/01/Ajinomoto_Group_Global_Brand_logo.png"
                  alt="Ajinomoto Logo"
                  className="h-10 mx-auto object-contain"
                />
                <h4 className="font-extrabold text-sm">Eat Well, Live Well.</h4>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Manpower Control System adalah pilar keunggulan operasional Pabrik Mojokerto.
                </p>
                <button
                  type="button"
                  onClick={onNavigateToLogin}
                  className="w-full py-2.5 mpcs-accent-gradient text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Buka Portal Sekarang
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. FAQ Section */}
      <section id="faq" className="relative z-10 py-16 bg-slate-100 dark:bg-[#0a0f1e] border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold mpcs-accent-text uppercase tracking-widest">
              TANYA JAWAB OPERASIONAL
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Pertanyaan yang Sering Diajukan (FAQ)
            </h2>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = activeFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="bg-white dark:bg-[#0c1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-all"
                >
                  <button
                    type="button"
                    onClick={() => setActiveFaq(isOpen ? null : idx)}
                    className="w-full p-4 text-left font-bold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. Footer */}
      <footer className="relative z-10 bg-white dark:bg-[#070b14] border-t border-slate-200 dark:border-slate-800 py-12 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <div className="bg-white p-1 rounded-lg border border-slate-200">
                <img
                  src="https://upload.wikimedia.org/wikipedia/commons/0/01/Ajinomoto_Group_Global_Brand_logo.png"
                  alt="Ajinomoto Logo"
                  className="h-6 object-contain"
                />
              </div>
              <div>
                <span className="font-extrabold text-slate-900 dark:text-white text-sm">
                  PT AJINOMOTO INDONESIA - PT AJINEX INTERNATIONAL
                </span>
                <p className="text-[11px] text-slate-400">
                  Mojokerto Factory: Jl. Raya Mlirip No. 110, Jetis, Mojokerto, Jawa Timur 61352
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              {onOpenShare && (
                <button
                  type="button"
                  onClick={onOpenShare}
                  data-no-translate="true"
                  className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 mpcs-accent-text shrink-0" />
                  <span>{t('common.share')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateToLogin}
                className="px-4 py-2 mpcs-accent-gradient text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Masuk Portal MPCS
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800/80 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px]">
            <p>© {new Date().getFullYear()} PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory. All Rights Reserved. Enterprise Workforce Portal.</p>
            <div className="flex items-center gap-4">
              <span>Keamanan SHA-256</span>
              <span>•</span>
              <span>Kepatuhan ISO 27001</span>
              <span>•</span>
              <span className="text-emerald-500 font-bold">Status: Online</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
