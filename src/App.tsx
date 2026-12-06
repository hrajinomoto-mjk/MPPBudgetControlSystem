import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import {
  getCurrentFiscalMonth,
  getFiscalYear,
  fiscalToCalendarMonth,
} from './utils/fiscal';
import {
  initializeStorage,
  getStoredPlans,
  getStoredActuals,
  getStoredApprovals,
  getStoredLogs,
  getStoredNotifications,
  getDashboardData,
  savePlanRecord,
  saveActualRecord,
  requestActualApproval,
  approvePendingRequest,
  rejectPendingRequest,
  deleteRecord,
  duplicateDataToNextMonth,
  addAuditLog,
  addNotification,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  clearAllNotifications,
  resetAllDataToDefault,
  getStoredSyncState,
  saveStoredSyncState,
  getStoredUsers,
  updateUserProfile,
  getCompanyMap,
} from './utils/storage';
import {
  autoSyncFromSupabase,
  getStoredSupabaseConfig,
  saveStoredSupabaseConfig,
  isSupabaseConfigured,
  flushPendingSyncQueue,
  pushAllDataToSupabase,
  subscribeToSupabaseRealtime,
  refreshSyncConfigurationState,
} from './utils/integrations';
import {
  User,
  PlanRecord,
  ActualRecord,
  PendingApproval,
  AuditLog,
  NotificationItem,
  DashboardItem,
  ToastMessage,
  AlertModalOptions,
  CloudSyncState,
  CompanyFilter,
  CompanyName,
} from './types';

// Layout & Navigation Components
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { AndonRail } from './components/AndonRail';

// Notification & Dialog Components
import { ToastContainer } from './components/Toast';
import { AlertModal } from './components/AlertModal';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { SessionTimeoutModal } from './components/SessionTimeoutModal';
import { ProfileModal } from './components/ProfileModal';
import {
  resolveInitialSession,
  persistActiveSession,
  clearActiveSessionStorage,
  clearSessionExitNotice,
  touchSessionActivity,
  getSessionLastActivity,
  getSessionSecurityConfig,
  markSessionTabUnload,
  SessionSecurityConfig,
  SessionExitNotice,
} from './utils/sessionSecurity';

// Views
import { LandingPageView } from './components/LandingPageView';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { TableView } from './components/TableView';
import { ApprovalView } from './components/ApprovalView';
import { AuditLogView } from './components/AuditLogView';
import { SettingsView } from './components/SettingsView';
import { UserManagementView } from './components/UserManagementView';
import { ExecutiveDossierView } from './components/ExecutiveDossierView';
import { HRAssistantView } from './components/HRAssistantView';

// Modals
import { ExecutivePresentationModal } from './components/ExecutivePresentationModal';
import { CommandPalette } from './components/CommandPalette';
import { ShortcutsModal } from './components/ShortcutsModal';
import { NotificationsModal } from './components/NotificationsModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { ShareModal } from './components/ShareModal';
import { AutomatedReportModal } from './components/AutomatedReportModal';
import { ExecutiveReportModal } from './components/ExecutiveReportModal';
import { UserDepartmentReportModal } from './components/UserDepartmentReportModal';
import { AddDataModal } from './components/AddDataModal';
import { EditDataModal } from './components/EditDataModal';
import { DuplicateDataModal } from './components/DuplicateDataModal';
import { DownloadDatabaseModal } from './components/DownloadDatabaseModal';
import { ImportDataModal } from './components/ImportDataModal';
import { RecipientDownloadModal, RecipientDownloadState } from './components/RecipientDownloadModal';
import { generateExecutiveReportPDF, generateUserDepartmentReportPDF } from './utils/exportPdf';
import { pageContainerVariants } from './utils/motion';
import { usePreferences } from './contexts/AppPreferencesContext';

export const App: React.FC = () => {
  // 1. Real-time Reactive Core Database State
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [actuals, setActuals] = useState<ActualRecord[]>([]);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);

  const reloadDatabase = useCallback(() => {
    setPlans(getStoredPlans());
    setActuals(getStoredActuals());
    setApprovals(getStoredApprovals());
    setAuditLogs(getStoredLogs());
    setNotifications(getStoredNotifications());
    setUsersList(getStoredUsers());
  }, []);

  // 2. Initialize Storage & Auto-Load Supabase Data on boot
  useEffect(() => {
    // Local seed / init & clear any stale syncInProgress flag from prior session
    initializeStorage();
    saveStoredSyncState({ syncInProgress: false });
    refreshSyncConfigurationState();
    reloadDatabase();

    // Automatic Remote Sync on Startup (flush pending queue + pull data from Supabase)
    const bootstrapCloudData = async () => {
      const config = getStoredSupabaseConfig();
      if (config.url && config.anonKey) {
        setIsCloudSyncing(true);
        try {
          const res = await autoSyncFromSupabase('BOOTSTRAP');
          if (res.success) {
            reloadDatabase();
          }
        } catch (err) {
          console.warn('Initial cloud auto-load note:', err);
        } finally {
          setIsCloudSyncing(false);
        }
      }
    };

    bootstrapCloudData();

    // Listen to custom cross-tab or cross-component sync events
    const handleDataSynced = () => {
      reloadDatabase();
      const currentSess = sessionStorage.getItem('mpcs_active_session');
      if (currentSess) {
        try {
          const parsed: User = JSON.parse(currentSess);
          const freshUsers = getStoredUsers();
          const matched = freshUsers.find(
            (u) =>
              u.userId.toLowerCase() === parsed.userId.toLowerCase() ||
              (u.email && parsed.email && u.email.toLowerCase() === parsed.email.toLowerCase()) ||
              (u.role === parsed.role && u.deptId === parsed.deptId && u.deptId !== 'ALL')
          );
          if (matched) {
            setUser((prev) => {
              if (
                prev &&
                prev.userId === matched.userId &&
                prev.nama === matched.nama &&
                prev.role === matched.role &&
                prev.deptId === matched.deptId &&
                prev.email === matched.email
              ) {
                return prev;
              }
              return matched;
            });
            sessionStorage.setItem('mpcs_active_session', JSON.stringify(matched));
          }
        } catch {
          // ignore
        }
      }
    };

    const handleUserUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<User>;
      if (customEvent.detail) {
        setUser(customEvent.detail);
      }
      reloadDatabase();
    };

    const handleWindowFocus = () => {
      const config = getStoredSupabaseConfig();
      if (config.url && config.anonKey && config.autoSync) {
        autoSyncFromSupabase('WINDOW_FOCUS').then((res) => {
          if (res.success) {
            handleDataSynced();
          }
        });
      }
    };

    window.addEventListener('mpcs_data_synced', handleDataSynced);
    window.addEventListener('mpcs_user_updated', handleUserUpdated);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.removeEventListener('mpcs_data_synced', handleDataSynced);
      window.removeEventListener('mpcs_user_updated', handleUserUpdated);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [reloadDatabase]);

  // Periodic background pull & Supabase Realtime subscription if connected
  useEffect(() => {
    let unsubscribeRealtime = subscribeToSupabaseRealtime(() => {
      reloadDatabase();
    });

    const handleSupabaseConfigChanged = () => {
      unsubscribeRealtime();
      unsubscribeRealtime = subscribeToSupabaseRealtime(() => {
        reloadDatabase();
      });
    };

    window.addEventListener('mpcs_supabase_config_changed', handleSupabaseConfigChanged);

    const timer = setInterval(() => {
      const config = getStoredSupabaseConfig();
      if (config.url && config.anonKey && config.autoSync) {
        autoSyncFromSupabase('INTERVAL_PULL').then((res) => {
          if (res.success) {
            reloadDatabase();
          }
        });
      } else {
        reloadDatabase();
      }
    }, 45000);

    return () => {
      clearInterval(timer);
      unsubscribeRealtime();
      window.removeEventListener('mpcs_supabase_config_changed', handleSupabaseConfigChanged);
    };
  }, [reloadDatabase]);

  // Clean any hash (#...) from the URL bar cleanly without refreshing or breaking state
  useEffect(() => {
    const stripUrlHash = () => {
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(
          null,
          document.title,
          window.location.pathname + window.location.search
        );
      }
    };

    stripUrlHash();
    window.addEventListener('hashchange', stripUrlHash);
    return () => window.removeEventListener('hashchange', stripUrlHash);
  }, []);

  // 3. User & Auth State (Strictly secured session with idle timeout & tab-close auto-logout)
  const [initialSession] = useState(() => resolveInitialSession());
  const [user, setUser] = useState<User | null>(initialSession.user);
  const [sessionExitNotice, setSessionExitNotice] = useState<SessionExitNotice | null>(
    initialSession.exitNotice
  );
  const [sessionSecurityConfig, setSessionSecurityConfig] = useState<SessionSecurityConfig>(() =>
    getSessionSecurityConfig()
  );
  const [sessionWarningSeconds, setSessionWarningSeconds] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(getSessionLastActivity());
  const isWarningOpenRef = useRef<boolean>(false);

  // 4. Navigation State (Routes directly to Login when returning from timeout / tab close)
  const [activePage, setActivePage] = useState<string>('dashboard');
  const [publicPage, setPublicPage] = useState<'landing' | 'login'>(initialSession.initialPublicPage);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('mpcs_sidebar_collapsed') === 'true';
  });

  const handleToggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('mpcs_sidebar_collapsed', String(next));
      return next;
    });
  }, []);

  // Universal Dashboard Full Screen State (all tabs except Report to Management)
  const [isWorkspaceFullscreen, setIsWorkspaceFullscreen] = useState<boolean>(false);
  const nativeFullscreenActiveRef = useRef<boolean>(false);

  const exitWorkspaceFullscreen = useCallback(() => {
    setIsWorkspaceFullscreen(false);
    nativeFullscreenActiveRef.current = false;
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (doc.fullscreenElement) {
        doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    } catch {
      // ignore browser/iframe fullscreen restrictions
    }
  }, []);

  const handleToggleWorkspaceFullscreen = useCallback(() => {
    if (activePage === 'executive' || activePage === 'EXECUTIVE_DOSSIER') return;

    if (isWorkspaceFullscreen) {
      exitWorkspaceFullscreen();
      return;
    }

    setSidebarOpen(false);
    setIsWorkspaceFullscreen(true);
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        el.requestFullscreen()
          .then(() => {
            nativeFullscreenActiveRef.current = true;
          })
          .catch(() => {
            // Keep expanded workspace fullscreen seamlessly even if iframe blocks native API
          });
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
        nativeFullscreenActiveRef.current = true;
      }
    } catch {
      // Keep expanded workspace fullscreen seamlessly
    }
  }, [activePage, isWorkspaceFullscreen, exitWorkspaceFullscreen]);

  // Sync browser native fullscreen exit (e.g., browser Esc / F11 exit) with workspace fullscreen state
  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const isNativeFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      if (isNativeFs) {
        nativeFullscreenActiveRef.current = true;
      } else if (nativeFullscreenActiveRef.current) {
        nativeFullscreenActiveRef.current = false;
        setIsWorkspaceFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  // Automatically exit workspace fullscreen when switching to Report to Management (which has its own presentation fullscreen)
  useEffect(() => {
    if ((activePage === 'executive' || activePage === 'EXECUTIVE_DOSSIER') && isWorkspaceFullscreen) {
      exitWorkspaceFullscreen();
    }
  }, [activePage, isWorkspaceFullscreen, exitWorkspaceFullscreen]);

  // 5. Enterprise Multi-Theme & Language State (Managed by AppPreferencesContext)
  const { isDark, toggleLightDark: handleToggleTheme } = usePreferences();

  // 6. Fiscal Period Selection State
  const currentFiscalMonth = getCurrentFiscalMonth();
  const currentCalendarYear = new Date().getFullYear();
  const [selectedFiscalMonth, setSelectedFiscalMonth] = useState<number | 'ALL'>(currentFiscalMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentCalendarYear);
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedCompany, setSelectedCompany] = useState<CompanyFilter>('ALL');

  // Change company handler with auto-adjustment for selected department
  const handleSetSelectedCompany = useCallback((company: CompanyFilter) => {
    if (user?.role === 'USER') return;
    setSelectedCompany(company);
    if (company !== 'ALL' && selectedDept !== 'ALL') {
      const companyMap = getCompanyMap();
      if (companyMap[selectedDept] !== company) {
        setSelectedDept('ALL');
      }
    }
  }, [user?.role, selectedDept]);

  // Strict department change handler: user role is permanently locked to their assigned deptId
  const handleSetSelectedDept = useCallback((dept: string) => {
    if (user?.role === 'USER') {
      if (user.deptId) {
        setSelectedDept(user.deptId);
      }
      return;
    }
    setSelectedDept(dept);
  }, [user]);

  // Sync selected dept when regular user logs in & guard role navigation
  useEffect(() => {
    if (user?.role === 'USER') {
      if (user.deptId && selectedDept !== user.deptId) {
        setSelectedDept(user.deptId);
      }
      // If regular user somehow landed on admin-only page, redirect immediately to dashboard
      if (activePage === 'usermanagement' || activePage === 'USER_MANAGEMENT' || activePage === 'approvals') {
        setActivePage('dashboard');
      }
    }
    // Note: Do NOT automatically clear selectedDept for ADMIN or HR roles!
    // Focused department selection must persist until the admin explicitly clicks clear/reset.
  }, [user?.role, user?.deptId, activePage, selectedDept]);

  // 7. Toast & Alert System
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [alertModalOptions, setAlertModalOptions] = useState<AlertModalOptions | null>(null);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showAlert = useCallback((options: Omit<AlertModalOptions, 'isOpen'>) => {
    setAlertModalOptions({ ...options, isOpen: true });
  }, []);

  const closeAlert = useCallback(() => {
    setAlertModalOptions(null);
  }, []);

  // 8. Modals State
  const [syncState, setSyncState] = useState<CloudSyncState>(() => getStoredSyncState());
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);
  const [isCloudSyncModalOpen, setIsCloudSyncModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isAutomatedReportModalOpen, setIsAutomatedReportModalOpen] = useState(false);
  const [isExecutiveReportModalOpen, setIsExecutiveReportModalOpen] = useState(false);
  const [isPresentationDeckOpen, setIsPresentationDeckOpen] = useState(false);
  const [isUserDepartmentReportModalOpen, setIsUserDepartmentReportModalOpen] = useState(false);
  const [isAddDataModalOpen, setIsAddDataModalOpen] = useState(false);
  const [isDuplicateDataModalOpen, setIsDuplicateDataModalOpen] = useState(false);
  const [isDownloadDatabaseModalOpen, setIsDownloadDatabaseModalOpen] = useState(false);
  const [isImportDataModalOpen, setIsImportDataModalOpen] = useState(false);
  const [importDataTargetType, setImportDataTargetType] = useState<'PLAN' | 'ACTUAL' | 'BOTH'>('PLAN');
  const [importDataDefaultTab, setImportDataDefaultTab] = useState<'FILE' | 'GSHEETS' | 'SUPABASE'>('FILE');
  const [isRecipientDownloadModalOpen, setIsRecipientDownloadModalOpen] = useState<boolean>(false);
  const [recipientDownloadState, setRecipientDownloadState] = useState<RecipientDownloadState | null>(null);

  const handleOpenImportData = (
    target: 'PLAN' | 'ACTUAL' | 'BOTH' = 'PLAN',
    tab: 'FILE' | 'GSHEETS' | 'SUPABASE' = 'FILE'
  ) => {
    setImportDataTargetType(target);
    setImportDataDefaultTab(tab);
    setIsImportDataModalOpen(true);
  };

  // Real-time Cloud Sync Listener & Network Connectivity Monitor
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleSyncChange = (e: any) => {
      if (e.detail) {
        setSyncState(e.detail);
      } else {
        setSyncState(getStoredSyncState());
      }
    };

    const handleDataSynced = () => {
      setSyncState(getStoredSyncState());
    };

    const handleOnline = () => {
      const updated = saveStoredSyncState({ isOnline: true });
      setSyncState(updated);
      if (isSupabaseConfigured()) {
        flushPendingSyncQueue()
          .then(() => autoSyncFromSupabase('RECONNECT'))
          .then(() => reloadDatabase())
          .catch((err) => console.warn('Reconnect auto-sync note:', err));
      }
    };

    const handleOffline = () => {
      const updated = saveStoredSyncState({ isOnline: false });
      setSyncState(updated);
    };

    window.addEventListener('mpcs_sync_state_changed', handleSyncChange);
    window.addEventListener('mpcs_data_synced', handleDataSynced);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('mpcs_sync_state_changed', handleSyncChange);
      window.removeEventListener('mpcs_data_synced', handleDataSynced);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [reloadDatabase]);

  const effectiveSyncState = useMemo<CloudSyncState>(() => ({
    ...syncState,
    syncInProgress: syncState.syncInProgress || isCloudSyncing,
  }), [syncState, isCloudSyncing]);

  // Recipient Direct Download Link & Query Params Listener
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const action = urlParams.get('action');
      const report = urlParams.get('report');
      const dept = urlParams.get('dept');
      const monthParam = urlParams.get('month');
      const yearParam = urlParams.get('year');
      const viewParam = urlParams.get('view');

      const targetMonth = monthParam ? parseInt(monthParam, 10) : new Date().getMonth() + 1;
      const targetYear = yearParam ? parseInt(yearParam, 10) : new Date().getFullYear();

      if (dept && dept !== 'ALL') {
        setSelectedDept(dept);
      }

      if (action === 'download-pdf') {
        if (report === 'dept' && dept) {
          // Trigger PDF download for recipient
          generateUserDepartmentReportPDF(dept, targetMonth, targetYear);
          setRecipientDownloadState({
            reportType: 'dept',
            deptId: dept,
            month: targetMonth,
            year: targetYear,
            autoDownloaded: true,
          });
          setIsRecipientDownloadModalOpen(true);
        } else {
          // Executive Report PDF download for recipient
          generateExecutiveReportPDF(targetMonth, targetYear, { includeCover: true });
          setRecipientDownloadState({
            reportType: 'executive',
            month: targetMonth,
            year: targetYear,
            autoDownloaded: true,
          });
          setIsRecipientDownloadModalOpen(true);
        }
      } else if (viewParam === 'executive') {
        setIsExecutiveReportModalOpen(true);
      } else if (viewParam === 'dept' && dept) {
        setIsUserDepartmentReportModalOpen(true);
      }
    } catch (err) {
      console.warn('URL parameter handling note:', err);
    }
  }, []);

  // Edit Modal State
  const [editModalData, setEditModalData] = useState<{
    id: string;
    deptId: string;
    deptName: string;
    bulan?: number;
    tahun?: number;
    rw: number;
    os: number;
    remarks: string;
    isApprovalRequest: boolean;
  } | null>(null);

  // Preview Modal State
  const [previewItem, setPreviewItem] = useState<{
    deptId: string;
    deptName: string;
    rw: number;
    os: number;
    remarks: string;
  } | null>(null);

  // Core Real-Time Refresh Handler with Cloud Sync & Instant Toast Notification
  const handleRefreshDatabase = useCallback(async () => {
    setIsCloudSyncing(true);
    try {
      const config = getStoredSupabaseConfig();
      if (config.url && config.anonKey) {
        const syncRes = await autoSyncFromSupabase('MANUAL_REFRESH');
        if (syncRes.success) {
          reloadDatabase();
          addToast({
            type: 'success',
            title: 'Database Berhasil Disinkronkan',
            message: 'Data alokasi manpower, KPI, dan status terbaru berhasil disinkronkan dengan Supabase Cloud.',
          });
          return;
        }
      }
      reloadDatabase();
      addToast({
        type: 'success',
        title: 'Database Berhasil Direfresh',
        message: 'Data alokasi manpower, ringkasan KPI, dan status terbaru berhasil dimuat ulang secara real-time.',
      });
    } catch (err) {
      console.warn('Manual refresh note:', err);
      reloadDatabase();
      addToast({
        type: 'info',
        title: 'Database Direfresh',
        message: 'Data alokasi lokal berhasil dimuat ulang.',
      });
    } finally {
      setIsCloudSyncing(false);
    }
  }, [reloadDatabase, addToast]);

  // 9. Global Keyboard Shortcuts Listener with Sequence Buffer (e.g. g + d, g + b, g + r, g + a, g + u, g + l, g + s, g + p, g + m, g + x, g + e, g + g, g + c)
  const keySequenceRef = useRef<{ key: string; time: number } | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) {
        return;
      }

      // 1. Modifier key combinations
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        handleToggleTheme();
        return;
      }

      // 2. Escape: close any top modal / palette, or exit workspace fullscreen
      if (e.key === 'Escape') {
        keySequenceRef.current = null;
        if (isWorkspaceFullscreen && !isCommandPaletteOpen && !isShortcutsModalOpen && !isNotificationsModalOpen && !isShareModalOpen) {
          exitWorkspaceFullscreen();
        }
        setIsCommandPaletteOpen(false);
        setIsShortcutsModalOpen(false);
        setIsNotificationsModalOpen(false);
        setIsShareModalOpen(false);
        return;
      }

      const key = e.key.toLowerCase();
      const now = Date.now();
      const lastSeq = keySequenceRef.current;

      // Check if we are in a 'g' (goto / generate) sequence (within 1.2s)
      if (lastSeq && lastSeq.key === 'g' && now - lastSeq.time < 1200) {
        keySequenceRef.current = null;

        // Navigasi Pages
        if (key === 'd') {
          e.preventDefault();
          setActivePage('dashboard');
          return;
        }
        if (key === 'b') {
          e.preventDefault();
          setActivePage('plan');
          return;
        }
        if (key === 'r') {
          e.preventDefault();
          setActivePage('actual');
          return;
        }
        if (key === 'a' && (user?.role === 'ADMIN' || user?.role === 'HR1')) {
          e.preventDefault();
          setActivePage('approvals');
          return;
        }
        if (key === 'u' && (user?.role === 'ADMIN' || user?.role === 'HR1')) {
          e.preventDefault();
          setActivePage('usermanagement');
          return;
        }
        if (key === 'l') {
          e.preventDefault();
          setActivePage('logs');
          return;
        }
        if (key === 'h') {
          e.preventDefault();
          setActivePage('assistant');
          return;
        }
        if (key === 's') {
          e.preventDefault();
          setActivePage('settings');
          return;
        }
        if (key === 'e') {
          e.preventDefault();
          setActivePage('executive');
          return;
        }

        // Generate / Action dialogs via 'g' prefix
        if (key === 'p') {
          e.preventDefault();
          setIsExecutiveReportModalOpen(true);
          return;
        }
        if (key === 'm') {
          e.preventDefault();
          setIsUserDepartmentReportModalOpen(true);
          return;
        }
        if (key === 'j') {
          e.preventDefault();
          setIsPresentationDeckOpen(true);
          return;
        }
        if (key === 'x') {
          e.preventDefault();
          setIsDownloadDatabaseModalOpen(true);
          return;
        }
        if (key === 't') {
          e.preventDefault();
          setIsAutomatedReportModalOpen(true);
          return;
        }
        if (key === 'g' && user?.role === 'ADMIN') {
          e.preventDefault();
          handleOpenImportData('BOTH');
          return;
        }
        if (key === 'c' && user?.role === 'ADMIN') {
          e.preventDefault();
          setIsCloudSyncModalOpen(true);
          return;
        }
      }

      // If user pressed 'g', start sequence
      if (key === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        keySequenceRef.current = { key: 'g', time: now };
        return;
      }

      // Clear sequence for other non-modifier keys
      keySequenceRef.current = null;

      // 3. Direct single key shortcuts
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (key === '?') {
          e.preventDefault();
          setIsShortcutsModalOpen((prev) => !prev);
        } else if (key === '[') {
          e.preventDefault();
          handleToggleSidebarCollapse();
        } else if (key === 'r') {
          e.preventDefault();
          handleRefreshDatabase();
        } else if (key === 'n' && (user?.role === 'ADMIN' || user?.role === 'HR1')) {
          e.preventDefault();
          setIsAddDataModalOpen(true);
        } else if (key === 'd' && (user?.role === 'ADMIN' || user?.role === 'HR1')) {
          e.preventDefault();
          setIsDuplicateDataModalOpen(true);
        } else if (key === 'i' && user?.role === 'ADMIN') {
          e.preventDefault();
          handleOpenImportData('BOTH');
        } else if (key === 'c' && user?.role === 'ADMIN') {
          e.preventDefault();
          setIsCloudSyncModalOpen(true);
        } else if (key === 'p') {
          e.preventDefault();
          setIsProfileModalOpen(true);
        } else if (key === 'h') {
          e.preventDefault();
          setIsShareModalOpen(true);
        } else if (key === 'q') {
          e.preventDefault();
          setIsLogoutModalOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    user,
    handleRefreshDatabase,
    handleToggleSidebarCollapse,
    handleToggleTheme,
    handleOpenImportData,
    isWorkspaceFullscreen,
    isCommandPaletteOpen,
    isShortcutsModalOpen,
    isNotificationsModalOpen,
    isShareModalOpen,
    exitWorkspaceFullscreen,
  ]);

  const closeAllWorkspaceModals = useCallback(() => {
    setIsLogoutModalOpen(false);
    setIsProfileModalOpen(false);
    setIsCommandPaletteOpen(false);
    setIsShortcutsModalOpen(false);
    setIsNotificationsModalOpen(false);
    setIsCloudSyncModalOpen(false);
    setIsShareModalOpen(false);
    setIsAutomatedReportModalOpen(false);
    setIsExecutiveReportModalOpen(false);
    setIsPresentationDeckOpen(false);
    setIsUserDepartmentReportModalOpen(false);
    setIsAddDataModalOpen(false);
    setIsDuplicateDataModalOpen(false);
    setIsDownloadDatabaseModalOpen(false);
    setIsImportDataModalOpen(false);
    setEditModalData(null);
    setPreviewItem(null);
    setAlertModalOptions(null);
  }, []);

  // Listen to Session Security Config updates from SettingsView or other tabs
  useEffect(() => {
    const applyConfigChange = () => {
      const next = getSessionSecurityConfig();
      setSessionSecurityConfig(next);
      lastActivityRef.current = Date.now();
      touchSessionActivity(lastActivityRef.current);
      setSessionWarningSeconds(null);
      isWarningOpenRef.current = false;
    };
    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'mpcs_session_security_config_v1') {
        applyConfigChange();
      }
    };
    window.addEventListener('mpcs_session_config_changed', applyConfigChange);
    window.addEventListener('storage', handleStorageEvent);
    return () => {
      window.removeEventListener('mpcs_session_config_changed', applyConfigChange);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  // Force return to Login on Idle Timeout or Tab-Close Restore
  const triggerAutomaticReturnToLogin = useCallback(
    (reason: 'IDLE_TIMEOUT' | 'TAB_CLOSED') => {
      const activeUser = user;
      const timeoutMins = sessionSecurityConfig.idleTimeoutMinutes;

      if (activeUser) {
        addAuditLog(
          reason === 'IDLE_TIMEOUT' ? 'SESSION_TIMEOUT' : 'SESSION_TAB_CLOSED',
          reason === 'IDLE_TIMEOUT'
            ? `Sesi berakhir otomatis karena tidak ada aktivitas selama ${timeoutMins} menit`
            : 'Sesi diakhiri otomatis saat tab browser ditutup',
          activeUser.deptId,
          activeUser.email || activeUser.userId
        );
      }

      clearActiveSessionStorage();
      clearSessionExitNotice();
      closeAllWorkspaceModals();
      setSessionWarningSeconds(null);
      isWarningOpenRef.current = false;
      setUser(null);
      setSelectedDept('ALL');
      setActivePage('dashboard');
      setPublicPage('login');
      setSessionExitNotice({
        reason,
        timeoutMinutes: timeoutMins,
        timestamp: Date.now(),
      });
      reloadDatabase();

      addToast({
        type: 'warning',
        title:
          reason === 'IDLE_TIMEOUT'
            ? 'Sesi Berakhir (Timeout)'
            : 'Sesi Diakhiri (Tab Ditutup)',
        message:
          reason === 'IDLE_TIMEOUT'
            ? `Tidak ada aktivitas selama ${timeoutMins} menit. Anda dikembalikan ke halaman Login.`
            : 'Tab browser sebelumnya telah ditutup. Silakan login kembali untuk melanjutkan.',
      });
    },
    [user, sessionSecurityConfig.idleTimeoutMinutes, closeAllWorkspaceModals, reloadDatabase, addToast]
  );

  const handleExtendSession = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    touchSessionActivity(now);
    setSessionWarningSeconds(null);
    isWarningOpenRef.current = false;
  }, []);

  // Active Session Guard: Idle Timeout Monitor + Tab-Close Auto-Logout Listener
  useEffect(() => {
    if (!user) {
      setSessionWarningSeconds(null);
      isWarningOpenRef.current = false;
      return;
    }

    const timeoutMs = sessionSecurityConfig.idleTimeoutMinutes * 60 * 1000;
    const warningWindowMs = Math.min(60_000, Math.max(15_000, Math.floor(timeoutMs * 0.35)));

    // Sync initial last activity when entering authenticated state
    const storedLast = getSessionLastActivity();
    if (Date.now() - storedLast < timeoutMs) {
      lastActivityRef.current = storedLast;
    } else {
      lastActivityRef.current = Date.now();
      touchSessionActivity(lastActivityRef.current);
    }

    let lastRecordedEvent = 0;
    const handleUserActivity = () => {
      // Once countdown warning modal is visible, require explicit button click to extend session
      if (isWarningOpenRef.current) return;
      const now = Date.now();
      if (now - lastRecordedEvent < 1000) return;
      lastRecordedEvent = now;
      lastActivityRef.current = now;
      touchSessionActivity(now);
    };

    const evaluateSessionTimeout = () => {
      const now = Date.now();
      const elapsed = now - lastActivityRef.current;
      const remainingMs = timeoutMs - elapsed;

      if (remainingMs <= 0) {
        triggerAutomaticReturnToLogin('IDLE_TIMEOUT');
        return;
      }

      if (remainingMs <= warningWindowMs) {
        isWarningOpenRef.current = true;
        setSessionWarningSeconds(Math.ceil(remainingMs / 1000));
      } else if (isWarningOpenRef.current) {
        isWarningOpenRef.current = false;
        setSessionWarningSeconds(null);
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        evaluateSessionTimeout();
      }
    };

    const handleTabUnload = () => {
      markSessionTabUnload(true);
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      // Handle browser BFCache restore after tab/page was closed/left
      if (event.persisted && sessionSecurityConfig.logoutOnTabClose) {
        triggerAutomaticReturnToLogin('TAB_CLOSED');
      }
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'click',
      'pointerdown',
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('pagehide', handleTabUnload);
    window.addEventListener('beforeunload', handleTabUnload);
    window.addEventListener('pageshow', handlePageShow);

    const intervalId = window.setInterval(evaluateSessionTimeout, 1000);

    return () => {
      window.clearInterval(intervalId);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('pagehide', handleTabUnload);
      window.removeEventListener('beforeunload', handleTabUnload);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [user, sessionSecurityConfig, triggerAutomaticReturnToLogin]);

  // 10. Handlers
  const handleLogin = (newUser: User) => {
    persistActiveSession(newUser);
    lastActivityRef.current = Date.now();
    isWarningOpenRef.current = false;
    setSessionWarningSeconds(null);
    setSessionExitNotice(null);
    setUser(newUser);
    setActivePage('dashboard');
    if (newUser.role === 'USER') {
      setSelectedDept(newUser.deptId || 'D001');
    } else {
      setSelectedDept('ALL');
    }
    addAuditLog('LOGIN', 'Berhasil login ke dalam sistem', newUser.deptId, newUser.email || newUser.userId);
    addNotification({
      title: 'Selamat Datang di MPCS',
      message: `Halo ${newUser.nama}, Anda berhasil masuk dengan hak akses ${newUser.role}.`,
      type: 'info',
    });
    addToast({
      type: 'success',
      title: 'Login Berhasil',
      message: `Selamat datang kembali, ${newUser.nama}. Sesi kerja aktif.`,
    });
    reloadDatabase();
  };

  const handlePerformLogout = () => {
    if (user) {
      addAuditLog('LOGOUT', 'User logout dari sistem', user.deptId, user.email || user.userId);
    }
    clearActiveSessionStorage();
    clearSessionExitNotice();
    closeAllWorkspaceModals();
    setSessionWarningSeconds(null);
    isWarningOpenRef.current = false;
    setSessionExitNotice(null);
    setUser(null);
    setSelectedDept('ALL');
    setActivePage('dashboard');
    setPublicPage('landing');
    reloadDatabase();
    addToast({
      type: 'info',
      title: 'Sesi Diakhiri',
      message: 'Anda telah berhasil keluar dari sistem MPCS dengan aman.',
    });
  };

  const handleSaveProfile = (updatedUser: User) => {
    setUser(updatedUser);
    updateUserProfile(updatedUser);
    addAuditLog(
      'UPDATE_PROFILE',
      `Memperbarui profil pengguna (${updatedUser.nama})`,
      updatedUser.deptId,
      updatedUser.email || updatedUser.userId
    );
    reloadDatabase();
    addToast({
      type: 'success',
      title: 'Profil Berhasil Disimpan',
      message: isSupabaseConfigured()
        ? `Informasi akun ${updatedUser.nama} telah diperbarui & disinkronkan ke database Supabase.`
        : `Informasi akun ${updatedUser.nama} telah diperbarui di penyimpanan lokal.`,
    });
  };

  const handleSaveAddData = (
    type: 'PLAN' | 'ACTUAL',
    deptId: string,
    bulan: number,
    tahun: number,
    rw: number,
    os: number,
    remarks: string
  ) => {
    const actor = user?.email || user?.userId || 'admin';
    if (type === 'PLAN') {
      savePlanRecord({ deptId, bulan, tahun, planRW: rw, planOS: os, remarks }, actor);
      addToast({
        type: 'success',
        title: 'Budget Manpower Tersimpan',
        message: `Data Plan untuk ${deptId} periode ${bulan}/${tahun} berhasil disimpan.`,
      });
    } else {
      saveActualRecord({ deptId, bulan, tahun, actualRW: rw, actualOS: os, remarks }, actor);
      addToast({
        type: 'success',
        title: 'Realisasi Tersimpan',
        message: `Data Actual untuk ${deptId} periode ${bulan}/${tahun} berhasil disimpan.`,
      });
    }
    reloadDatabase();
  };

  const handleOpenEditModal = (rec: {
    id: string;
    deptId: string;
    bulan?: number;
    tahun?: number;
    rw: number;
    os: number;
    remarks: string;
  }) => {
    const isApproval = user?.role === 'USER' && activePage === 'actual';
    setEditModalData({
      id: rec.id,
      deptId: rec.deptId,
      deptName: rec.deptId,
      bulan: rec.bulan,
      tahun: rec.tahun,
      rw: rec.rw,
      os: rec.os,
      remarks: rec.remarks,
      isApprovalRequest: isApproval,
    });
  };

  const handleSaveEdit = (rw: number, os: number, remarks: string) => {
    if (!editModalData) return;

    const targetMonth =
      editModalData.bulan ?? (selectedFiscalMonth === 'ALL' ? 4 : fiscalToCalendarMonth(selectedFiscalMonth));
    const targetYear = editModalData.tahun ?? selectedYear;

    if (editModalData.isApprovalRequest) {
      // Create Pending Approval Request
      requestActualApproval({
        deptId: editModalData.deptId,
        deptName: editModalData.deptName,
        bulan: targetMonth,
        tahun: targetYear,
        actualRW: rw,
        actualOS: os,
        remarks,
        requestedBy: user?.nama || 'User',
      });
      showAlert({
        type: 'success',
        title: 'Permohonan Diajukan',
        message: 'Permohonan perubahan realisasi Actual berhasil diajukan ke Admin/HR Development untuk diverifikasi.',
        confirmText: 'Mengerti',
      });
    } else {
      const actor = user?.email || user?.userId || 'admin';
      if (activePage === 'plan') {
        savePlanRecord(
          {
            id: editModalData.id,
            deptId: editModalData.deptId,
            bulan: targetMonth,
            tahun: targetYear,
            planRW: rw,
            planOS: os,
            remarks,
          },
          actor
        );
        addToast({
          type: 'success',
          title: 'Plan Diperbarui',
          message: `Data Plan ${editModalData.deptId} (${targetMonth}/${targetYear}) berhasil diperbarui.`,
        });
      } else {
        saveActualRecord(
          {
            id: editModalData.id,
            deptId: editModalData.deptId,
            bulan: targetMonth,
            tahun: targetYear,
            actualRW: rw,
            actualOS: os,
            remarks,
          },
          actor
        );
        addToast({
          type: 'success',
          title: 'Actual Diperbarui',
          message: `Data Actual ${editModalData.deptId} (${targetMonth}/${targetYear}) berhasil diperbarui.`,
        });
      }
    }
    setEditModalData(null);
    reloadDatabase();
  };

  const handleDeleteRecord = (type: 'PLAN' | 'ACTUAL', id: string) => {
    showAlert({
      type: 'danger',
      title: 'Konfirmasi Hapus Data',
      message: `Apakah Anda yakin ingin menghapus catatan ${type} ini? Tindakan ini akan dicatat dalam Audit Log.`,
      confirmText: 'Ya, Hapus Data',
      cancelText: 'Batal',
      onConfirm: () => {
        deleteRecord(type, id, user?.email || user?.userId || 'admin');
        reloadDatabase();
        addToast({
          type: 'info',
          title: 'Data Dihapus',
          message: `Catatan ${type} berhasil dihapus dari sistem.`,
        });
      },
    });
  };

  const handleDuplicate = (type: 'PLAN' | 'ACTUAL', deptId: string, sourceBulan: number, sourceTahun: number) => {
    const res = duplicateDataToNextMonth(
      type,
      deptId,
      sourceBulan,
      sourceTahun,
      user?.email || user?.userId || 'admin'
    );
    showAlert({
      type: 'success',
      title: 'Duplikasi Berhasil',
      message: `Berhasil menduplikasi ${res.copied} data ${type} ke Bulan ${res.targetBulan}/${res.targetTahun} (${res.skipped} entri terlewati/sudah ada).`,
      confirmText: 'Tutup',
    });
    reloadDatabase();
  };

  const handleApprove = (id: string) => {
    approvePendingRequest(id, user?.nama || 'Admin');
    reloadDatabase();
    addToast({
      type: 'success',
      title: 'Pengajuan Disetujui',
      message: 'Perubahan alokasi manpower actual telah resmi disetujui.',
    });
  };

  const handleReject = (id: string, reason: string) => {
    rejectPendingRequest(id, user?.nama || 'Admin', reason);
    reloadDatabase();
    addToast({
      type: 'warning',
      title: 'Pengajuan Ditolak',
      message: `Pengajuan actual ditolak. Alasan: ${reason || 'Tidak memenuhi kualifikasi'}`,
    });
  };

  const handleTriggerSync = async () => {
    const cfg = getStoredSupabaseConfig();
    const actor = user?.email || user?.userId || 'SYSTEM';
    if (!cfg.url || !cfg.anonKey) {
      addToast({
        title: 'Supabase Cloud DB Belum Terhubung',
        message: 'Masukkan Project URL dan Anon Key Supabase pada tab Supabase Cloud DB agar setiap perubahan otomatis tersimpan ke database.',
        type: 'warning',
      });
      if (user?.role === 'ADMIN') {
        setIsCloudSyncModalOpen(false);
        handleOpenImportData('BOTH', 'SUPABASE');
      }
      return;
    }

    setIsCloudSyncing(true);
    try {
      await flushPendingSyncQueue();
      const pushRes = await pushAllDataToSupabase(cfg.url, cfg.anonKey, actor);
      await autoSyncFromSupabase(actor);
      reloadDatabase();
      setSyncState(getStoredSyncState());
      addAuditLog('CLOUD_SYNC', pushRes.message, 'ALL', actor);
      addToast({
        title: 'Sinkronisasi Supabase Berhasil',
        message: `${pushRes.pushedPlans} Plan, ${pushRes.pushedActuals} Actual, ${pushRes.pushedUsers} User, dan ${pushRes.pushedApprovals} Approval tersinkronisasi penuh.`,
        type: 'success',
      });
    } catch (err: any) {
      setSyncState(getStoredSyncState());
      addToast({
        title: 'Sinkronisasi Supabase Gagal',
        message: err?.message || 'Periksa URL, Anon Key, atau koneksi jaringan ke Supabase.',
        type: 'error',
      });
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleToggleAutoSync = (enabled: boolean) => {
    const updated = saveStoredSyncState({ autoSync: enabled });
    setSyncState(updated);
    const cfg = getStoredSupabaseConfig();
    if (cfg.url || cfg.anonKey) {
      saveStoredSupabaseConfig({ ...cfg, autoSync: enabled });
    }
  };

  const handleResetFactoryData = () => {
    showAlert({
      type: 'danger',
      title: 'Reset Database Pabrik',
      message: '⚠️ PERINGATAN ADMINISTRATOR: Anda akan mereset seluruh database sistem kembali ke data awal pabrik PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory. Seluruh modifikasi lokal dan database cloud yang terhubung akan dikembalikan ke setelan default.',
      confirmText: 'Ya, Reset Seluruh Database',
      cancelText: 'Batal',
      onConfirm: () => {
        resetAllDataToDefault(user?.email || user?.userId || 'ADMIN');
        reloadDatabase();
        showAlert({
          type: 'success',
          title: 'Database Berhasil Direset',
          message: 'Database sistem MPCS telah dikembalikan ke status awal pabrik PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory.',
          confirmText: 'Selesai',
        });
      },
    });
  };

  // 11. Dashboard Items Calculation
  const calMonth = selectedFiscalMonth === 'ALL' ? undefined : fiscalToCalendarMonth(selectedFiscalMonth);
  const effectiveDept = user?.role === 'USER' && user.deptId ? user.deptId : selectedDept;
  const selectedFiscalYear = getFiscalYear(calMonth || 4, selectedYear);
  const dashboardItems: DashboardItem[] = useMemo(() => {
    return getDashboardData(effectiveDept, calMonth, selectedYear, undefined, selectedCompany);
  }, [effectiveDept, calMonth, selectedYear, selectedCompany, plans, actuals]);

  // Unread notifications count
  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingApprovalsCount = approvals.filter((a) => a.status === 'PENDING').length;

  const currentCalMonth = selectedFiscalMonth === 'ALL' ? 4 : fiscalToCalendarMonth(selectedFiscalMonth);

  // Render Login or Landing View if not authenticated
  if (!user) {
    if (publicPage === 'landing') {
      return (
        <>
          <LandingPageView
            onNavigateToLogin={() => setPublicPage('login')}
            onOpenShare={() => setIsShareModalOpen(true)}
            isDark={isDark}
            onToggleTheme={handleToggleTheme}
          />
          <ShareModal
            isOpen={isShareModalOpen}
            onClose={() => setIsShareModalOpen(false)}
            items={dashboardItems}
            bulan={currentCalMonth}
            tahun={selectedYear}
            currentFiscalMonth={selectedFiscalMonth}
            currentYear={selectedYear}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
          <AlertModal options={alertModalOptions} onClose={closeAlert} />
          <RecipientDownloadModal
            isOpen={isRecipientDownloadModalOpen}
            onClose={() => setIsRecipientDownloadModalOpen(false)}
            initialState={recipientDownloadState}
          />
        </>
      );
    }
    return (
      <>
        <LoginView
          onLogin={handleLogin}
          onNavigateToLanding={() => setPublicPage('landing')}
          onOpenShare={() => setIsShareModalOpen(true)}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          sessionExitNotice={sessionExitNotice}
          onDismissSessionNotice={() => setSessionExitNotice(null)}
        />
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          items={dashboardItems}
          bulan={currentCalMonth}
          tahun={selectedYear}
          currentFiscalMonth={selectedFiscalMonth}
          currentYear={selectedYear}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AlertModal options={alertModalOptions} onClose={closeAlert} />
        <RecipientDownloadModal
          isOpen={isRecipientDownloadModalOpen}
          onClose={() => setIsRecipientDownloadModalOpen(false)}
          initialState={recipientDownloadState}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip mpcs-canvas text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      {/* Desktop & Mobile Collapsible Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activePage={activePage}
        onNavigate={(page) => {
          setActivePage(page);
          setSidebarOpen(false);
        }}
        user={user}
        pendingApprovalsCount={pendingApprovalsCount}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onOpenUserManagement={() => setActivePage('usermanagement')}
        onLogout={() => setIsLogoutModalOpen(true)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        fullscreenHidden={isWorkspaceFullscreen}
      />

      {/* Main Workspace Layout (dynamically offsets for sidebar collapse/expand & fullscreen) */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out ${
          isWorkspaceFullscreen ? 'lg:pl-0' : sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* Unified Top Control Header (Navbar + Integrated Andon Rail) */}
        <div className="sticky top-0 z-30 mpcs-header backdrop-blur-md border-b shadow-xs transition-colors">
          <Navbar
            user={user}
            activePage={activePage}
            onNavigate={setActivePage}
            onOpenSidebar={() => setSidebarOpen(true)}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            onOpenNotifications={() => setIsNotificationsModalOpen(true)}
            onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
            onOpenCloudSync={() => setIsCloudSyncModalOpen(true)}
            onOpenShare={() => setIsShareModalOpen(true)}
            onOpenProfile={() => setIsProfileModalOpen(true)}
            onToggleTheme={handleToggleTheme}
            onRequestLogout={() => setIsLogoutModalOpen(true)}
            unreadNotificationsCount={unreadCount}
            isDark={isDark}
            syncState={effectiveSyncState}
            isFullscreen={isWorkspaceFullscreen}
            onToggleFullscreen={handleToggleWorkspaceFullscreen}
          />

          {/* Integrated Status Andon Bar */}
          <div className="px-2.5 sm:px-6 py-1.5 sm:py-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40">
            <AndonRail
              items={dashboardItems}
              selectedDept={effectiveDept}
              onSelectDept={user?.role === 'USER' ? () => {} : handleSetSelectedDept}
            />
          </div>
        </div>

        {/* Dynamic Page Views */}
        <main
          className={`flex-1 p-3 sm:p-5 lg:p-6 overflow-x-hidden min-w-0 w-full mx-auto transition-all duration-300 ${
            isWorkspaceFullscreen ? 'max-w-none' : 'max-w-[1720px]'
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              variants={pageContainerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-full"
            >
              {activePage === 'dashboard' && (
                <DashboardView
                  user={user}
                  items={dashboardItems}
                  selectedFiscalMonth={selectedFiscalMonth}
                  selectedYear={selectedYear}
                  selectedDept={effectiveDept}
                  selectedCompany={selectedCompany}
                  onChangeFiscalMonth={setSelectedFiscalMonth}
                  onChangeYear={setSelectedYear}
                  onChangeDept={handleSetSelectedDept}
                  onChangeCompany={handleSetSelectedCompany}
                  onRefresh={handleRefreshDatabase}
                  onOpenExecutiveReport={() => setIsExecutiveReportModalOpen(true)}
                  onOpenExecutiveDossier={() => setActivePage('executive')}
                  onOpenUserReport={() => setIsUserDepartmentReportModalOpen(true)}
                  onOpenDownloadExcel={() => setIsDownloadDatabaseModalOpen(true)}
                  onOpenImportData={user?.role === 'ADMIN' ? () => handleOpenImportData('BOTH') : undefined}
                  onPreviewItem={(item) =>
                    setPreviewItem({
                      deptId: item.deptId,
                      deptName: item.deptName,
                      rw: item.actualRW,
                      os: item.actualOS,
                      remarks: item.remarks,
                    })
                  }
                  isDark={isDark}
                />
              )}

              {activePage === 'executive' && (
                <ExecutiveDossierView
                  user={user}
                  items={dashboardItems}
                  selectedFiscalYear={selectedFiscalYear}
                  selectedFiscalMonth={selectedFiscalMonth}
                  onOpenPresentationDeck={() => setIsPresentationDeckOpen(true)}
                  onOpenPdfReport={() => setIsExecutiveReportModalOpen(true)}
                  onRefresh={handleRefreshDatabase}
                  isDark={isDark}
                />
              )}

              {activePage === 'plan' && (
                <TableView
                  type="PLAN"
                  user={user}
                  plans={plans}
                  actuals={actuals}
                  onOpenAddModal={() => setIsAddDataModalOpen(true)}
                  onOpenDuplicateModal={() => setIsDuplicateDataModalOpen(true)}
                  onOpenImportModal={user?.role === 'ADMIN' ? (t) => handleOpenImportData(t) : undefined}
                  onOpenEditModal={handleOpenEditModal}
                  onDeleteRecord={handleDeleteRecord}
                  onPreviewRecord={setPreviewItem}
                  onRefresh={handleRefreshDatabase}
                  selectedFiscalMonth={selectedFiscalMonth}
                  selectedYear={selectedYear}
                  onChangeFiscalMonth={setSelectedFiscalMonth}
                  onChangeYear={setSelectedYear}
                />
              )}

              {activePage === 'actual' && (
                <TableView
                  type="ACTUAL"
                  user={user}
                  plans={plans}
                  actuals={actuals}
                  onOpenAddModal={() => setIsAddDataModalOpen(true)}
                  onOpenDuplicateModal={() => setIsDuplicateDataModalOpen(true)}
                  onOpenImportModal={user?.role === 'ADMIN' ? (t) => handleOpenImportData(t) : undefined}
                  onOpenEditModal={handleOpenEditModal}
                  onDeleteRecord={handleDeleteRecord}
                  onPreviewRecord={setPreviewItem}
                  onRefresh={handleRefreshDatabase}
                  selectedFiscalMonth={selectedFiscalMonth}
                  selectedYear={selectedYear}
                  onChangeFiscalMonth={setSelectedFiscalMonth}
                  onChangeYear={setSelectedYear}
                />
              )}

              {activePage === 'approvals' && (
                <ApprovalView
                  approvals={approvals}
                  onApprove={handleApprove}
                  onReject={handleReject}
                  user={user}
                />
              )}

              {activePage === 'logs' && <AuditLogView logs={auditLogs} user={user} />}

              {(activePage === 'usermanagement' || activePage === 'USER_MANAGEMENT') && (
                (user?.role === 'ADMIN' || user?.role === 'HR1') ? (
                  <UserManagementView
                    currentUser={user}
                    onUsersUpdated={() => {
                      reloadDatabase();
                    }}
                    showToast={(type, title, message) => {
                      addToast({
                        type,
                        title,
                        message: message || '',
                      });
                    }}
                  />
                ) : (
                  <DashboardView
                    user={user}
                    items={dashboardItems}
                    selectedFiscalMonth={selectedFiscalMonth}
                    selectedYear={selectedYear}
                    selectedDept={effectiveDept}
                    selectedCompany={selectedCompany}
                    onChangeFiscalMonth={setSelectedFiscalMonth}
                    onChangeYear={setSelectedYear}
                    onChangeDept={handleSetSelectedDept}
                    onChangeCompany={handleSetSelectedCompany}
                    onRefresh={handleRefreshDatabase}
                    onOpenExecutiveReport={() => setIsExecutiveReportModalOpen(true)}
                    onOpenUserReport={() => setIsUserDepartmentReportModalOpen(true)}
                    onOpenDownloadExcel={() => setIsDownloadDatabaseModalOpen(true)}
                    onOpenImportData={user?.role === 'ADMIN' ? () => handleOpenImportData('BOTH') : undefined}
                    onPreviewItem={(item) =>
                      setPreviewItem({
                        deptId: item.deptId,
                        deptName: item.deptName,
                        rw: item.actualRW,
                        os: item.actualOS,
                        remarks: item.remarks,
                      })
                    }
                    isDark={isDark}
                  />
                )
              )}

              {(activePage === 'assistant' || activePage === 'HR_ASSISTANT') && (
                <HRAssistantView
                  user={user}
                  plans={plans}
                  actuals={actuals}
                  dashboardItems={dashboardItems}
                  approvals={approvals}
                  auditLogs={auditLogs}
                  users={usersList}
                  selectedFiscalMonth={selectedFiscalMonth}
                  selectedYear={selectedYear}
                  selectedCompany={selectedCompany}
                  onChangeFiscalMonth={setSelectedFiscalMonth}
                  onChangeYear={setSelectedYear}
                  onChangeCompany={handleSetSelectedCompany}
                  onNavigate={setActivePage}
                  onFocusDepartment={handleSetSelectedDept}
                  syncState={effectiveSyncState}
                />
              )}

              {activePage === 'settings' && (
                <SettingsView
                  user={user}
                  isDark={isDark}
                  onToggleTheme={handleToggleTheme}
                  onOpenProfile={() => setIsProfileModalOpen(true)}
                  onOpenCloudSync={() => setIsCloudSyncModalOpen(true)}
                  onOpenAutomatedReports={() => setIsAutomatedReportModalOpen(true)}
                  onOpenImportData={user?.role === 'ADMIN' ? () => handleOpenImportData('BOTH') : undefined}
                  onOpenUserManagement={() => setActivePage('usermanagement')}
                  onLogout={() => setIsLogoutModalOpen(true)}
                  onResetFactoryData={handleResetFactoryData}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Global Interactive Toast Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Global Alert & Confirm Modal */}
      <AlertModal options={alertModalOptions} onClose={closeAlert} />

      {/* Logout Confirmation Modal */}
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={handlePerformLogout}
        user={user}
      />

      {/* Session Idle Timeout Warning Modal */}
      <SessionTimeoutModal
        isOpen={sessionWarningSeconds !== null}
        remainingSeconds={sessionWarningSeconds ?? 0}
        totalWarningSeconds={Math.min(
          60,
          Math.max(15, Math.floor(sessionSecurityConfig.idleTimeoutMinutes * 60 * 0.35))
        )}
        user={user}
        onExtendSession={handleExtendSession}
        onLogoutNow={() => triggerAutomaticReturnToLogin('IDLE_TIMEOUT')}
      />

      {/* User & Admin Profile Modal */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        user={user}
        onSaveProfile={handleSaveProfile}
      />

      {/* Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={setActivePage}
        onTriggerAction={(action) => {
          if (action === 'toggle-theme') handleToggleTheme();
          else if (action === 'refresh-data') handleRefreshDatabase();
          else if (action === 'executive-dossier') setActivePage('executive');
          else if (action === 'presentation-deck') setIsPresentationDeckOpen(true);
          else if (action === 'executive-report') setIsExecutiveReportModalOpen(true);
          else if (action === 'dept-report') setIsUserDepartmentReportModalOpen(true);
          else if (action === 'download-excel') setIsDownloadDatabaseModalOpen(true);
          else if (action === 'import-data') handleOpenImportData('BOTH');
          else if (action === 'user-management') setActivePage('usermanagement');
          else if (action === 'cloud-sync') setIsCloudSyncModalOpen(true);
          else if (action === 'automated-report') setIsAutomatedReportModalOpen(true);
          else if (action === 'add-data') setIsAddDataModalOpen(true);
          else if (action === 'duplicate-data') setIsDuplicateDataModalOpen(true);
          else if (action === 'edit-profile') setIsProfileModalOpen(true);
          else if (action === 'share') setIsShareModalOpen(true);
          else if (action === 'shortcuts') setIsShortcutsModalOpen(true);
          else if (action === 'notifications') setIsNotificationsModalOpen(true);
          else if (action === 'logout') setIsLogoutModalOpen(true);
        }}
        onOpenImportData={() => handleOpenImportData('BOTH')}
        onRefreshData={handleRefreshDatabase}
        isDark={isDark}
        userRole={user.role}
      />

      <ShortcutsModal isOpen={isShortcutsModalOpen} onClose={() => setIsShortcutsModalOpen(false)} />

      <NotificationsModal
        isOpen={isNotificationsModalOpen}
        onClose={() => setIsNotificationsModalOpen(false)}
        notifications={notifications}
        onMarkAsRead={(id) => {
          markNotificationAsRead(id);
          reloadDatabase();
        }}
        onMarkAllAsRead={() => {
          markAllNotificationsAsRead();
          reloadDatabase();
        }}
        onClearAll={() => {
          clearAllNotifications();
          reloadDatabase();
        }}
      />

      <CloudSyncModal
        isOpen={isCloudSyncModalOpen}
        onClose={() => setIsCloudSyncModalOpen(false)}
        syncState={effectiveSyncState}
        onTriggerSync={handleTriggerSync}
        onToggleAutoSync={handleToggleAutoSync}
        onOpenSupabaseConfig={
          user?.role === 'ADMIN' ? () => handleOpenImportData('BOTH', 'SUPABASE') : undefined
        }
      />

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        items={dashboardItems}
        bulan={currentCalMonth}
        tahun={selectedYear}
        currentFiscalMonth={selectedFiscalMonth}
        currentYear={selectedYear}
      />

      <AutomatedReportModal
        isOpen={isAutomatedReportModalOpen}
        onClose={() => setIsAutomatedReportModalOpen(false)}
      />

      <ExecutivePresentationModal
        isOpen={isPresentationDeckOpen}
        onClose={() => setIsPresentationDeckOpen(false)}
        dashboardItems={dashboardItems}
        selectedFiscalYear={selectedFiscalYear}
        selectedFiscalMonth={selectedFiscalMonth}
        selectedHorizon="FY_FULL"
        selectedDept={effectiveDept}
        isDarkTheme={isDark}
        onToggleDarkTheme={handleToggleTheme}
        user={user}
      />

      {user.role !== 'USER' && (
        <ExecutiveReportModal
          isOpen={isExecutiveReportModalOpen}
          onClose={() => setIsExecutiveReportModalOpen(false)}
          bulan={currentCalMonth}
          tahun={selectedYear}
        />
      )}

      <UserDepartmentReportModal
        isOpen={isUserDepartmentReportModalOpen}
        onClose={() => setIsUserDepartmentReportModalOpen(false)}
        deptId={user.role === 'USER' && user.deptId ? user.deptId : selectedDept !== 'ALL' ? selectedDept : user.deptId || 'D001'}
        bulan={currentCalMonth}
        tahun={selectedYear}
        userRole={user.role}
      />

      <AddDataModal
        isOpen={isAddDataModalOpen}
        onClose={() => setIsAddDataModalOpen(false)}
        onSave={handleSaveAddData}
        defaultType={activePage === 'actual' ? 'ACTUAL' : 'PLAN'}
        defaultBulan={currentCalMonth}
        defaultTahun={selectedYear}
        userDept={user.role === 'USER' ? user.deptId : undefined}
      />

      {editModalData && (
        <EditDataModal
          isOpen={true}
          onClose={() => setEditModalData(null)}
          onSave={handleSaveEdit}
          deptId={editModalData.deptId}
          deptName={editModalData.deptName}
          initialRW={editModalData.rw}
          initialOS={editModalData.os}
          initialRemarks={editModalData.remarks}
          isApprovalRequest={editModalData.isApprovalRequest}
        />
      )}

      <DuplicateDataModal
        isOpen={isDuplicateDataModalOpen}
        onClose={() => setIsDuplicateDataModalOpen(false)}
        onDuplicate={handleDuplicate}
        currentBulan={currentCalMonth}
        currentTahun={selectedYear}
        userDept={user.role === 'USER' ? user.deptId : undefined}
      />

      <DownloadDatabaseModal
        isOpen={isDownloadDatabaseModalOpen}
        onClose={() => setIsDownloadDatabaseModalOpen(false)}
        userDept={user.deptId || 'PROD'}
        isUser={user.role === 'USER'}
      />

      <ImportDataModal
        isOpen={isImportDataModalOpen}
        onClose={() => setIsImportDataModalOpen(false)}
        onSuccess={() => {
          reloadDatabase();
          setSyncState(getStoredSyncState());
          addToast({
            type: 'success',
            title: 'Sinkronisasi Data Berhasil',
            message: 'Data manpower telah diperbarui dan disinkronkan ke seluruh sistem.',
          });
        }}
        user={user}
        defaultTargetType={importDataTargetType}
        defaultTab={importDataDefaultTab}
      />

      <RecipientDownloadModal
        isOpen={isRecipientDownloadModalOpen}
        onClose={() => setIsRecipientDownloadModalOpen(false)}
        initialState={recipientDownloadState}
      />

      {/* Item Preview Modal Dialog */}
      <AnimatePresence>
        {previewItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Soft Ambient Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setPreviewItem(null)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            />

            {/* Modal Dialog Card with Soft Layered Shadow & Subtle Scale Entry */}
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.93, y: 12 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-sm bg-white dark:bg-[#0c1322] border border-slate-200/90 dark:border-slate-800/90 rounded-3xl p-5 shadow-[0_20px_50px_rgba(0,0,0,0.18),0_10px_25px_rgba(0,0,0,0.08)] dark:shadow-[0_25px_60px_rgba(0,0,0,0.7),0_0_35px_rgba(220,38,38,0.08)] ring-1 ring-slate-900/5 dark:ring-white/10 space-y-4 z-10 overflow-hidden"
            >
              {/* Top Accent Gradient Bar */}
              <div className="absolute top-0 left-0 right-0 h-1 mpcs-accent-gradient" />

              {/* Header with Title & Close Icon Button */}
              <div className="flex items-start justify-between gap-3 pt-1">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-extrabold mpcs-accent-text uppercase tracking-wider block">
                    DETAIL MANPOWER
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                    {previewItem.deptName}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">Kode Departemen: {previewItem.deptId}</p>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.12, rotate: 90 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  title="Tutup Modal"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>

              {/* Headcount Breakdown Grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono text-center">
                <div className="p-3 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/40 rounded-2xl">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans font-semibold block mb-0.5">
                    Regular Worker (RW)
                  </span>
                  <span className="text-xl font-black text-blue-600 dark:text-blue-400">{previewItem.rw}</span>
                  <span className="text-[10px] text-slate-400 font-sans block">Manpower</span>
                </div>
                <div className="p-3 bg-red-50/80 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 rounded-2xl">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans font-semibold block mb-0.5">
                    Outsource (OS)
                  </span>
                  <span className="text-xl font-black text-red-600 dark:text-red-400">{previewItem.os}</span>
                  <span className="text-[10px] text-slate-400 font-sans block">Manpower</span>
                </div>
              </div>

              {/* Remarks / Catatan */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 text-xs">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                  Catatan / Remarks:
                </span>
                <p className="text-slate-700 dark:text-slate-300 italic leading-relaxed whitespace-pre-line">
                  {previewItem.remarks || 'Tidak ada catatan khusus.'}
                </p>
              </div>

              {/* Action Footer with Hover Scale-Up Tutup Button */}
              <div className="flex items-center justify-end pt-1">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05, y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setPreviewItem(null)}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:shadow-lg shadow-slate-900/20 dark:shadow-black/40 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Tutup</span>
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default App;
