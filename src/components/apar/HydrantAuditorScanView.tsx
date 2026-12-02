import React, { useEffect, useMemo, useState } from 'react';
import {
  HydrantActivityItem,
  HydrantCellStatus,
  HydrantCheckSheet,
  DEFAULT_HYDRANT_ACTIVITIES,
} from '../../types';
import {
  subscribeHydrantActivities,
  subscribeHydrantSheets,
} from '../../services/aparHydrantSync';
import { refreshAllFromServer } from '../../services/googleSheetsClient';
import { resolveMediaDisplayUrl, openMediaInNewTab } from '../../utils/mediaUrl';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Droplets,
  Calendar,
  RefreshCw,
  ArrowLeft,
  LogIn,
  Printer,
  ShieldCheck,
  UserCheck,
  MapPin,
  Video,
  Image as ImageIcon,
  ExternalLink,
  QrCode,
} from 'lucide-react';

interface HydrantAuditorScanViewProps {
  initialMonth?: string;
  locationLabel?: string;
  isLoggedIn: boolean;
  onExitToPortal: () => void;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthIndo(ym: string): string {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const idx = parseInt(m, 10) - 1;
  return `${months[idx] || m} ${y}`;
}

function getDaysInYearMonth(ym: string): number {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!y || !m) return 31;
  return new Date(y, m, 0).getDate();
}

function isWeekendDay(ym: string, day: number): boolean {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!y || !m) return false;
  const d = new Date(y, m - 1, day);
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}

function formatDateTimeWIB(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso)) + ' WIB';
  } catch {
    return iso;
  }
}

const VIDEO_EXT_REGEX = /\.(mp4|webm|ogg|mov|m4v|3gp)(\?|$)/i;

export const HydrantAuditorScanView: React.FC<HydrantAuditorScanViewProps> = ({
  initialMonth,
  locationLabel,
  isLoggedIn,
  onExitToPortal,
}) => {
  const [sheets, setSheets] = useState<HydrantCheckSheet[]>([]);
  const [masterActivities, setMasterActivities] = useState<HydrantActivityItem[]>(
    DEFAULT_HYDRANT_ACTIVITIES
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => initialMonth || getCurrentYearMonth()
  );
  const [isRefreshing, setIsRefreshing] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>(() => new Date().toISOString());

  useEffect(() => {
    const unsubSheets = subscribeHydrantSheets(setSheets);
    const unsubActs = subscribeHydrantActivities(setMasterActivities);

    refreshAllFromServer(true)
      .catch(console.error)
      .finally(() => {
        setIsRefreshing(false);
        setLastRefreshedAt(new Date().toISOString());
      });

    return () => {
      unsubSheets();
      unsubActs();
    };
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshAllFromServer(true);
      setLastRefreshedAt(new Date().toISOString());
    } finally {
      setIsRefreshing(false);
    }
  };

  const monthOptions = useMemo(() => {
    const cur = getCurrentYearMonth();
    const set = new Set<string>([cur, selectedMonth, ...sheets.map((s) => s.month)]);
    return Array.from(set)
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a));
  }, [sheets, selectedMonth]);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.month === selectedMonth) || null,
    [sheets, selectedMonth]
  );

  const activities = useMemo(() => {
    if (activeSheet?.activities && activeSheet.activities.length > 0) {
      return activeSheet.activities;
    }
    return masterActivities;
  }, [activeSheet, masterActivities]);

  const daysInMonth = useMemo(() => getDaysInYearMonth(selectedMonth), [selectedMonth]);
  const dayNumbers = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth]
  );

  const mediaList = useMemo(() => {
    if (!activeSheet) return [];
    if (Array.isArray(activeSheet.mediaUrls) && activeSheet.mediaUrls.length > 0) {
      return activeSheet.mediaUrls.filter((u) => typeof u === 'string' && u.trim() !== '');
    }
    if (activeSheet.photoUrl && activeSheet.photoUrl.trim() !== '') {
      return [activeSheet.photoUrl.trim()];
    }
    return [];
  }, [activeSheet]);

  const auditSummary = useMemo(() => {
    let okCount = 0;
    let issueCount = 0;
    let naCount = 0;
    const checkedDaysSet = new Set<number>();

    if (activeSheet) {
      activities.forEach((act) => {
        const row = activeSheet.entries?.[act.id] || {};
        Object.entries(row).forEach(([dayKey, status]) => {
          const dayNum = parseInt(dayKey, 10);
          if (status === 'ok') {
            okCount++;
            if (!Number.isNaN(dayNum)) checkedDaysSet.add(dayNum);
          } else if (status === 'issue') {
            issueCount++;
            if (!Number.isNaN(dayNum)) checkedDaysSet.add(dayNum);
          } else if (status === 'na') {
            naCount++;
          }
        });
      });
    }

    const checkedDays = Array.from(checkedDaysSet).sort((a, b) => a - b);
    const lastCheckedDay = checkedDays.length > 0 ? checkedDays[checkedDays.length - 1] : null;
    const hasPelaksanaCheck = okCount > 0 || issueCount > 0;
    const isVerified = Boolean(
      activeSheet?.pemeriksaVerifiedAt || activeSheet?.pemeriksaSignatureUrl
    );

    let state: 'verified' | 'checked_pending_verify' | 'issue' | 'unchecked' = 'unchecked';
    if (issueCount > 0) {
      state = 'issue';
    } else if (hasPelaksanaCheck && isVerified) {
      state = 'verified';
    } else if (hasPelaksanaCheck) {
      state = 'checked_pending_verify';
    } else {
      state = 'unchecked';
    }

    return {
      okCount,
      issueCount,
      naCount,
      checkedDays,
      lastCheckedDay,
      hasPelaksanaCheck,
      isVerified,
      state,
    };
  }, [activeSheet, activities]);

  const resolvedLocation =
    locationLabel?.trim() || 'Area Pompa Hydrant Utama — PT Seikou Seat Cover';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-12">
      {/* Top Official Header */}
      <header className="no-print bg-[#0B2545] text-white sticky top-0 z-30 shadow-md border-b border-blue-950">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-black tracking-wide uppercase">
                  Audit Check Sheet Hydrant
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#0B2545] text-[10px] font-black uppercase">
                  P2K3 - HRGA DEPT
                </span>
              </div>
              <p className="text-[11px] text-sky-200 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>{resolvedLocation}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Memuat...' : 'Perbarui'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold hidden sm:flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={onExitToPortal}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              {isLoggedIn ? (
                <>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Portal</span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Login Portal</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-5">
        {/* Month Selector Bar */}
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Calendar className="w-4 h-4 text-[#0B2545]" />
            <span className="text-xs font-bold text-slate-700">Periode Check Sheet:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-black text-[#0B2545]"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthIndo(m)}{' '}
                  {sheets.some((s) => s.month === m) ? '(Ada Data)' : '(Belum Diisi)'}
                </option>
              ))}
            </select>
          </div>

          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Data dicek: {formatDateTimeWIB(lastRefreshedAt)}</span>
          </div>
        </div>

        {/* Big Clear Auditor Status Banner */}
        {auditSummary.state === 'verified' && (
          <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-emerald-700">
                  Status Pemeriksaan Bulan {formatMonthIndo(selectedMonth)}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-emerald-950 mt-0.5">
                  SUDAH DIPERIKSA &amp; TERVERIFIKASI
                </h2>
                <p className="text-xs text-emerald-800 mt-1">
                  Petugas Pelaksana (<strong>{activeSheet?.petugasName || '-'}</strong>) telah mengisi{' '}
                  <strong>{auditSummary.okCount}</strong> item pemeriksaan dan sudah diverifikasi oleh
                  Pemeriksa (<strong>{activeSheet?.pemeriksaVerifiedBy || activeSheet?.pemeriksaName || '-'}</strong>).
                </p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black text-center shrink-0">
              LAYAK / TERPANTAU
            </div>
          </div>
        )}

        {auditSummary.state === 'checked_pending_verify' && (
          <div className="rounded-2xl border-2 border-sky-500 bg-sky-50 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-7 h-7" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-sky-700">
                  Status Pemeriksaan Bulan {formatMonthIndo(selectedMonth)}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-sky-950 mt-0.5">
                  SUDAH DIPERIKSA PELAKSANA (MENUNGGU VERIFIKASI PEMERIKSA)
                </h2>
                <p className="text-xs text-sky-900 mt-1">
                  Pelaksana (<strong>{activeSheet?.petugasName || '-'}</strong>) telah melakukan{' '}
                  <strong>{auditSummary.okCount}</strong> checklist pemeriksaan pada bulan ini, namun
                  paraf/verifikasi Pemeriksa (<strong>{activeSheet?.pemeriksaName || '-'}</strong>)
                  belum tercatat.
                </p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-black text-center shrink-0">
              SUDAH DICEK PELAKSANA
            </div>
          </div>
        )}

        {auditSummary.state === 'issue' && (
          <div className="rounded-2xl border-2 border-amber-500 bg-amber-50 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-amber-800">
                  Status Pemeriksaan Bulan {formatMonthIndo(selectedMonth)}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-amber-950 mt-0.5">
                  SUDAH DIPERIKSA — ADA TEMUAN PERLU PERBAIKAN
                </h2>
                <p className="text-xs text-amber-900 mt-1">
                  Tercatat <strong>{auditSummary.issueCount}</strong> temuan abnormal (✕) dan{' '}
                  <strong>{auditSummary.okCount}</strong> item baik (✓) oleh Pelaksana{' '}
                  <strong>{activeSheet?.petugasName || '-'}</strong>.
                </p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-black text-center shrink-0">
              {auditSummary.issueCount} TEMUAN
            </div>
          </div>
        )}

        {auditSummary.state === 'unchecked' && (
          <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                <XCircle className="w-7 h-7" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-rose-700">
                  Status Pemeriksaan Bulan {formatMonthIndo(selectedMonth)}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-rose-950 mt-0.5">
                  BELUM DIPERIKSA BULAN INI
                </h2>
                <p className="text-xs text-rose-900 mt-1">
                  Belum ada catatan pemeriksaan Hydrant yang diisi oleh Petugas / Pelaksana untuk
                  periode <strong>{formatMonthIndo(selectedMonth)}</strong>.
                </p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-black text-center shrink-0">
              BELUM ADA PEMERIKSAAN
            </div>
          </div>
        )}

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Pelaksana / Petugas</div>
            <div className="text-sm font-black text-[#0B2545] mt-1">
              {activeSheet?.petugasName || 'Belum tercatat'}
            </div>
            <div className="text-[11px] mt-1 text-slate-600">
              {activeSheet?.pelaksanaSignatureUrl ? (
                <span className="text-emerald-700 font-bold">✓ Paraf Pelaksana Terisi</span>
              ) : (
                <span>Belum ada paraf pelaksana</span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Pemeriksa (P2K3/HRGA)</div>
            <div className="text-sm font-black text-[#0B2545] mt-1">
              {activeSheet?.pemeriksaVerifiedBy || activeSheet?.pemeriksaName || 'Belum tercatat'}
            </div>
            <div className="text-[11px] mt-1 text-slate-600">
              {auditSummary.isVerified ? (
                <span className="text-emerald-700 font-bold">
                  ✓ Diverifikasi {formatDateTimeWIB(activeSheet?.pemeriksaVerifiedAt)}
                </span>
              ) : (
                <span className="text-amber-700 font-semibold">Menunggu verifikasi Pemeriksa</span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Tanggal Terakhir Diperiksa
            </div>
            <div className="text-sm font-black text-[#0B2545] mt-1">
              {auditSummary.lastCheckedDay
                ? `Tanggal ${auditSummary.lastCheckedDay} ${formatMonthIndo(selectedMonth)}`
                : 'Belum diperiksa'}
            </div>
            <div className="text-[11px] mt-1 text-slate-600 truncate">
              {auditSummary.checkedDays.length > 0
                ? `Tgl terisi: ${auditSummary.checkedDays.join(', ')}`
                : 'Belum ada tanggal dicentang'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Update Terakhir Database
            </div>
            <div className="text-sm font-black text-[#0B2545] mt-1">
              {activeSheet ? formatDateTimeWIB(activeSheet.updatedAt) : '-'}
            </div>
            <div className="text-[11px] mt-1 text-slate-600">
              {mediaList.length > 0
                ? `${mediaList.length} lampiran foto/video tersimpan`
                : 'Belum ada lampiran dokumentasi'}
            </div>
          </div>
        </div>

        {/* Full Read-Only Check Sheet Table */}
        <div className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-[#0B2545] via-[#0F315C] to-[#0B2545] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Droplets className="w-5 h-5 text-sky-300" />
              <div>
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wide">
                  CHECK SHEET HYDRANT — {formatMonthIndo(selectedMonth)}
                </h3>
                <p className="text-[11px] text-sky-200">
                  PT Seikou Seat Cover &bull; {activeSheet?.departmentLabel || 'P2K3 - HRGA DEPT'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold">
                {auditSummary.okCount} Selesai (✓)
              </span>
              {auditSummary.issueCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-400/50 text-rose-100 font-bold">
                  {auditSummary.issueCount} Temuan (✕)
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                  <th
                    rowSpan={2}
                    className="py-2.5 px-2.5 border-r border-slate-300 text-center font-black w-10 sticky left-0 bg-slate-100 z-10"
                  >
                    NO
                  </th>
                  <th
                    rowSpan={2}
                    className="py-2.5 px-3 border-r border-slate-300 text-left font-black min-w-[230px] sticky left-10 bg-slate-100 z-10"
                  >
                    JENIS KEGIATAN
                  </th>
                  <th
                    rowSpan={2}
                    className="py-2.5 px-2.5 border-r border-slate-300 text-center font-black min-w-[95px]"
                  >
                    PERIODE
                  </th>
                  <th
                    colSpan={daysInMonth}
                    className="py-1.5 px-2 border-b border-slate-300 text-center font-black bg-amber-50"
                  >
                    Tanggal
                  </th>
                </tr>
                <tr className="border-b border-slate-300">
                  {dayNumbers.map((d) => {
                    const weekend = isWeekendDay(selectedMonth, d);
                    return (
                      <th
                        key={d}
                        className={`py-1.5 px-1 border-r border-slate-300 text-center font-bold min-w-[28px] text-[11px] ${
                          weekend ? 'bg-orange-100 text-orange-950' : 'bg-amber-100 text-amber-950'
                        }`}
                      >
                        {d}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {activities.map((act, idx) => (
                  <tr
                    key={act.id}
                    className="border-b border-slate-200 hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-2.5 px-2.5 border-r border-slate-300 text-center font-bold text-slate-700 sticky left-0 bg-white z-10">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-300 font-semibold text-slate-900 sticky left-10 bg-white z-10">
                      {act.name}
                    </td>
                    <td className="py-2.5 px-2.5 border-r border-slate-300 text-center text-slate-600 font-medium">
                      {act.period}
                    </td>
                    {dayNumbers.map((d) => {
                      const status = (activeSheet?.entries?.[act.id]?.[String(d)] || '') as HydrantCellStatus;
                      const weekend = isWeekendDay(selectedMonth, d);
                      return (
                        <td
                          key={d}
                          className={`p-0 border-r border-slate-200 text-center align-middle h-9 font-black text-xs ${
                            weekend ? 'bg-orange-50/80' : 'bg-white'
                          } ${
                            status === 'ok'
                              ? 'text-emerald-700'
                              : status === 'issue'
                              ? 'text-rose-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {status === 'ok' ? '✓' : status === 'issue' ? '✕' : status === 'na' ? '-' : ''}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                <tr className="border-b border-slate-300 bg-slate-50 text-xs">
                  <td className="py-2 px-2.5 border-r border-slate-300 sticky left-0 bg-slate-50 z-10" />
                  <td className="py-2 px-3 border-r border-slate-300 font-bold text-slate-800 sticky left-10 bg-slate-50 z-10">
                    Pelaksana : {activeSheet?.petugasName || '-'}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-center text-[10px] text-slate-500">
                    Petugas
                  </td>
                  <td colSpan={daysInMonth} className="px-3 py-2 text-[11px] text-slate-600">
                    {activeSheet?.pelaksanaSignatureUrl
                      ? '✓ Paraf Digital Pelaksana Tersimpan'
                      : 'Belum ada paraf digital pelaksana'}
                  </td>
                </tr>

                <tr className="border-b border-slate-300 bg-slate-50 text-xs">
                  <td className="py-2 px-2.5 border-r border-slate-300 sticky left-0 bg-slate-50 z-10" />
                  <td className="py-2 px-3 border-r border-slate-300 font-bold text-slate-800 sticky left-10 bg-slate-50 z-10">
                    Pemeriksa : {activeSheet?.pemeriksaName || '-'}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-center text-[10px] text-slate-500">
                    P2K3/HRGA
                  </td>
                  <td colSpan={daysInMonth} className="px-3 py-2 text-[11px] text-slate-600">
                    {auditSummary.isVerified
                      ? `✓ Diverifikasi oleh ${activeSheet?.pemeriksaVerifiedBy || activeSheet?.pemeriksaName}`
                      : 'Menunggu verifikasi Pemeriksa'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Documentation Media, Notes & Signatures */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wide text-[#0B2545] mb-1.5">
                Catatan Keluhan / Masukan / Kondisi Lapangan
              </h4>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 min-h-[64px]">
                {activeSheet?.notes?.trim() || 'Tidak ada catatan keluhan / temuan khusus.'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div className="text-[11px] font-bold text-slate-600 mb-1">
                  Paraf Pelaksana ({activeSheet?.petugasName || '-'})
                </div>
                {activeSheet?.pelaksanaSignatureUrl ? (
                  <img
                    src={activeSheet.pelaksanaSignatureUrl}
                    alt="Paraf Pelaksana"
                    className="h-14 mx-auto object-contain bg-white rounded border border-slate-200 p-1"
                  />
                ) : (
                  <div className="h-14 flex items-center justify-center text-[11px] text-slate-400 italic">
                    Belum diparaf
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div className="text-[11px] font-bold text-slate-600 mb-1">
                  Paraf Pemeriksa ({activeSheet?.pemeriksaName || '-'})
                </div>
                {activeSheet?.pemeriksaSignatureUrl ? (
                  <img
                    src={activeSheet.pemeriksaSignatureUrl}
                    alt="Paraf Pemeriksa"
                    className="h-14 mx-auto object-contain bg-white rounded border border-slate-200 p-1"
                  />
                ) : (
                  <div className="h-14 flex items-center justify-center text-[11px] text-slate-400 italic">
                    Belum diparaf
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wide text-[#0B2545] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Bukti Dokumentasi Foto &amp; Video Mesin Hydrant</span>
              </h4>
              <span className="text-[11px] font-bold text-slate-500">
                {mediaList.length} file
              </span>
            </div>

            {mediaList.length === 0 ? (
              <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-center text-xs font-semibold text-rose-700">
                Belum ada dokumentasi foto atau video yang diunggah untuk periode ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mediaList.map((url, idx) => {
                  const displayUrl = resolveMediaDisplayUrl(url);
                  const isVideo =
                    url.startsWith('data:video/') || VIDEO_EXT_REGEX.test(url);
                  return (
                    <div
                      key={`${idx}-${url.slice(0, 24)}`}
                      className="p-2 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                    >
                      {isVideo ? (
                        <video
                          src={displayUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-48 rounded-lg bg-black border border-slate-300"
                        />
                      ) : (
                        <img
                          src={displayUrl}
                          alt={`Dokumentasi Hydrant ${idx + 1}`}
                          className="w-full h-40 object-cover rounded-lg border border-slate-200 bg-white"
                        />
                      )}
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-700 flex items-center gap-1">
                          {isVideo ? (
                            <Video className="w-3.5 h-3.5 text-sky-600" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span>
                            {isVideo ? `Video #${idx + 1}` : `Foto #${idx + 1}`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openMediaInNewTab(url)}
                          className="text-sky-600 hover:text-sky-800 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <span>Buka</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
