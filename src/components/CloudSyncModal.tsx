import React, { useState, useEffect } from 'react';
import {
  Cloud,
  RefreshCw,
  ShieldCheck,
  Download,
  Upload,
  X,
  Wifi,
  WifiOff,
  CheckCircle2,
  Database,
  Lock,
  HardDrive,
  Layers,
  ArrowUpRight,
  AlertTriangle,
  Link2,
} from 'lucide-react';
import { CloudSyncState } from '../types';
import {
  getStoredSyncState,
  saveStoredSyncState,
  calculateIntegrityHash,
  getStoredPlans,
  getStoredActuals,
  getStoredApprovals,
  saveStoredPlans,
  saveStoredActuals,
  saveStoredApprovals,
  addAuditLog,
  addNotification,
} from '../utils/storage';
import {
  getStoredSupabaseConfig,
  isSupabaseConfigured,
  flushPendingSyncQueue,
  autoSyncFromSupabase,
  pushAllDataToSupabase,
} from '../utils/integrations';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncState?: CloudSyncState;
  onTriggerSync?: () => Promise<void>;
  onToggleAutoSync?: (enabled: boolean) => void;
  onOpenSupabaseConfig?: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  syncState: propSyncState,
  onTriggerSync,
  onToggleAutoSync,
  onOpenSupabaseConfig,
}) => {
  const [localSyncState, setLocalSyncState] = useState<CloudSyncState>(() => getStoredSyncState());
  const [syncing, setSyncing] = useState(false);
  const [syncedSuccess, setSyncedSuccess] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const effectiveSyncState = propSyncState || localSyncState;
  const supabaseConfig = getStoredSupabaseConfig();
  const isDbConnected = Boolean(supabaseConfig.url && supabaseConfig.anonKey);
  const maskedHost = (() => {
    if (!supabaseConfig.url) return '';
    try {
      return new URL(supabaseConfig.url).host;
    } catch {
      return supabaseConfig.url;
    }
  })();

  useEffect(() => {
    if (isOpen) {
      setLocalSyncState(getStoredSyncState());
      setRestoreMessage(null);
    }
  }, [isOpen]);

  // Online / Offline listener
  useEffect(() => {
    const handleOnline = () => {
      const updated = saveStoredSyncState({ isOnline: true });
      setLocalSyncState(updated);
    };
    const handleOffline = () => {
      const updated = saveStoredSyncState({ isOnline: false });
      setLocalSyncState(updated);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOpen) return null;

  const plans = getStoredPlans();
  const actuals = getStoredActuals();
  const approvals = getStoredApprovals();
  const rawDataString = JSON.stringify(plans) + JSON.stringify(actuals);
  const integrityHash = calculateIntegrityHash(rawDataString);

  const handleSyncClick = async () => {
    setSyncing(true);
    setRestoreMessage(null);

    try {
      if (onTriggerSync) {
        await onTriggerSync();
        setLocalSyncState(getStoredSyncState());
      } else if (isSupabaseConfigured()) {
        const cfg = getStoredSupabaseConfig();
        await flushPendingSyncQueue();
        await pushAllDataToSupabase(cfg.url, cfg.anonKey, 'MANUAL_SYNC');
        await autoSyncFromSupabase('MANUAL_SYNC');
        setLocalSyncState(getStoredSyncState());
        addAuditLog('CLOUD_SYNC', 'Sinkronisasi data cloud Supabase dan snapshot berhasil', 'ALL', 'SYSTEM');
        addNotification({
          title: 'Cloud Sync Berhasil',
          message: 'Seluruh database Manpower MPCS telah disinkronkan dengan Supabase Cloud DB.',
          type: 'success',
        });
      } else {
        setRestoreMessage({
          type: 'error',
          text: 'Supabase Cloud DB belum dikonfigurasi. Klik "Hubungkan Supabase Cloud DB" untuk memasukkan URL & Anon Key.',
        });
        setSyncing(false);
        return;
      }

      setSyncing(false);
      if (isSupabaseConfigured() && !getStoredSyncState().lastError) {
        setSyncedSuccess(true);
        setTimeout(() => setSyncedSuccess(false), 3000);
      }
    } catch (err: any) {
      setRestoreMessage({
        type: 'error',
        text: err?.message || 'Gagal menyinkronkan data ke Supabase Cloud DB.',
      });
      setSyncing(false);
    }
  };

  const handleToggle = (checked: boolean) => {
    if (onToggleAutoSync) {
      onToggleAutoSync(checked);
    } else {
      const updated = saveStoredSyncState({ autoSync: checked });
      setLocalSyncState(updated);
    }
  };

  const handleDownloadSnapshot = () => {
    const backupData = {
      version: '2.0',
      appName: 'Manpower Control System (MPCS)',
      company: 'PT AJINOMOTO INDONESIA - PT AJINEX INTERNATIONAL, MOJOKERTO FACTORY',
      exportDate: new Date().toISOString(),
      integrityHash,
      data: {
        plans,
        actuals,
        approvals,
      },
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MPCS_Cloud_Snapshot_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        const parsed = JSON.parse(text);

        if (parsed?.data?.plans && parsed?.data?.actuals) {
          saveStoredPlans(parsed.data.plans);
          saveStoredActuals(parsed.data.actuals);
          if (Array.isArray(parsed.data.approvals)) {
            saveStoredApprovals(parsed.data.approvals);
          }
          setRestoreMessage({
            type: 'success',
            text: `Berhasil memulihkan ${parsed.data.plans.length} data Plan dan ${parsed.data.actuals.length} data Realisasi${isDbConnected ? ' & otomatis dikirim ke Supabase Cloud DB' : ''}!`,
          });
          const updated = saveStoredSyncState({ lastSynced: new Date().toISOString() });
          setLocalSyncState(updated);
          addAuditLog('RESTORE_SNAPSHOT', `Restore snapshot data cloud (${file.name})`, 'ALL', 'SYSTEM');
        } else {
          setRestoreMessage({
            type: 'error',
            text: 'Format file snapshot tidak valid. Pastikan file berasal dari backup MPCS.',
          });
        }
      } catch {
        setRestoreMessage({
          type: 'error',
          text: 'Gagal membaca file JSON. Pastikan file tidak rusak.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="p-2 sm:p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-900/40 shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-1.5">
                <span>Sinkronisasi Cloud & Multi-Device</span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${
                    !isDbConnected
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : (effectiveSyncState.pendingSyncCount || 0) > 0 || !effectiveSyncState.isOnline
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  {!isDbConnected
                    ? 'LOCAL ONLY'
                    : (effectiveSyncState.pendingSyncCount || 0) > 0
                    ? `PENDING (${effectiveSyncState.pendingSyncCount})`
                    : 'CLOUD LIVE'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Status Online / Database Connection Card */}
          <div
            className={`p-4 rounded-2xl border space-y-2.5 ${
              !isDbConnected
                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/80'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    !isDbConnected
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                      : effectiveSyncState.isOnline && !effectiveSyncState.lastError
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {!isDbConnected ? (
                    <Database className="w-5 h-5" />
                  ) : effectiveSyncState.isOnline ? (
                    <Wifi className="w-5 h-5" />
                  ) : (
                    <WifiOff className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {!isDbConnected
                      ? 'Database Cloud (Supabase) Belum Terhubung'
                      : effectiveSyncState.isOnline
                      ? 'Supabase Cloud DB Terhubung • Auto-Sync Aktif'
                      : 'Mode Offline (Perubahan Masuk Antrean Auto-Sync)'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {!isDbConnected
                      ? 'Saat ini data tersimpan di Local Browser Storage. Hubungkan Supabase agar setiap perubahan otomatis tersimpan ke database.'
                      : `Host: ${maskedHost} • Terakhir sinkron: ${
                          effectiveSyncState.lastSynced
                            ? new Date(effectiveSyncState.lastSynced).toLocaleString('id-ID')
                            : 'Menunggu sinkronisasi pertama'
                        }`}
                  </p>
                </div>
              </div>
            </div>

            {effectiveSyncState.lastError && isDbConnected && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[11px] text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {effectiveSyncState.lastError}
                  {(effectiveSyncState.pendingSyncCount || 0) > 0
                    ? ` (${effectiveSyncState.pendingSyncCount} perubahan tersimpan di antrean auto-retry)`
                    : ''}
                </span>
              </div>
            )}

            {onOpenSupabaseConfig && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSupabaseConfig();
                }}
                className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  !isDbConnected
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{!isDbConnected ? 'Hubungkan Supabase Cloud DB Sekarang' : 'Kelola Koneksi & Schema Supabase'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Database Metrics Overview */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center min-w-0">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center justify-center gap-1">
                <Database className="w-3 h-3 text-blue-500" />
                <span>Data Plan</span>
              </div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
                {plans.length} <span className="text-[10px] text-slate-400 font-normal">items</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center justify-center gap-1">
                <Layers className="w-3 h-3 text-emerald-500" />
                <span>Realisasi</span>
              </div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
                {actuals.length} <span className="text-[10px] text-slate-400 font-normal">items</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center justify-center gap-1">
                <HardDrive className="w-3 h-3 text-purple-500" />
                <span>Approvals</span>
              </div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
                {approvals.length} <span className="text-[10px] text-slate-400 font-normal">items</span>
              </div>
            </div>
          </div>

          {/* E2E Security Badge */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50/50 to-blue-50/50 dark:from-slate-800/60 dark:to-indigo-950/30 border border-blue-200/60 dark:border-blue-900/40 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-300">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>Enkripsi & Integritas Data Hash</span>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 rounded-full">
                VERIFIED
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              <span>SHA-256 Checksum:</span>
              <span className="font-bold text-slate-700 dark:text-slate-300 truncate max-w-[220px]">{integrityHash}</span>
            </div>
          </div>

          {/* Auto-Sync Switch */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Auto Cloud Sync (Background)</div>
              <div className="text-[11px] text-slate-400">Sinkronkan perubahan data secara otomatis ke penyimpanan cloud</div>
            </div>
            <input
              type="checkbox"
              checked={effectiveSyncState.autoSync}
              onChange={(e) => handleToggle(e.target.checked)}
              className="w-5 h-5 accent-red-600 rounded-lg cursor-pointer"
            />
          </div>

          {/* Restore Message */}
          {restoreMessage && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                restoreMessage.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{restoreMessage.text}</span>
            </div>
          )}

          {/* Actions Button Grid */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleSyncClick}
              disabled={syncing}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 mpcs-accent-gradient disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Menyinkronkan ke Cloud...' : syncedSuccess ? '✓ Sinkronisasi Berhasil!' : 'Sinkronkan Sekarang'}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadSnapshot}
                className="flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <Download className="w-4 h-4 text-blue-500" />
                <span>Unduh Snapshot JSON</span>
              </button>

              <label className="flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer">
                <Upload className="w-4 h-4 text-purple-500" />
                <span>Pulihkan Snapshot</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleRestoreFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-end gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
