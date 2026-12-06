import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ClipboardList,
  Users,
  Plus,
  Copy,
  Search,
  Eye,
  Edit2,
  Trash2,
  Calendar,
  Building2,
  FileSpreadsheet,
  Download,
  AlertCircle,
  FileUp,
  RotateCw,
} from 'lucide-react';
import { PlanRecord, ActualRecord, User, CompanyFilter } from '../types';
import { DEPARTMENTS, COMPANIES } from '../data/initialData';
import { FISCAL_MONTH_LABELS, fiscalToCalendarMonth } from '../utils/fiscal';
import { pageContainerVariants, staggerItemVariants } from '../utils/motion';
import { usePreferences } from '../contexts/AppPreferencesContext';

interface TableViewProps {
  type: 'PLAN' | 'ACTUAL';
  user: User | null;
  plans: PlanRecord[];
  actuals: ActualRecord[];
  onOpenAddModal: () => void;
  onOpenDuplicateModal: () => void;
  onOpenImportModal?: (type: 'PLAN' | 'ACTUAL') => void;
  onOpenEditModal: (record: { id: string; deptId: string; bulan?: number; tahun?: number; rw: number; os: number; remarks: string }) => void;
  onDeleteRecord: (type: 'PLAN' | 'ACTUAL', id: string) => void;
  onPreviewRecord: (record: { deptId: string; deptName: string; rw: number; os: number; remarks: string }) => void;
  onRefresh?: () => void;
  selectedFiscalMonth: number | 'ALL';
  selectedYear: number;
  onChangeFiscalMonth: (m: number | 'ALL') => void;
  onChangeYear: (y: number) => void;
}

export const TableView: React.FC<TableViewProps> = ({
  type,
  user,
  plans,
  actuals,
  onOpenAddModal,
  onOpenDuplicateModal,
  onOpenImportModal,
  onOpenEditModal,
  onDeleteRecord,
  onPreviewRecord,
  onRefresh,
  selectedFiscalMonth,
  selectedYear,
  onChangeFiscalMonth,
  onChangeYear,
}) => {
  const { t, language, formatFiscalMonth } = usePreferences();
  const [selectedCompany, setSelectedCompany] = useState<CompanyFilter>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const rowsPerPage = 10;

  const handleRefreshClick = async () => {
    if (!onRefresh) return;
    setIsRefreshing(true);
    try {
      await Promise.resolve(onRefresh());
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const isAdminOrHR = user?.role === 'ADMIN' || user?.role === 'HR1';
  const isDeptUser = user?.role === 'USER';

  const { deptMap, companyMap } = useMemo(() => {
    const dMap: Record<string, string> = {};
    const cMap: Record<string, string> = {};
    DEPARTMENTS.forEach((d) => {
      dMap[d.id] = d.name;
      cMap[d.id] = d.company;
    });
    return { deptMap: dMap, companyMap: cMap };
  }, []);

  const rawList = Array.isArray(type === 'PLAN' ? plans : actuals) ? (type === 'PLAN' ? plans : actuals) : [];

  const filtered = useMemo(() => {
    const calMonth = selectedFiscalMonth === 'ALL' ? null : fiscalToCalendarMonth(selectedFiscalMonth);

    return rawList.filter((item) => {
      if (!item) return false;
      if (isDeptUser && user?.deptId && item.deptId !== user.deptId) return false;
      if (selectedCompany !== 'ALL') {
        const comp = item.company || companyMap[item.deptId];
        if (comp !== selectedCompany) return false;
      }
      if (calMonth !== null && Number(item.bulan) !== calMonth) return false;
      if (Number(item.tahun) !== Number(selectedYear)) return false;

      const dName = deptMap[item.deptId] || item.deptId || '';
      if (search && !dName.toLowerCase().includes(search.toLowerCase()) && !(item.deptId || '').toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [rawList, selectedFiscalMonth, selectedYear, selectedCompany, isDeptUser, user, deptMap, companyMap, search]);

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
  const paginated = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const title = type === 'PLAN' ? t('table.planTitle') : t('table.actualTitle');
  const subtitle = type === 'PLAN' ? t('table.planSubtitle') : t('table.actualSubtitle');

  return (
    <motion.div
      variants={pageContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5"
    >
      {/* Top Header Card */}
      <motion.div
        variants={staggerItemVariants}
        className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3.5 sm:gap-4 mpcs-surface p-4 sm:p-5 rounded-2xl sm:rounded-3xl border shadow-xs"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl mpcs-accent-gradient text-white flex items-center justify-center shadow-md shrink-0">
            {type === 'PLAN' ? <ClipboardList className="w-5 h-5 sm:w-6 sm:h-6" /> : <Users className="w-5 h-5 sm:w-6 sm:h-6" />}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 truncate">{title}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
        </div>

        {/* Filter & Action Controls (2-Tier Responsive Stack) */}
        <div className="flex flex-col items-stretch xl:items-end gap-2 w-full xl:w-auto min-w-0">
          {/* Tier 1: Period & Company Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2">
            {/* Company Select */}
            <div className="col-span-2 sm:col-span-1 min-w-0 flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/90 rounded-xl text-xs shadow-2xs transition-colors focus-within:ring-2 focus-within:ring-[var(--mpcs-accent-border)] focus-within:border-[var(--mpcs-accent)]">
              <Building2 className="w-3.5 h-3.5 mpcs-accent-text shrink-0" />
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-400 hidden sm:inline shrink-0">{t('dashboard.filterCompany')}</span>
                <select
                  value={selectedCompany}
                  disabled={isDeptUser}
                  onChange={(e) => {
                    setSelectedCompany(e.target.value as CompanyFilter);
                    setPage(1);
                  }}
                  className="w-full min-w-0 truncate bg-transparent font-bold text-slate-900 dark:text-slate-100 outline-none cursor-pointer pr-1 text-xs disabled:cursor-not-allowed disabled:opacity-80"
                  aria-label={t('dashboard.filterCompany')}
                >
                  <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold py-1">
                    {t('dashboard.allCompaniesShort')}
                  </option>
                  {COMPANIES.map((comp) => (
                    <option key={comp} value={comp} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold py-1">
                      {comp} ({comp === 'PT Ajinex International' ? '5 Dept' : '18 Dept'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Fiscal Month Select */}
            <div className="col-span-1 min-w-0 flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/90 rounded-xl text-xs shadow-2xs transition-colors focus-within:ring-2 focus-within:ring-[var(--mpcs-accent-border)] focus-within:border-[var(--mpcs-accent)]">
              <Calendar className="w-3.5 h-3.5 mpcs-accent-text shrink-0" />
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-400 hidden sm:inline shrink-0">{t('dashboard.filterMonth')}</span>
                <select
                  value={selectedFiscalMonth}
                  onChange={(e) => {
                    onChangeFiscalMonth(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value));
                    setPage(1);
                  }}
                  className="w-full min-w-0 truncate bg-transparent font-bold text-slate-900 dark:text-slate-100 outline-none cursor-pointer pr-1 text-xs"
                  aria-label={t('dashboard.filterMonth')}
                >
                  <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold py-1">
                    {t('dashboard.allMonths')}
                  </option>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold py-1">
                      {formatFiscalMonth(i + 1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Year Select */}
            <div className="col-span-1 min-w-0 flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/90 rounded-xl text-xs shadow-2xs transition-colors focus-within:ring-2 focus-within:ring-[var(--mpcs-accent-border)] focus-within:border-[var(--mpcs-accent)]">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-400 hidden sm:inline shrink-0">{t('dashboard.filterYear')}</span>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    onChangeYear(Number(e.target.value));
                    setPage(1);
                  }}
                  className="w-full min-w-0 truncate bg-transparent font-bold text-slate-900 dark:text-slate-100 outline-none cursor-pointer pr-1 text-xs"
                  aria-label={t('dashboard.filterYear')}
                >
                  {[2024, 2025, 2026, 2027, 2028].map((y) => (
                    <option key={y} value={y} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold py-1">
                      {t('dashboard.yearPrefix')} {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Tier 2: Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto xl:justify-end">
            {/* Refresh Action */}
            {onRefresh && (
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={handleRefreshClick}
                disabled={isRefreshing}
                className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-70 shadow-2xs"
                title="Refresh database real-time (Shortcut: R)"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin mpcs-accent-text' : ''}`} />
                <span className="hidden sm:inline">{isRefreshing ? t('dashboard.refreshing') : t('dashboard.refresh')}</span>
              </motion.button>
            )}

            {isAdminOrHR && (
              <>
                {/* Import & Integrasi - Khusus Kewenangan Admin Master */}
                {user?.role === 'ADMIN' && onOpenImportModal && (
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => onOpenImportModal(type)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    title={
                      language === 'en'
                        ? 'Import data from Excel, Google Sheets, or Supabase Database'
                        : 'Import data dari Excel, Google Sheets, atau Supabase Database'
                    }
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {language === 'en' ? 'Import & Integration' : 'Import & Integrasi'}
                    </span>
                  </motion.button>
                )}

                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={onOpenDuplicateModal}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  title={
                    language === 'en'
                      ? 'Duplicate data to the next month'
                      : 'Duplikasi data ke bulan berikutnya'
                  }
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{language === 'en' ? 'Duplicate' : 'Duplikasi'}</span>
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={onOpenAddModal}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 mpcs-accent-gradient text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{language === 'en' ? 'Add Data (n)' : 'Tambah Data (n)'}</span>
                </motion.button>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* Main Table Card */}
      <motion.div
        variants={staggerItemVariants}
        className="bg-white dark:bg-[#0c1220] p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {language === 'en'
                ? type === 'PLAN'
                  ? 'Manpower Budget Data'
                  : 'Manpower Realization Data'
                : type === 'PLAN'
                ? 'Data Budget Manpower'
                : 'Data Realisasi Manpower'}
            </h3>
            <span className="text-xs text-slate-400">
              {language === 'en'
                ? `Total rows found: ${filtered.length}`
                : `Total baris ditemukan: ${filtered.length}`}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={language === 'en' ? 'Search Department...' : 'Cari Departemen...'}
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--mpcs-accent)]"
            />
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
          <table className="w-full text-xs">
            <thead className="mpcs-table-head text-white font-bold">
              <tr>
                <th className="p-3 text-left whitespace-nowrap">{language === 'en' ? 'Department' : 'Departemen'}</th>
                <th className="p-3 text-center whitespace-nowrap">Regular Worker (RW)</th>
                <th className="p-3 text-center whitespace-nowrap">Outsource (OS)</th>
                <th className="p-3 text-center whitespace-nowrap">{language === 'en' ? 'Total Headcount' : 'Total Tenaga Kerja'}</th>
                <th className="p-3 text-left whitespace-nowrap">{language === 'en' ? 'Remarks' : 'Catatan'}</th>
                <th className="p-3 text-center whitespace-nowrap">{language === 'en' ? 'Actions' : 'Aksi'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    {language === 'en' ? 'No records match the current filter.' : 'Tidak ada data yang sesuai filter.'}
                  </td>
                </tr>
              ) : (
                paginated.map((item: any) => {
                  const rw = type === 'PLAN' ? item.planRW : item.actualRW;
                  const os = type === 'PLAN' ? item.planOS : item.actualOS;
                  const total = rw + os;
                  const deptName = deptMap[item.deptId] || item.deptId;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{deptName}</span>
                          {companyMap[item.deptId] && (
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded-full font-semibold ${
                                companyMap[item.deptId] === 'PT Ajinex International'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300'
                              }`}
                            >
                              {companyMap[item.deptId] === 'PT Ajinex International' ? 'NEX' : 'Ajinomoto'}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {language === 'en'
                            ? `${item.deptId} • Period: Month ${item.bulan} • Year ${item.tahun}`
                            : `${item.deptId} • Periode: Bulan ${item.bulan} • Tahun ${item.tahun}`}
                        </span>
                      </td>
                      <td className="p-3 text-center font-mono font-medium">{rw}</td>
                      <td className="p-3 text-center font-mono font-medium">{os}</td>
                      <td className="p-3 text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                        {total}
                      </td>
                      <td
                        className="p-3 text-slate-600 dark:text-slate-400 max-w-xs truncate cursor-help"
                        title={item.remarks || undefined}
                      >
                        {item.remarks || '-'}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewRecord({
                                deptId: item.deptId,
                                deptName,
                                rw,
                                os,
                                remarks: item.remarks || '',
                              })
                            }
                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition-colors"
                            title={language === 'en' ? 'Preview Details' : 'Pratinjau Detail'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {(isAdminOrHR || (isDeptUser && type === 'ACTUAL')) && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenEditModal({
                                  id: item.id,
                                  deptId: item.deptId,
                                  bulan: item.bulan,
                                  tahun: item.tahun,
                                  rw,
                                  os,
                                  remarks: item.remarks || '',
                                })
                              }
                              className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 hover:bg-amber-100 transition-colors"
                              title={
                                isDeptUser
                                  ? language === 'en'
                                    ? 'Submit Actual Change Request'
                                    : 'Ajukan Perubahan Realisasi'
                                  : language === 'en'
                                  ? 'Edit Data'
                                  : 'Edit Data'
                              }
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdminOrHR && (
                            <button
                              type="button"
                              onClick={() => {
                                const msg =
                                  language === 'en'
                                    ? `Delete record for ${deptName} (${item.id})?`
                                    : `Hapus data ${deptName} (${item.id})?`;
                                if (confirm(msg)) {
                                  onDeleteRecord(type, item.id);
                                }
                              }}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 hover:bg-red-100 transition-colors"
                              title={language === 'en' ? 'Delete Data' : 'Hapus Data'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-500 pt-2">
            <span>
              {language === 'en' ? `Page ${page} of ${totalPages}` : `Halaman ${page} dari ${totalPages}`}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer font-semibold"
              >
                {language === 'en' ? 'Prev' : 'Sebelumnya'}
              </button>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer font-semibold"
              >
                {language === 'en' ? 'Next' : 'Berikutnya'}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};
