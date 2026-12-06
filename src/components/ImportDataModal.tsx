import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Link,
  Database,
  CheckCircle2,
  AlertTriangle,
  X,
  Download,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  Check,
  Copy,
  ExternalLink,
  FileUp,
  Table,
  Info,
  Server,
  Cloud,
  Loader2,
  CloudCheck,
} from 'lucide-react';
import {
  ImportPreviewItem,
  GoogleSheetsConfig,
  SupabaseConfig,
  User,
} from '../types';
import {
  parseSpreadsheetBuffer,
  commitImportedData,
  downloadImportTemplate,
  getStoredGoogleSheetsConfig,
  saveStoredGoogleSheetsConfig,
  fetchGoogleSheetsData,
  getStoredSupabaseConfig,
  saveStoredSupabaseConfig,
  testSupabaseConnection,
  pushAllDataToSupabase,
  pullAllDataFromSupabase,
  autoSyncFromSupabase,
  flushPendingSyncQueue,
  getSupabaseSQLSchema,
} from '../utils/integrations';

interface ImportDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  user: User | null;
  defaultTargetType?: 'PLAN' | 'ACTUAL' | 'BOTH';
  defaultTab?: 'FILE' | 'GSHEETS' | 'SUPABASE';
}

export const ImportDataModal: React.FC<ImportDataModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  user,
  defaultTargetType = 'PLAN',
  defaultTab = 'FILE',
}) => {
  const [activeTab, setActiveTab] = useState<'FILE' | 'GSHEETS' | 'SUPABASE'>(defaultTab);
  const [targetType, setTargetType] = useState<'PLAN' | 'ACTUAL' | 'BOTH'>(defaultTargetType);

  // File Upload State
  const [file, setFile] = useState<File | null>(null);
  const [previewItems, setPreviewItems] = useState<ImportPreviewItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [importResultSummary, setImportResultSummary] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Google Sheets State
  const [gsheetsConfig, setGsheetsConfig] = useState<GoogleSheetsConfig>(() => getStoredGoogleSheetsConfig());
  const [gsheetsLoading, setGsheetsLoading] = useState(false);
  const [gsheetsError, setGsheetsError] = useState<string | null>(null);
  const [gsheetsSuccess, setGsheetsSuccess] = useState<string | null>(null);
  const [showPasteDirect, setShowPasteDirect] = useState(false);
  const [pastedText, setPastedText] = useState('');

  // Supabase State
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => getStoredSupabaseConfig());
  const [supabaseLoading, setSupabaseLoading] = useState(false);
  const [supabaseStatusMsg, setSupabaseStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [showSqlSchema, setShowSqlSchema] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const actor = user?.email || user?.userId || 'Admin';

  useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
      setTargetType(defaultTargetType);
      setSupabaseConfig(getStoredSupabaseConfig());
      setSupabaseStatusMsg(null);
    }
  }, [isOpen, defaultTab, defaultTargetType]);

  // -----------------------------------------------------------------
  // FILE HANDLERS
  // -----------------------------------------------------------------
  const handleFileChange = async (selectedFile: File) => {
    setFile(selectedFile);
    setFileLoading(true);
    setImportResultSummary(null);

    try {
      const buffer = await selectedFile.arrayBuffer();
      const items = parseSpreadsheetBuffer(buffer, targetType);
      setPreviewItems(items);
    } catch (err: any) {
      console.error('File parse error:', err);
      setPreviewItems([]);
      setImportResultSummary('Gagal membaca file Excel/CSV. Pastikan format tabel sesuai.');
    } finally {
      setFileLoading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleCommitFileImport = async () => {
    if (previewItems.length === 0 || isCommitting) return;
    setIsCommitting(true);
    setImportResultSummary(null);

    try {
      const res = await commitImportedData(previewItems, targetType, actor);
      let summary = `Sukses: ${res.successCount} data berhasil diimpor ke sistem (${res.errorCount} data tidak valid).`;
      if (res.supabaseSynced) {
        summary += ' ☁️ Otomatis tersimpan ke Supabase Cloud DB!';
      } else if (res.supabaseMessage) {
        summary += ` (${res.supabaseMessage})`;
      }
      setImportResultSummary(summary);
      onSuccess();
      setTimeout(() => {
        onClose();
      }, 2500);
    } catch (err: any) {
      setImportResultSummary(`Gagal menyimpan data: ${err.message || 'Terjadi kesalahan sistem'}`);
    } finally {
      setIsCommitting(false);
    }
  };

  // -----------------------------------------------------------------
  // GOOGLE SHEETS HANDLERS
  // -----------------------------------------------------------------
  const handleFetchGoogleSheets = async () => {
    if (!gsheetsConfig.sheetUrl.trim()) {
      setGsheetsError('Masukkan URL Google Sheets terlebih dahulu.');
      return;
    }

    setGsheetsLoading(true);
    setGsheetsError(null);
    setGsheetsSuccess(null);

    try {
      saveStoredGoogleSheetsConfig(gsheetsConfig);
      const res = await fetchGoogleSheetsData(gsheetsConfig.sheetUrl, gsheetsConfig.targetType);
      setPreviewItems(res.items);
      setGsheetsSuccess(
        `Berhasil menarik ${res.rawRowCount} baris dari Google Sheets. Silakan periksa preview di bawah lalu klik "Simpan ke Database".`
      );
    } catch (err: any) {
      setGsheetsError(err.message || 'Gagal tersambung ke Google Sheets.');
    } finally {
      setGsheetsLoading(false);
    }
  };

  const handleParsePastedText = () => {
    if (!pastedText.trim()) {
      setGsheetsError('Tempelkan teks data CSV atau tabel baris dari Google Sheets terlebih dahulu.');
      return;
    }
    setGsheetsError(null);
    setGsheetsSuccess(null);

    try {
      const items = parseSpreadsheetBuffer(pastedText, gsheetsConfig.targetType);
      if (items.length === 0) {
        setGsheetsError('Tidak ada baris data yang ditemukan. Pastikan header dan kolom data sudah ditempel dengan benar.');
        return;
      }
      setPreviewItems(items);
      const valid = items.filter((i) => i.isValid).length;
      setGsheetsSuccess(
        `Berhasil memproses ${items.length} baris data (${valid} valid) dari teks yang ditempel. Kode departemen (Dept_ID) otomatis dipetakan ke nama departemen pabrik. Silakan tinjau preview di bawah lalu klik "Simpan ke Database".`
      );
    } catch (err: any) {
      setGsheetsError(`Gagal membaca teks: ${err.message || 'Format tidak dikenali'}`);
    }
  };

  const handleCommitGoogleSheetsImport = async () => {
    if (previewItems.length === 0 || isCommitting) return;
    setIsCommitting(true);
    setGsheetsError(null);
    setGsheetsSuccess(null);

    try {
      const res = await commitImportedData(previewItems, gsheetsConfig.targetType, actor);
      const updated = {
        ...gsheetsConfig,
        lastSynced: new Date().toISOString(),
      };
      setGsheetsConfig(updated);
      saveStoredGoogleSheetsConfig(updated);

      let msg = `Berhasil mengimpor ${res.successCount} baris dari Google Sheets ke database!`;
      if (res.supabaseSynced) {
        msg += ' ☁️ Otomatis tersimpan ke Supabase Cloud DB!';
      } else if (res.supabaseMessage) {
        msg += ` (${res.supabaseMessage})`;
      }
      setGsheetsSuccess(msg);
      onSuccess();
    } catch (err: any) {
      setGsheetsError(`Gagal mengimpor data: ${err.message || 'Terjadi kesalahan sistem'}`);
    } finally {
      setIsCommitting(false);
    }
  };

  // -----------------------------------------------------------------
  // SUPABASE HANDLERS
  // -----------------------------------------------------------------
  const handleTestSupabase = async () => {
    setSupabaseLoading(true);
    setSupabaseStatusMsg(null);

    try {
      const configToSave: SupabaseConfig = {
        ...supabaseConfig,
        url: supabaseConfig.url.trim(),
        anonKey: supabaseConfig.anonKey.trim(),
        autoSync: true,
      };
      saveStoredSupabaseConfig(configToSave);
      const res = await testSupabaseConnection(configToSave.url, configToSave.anonKey);
      if (res.success) {
        const connectedCfg: SupabaseConfig = {
          ...configToSave,
          status: 'CONNECTED',
          errorMessage: undefined,
          lastSynced: res.tablesExist ? new Date().toISOString() : configToSave.lastSynced,
        };
        setSupabaseConfig(connectedCfg);
        saveStoredSupabaseConfig(connectedCfg);

        if (res.tablesExist) {
          await flushPendingSyncQueue();
          await autoSyncFromSupabase(actor);
          onSuccess();
          setSupabaseStatusMsg({
            text: `${res.message} Auto-sync real-time kini AKTIF untuk setiap perubahan data.`,
            isError: false,
          });
        } else {
          setSupabaseStatusMsg({ text: res.message, isError: false });
        }
      } else {
        const errCfg: SupabaseConfig = {
          ...configToSave,
          status: 'ERROR',
          errorMessage: res.message,
        };
        setSupabaseConfig(errCfg);
        saveStoredSupabaseConfig(errCfg);
        setSupabaseStatusMsg({ text: res.message, isError: true });
      }
    } catch (err: any) {
      setSupabaseStatusMsg({ text: err.message || 'Gagal koneksi.', isError: true });
    } finally {
      setSupabaseLoading(false);
    }
  };

  const handlePushSupabase = async () => {
    setSupabaseLoading(true);
    setSupabaseStatusMsg(null);
    try {
      saveStoredSupabaseConfig(supabaseConfig);
      const res = await pushAllDataToSupabase(supabaseConfig.url, supabaseConfig.anonKey, actor);
      const updated = {
        ...supabaseConfig,
        lastSynced: new Date().toISOString(),
        status: 'CONNECTED' as const,
      };
      setSupabaseConfig(updated);
      saveStoredSupabaseConfig(updated);
      setSupabaseStatusMsg({ text: res.message, isError: false });
      onSuccess();
    } catch (err: any) {
      setSupabaseStatusMsg({ text: err.message || 'Gagal mengirim data ke Supabase.', isError: true });
    } finally {
      setSupabaseLoading(false);
    }
  };

  const handlePullSupabase = async () => {
    setSupabaseLoading(true);
    setSupabaseStatusMsg(null);
    try {
      saveStoredSupabaseConfig(supabaseConfig);
      const res = await pullAllDataFromSupabase(supabaseConfig.url, supabaseConfig.anonKey, actor);
      const updated = {
        ...supabaseConfig,
        lastSynced: new Date().toISOString(),
        status: 'CONNECTED' as const,
      };
      setSupabaseConfig(updated);
      saveStoredSupabaseConfig(updated);
      setSupabaseStatusMsg({
        text: `Berhasil menarik ${res.pulledPlans} Plan, ${res.pulledActuals} Actual, ${res.pulledUsers} Akun Pengguna, dan ${res.pulledApprovals} Approval dari Supabase!`,
        isError: false,
      });
      onSuccess();
    } catch (err: any) {
      setSupabaseStatusMsg({ text: err.message || 'Gagal menarik data dari Supabase.', isError: true });
    } finally {
      setSupabaseLoading(false);
    }
  };

  const handleCopySql = () => {
    const sql = getSupabaseSQLSchema();
    navigator.clipboard.writeText(sql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  const validCount = previewItems.filter((i) => i.isValid).length;
  const invalidCount = previewItems.length - validCount;
  const effectiveTargetType = activeTab === 'GSHEETS' ? gsheetsConfig.targetType : targetType;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
      <div className="w-full max-w-4xl max-h-[92dvh] bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl mpcs-accent-gradient text-white flex items-center justify-center shadow-md shrink-0">
              <FileUp className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
                Import & Integrasi Database Terpadu
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Sinkronisasi data melalui File Excel/CSV, Google Sheets, atau Supabase Database
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 p-1.5 gap-1.5 flex-shrink-0 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => {
              setActiveTab('FILE');
              setPreviewItems([]);
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'FILE'
                ? 'bg-white dark:bg-[#0c1220] mpcs-accent-text shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Upload Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('GSHEETS');
              setPreviewItems([]);
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'GSHEETS'
                ? 'bg-white dark:bg-[#0c1220] text-emerald-600 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Link className="w-4 h-4 shrink-0" />
            <span>Google Sheets Live</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('SUPABASE');
              setPreviewItems([]);
            }}
            className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'SUPABASE'
                ? 'bg-white dark:bg-[#0c1220] text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            <span>Supabase Cloud DB</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
          {/* TAB 1: FILE UPLOAD (EXCEL/CSV) */}
          {activeTab === 'FILE' && (
            <div className="space-y-4">
              {/* Target Type Selector & Download Template */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700/80">
                <div className="min-w-0">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 block mb-1">
                    Tujuan Alokasi Data:
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['PLAN', 'ACTUAL', 'BOTH'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setTargetType(t);
                          if (file) handleFileChange(file);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          targetType === t
                            ? 'mpcs-accent-gradient text-white shadow-xs'
                            : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                        }`}
                      >
                        {t === 'PLAN' ? 'Budget (Plan)' : t === 'ACTUAL' ? 'Realisasi (Actual)' : 'Keduanya (Plan & Actual)'}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => downloadImportTemplate(targetType)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors whitespace-nowrap self-stretch sm:self-auto justify-center"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Template Excel</span>
                </button>
              </div>

              {/* Drag & Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-3xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2.5 ${
                  isDragging
                    ? 'border-red-500 bg-red-50/50 dark:bg-red-950/20'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 hover:border-red-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileChange(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {file ? file.name : 'Pilih atau Tarik File Excel / CSV ke sini'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Mendukung format .xlsx, .xls, dan .csv
                  </p>
                </div>
                {file && (
                  <span className="px-2.5 py-1 bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 font-mono text-[10px] rounded-lg">
                    Ukuran: {(file.size / 1024).toFixed(1)} KB
                  </span>
                )}
              </div>

              {importResultSummary && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{importResultSummary}</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: GOOGLE SHEETS LIVE SYNC */}
          {activeTab === 'GSHEETS' && (
            <div className="space-y-4">
              <div className="p-3.5 sm:p-4 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Dukungan Penuh Kode Departemen (Dept_ID D001 - D023):</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 rounded-full font-bold shrink-0">
                    Tanpa Kolom Nama Dept
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  ✅ <strong>Cukup Kode Dept_ID:</strong> Anda <em>tidak perlu</em> membuat kolom Nama Dept di Google Sheets. Sistem otomatis mengenali kode ID (misal: <code>D001</code> → Food Production 1 s/d <code>D023</code> → Legal).<br />
                  📋 <strong>Format Kolom yang Didukung:</strong> <code>ID</code> (opsional: MP023), <code>Dept_ID</code> (D001-D023), <code>Bulan</code> (1-12), <code>Tahun</code> (2025/2026), <code>Aktual_RW</code> / <code>Plan_RW</code>, <code>Aktual_OS</code> / <code>Plan_OS</code>, <code>Remarks</code>.
                </p>
              </div>

              <div className="space-y-3">
                {/* Method selector: Live Link vs Direct Paste */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteDirect(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      !showPasteDirect
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Tarik via URL Google Sheets
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPasteDirect(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      showPasteDirect
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Tempel Data Langsung (Copy-Paste)
                  </button>
                </div>

                {!showPasteDirect ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Google Sheets Share URL:
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="url"
                        value={gsheetsConfig.sheetUrl}
                        onChange={(e) =>
                          setGsheetsConfig((prev) => ({ ...prev, sheetUrl: e.target.value }))
                        }
                        placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?usp=sharing"
                        className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={gsheetsLoading || !gsheetsConfig.sheetUrl.trim()}
                        onClick={handleFetchGoogleSheets}
                        className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
                      >
                        {gsheetsLoading ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <RefreshCw className="w-4 h-4" />
                        )}
                        <span>Tarik Data</span>
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                      Pastikan tautan spreadsheet diatur ke &quot;Anyone with the link can view&quot; (Siapa saja yang memiliki link dapat melihat).
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                        Tempel Teks Baris Google Sheets (CSV / Tab-Separated):
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPastedText(`ID,Dept_ID,Bulan,Tahun,Aktual_RW,Aktual_OS,Remarks
MP023,D001,4,2025,224,127,Monthly Manpower Realization April FY 2025
MP024,D002,4,2025,146,143,Monthly Manpower Realization April FY 2025
MP025,D003,4,2025,117,44,Monthly Manpower Realization April FY 2025
MP375,D023,7,2026,6,1,"Monthly Manpower Realization (Under) vs Budget July FY 2026."`);
                        }}
                        className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer"
                      >
                        Isi Contoh Format Anda
                      </button>
                    </div>
                    <textarea
                      rows={5}
                      value={pastedText}
                      onChange={(e) => setPastedText(e.target.value)}
                      placeholder="Salin baris dari Google Sheets lalu tempel di sini...&#10;Contoh:&#10;ID,Dept_ID,Bulan,Tahun,Aktual_RW,Aktual_OS,Remarks&#10;MP023,D001,4,2025,224,127,Monthly Manpower Realization April FY 2025"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!pastedText.trim()}
                        onClick={handleParsePastedText}
                        className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Proses Teks Google Sheets</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Tipe Data:
                    </span>
                    <select
                      value={gsheetsConfig.targetType}
                      onChange={(e) => {
                        const nextType = e.target.value as any;
                        setGsheetsConfig((prev) => ({
                          ...prev,
                          targetType: nextType,
                        }));
                      }}
                      className="text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-slate-900 dark:text-slate-100"
                    >
                      <option value="ACTUAL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Realisasi Manpower (Actual)</option>
                      <option value="PLAN" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Budget Manpower (Plan)</option>
                      <option value="BOTH" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Gabungan (Plan & Actual)</option>
                    </select>
                  </div>

                  {gsheetsConfig.lastSynced && (
                    <span className="text-[11px] text-slate-400 font-mono">
                      Terakhir sinkron: {new Date(gsheetsConfig.lastSynced).toLocaleTimeString('id-ID')}
                    </span>
                  )}
                </div>

                {gsheetsError && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{gsheetsError}</span>
                  </div>
                )}

                {gsheetsSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <span>{gsheetsSuccess}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SUPABASE POSTGRESQL CLOUD DATABASE */}
          {activeTab === 'SUPABASE' && (
            <div className="space-y-4">
              <div className="p-3.5 sm:p-4 bg-blue-50/60 dark:bg-blue-950/30 rounded-2xl border border-blue-200 dark:border-blue-800/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300 font-bold text-xs">
                    <Server className="w-4 h-4 shrink-0" />
                    <span>Koneksi Supabase PostgreSQL Database</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSqlSchema((prev) => !prev)}
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showSqlSchema ? 'Tutup Script SQL' : 'Lihat Script SQL Schema'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-blue-700 dark:text-blue-400">
                  Integrasikan sistem MPCS dengan database cloud Supabase untuk penyimpanan multi-user terpusat.
                </p>
              </div>

              {showSqlSchema && (
                <div className="p-4 bg-slate-900 text-slate-100 rounded-2xl space-y-2 border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-slate-400">
                      PostgreSQL DDL (Tabel mpcs_plans, mpcs_actuals, mpcs_approvals)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-[10px] font-bold"
                    >
                      {copiedSql ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedSql ? 'Tersalin!' : 'Salin SQL'}</span>
                    </button>
                  </div>
                  <pre className="text-[10px] font-mono max-h-40 overflow-y-auto p-2 bg-slate-950 rounded-lg text-emerald-400">
                    {getSupabaseSQLSchema()}
                  </pre>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Supabase Project URL:
                  </label>
                  <input
                    type="url"
                    value={supabaseConfig.url}
                    onChange={(e) =>
                      setSupabaseConfig((prev) => ({ ...prev, url: e.target.value }))
                    }
                    placeholder="https://xyzabcdefg.supabase.co"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Supabase Anon / Service Key:
                  </label>
                  <input
                    type="password"
                    value={supabaseConfig.anonKey}
                    onChange={(e) =>
                      setSupabaseConfig((prev) => ({ ...prev, anonKey: e.target.value }))
                    }
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                  />
                </div>

                {supabaseStatusMsg && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                      supabaseStatusMsg.isError
                        ? 'bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {supabaseStatusMsg.isError ? (
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    )}
                    <span>{supabaseStatusMsg.text}</span>
                  </div>
                )}

                {/* Actions Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={supabaseLoading || !supabaseConfig.url || !supabaseConfig.anonKey}
                    onClick={handleTestSupabase}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {supabaseLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Server className="w-3.5 h-3.5" />}
                    <span>Test Koneksi</span>
                  </button>

                  <button
                    type="button"
                    disabled={supabaseLoading || !supabaseConfig.url || !supabaseConfig.anonKey}
                    onClick={handlePushSupabase}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload ke Supabase</span>
                  </button>

                  <button
                    type="button"
                    disabled={supabaseLoading || !supabaseConfig.url || !supabaseConfig.anonKey}
                    onClick={handlePullSupabase}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tarik dari Supabase</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PREVIEW TABLE (Shown when rows are parsed/fetched) */}
          {previewItems.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden space-y-2 p-3.5 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Table className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Preview Data ({previewItems.length} Baris Terbaca &bull; Target: {effectiveTargetType})
                  </h4>
                </div>
                <div className="flex items-center gap-2 text-[11px] shrink-0">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                    ✓ {validCount} Valid
                  </span>
                  {invalidCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 font-bold">
                      ⚠ {invalidCount} Invalid
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-60 overflow-x-auto overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0c1220]">
                <table className="w-full text-xs">
                  <thead className="mpcs-table-head text-white font-bold sticky top-0">
                    <tr>
                      <th className="p-2.5 text-left whitespace-nowrap">Status</th>
                      <th className="p-2.5 text-left whitespace-nowrap">Dept Code</th>
                      <th className="p-2.5 text-left whitespace-nowrap">Dept Name</th>
                      <th className="p-2.5 text-center whitespace-nowrap">Bulan</th>
                      <th className="p-2.5 text-center whitespace-nowrap">Tahun</th>
                      {effectiveTargetType === 'ACTUAL' ? (
                        <>
                          <th className="p-2.5 text-center whitespace-nowrap">Actual RW</th>
                          <th className="p-2.5 text-center whitespace-nowrap">Actual OS</th>
                          <th className="p-2.5 text-center whitespace-nowrap">Total Actual</th>
                        </>
                      ) : effectiveTargetType === 'PLAN' ? (
                        <>
                          <th className="p-2.5 text-center whitespace-nowrap">Plan RW</th>
                          <th className="p-2.5 text-center whitespace-nowrap">Plan OS</th>
                          <th className="p-2.5 text-center whitespace-nowrap">Total Plan</th>
                        </>
                      ) : (
                        <>
                          <th className="p-2.5 text-center whitespace-nowrap">Plan (RW/OS)</th>
                          <th className="p-2.5 text-center whitespace-nowrap">Actual (RW/OS)</th>
                          <th className="p-2.5 text-center whitespace-nowrap">Total</th>
                        </>
                      )}
                      <th className="p-2.5 text-left whitespace-nowrap">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewItems.slice(0, 50).map((row, idx) => {
                      const isAct = effectiveTargetType === 'ACTUAL';
                      const isPlan = effectiveTargetType === 'PLAN';
                      const rwVal = isAct ? (row.actualRW ?? 0) : (row.planRW ?? 0);
                      const osVal = isAct ? (row.actualOS ?? 0) : (row.planOS ?? 0);
                      const totalVal = rwVal + osVal;

                      return (
                        <tr
                          key={row.id || idx}
                          className={!row.isValid ? 'bg-red-50/50 dark:bg-red-950/20' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'}
                        >
                          <td className="p-2.5">
                            {row.isValid ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline" />
                            ) : (
                              <span
                                className="text-[10px] text-red-600 dark:text-red-400 font-bold flex items-center gap-1"
                                title={row.errors.join(', ')}
                              >
                                <AlertTriangle className="w-3.5 h-3.5 inline flex-shrink-0" />
                                {row.errors[0]}
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 font-mono">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                              {row.deptId}
                            </span>
                          </td>
                          <td className="p-2.5 max-w-[170px]">
                            <div className="flex flex-col">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{row.deptName}</span>
                              {row.deptName !== row.deptId && (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Mapped from {row.deptId}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5 text-center font-mono">{row.bulan}</td>
                          <td className="p-2.5 text-center font-mono">{row.tahun}</td>
                          {isAct || isPlan ? (
                            <>
                              <td className="p-2.5 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                                {rwVal}
                              </td>
                              <td className="p-2.5 text-center font-mono font-bold text-amber-600 dark:text-amber-400">
                                {osVal}
                              </td>
                              <td className="p-2.5 text-center font-mono font-extrabold text-slate-900 dark:text-slate-100">
                                {totalVal}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="p-2.5 text-center font-mono">
                                {row.planRW ?? 0} / {row.planOS ?? 0}
                              </td>
                              <td className="p-2.5 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                                {row.actualRW ?? 0} / {row.actualOS ?? 0}
                              </td>
                              <td className="p-2.5 text-center font-mono font-extrabold">
                                {(row.actualRW ?? 0) + (row.actualOS ?? 0)}
                              </td>
                            </>
                          )}
                          <td
                            className="p-2.5 text-slate-500 dark:text-slate-400 italic truncate max-w-[200px]"
                            title={row.remarks || undefined}
                          >
                            {row.remarks || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Commit Button & Cloud Status */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {validCount} data valid siap disimpan ke database sistem sebagai{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{effectiveTargetType}</strong>.
                  </span>
                  {supabaseConfig.url && supabaseConfig.anonKey ? (
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      <CloudCheck className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>Supabase Cloud DB Aktif: data yang disimpan akan otomatis tersinkronisasi ke cloud</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                      <Info className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>Supabase belum disambungkan. Data disimpan di database lokal browser.</span>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={validCount === 0 || isCommitting}
                  onClick={activeTab === 'GSHEETS' ? handleCommitGoogleSheetsImport : handleCommitFileImport}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 mpcs-accent-gradient disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isCommitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan & Menyinkronkan ke Supabase...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        Simpan {validCount} Data ({effectiveTargetType}) ke Database{' '}
                        {supabaseConfig.url && supabaseConfig.anonKey ? '& Supabase Cloud' : ''}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 flex-shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Validasi otomatis terhadap seluruh master departemen PT Ajinomoto Indonesia - PT Ajinex International, Mojokerto Factory</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer text-center shrink-0"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
