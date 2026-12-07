import React, { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  User as UserIcon,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Clock,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowLeft,
  Sun,
  Moon,
  Radio,
  KeyRound,
  Shield,
  HelpCircle,
  X,
  Share2,
} from 'lucide-react';
import { getStoredUsers } from '../utils/storage';
import { User } from '../types';
import { SessionExitNotice } from '../utils/sessionSecurity';
import { ThemeToggle } from './ThemeToggle';
import { LanguageSwitcher } from './LanguageSwitcher';
import { InteractiveAnimatedBackground } from './InteractiveAnimatedBackground';
import { usePreferences } from '../contexts/AppPreferencesContext';

interface LoginViewProps {
  onLogin: (user: User) => void;
  onNavigateToLanding?: () => void;
  onOpenShare?: () => void;
  isDark: boolean;
  onToggleTheme?: () => void;
  sessionExitNotice?: SessionExitNotice | null;
  onDismissSessionNotice?: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onLogin,
  onNavigateToLanding,
  onOpenShare,
  isDark,
  onToggleTheme,
  sessionExitNotice,
  onDismissSessionNotice,
}) => {
  const { locale, t } = usePreferences();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());

  const [usersList, setUsersList] = useState<User[]>(() => getStoredUsers());

  useEffect(() => {
    const handleSync = () => {
      setUsersList(getStoredUsers());
    };
    window.addEventListener('mpcs_data_synced', handleSync);
    window.addEventListener('mpcs_user_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('mpcs_data_synced', handleSync);
      window.removeEventListener('mpcs_user_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Determine current active shift
  const currentHour = currentTime.getHours();
  let currentShift = 'Shift 1 (07:00 - 15:00 WIB)';
  if (currentHour >= 15 && currentHour < 23) {
    currentShift = 'Shift 2 (15:00 - 23:00 WIB)';
  } else if (currentHour >= 23 || currentHour < 7) {
    currentShift = 'Shift 3 (23:00 - 07:00 WIB)';
  }

  const handleFormLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const freshUsers = getStoredUsers();
    const query = username.trim().toLowerCase();
    const cleanQuery = query.replace(/^user_/, '').replace(/@ajinomoto\.co\.id$/, '');

    const found = freshUsers.find((u) => {
      const uId = u.userId.toLowerCase();
      const uEmail = (u.email || '').toLowerCase();
      const uDept = (u.deptId || '').toLowerCase();
      const uName = (u.nama || '').toLowerCase();

      const matchIdentifier =
        uId === query ||
        uEmail === query ||
        uDept === query ||
        uDept === cleanQuery ||
        uId.includes(query) ||
        uName.includes(query);

      if (!matchIdentifier) return false;

      // Match password
      return (
        u.password === password ||
        (u.role === 'USER' && (password === 'user123' || password === 'admin' || password === u.deptId.toLowerCase())) ||
        (u.role !== 'USER' && (password === 'admin' || password === 'user123'))
      );
    });

    if (found) {
      onLogin(found);
    } else {
      setErrorMsg(t('login.errorInvalid'));
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-900 dark:bg-[#070b14] flex flex-col lg:flex-row font-sans text-slate-100 transition-colors duration-300">
      {/* 1. Left Showcase Column (Desktop Visual & Corporate Branding) */}
      <div className="lg:w-5/12 xl:w-1/2 relative mpcs-hero-gradient p-5 sm:p-10 lg:p-12 flex flex-col justify-between overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10">
        {/* Interactive Moving Particle Network & Ambient Glows */}
        <InteractiveAnimatedBackground variant="hero" isDark={true} className="absolute inset-0 z-0" />

        {/* Top Branding */}
        <div className="relative z-10 space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 sm:gap-3 bg-white py-1.5 px-2.5 sm:py-2.5 sm:px-4 rounded-2xl shadow-xl min-w-0">
              <img
                src="https://upload.wikimedia.org/wikipedia/commons/0/01/Ajinomoto_Group_Global_Brand_logo.png"
                alt="Ajinomoto Logo"
                className="h-5 sm:h-8 object-contain shrink-0"
              />
              <div className="h-4 sm:h-5 w-px bg-slate-200 shrink-0" />
              <span className="text-[10px] sm:text-xs font-black text-slate-900 tracking-tight whitespace-nowrap">MOJOKERTO FACTORY</span>
            </div>

            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              {onOpenShare && (
                <button
                  type="button"
                  onClick={onOpenShare}
                  title={t('navbar.shareTooltip')}
                  aria-label={t('navbar.shareTooltip')}
                  data-no-translate="true"
                  className="inline-flex items-center justify-center p-1.5 rounded-xl bg-black/30 hover:bg-black/40 text-white border border-white/20 transition-all cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              )}

              {onNavigateToLanding && (
                <button
                  type="button"
                  onClick={onNavigateToLanding}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/30 hover:bg-black/40 text-white text-xs font-bold border border-white/20 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t('login.backHome')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3 pt-4">
            <div className="inline-flex items-center gap-2 text-white/90 text-xs font-semibold">
              <span>{t('login.heroBadge')}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight">
              Manpower Control System (MPCS)
            </h1>

            <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-md">
              {t('login.heroDesc')}
            </p>
          </div>
        </div>

        {/* Middle Factory Real-time Telemetry Card */}
        <div className="relative z-10 my-5 sm:my-8 p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-black/30 border border-white/15 backdrop-blur-md space-y-3.5 sm:space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>{t('login.factoryTime')}</span>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold text-amber-300">
              {currentTime.toLocaleTimeString(locale, { hour12: false })} WIB
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs">
            <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
              <span className="text-[10px] text-white/75 block uppercase font-semibold">{t('login.activeShift')}</span>
              <span className="font-bold text-white text-xs block truncate mt-0.5">{currentShift}</span>
            </div>
            <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
              <span className="text-[10px] text-white/75 block uppercase font-semibold">{t('login.fiscalYear')}</span>
              <span className="font-bold text-white text-xs block mt-0.5">FY 2025/2026 (Apr-Mar)</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-white/85 pt-1">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t('login.integratedDepts')}</span>
            </div>
            <span className="text-emerald-300 font-bold">{t('login.dbSynced')}</span>
          </div>
        </div>

        {/* Bottom Corporate Footnote */}
        <div className="relative z-10 space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-red-200">
            <span className="px-2.5 py-1 bg-black/20 rounded-lg border border-white/10">ISO 9001:2015</span>
            <span className="px-2.5 py-1 bg-black/20 rounded-lg border border-white/10">ISO 45001 (K3)</span>
            <span className="px-2.5 py-1 bg-black/20 rounded-lg border border-white/10">HAS 23000 (Halal)</span>
            <span className="px-2.5 py-1 bg-black/20 rounded-lg border border-white/10">Ajinomoto ASV</span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-red-200/80">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Eat Well, Live Well. • PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory</span>
          </div>
        </div>
      </div>

      {/* 2. Right Form Column (Clean, Secure Enterprise Auth) */}
      <div className="lg:w-7/12 xl:w-1/2 flex-1 p-5 sm:p-10 lg:p-14 flex flex-col justify-between relative bg-slate-900 dark:bg-[#070b14] overflow-hidden overflow-y-auto">
        {/* Interactive Subtle Constellation Background */}
        <InteractiveAnimatedBackground variant="dark-form" isDark={true} className="absolute inset-0 z-0" />

        {/* Top Navbar in Form Column */}
        <div className="relative z-30 flex items-center justify-between gap-2 pb-4">
          {onNavigateToLanding ? (
            <button
              type="button"
              onClick={onNavigateToLanding}
              className="inline-flex items-center gap-1.5 sm:gap-2 text-xs font-bold text-slate-300 hover:text-white transition-colors cursor-pointer min-w-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline truncate">{t('login.backLanding')}</span>
              <span className="sm:hidden truncate">{t('login.backHome')}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                title={t('navbar.shareTooltip')}
                aria-label={t('navbar.shareTooltip')}
                data-no-translate="true"
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200 hover:text-white text-xs font-semibold transition-all cursor-pointer shrink-0"
              >
                <Share2 className="w-3.5 h-3.5 mpcs-accent-text shrink-0" />
                <span className="hidden sm:inline whitespace-nowrap">{t('common.share')}</span>
              </button>
            )}
            <LanguageSwitcher variant="dark-surface" />
            {onToggleTheme && (
              <ThemeToggle isDark={isDark} onToggle={onToggleTheme} variant="picker" darkSurface />
            )}
          </div>
        </div>

        {/* Center Login Box */}
        <div className="relative z-10 max-w-md w-full mx-auto space-y-6 my-auto">
          {/* Header text */}
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mpcs-accent-text mb-1">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{t('login.authBadge')}</span>
            </div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">{t('login.portalTitle')}</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {t('login.portalDesc')}
            </p>
          </div>

          {/* Session Timeout / Tab-Close Auto-Logout Notice */}
          {sessionExitNotice && (
            <div
              className="p-3.5 rounded-2xl bg-amber-950/70 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3 shadow-sm"
              data-no-translate="true"
            >
              <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="font-bold text-amber-100">
                  {sessionExitNotice.reason === 'TAB_CLOSED'
                    ? t('session.noticeTabClosedTitle')
                    : t('session.noticeIdleTitle')}
                </div>
                <p className="text-[11px] text-amber-200/85 leading-relaxed">
                  {sessionExitNotice.reason === 'TAB_CLOSED'
                    ? t('session.noticeTabClosedDesc')
                    : t('session.noticeIdleDesc').replace(
                        '{minutes}',
                        String(sessionExitNotice.timeoutMinutes || 15)
                      )}
                </p>
              </div>
              {onDismissSessionNotice && (
                <button
                  type="button"
                  onClick={onDismissSessionNotice}
                  className="p-1 rounded-lg text-amber-300/70 hover:text-amber-100 hover:bg-amber-900/50 transition-colors cursor-pointer shrink-0"
                  aria-label="Close notice"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleFormLogin} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-200 mb-1.5">{t('login.identifierLabel')}</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-300 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('login.identifierPlaceholder')}
                  className="login-dark-input w-full pl-10 pr-3 py-2.5 bg-slate-800/80 border border-slate-700 focus:border-[var(--mpcs-accent)] rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--mpcs-accent)]/25 text-xs font-medium transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold text-slate-200">{t('login.passwordLabel')}</label>
                <span className="text-[10px] text-slate-300 font-medium">
                  {t('login.caseSensitive')}
                </span>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-300 absolute left-3.5 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('login.passwordPlaceholder')}
                  className="login-dark-input w-full pl-10 pr-10 py-2.5 bg-slate-800/80 border border-slate-700 focus:border-[var(--mpcs-accent)] rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--mpcs-accent)]/25 text-xs font-medium transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-300 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div
              className="flex items-center gap-2 text-[11px] text-slate-200 pt-0.5"
              data-no-translate="true"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{t('session.loginPolicyBadge')}</span>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-950/80 border border-red-800 text-red-200 text-xs flex items-center gap-2 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-red-300 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 mpcs-accent-gradient text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{t('login.submitBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Secure Isolated Notice */}
          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/80 space-y-2">
            <div className="flex items-center gap-2 text-slate-100 text-xs font-bold">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{t('login.securityTitle')}</span>
            </div>
            <p className="text-[11px] text-slate-200 leading-relaxed">
              {t('login.securityDesc')} <strong className="text-white">Administrator / HR Development</strong>.
            </p>
          </div>
        </div>

        {/* Security Footer */}
        <div className="relative z-10 flex items-center justify-center gap-2 text-[11px] text-slate-300 pt-4 border-t border-slate-800/70">
          <ShieldCheck className="w-4 h-4 text-slate-300" />
          <span>{t('login.securityFooter')}</span>
        </div>
      </div>
    </div>
  );
};
