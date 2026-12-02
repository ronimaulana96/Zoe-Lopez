import React, { useMemo, useState } from 'react';
import {
  Audit5SRecord,
  Audit5SSchedule,
  SEIKOU_5S_PILLARS,
} from '../../types';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  AlertCircle,
  Clock,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  PlayCircle,
  Filter,
} from 'lucide-react';

export type ScoreTierKey = 'merah' | 'orange' | 'kuning' | 'biru' | 'hijau';

interface TierMeta {
  key: ScoreTierKey;
  label: string;
  range: string;
  color: string;
  dotClass: string;
  textClass: string;
}

export const SCORE_TIERS: TierMeta[] = [
  {
    key: 'merah',
    label: 'Merah',
    range: '(0-59)',
    color: '#EF4444',
    dotClass: 'bg-red-500',
    textClass: 'text-red-700',
  },
  {
    key: 'orange',
    label: 'Orange',
    range: '(60-69)',
    color: '#F97316',
    dotClass: 'bg-orange-500',
    textClass: 'text-orange-700',
  },
  {
    key: 'kuning',
    label: 'Kuning',
    range: '(70-79)',
    color: '#FACC15',
    dotClass: 'bg-yellow-400',
    textClass: 'text-amber-700',
  },
  {
    key: 'biru',
    label: 'Biru',
    range: '(80-89)',
    color: '#0284C7',
    dotClass: 'bg-sky-600',
    textClass: 'text-sky-700',
  },
  {
    key: 'hijau',
    label: 'Hijau',
    range: '(90-100)',
    color: '#16A34A',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
  },
];

export function getScoreTier(score: number): TierMeta {
  if (score >= 90) return SCORE_TIERS[4];
  if (score >= 80) return SCORE_TIERS[3];
  if (score >= 70) return SCORE_TIERS[2];
  if (score >= 60) return SCORE_TIERS[1];
  return SCORE_TIERS[0];
}

export interface AreaSummaryRow {
  key: string;
  areaName: string;
  deptName: string;
  picName: string;
  score: number | null;
  tier: TierMeta | null;
  statusLabel: string;
  latestRecord?: Audit5SRecord;
  pendingSchedule?: Audit5SSchedule;
}

interface Audit5SDashboardViewProps {
  records: Audit5SRecord[];
  allSchedules: Audit5SSchedule[];
  filteredSchedules: Audit5SSchedule[];
  onOpenRecordDetail: (record: Audit5SRecord) => void;
  onStartAuditFromSchedule: (schedule: Audit5SSchedule) => void;
  onNavigateTab: (
    tab: 'dashboard' | 'schedules' | 'new-audit' | 'pic5s' | 'capa' | 'records',
    capaFilter?: 'all' | 'open' | 'in_progress' | 'closed'
  ) => void;
}

export const Audit5SDashboardView: React.FC<Audit5SDashboardViewProps> = ({
  records,
  allSchedules,
  filteredSchedules,
  onOpenRecordDetail,
  onStartAuditFromSchedule,
  onNavigateTab,
}) => {
  const [chartMode, setChartMode] = useState<'tiers' | 'pillars'>('tiers');
  const [selectedTierFilter, setSelectedTierFilter] = useState<ScoreTierKey | null>(null);
  const [areaPage, setAreaPage] = useState(1);
  const areaPageSize = 5;

  // Build unified Area list (latest audit per area + pending schedules not yet audited)
  const areaData = useMemo(() => {
    const areaMap = new Map<string, AreaSummaryRow>();

    // Sort records newest first so first encounter per area is latest
    const sortedRecords = [...records].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    sortedRecords.forEach((rec) => {
      const normKey = `${rec.auditedDept.trim().toLowerCase()}::${rec.auditedArea.trim().toLowerCase()}`;
      if (!areaMap.has(normKey)) {
        const tier = getScoreTier(rec.totalScore);
        areaMap.set(normKey, {
          key: normKey,
          areaName: rec.auditedArea,
          deptName: rec.auditedDept,
          picName: rec.auditeePicName || '-',
          score: rec.totalScore,
          tier,
          statusLabel: tier.label,
          latestRecord: rec,
        });
      }
    });

    filteredSchedules.forEach((sch) => {
      if (sch.status === 'completed') return;
      const normKey = `${sch.auditedDept.trim().toLowerCase()}::${sch.auditedArea.trim().toLowerCase()}`;
      if (!areaMap.has(normKey)) {
        areaMap.set(normKey, {
          key: normKey,
          areaName: sch.auditedArea,
          deptName: sch.auditedDept,
          picName: sch.auditeePicName || '-',
          score: null,
          tier: null,
          statusLabel: 'Belum Audit',
          pendingSchedule: sch,
        });
      }
    });

    const rows = Array.from(areaMap.values()).sort((a, b) => {
      if (a.score !== null && b.score !== null) return b.score - a.score;
      if (a.score !== null) return -1;
      if (b.score !== null) return 1;
      return a.areaName.localeCompare(b.areaName);
    });

    return rows;
  }, [records, filteredSchedules]);

  // Metrics Calculation
  const stats = useMemo(() => {
    const auditedRows = areaData.filter((r) => r.score !== null);
    const pendingRows = areaData.filter((r) => r.score === null);

    const totalArea = areaData.length;
    const compliantCount = auditedRows.filter((r) => (r.score ?? 0) >= 80).length;
    const needsImprovementCount = auditedRows.filter((r) => (r.score ?? 0) < 80).length;
    const pendingCount = pendingRows.length;

    const compliantPctOfTotal =
      totalArea > 0 ? Math.round((compliantCount / totalArea) * 1000) / 10 : 0;
    const needsImpPctOfTotal =
      totalArea > 0 ? Math.round((needsImprovementCount / totalArea) * 1000) / 10 : 0;
    const compliantPctOfAudited =
      auditedRows.length > 0
        ? Math.round((compliantCount / auditedRows.length) * 1000) / 10
        : 0;

    const avgScore =
      records.length > 0
        ? Math.round(
            (records.reduce((sum, r) => sum + r.totalScore, 0) / records.length) * 10
          ) / 10
        : 0;

    // Tier breakdown for bar chart
    const tierCounts: Record<ScoreTierKey, { count: number; pct: number; avg: number }> = {
      merah: { count: 0, pct: 0, avg: 0 },
      orange: { count: 0, pct: 0, avg: 0 },
      kuning: { count: 0, pct: 0, avg: 0 },
      biru: { count: 0, pct: 0, avg: 0 },
      hijau: { count: 0, pct: 0, avg: 0 },
    };

    const tierScoreSum: Record<ScoreTierKey, number> = {
      merah: 0,
      orange: 0,
      kuning: 0,
      biru: 0,
      hijau: 0,
    };

    auditedRows.forEach((row) => {
      if (row.tier && row.score !== null) {
        tierCounts[row.tier.key].count += 1;
        tierScoreSum[row.tier.key] += row.score;
      }
    });

    SCORE_TIERS.forEach((t) => {
      const c = tierCounts[t.key].count;
      tierCounts[t.key].pct =
        auditedRows.length > 0 ? Math.round((c / auditedRows.length) * 1000) / 10 : 0;
      tierCounts[t.key].avg = c > 0 ? Math.round((tierScoreSum[t.key] / c) * 10) / 10 : 0;
    });

    // Pillar averages
    const pillarAvgs = SEIKOU_5S_PILLARS.map((p) => {
      const val =
        records.length > 0
          ? Math.round(
              (records.reduce((acc, r) => acc + (r.pillarScores[p.id] || 0), 0) /
                records.length) *
                10
            ) / 10
          : 0;
      return {
        id: p.id,
        label: p.indonesian,
        sub: p.japanese,
        color: p.color,
        score: val,
      };
    });

    // Findings & CAPA counts
    let minorCount = 0;
    let mayorKritisCount = 0;
    let closedCount = 0;
    let inProgressCount = 0;

    records.forEach((r) => {
      r.scores.forEach((s) => {
        if (!s.hasFinding) return;
        if (s.findingSeverity === 'mayor' || s.findingSeverity === 'kritis') {
          mayorKritisCount += 1;
        } else {
          minorCount += 1;
        }
        if (s.status === 'closed') {
          closedCount += 1;
        } else {
          inProgressCount += 1;
        }
      });
    });

    return {
      totalArea,
      auditedCount: auditedRows.length,
      compliantCount,
      needsImprovementCount,
      pendingCount,
      compliantPctOfTotal,
      needsImpPctOfTotal,
      compliantPctOfAudited,
      avgScore,
      tierCounts,
      pillarAvgs,
      minorCount,
      mayorKritisCount,
      closedCount,
      inProgressCount,
    };
  }, [areaData, records]);

  // Filter Area table if a tier bar was clicked
  const displayedAreas = useMemo(() => {
    if (!selectedTierFilter) return areaData;
    return areaData.filter((a) => a.tier?.key === selectedTierFilter);
  }, [areaData, selectedTierFilter]);

  const totalAreaPages = Math.max(1, Math.ceil(displayedAreas.length / areaPageSize));
  const safeAreaPage = Math.min(areaPage, totalAreaPages);
  const paginatedAreas = useMemo(() => {
    const start = (safeAreaPage - 1) * areaPageSize;
    return displayedAreas.slice(start, start + areaPageSize);
  }, [displayedAreas, safeAreaPage]);

  // Next upcoming scheduled audit for Pengingat card
  const nextSchedule = useMemo(() => {
    const upcoming = allSchedules
      .filter((s) => s.status !== 'completed')
      .sort((a, b) => new Date(a.auditDate).getTime() - new Date(b.auditDate).getTime());
    return upcoming[0] || null;
  }, [allSchedules]);

  // SVG Donut Geometry (radius = 48, circumference = 2 * Math.PI * 48 ≈ 301.59)
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    const total = stats.totalArea;
    if (total === 0) {
      return {
        compliantLen: 0,
        needsImpLen: 0,
        pendingLen: donutCircumference,
      };
    }
    const compliantLen = (stats.compliantCount / total) * donutCircumference;
    const needsImpLen = (stats.needsImprovementCount / total) * donutCircumference;
    const pendingLen = Math.max(0, donutCircumference - compliantLen - needsImpLen);
    return { compliantLen, needsImpLen, pendingLen };
  }, [stats.totalArea, stats.compliantCount, stats.needsImprovementCount, donutCircumference]);

  const formatDateIndo = (isoDate?: string) => {
    if (!isoDate) return '-';
    try {
      return new Date(`${isoDate}T00:00:00`).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return isoDate;
    }
  };

  return (
    <div className="space-y-5">
      {/* ROW 1: 4 SUMMARY KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Area */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 flex items-center gap-4">
          <div className="w-13 h-13 rounded-full bg-[#0277D4] text-white flex items-center justify-center shrink-0 shadow-xs">
            <FileText className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#0277D4] truncate">Total Area</div>
            <div className="text-2xl sm:text-3xl font-black text-[#0B2545] tabular-nums leading-tight mt-0.5">
              {stats.totalArea}
            </div>
            <div className="text-xs font-semibold text-slate-600 mt-0.5">Area</div>
          </div>
        </div>

        {/* Card 2: Area Memenuhi Standar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 flex items-center gap-4">
          <div className="w-13 h-13 rounded-full bg-[#138A4B] text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-700 truncate">Area Memenuhi Standar</div>
            <div className="text-2xl sm:text-3xl font-black text-[#0B2545] tabular-nums leading-tight mt-0.5">
              {stats.compliantCount}
            </div>
            <div className="text-xs font-bold text-[#138A4B] tabular-nums mt-0.5">
              Area ({stats.compliantPctOfTotal}%)
            </div>
          </div>
        </div>

        {/* Card 3: Perlu Perbaikan */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 flex items-center gap-4">
          <div className="w-13 h-13 rounded-full bg-[#F97316] text-white flex items-center justify-center shrink-0 shadow-xs">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-700 truncate">Perlu Perbaikan</div>
            <div className="text-2xl sm:text-3xl font-black text-[#0B2545] tabular-nums leading-tight mt-0.5">
              {stats.needsImprovementCount}
            </div>
            <div className="text-xs font-bold text-[#EA580C] tabular-nums mt-0.5">
              Area ({stats.needsImpPctOfTotal}%)
            </div>
          </div>
        </div>

        {/* Card 4: Rata-rata Skor */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 flex items-center gap-4">
          <div className="w-13 h-13 rounded-full bg-[#5B48B8] text-white flex items-center justify-center shrink-0 shadow-xs">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-700 truncate">Rata-rata Skor</div>
            <div className="text-2xl sm:text-3xl font-black text-[#0B2545] tabular-nums leading-tight mt-0.5">
              {stats.avgScore.toFixed(1)}
            </div>
            <div className="text-xs font-bold text-slate-500 tabular-nums mt-0.5">/ 100</div>
          </div>
        </div>
      </div>

      {/* ROW 2: 3-COLUMN ANALYTICS BENTO GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card A: Grafik Rekapitulasi */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#062855] text-white px-4 py-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight">Grafik Rekapitulasi</h3>
            <div className="flex items-center bg-white/10 rounded-lg p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setChartMode('tiers')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'tiers'
                    ? 'bg-white text-[#062855] font-bold'
                    : 'text-sky-100 hover:text-white'
                }`}
              >
                Kategori Skor
              </button>
              <button
                type="button"
                onClick={() => setChartMode('pillars')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'pillars'
                    ? 'bg-white text-[#062855] font-bold'
                    : 'text-sky-100 hover:text-white'
                }`}
              >
                5 Pilar 5S
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
            {chartMode === 'tiers' ? (
              <>
                <div className="relative pt-5 pb-2">
                  {/* Horizontal Gridlines & Y-Axis */}
                  <div className="flex gap-3">
                    <div className="flex flex-col justify-between h-44 text-[11px] font-semibold text-slate-400 tabular-nums text-right w-7 shrink-0 py-0.5">
                      <span>100</span>
                      <span>80</span>
                      <span>60</span>
                      <span>40</span>
                      <span>20</span>
                      <span>0</span>
                    </div>

                    <div className="relative flex-1 h-44 border-l border-b border-slate-200">
                      {/* Grid lines */}
                      {[0, 20, 40, 60, 80, 100].map((tick) => (
                        <div
                          key={tick}
                          className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                          style={{ bottom: `${tick}%` }}
                        />
                      ))}

                      {/* Bars */}
                      <div className="relative z-10 h-full grid grid-cols-5 gap-2 sm:gap-3 px-2 sm:px-3 items-end">
                        {SCORE_TIERS.map((tier) => {
                          const data = stats.tierCounts[tier.key];
                          const isSelected = selectedTierFilter === tier.key;
                          const heightPct = data.count > 0 ? Math.max(data.pct, 12) : 0;

                          return (
                            <button
                              key={tier.key}
                              type="button"
                              onClick={() => {
                                setAreaPage(1);
                                setSelectedTierFilter((prev) =>
                                  prev === tier.key ? null : tier.key
                                );
                              }}
                              title={`${tier.label} ${tier.range}: ${data.count} Area (${data.pct}%) — Klik untuk filter tabel`}
                              className={`h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none ${
                                selectedTierFilter && !isSelected ? 'opacity-45' : ''
                              }`}
                            >
                              <div className="w-full max-w-[44px] h-full bg-slate-100/70 rounded-t-md flex flex-col justify-end items-center relative overflow-visible">
                                <span
                                  className="text-[11px] font-bold text-[#0B2545] tabular-nums mb-1 transition-transform group-hover:scale-105"
                                >
                                  {data.count > 0 ? `${data.pct}%` : '0'}
                                </span>
                                {heightPct > 0 && (
                                  <div
                                    className={`w-full rounded-t-md transition-all duration-300 ${
                                      isSelected ? 'ring-2 ring-offset-1 ring-[#062855]' : ''
                                    }`}
                                    style={{
                                      height: `${heightPct}%`,
                                      backgroundColor: tier.color,
                                    }}
                                  />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* X-Axis Labels */}
                  <div className="flex gap-3 mt-2">
                    <div className="w-7 shrink-0" />
                    <div className="flex-1 grid grid-cols-5 gap-2 sm:gap-3 px-2 sm:px-3 text-center">
                      {SCORE_TIERS.map((tier) => {
                        const c = stats.tierCounts[tier.key].count;
                        return (
                          <div key={tier.key} className="leading-tight">
                            <div className="text-[11px] font-bold text-slate-800">
                              {tier.label}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {tier.range}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-400 tabular-nums">
                              {c} Area
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Klik batang kategori untuk memfilter Daftar Area</span>
                  {selectedTierFilter && (
                    <button
                      type="button"
                      onClick={() => setSelectedTierFilter(null)}
                      className="text-[#0277D4] font-bold hover:underline cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="pt-4 pb-1 flex-1 flex flex-col justify-between">
                <div className="flex gap-3">
                  <div className="flex flex-col justify-between h-44 text-[11px] font-semibold text-slate-400 tabular-nums text-right w-7 shrink-0 py-0.5">
                    <span>100</span>
                    <span>80</span>
                    <span>60</span>
                    <span>40</span>
                    <span>20</span>
                    <span>0</span>
                  </div>

                  <div className="relative flex-1 h-44 border-l border-b border-slate-200">
                    {[0, 20, 40, 60, 80, 100].map((tick) => (
                      <div
                        key={tick}
                        className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                        style={{ bottom: `${tick}%` }}
                      />
                    ))}

                    <div className="relative z-10 h-full grid grid-cols-5 gap-2 sm:gap-3 px-2 sm:px-3 items-end">
                      {stats.pillarAvgs.map((p) => (
                        <div
                          key={p.id}
                          className="h-full flex flex-col justify-end items-center"
                          title={`${p.sub} (${p.label}): ${p.score}%`}
                        >
                          <span className="text-[11px] font-bold text-[#0B2545] tabular-nums mb-1">
                            {p.score}%
                          </span>
                          <div
                            className="w-full max-w-[44px] rounded-t-md transition-all duration-300"
                            style={{
                              height: `${Math.max(p.score, 4)}%`,
                              backgroundColor: p.color,
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 mt-2">
                  <div className="w-7 shrink-0" />
                  <div className="flex-1 grid grid-cols-5 gap-2 sm:gap-3 px-2 sm:px-3 text-center">
                    {stats.pillarAvgs.map((p) => (
                      <div key={p.id} className="leading-tight">
                        <div className="text-[11px] font-bold text-slate-800">{p.sub}</div>
                        <div className="text-[10px] text-slate-500">{p.label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-2 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
                  Rata-rata skor 5 Pilar 5S dari {records.length} laporan audit
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Card B: Status Area Donut Chart */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#062855] text-white px-4 py-3">
            <h3 className="text-sm font-bold tracking-tight">Status Area</h3>
          </div>

          <div className="p-4 sm:p-5 flex-1 flex flex-col items-center justify-between gap-4">
            {/* Donut SVG */}
            <div className="relative w-38 h-38 flex items-center justify-center mt-1">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                {/* Base / Belum Audit Gray Track */}
                <circle
                  cx="60"
                  cy="60"
                  r={donutRadius}
                  fill="none"
                  stroke="#D1D5DB"
                  strokeWidth="18"
                />
                {/* Perlu Perbaikan (Orange) */}
                {donutSegments.needsImpLen > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#F97316"
                    strokeWidth="18"
                    strokeDasharray={`${donutSegments.needsImpLen} ${donutCircumference}`}
                    strokeDashoffset={-donutSegments.compliantLen}
                  />
                )}
                {/* Memenuhi Standar (Green) */}
                {donutSegments.compliantLen > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#138A4B"
                    strokeWidth="18"
                    strokeDasharray={`${donutSegments.compliantLen} ${donutCircumference}`}
                    strokeDashoffset={0}
                  />
                )}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                <span className="text-xl font-black text-[#0B2545] tabular-nums leading-none">
                  {stats.compliantPctOfTotal}%
                </span>
                <span className="text-[11px] font-semibold text-slate-600 leading-tight mt-1">
                  Memenuhi
                  <br />
                  Standar
                </span>
              </div>
            </div>

            {/* Legend */}
            <div className="w-full space-y-2 text-xs pt-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#138A4B] shrink-0" />
                  <span>Memenuhi Standar</span>
                </span>
                <span className="font-bold text-slate-800 tabular-nums">
                  ({stats.compliantCount} Area)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F97316] shrink-0" />
                  <span>Perlu Perbaikan</span>
                </span>
                <span className="font-bold text-slate-800 tabular-nums">
                  ({stats.needsImprovementCount} Area)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1] shrink-0" />
                  <span>Belum Audit</span>
                </span>
                <span className="font-bold text-slate-800 tabular-nums">
                  ({stats.pendingCount} Area)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card C: Temuan & Tindak Lanjut */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
          <div className="bg-[#062855] text-white px-4 py-3">
            <h3 className="text-sm font-bold tracking-tight">Temuan &amp; Tindak Lanjut</h3>
          </div>

          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => onNavigateTab('capa', 'all')}
                className="w-full flex items-center justify-between py-1 px-1.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#EF4444] text-white flex items-center justify-center shrink-0">
                    <AlertCircle className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#0B2545]">Temuan Minor</span>
                </span>
                <span className="text-base font-black text-[#DC2626] tabular-nums">
                  {stats.minorCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('capa', 'all')}
                className="w-full flex items-center justify-between py-1 px-1.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#0B2545]">
                    Temuan Mayor &amp; Kritis
                  </span>
                </span>
                <span className="text-base font-black text-[#D97706] tabular-nums">
                  {stats.mayorKritisCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('capa', 'closed')}
                className="w-full flex items-center justify-between py-1 px-1.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#0277D4] text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#0B2545]">
                    Sudah Ditindaklanjuti
                  </span>
                </span>
                <span className="text-base font-black text-[#138A4B] tabular-nums">
                  {stats.closedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('capa', 'open')}
                className="w-full flex items-center justify-between py-1 px-1.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#062855]/10 text-[#062855] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#0B2545]">Dalam Proses</span>
                </span>
                <span className="text-base font-black text-[#0277D4] tabular-nums">
                  {stats.inProgressCount}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('records')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0277D4] hover:bg-[#0264B5] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span>Lihat Laporan Lengkap</span>
            </button>
          </div>
        </div>
      </div>

      {/* ROW 3: DAFTAR AREA TABLE + PENGINGAT CARD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Daftar Area Table */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-[#062855] text-white px-4 py-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight">Daftar Area</h3>
            {selectedTierFilter && (
              <button
                type="button"
                onClick={() => setSelectedTierFilter(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-semibold cursor-pointer"
              >
                <Filter className="w-3 h-3" />
                <span>Filter: {SCORE_TIERS.find((t) => t.key === selectedTierFilter)?.label} ×</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[#0B2545] font-bold text-xs">
                  <th className="py-2.5 px-3.5 w-12">No</th>
                  <th className="py-2.5 px-3.5">Nama Area</th>
                  <th className="py-2.5 px-3.5">PIC 5S</th>
                  <th className="py-2.5 px-3.5 text-center w-20">Skor</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5 text-right w-28">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedAreas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      {selectedTierFilter
                        ? 'Tidak ada area pada kategori skor ini.'
                        : 'Belum ada data area pada periode yang dipilih.'}
                    </td>
                  </tr>
                ) : (
                  paginatedAreas.map((row, idx) => {
                    const globalIdx = (safeAreaPage - 1) * areaPageSize + idx + 1;
                    return (
                      <tr key={row.key} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3.5 font-semibold text-slate-600 tabular-nums">
                          {globalIdx}
                        </td>
                        <td className="py-2.5 px-3.5">
                          <div className="font-bold text-slate-900">{row.areaName}</div>
                          <div className="text-[11px] text-slate-500">{row.deptName}</div>
                        </td>
                        <td className="py-2.5 px-3.5 font-medium text-slate-800">{row.picName}</td>
                        <td className="py-2.5 px-3.5 text-center font-black text-[#0B2545] tabular-nums">
                          {row.score !== null ? row.score : '-'}
                        </td>
                        <td className="py-2.5 px-3.5">
                          {row.tier ? (
                            <span className={`inline-flex items-center gap-1.5 font-bold ${row.tier.textClass}`}>
                              <span className={`w-2.5 h-2.5 rounded-full ${row.tier.dotClass}`} />
                              <span>{row.tier.label}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
                              <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                              <span>Belum Audit</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-right">
                          {row.latestRecord ? (
                            <button
                              type="button"
                              onClick={() => onOpenRecordDetail(row.latestRecord!)}
                              className="px-3 py-1 rounded-md bg-[#0277D4] hover:bg-[#0264B5] text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Detail</span>
                            </button>
                          ) : row.pendingSchedule ? (
                            <button
                              type="button"
                              onClick={() => onStartAuditFromSchedule(row.pendingSchedule!)}
                              className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <PlayCircle className="w-3 h-3" />
                              <span>Audit</span>
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 py-2.5 bg-slate-50/60 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <div className="tabular-nums">
              {displayedAreas.length === 0
                ? 'Menampilkan 0 dari 0 data'
                : `Menampilkan ${(safeAreaPage - 1) * areaPageSize + 1} – ${Math.min(
                    safeAreaPage * areaPageSize,
                    displayedAreas.length
                  )} dari ${displayedAreas.length} data`}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeAreaPage <= 1}
                onClick={() => setAreaPage((p) => Math.max(1, p - 1))}
                className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {Array.from({ length: totalAreaPages }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setAreaPage(pageNum)}
                  className={`w-7 h-7 rounded-md text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                    pageNum === safeAreaPage
                      ? 'bg-[#0277D4] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <button
                type="button"
                disabled={safeAreaPage >= totalAreaPages}
                onClick={() => setAreaPage((p) => Math.min(totalAreaPages, p + 1))}
                className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Pengingat Card */}
        <div className="lg:col-span-4 bg-gradient-to-br from-[#EAF3FF] via-[#E2EEFE] to-[#D4E6FC] rounded-2xl border border-[#BFDBFE] p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 text-[#062855]">
                <Bell className="w-4 h-4 fill-[#062855]" />
                <h3 className="text-sm sm:text-base font-black tracking-tight">Pengingat</h3>
              </div>

              {nextSchedule ? (
                <>
                  <p className="text-xs font-medium text-slate-700">
                    Audit berikutnya dijadwalkan pada:
                  </p>
                  <div className="flex items-center gap-2 text-[#0B2545]">
                    <Calendar className="w-4 h-4 text-[#0277D4] shrink-0" />
                    <span className="text-sm font-black tabular-nums">
                      {formatDateIndo(nextSchedule.auditDate)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 leading-snug">
                    <div className="font-bold text-[#062855] truncate">{nextSchedule.auditedArea}</div>
                    <div>
                      {nextSchedule.period} · PIC: {nextSchedule.auditeePicName}
                    </div>
                  </div>
                  <div className="pt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onStartAuditFromSchedule(nextSchedule)}
                      className="px-3 py-1.5 rounded-lg bg-[#062855] hover:bg-[#0B2545] text-white text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Mulai Audit Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('schedules')}
                      className="px-3 py-1.5 rounded-lg bg-white/80 hover:bg-white text-[#062855] border border-blue-200 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Lihat Jadwal
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs font-medium text-slate-700">
                    Semua jadwal cross audit 5S saat ini telah selesai dilaksanakan.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('schedules')}
                    className="px-3 py-1.5 rounded-lg bg-[#062855] hover:bg-[#0B2545] text-white text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Kelola Jadwal Audit
                  </button>
                </>
              )}
            </div>

            {/* Clean Flat Vector Megaphone SVG matching reference */}
            <div className="hidden sm:flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 96 84"
                className="w-22 h-20 text-[#0277D4]"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M16 40C16 36.6863 18.6863 34 22 34H34L66 18V66L34 50H22C18.6863 50 16 47.3137 16 44V40Z"
                  fill="#0653A6"
                />
                <path d="M66 18L73 15V69L66 66V18Z" fill="#1D8CE0" />
                <path d="M25 50L31 68H22L17 50H25Z" fill="#04336E" />
                <path
                  d="M79 34L86 30M81 42H89M79 50L86 54"
                  stroke="#0653A6"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
