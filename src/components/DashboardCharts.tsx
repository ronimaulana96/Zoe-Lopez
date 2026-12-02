import React, { useState, useMemo } from 'react';
import { RequestItem, RequestCategory, User, Vehicle } from '../types';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend
} from 'recharts';
import {
  TrendingUp,
  PieChart as PieIcon,
  BarChart3,
  Calendar,
  Layers,
  CheckCircle2,
  Clock,
  XCircle,
  Palmtree,
  Milk,
  Paperclip,
  Car,
  Pill,
  ChevronRight,
  Info
} from 'lucide-react';

interface DashboardChartsProps {
  requests: RequestItem[];
  allUsers: User[];
  allVehicles: Vehicle[];
  isAdmin: boolean;
  onOpenNewRequest: (cat: RequestCategory) => void;
  onGoToRequests: () => void;
}

const CATEGORY_COLORS: Record<string, { fill: string; stroke: string; label: string; icon: React.ElementType; bg: string; text: string }> = {
  cuti: { fill: '#F59E0B', stroke: '#D97706', label: 'Cuti Tahunan & Izin', icon: Palmtree, bg: 'bg-amber-50', text: 'text-amber-700' },
  susu: { fill: '#0284C7', stroke: '#0369A1', label: 'Permintaan Susu K3', icon: Milk, bg: 'bg-sky-50', text: 'text-sky-700' },
  atk: { fill: '#10B981', stroke: '#059669', label: 'Pengajuan ATK & Tool', icon: Paperclip, bg: 'bg-emerald-50', text: 'text-emerald-700' },
  kendaraan: { fill: '#6366F1', stroke: '#4F46E5', label: 'Booking Kendaraan', icon: Car, bg: 'bg-indigo-50', text: 'text-indigo-700' },
  obat: { fill: '#F43F5E', stroke: '#E11D48', label: 'Permintaan Obat P3K', icon: Pill, bg: 'bg-rose-50', text: 'text-rose-700' },
  lembur: { fill: '#8B5CF6', stroke: '#7C3AED', label: 'Surat Lembur (SPL)', icon: Clock, bg: 'bg-purple-50', text: 'text-purple-700' },
};

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  requests,
  allUsers,
  allVehicles,
  isAdmin,
  onOpenNewRequest,
  onGoToRequests,
}) => {
  const [timeRange, setTimeRange] = useState<'all' | '30d' | '7d' | '1d'>('all');
  const [activeTab, setActiveTab] = useState<'dept' | 'services'>('dept');
  const [activeCategoryIndex, setActiveCategoryIndex] = useState<number | null>(null);

  // Filter requests based on time range
  const filteredRequests = useMemo(() => {
    if (timeRange === 'all') return requests;

    const now = new Date().getTime();
    let msLimit = 30 * 24 * 60 * 60 * 1000;
    if (timeRange === '7d') msLimit = 7 * 24 * 60 * 60 * 1000;
    if (timeRange === '1d') msLimit = 24 * 60 * 60 * 1000; // 1 Hari (24 Jam terakhir)

    return requests.filter((r) => {
      const reqTime = new Date(r.createdAt).getTime();
      return now - reqTime <= msLimit;
    });
  }, [requests, timeRange]);

  // Statistics
  const totalTickets = filteredRequests.length;
  const approvedTickets = filteredRequests.filter((r) => r.status === 'approved').length;
  const pendingTickets = filteredRequests.filter(
    (r) => r.status === 'pending' || r.status === 'pending_supervisor' || r.status === 'pending_hrga'
  ).length;
  const rejectedTickets = filteredRequests.filter((r) => r.status === 'rejected').length;
  const approvalRate = totalTickets > 0 ? Math.round((approvedTickets / totalTickets) * 100) : 0;

  // 1. Trend Data (grouped by date formatted dd/mm or hours if 1d)
  const trendData = useMemo(() => {
    const dateMap: Record<string, { date: string; fullDate: string; total: number; approved: number; pending: number; rejected: number }> = {};

    // Sort requests chronologically
    const sorted = [...filteredRequests].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    if (timeRange === '1d') {
      // Initialize shift checkpoints for 1 day view (07:00, 11:00, 15:00, 19:00, 23:00)
      const shiftHours = ['07:00', '11:00', '15:00', '19:00', '23:00'];
      shiftHours.forEach((sh) => {
        dateMap[sh] = {
          date: sh,
          fullDate: `Pukul ${sh} WIB`,
          total: 0,
          approved: 0,
          pending: 0,
          rejected: 0,
        };
      });
    }

    if (sorted.length === 0 && timeRange !== '1d') {
      // Mock placeholder points if empty
      return [
        { date: '10/10', fullDate: '10 Okt 2026', total: 0, approved: 0, pending: 0, rejected: 0 },
        { date: '12/10', fullDate: '12 Okt 2026', total: 0, approved: 0, pending: 0, rejected: 0 },
        { date: '14/10', fullDate: '14 Okt 2026', total: 0, approved: 0, pending: 0, rejected: 0 },
      ];
    }

    sorted.forEach((req) => {
      const d = new Date(req.createdAt);
      let dateKey: string;
      let fullDate: string;

      if (timeRange === '1d') {
        const hour = String(d.getHours()).padStart(2, '0') + ':00';
        dateKey = hour;
        fullDate = `Pukul ${hour} WIB`;
      } else {
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        dateKey = `${day}/${month}`;
        const monthsIndo = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        fullDate = `${day} ${monthsIndo[d.getMonth()]}`;
      }

      if (!dateMap[dateKey]) {
        dateMap[dateKey] = {
          date: dateKey,
          fullDate,
          total: 0,
          approved: 0,
          pending: 0,
          rejected: 0,
        };
      }

      dateMap[dateKey].total += 1;
      if (req.status === 'approved') dateMap[dateKey].approved += 1;
      else if (req.status === 'rejected') dateMap[dateKey].rejected += 1;
      else dateMap[dateKey].pending += 1;
    });

    return Object.values(dateMap);
  }, [filteredRequests, timeRange]);

  // 2. Category Pie / Donut Data
  const categoryPieData = useMemo(() => {
    const counts: Record<string, number> = {
      cuti: 0,
      susu: 0,
      atk: 0,
      kendaraan: 0,
      obat: 0,
      lembur: 0,
    };

    filteredRequests.forEach((r) => {
      const cat = r.category || 'cuti';
      counts[cat] = (counts[cat] || 0) + 1;
    });

    return Object.keys(counts).map((cat) => {
      const conf = CATEGORY_COLORS[cat] || {
        fill: '#64748b',
        stroke: '#475569',
        label: cat,
        icon: Info,
        bg: 'bg-slate-50',
        text: 'text-slate-700',
      };
      const value = counts[cat];
      const percentage = totalTickets > 0 ? Math.round((value / totalTickets) * 100) : 0;

      return {
        key: cat,
        name: conf.label,
        value,
        percentage,
        fill: conf.fill,
        stroke: conf.stroke,
        icon: conf.icon,
        bg: conf.bg,
        text: conf.text,
      };
    });
  }, [filteredRequests, totalTickets]);

  // 3. Department Breakdown Bar Data
  const departmentData = useMemo(() => {
    const deptMap: Record<
      string,
      {
        department: string;
        shortName: string;
        approved: number;
        pending: number;
        rejected: number;
        total: number;
      }
    > = {};

    filteredRequests.forEach((r) => {
      const rawDept = r.userDepartment || 'Departemen Lainnya';
      const shortName = rawDept.replace('Departemen ', '').trim();

      if (!deptMap[rawDept]) {
        deptMap[rawDept] = {
          department: rawDept,
          shortName,
          approved: 0,
          pending: 0,
          rejected: 0,
          total: 0,
        };
      }

      deptMap[rawDept].total += 1;
      if (r.status === 'approved') deptMap[rawDept].approved += 1;
      else if (r.status === 'rejected') deptMap[rawDept].rejected += 1;
      else deptMap[rawDept].pending += 1;
    });

    return Object.values(deptMap).sort((a, b) => b.total - a.total);
  }, [filteredRequests]);

  // Custom Trend Tooltip
  const renderTrendTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-[#0B2545] text-white p-3.5 rounded-xl shadow-xl border border-blue-900/80 text-xs min-w-[170px] space-y-2">
          <div className="font-bold text-sky-200 border-b border-white/10 pb-1.5 flex items-center justify-between">
            <span>Tanggal: {data.fullDate || label}</span>
            <span className="font-mono text-white bg-white/20 px-1.5 py-0.5 rounded text-[10px]">
              {data.total} Total
            </span>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-emerald-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Disetujui
              </span>
              <span className="font-mono font-bold">{data.approved}</span>
            </div>
            <div className="flex items-center justify-between text-amber-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Menunggu
              </span>
              <span className="font-mono font-bold">{data.pending}</span>
            </div>
            {data.rejected > 0 && (
              <div className="flex items-center justify-between text-rose-300">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400" /> Ditolak
                </span>
                <span className="font-mono font-bold">{data.rejected}</span>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  // Custom Department Tooltip
  const renderDeptTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-[#0B2545] text-white p-3.5 rounded-xl shadow-xl border border-blue-900/80 text-xs min-w-[200px] space-y-2">
          <div className="font-bold text-sky-200 border-b border-white/10 pb-1.5">
            {data.department || label}
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-slate-200">
              <span>Total Permohonan</span>
              <span className="font-mono font-bold text-white">{data.total} tiket</span>
            </div>
            <div className="flex items-center justify-between text-emerald-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Disetujui
              </span>
              <span className="font-mono font-bold">{data.approved}</span>
            </div>
            <div className="flex items-center justify-between text-amber-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Menunggu
              </span>
              <span className="font-mono font-bold">{data.pending}</span>
            </div>
            {data.rejected > 0 && (
              <div className="flex items-center justify-between text-rose-300">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400" /> Ditolak
                </span>
                <span className="font-mono font-bold">{data.rejected}</span>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* 2. DIAGRAM STATISTIK */}
      <div className="space-y-4">
        {/* Header Control Toolbar for DIAGRAM STATISTIK */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-[#0B2545] text-sky-300 shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base sm:text-lg font-black text-[#0B2545] tracking-tight uppercase">
                  DIAGRAM STATISTIK
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-900 border border-blue-200 uppercase">
                  Real-Time
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Kurva Tren Permohonan Harian vs Selesai & Distribusi 6 Kategori Layanan HRGA
              </p>
            </div>
          </div>

          {/* Time range picker */}
          <div className="flex items-center space-x-2 self-start md:self-auto">
            <span className="text-xs font-bold text-slate-500 hidden sm:inline">Periode:</span>
            <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-semibold">
              <button
                onClick={() => setTimeRange('all')}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeRange === 'all'
                    ? 'bg-[#0B2545] text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua
              </button>
              <button
                onClick={() => setTimeRange('30d')}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeRange === '30d'
                    ? 'bg-[#0B2545] text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                30 Hari
              </button>
              <button
                onClick={() => setTimeRange('7d')}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeRange === '7d'
                    ? 'bg-[#0B2545] text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                7 Hari
              </button>
              <button
                onClick={() => setTimeRange('1d')}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timeRange === '1d'
                    ? 'bg-[#0B2545] text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1 Hari
              </button>
            </div>
          </div>
        </div>

        {/* The Two Main Diagrams Grid: Area Chart (2 cols) + Donut Chart (1 col) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Chart: Trend over time (2 cols) */}
          <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    <span>Kurva Tren Frekuensi Permohonan Layanan</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pergerakan tiket masuk harian vs penyelesaian persetujuan
                  </p>
                </div>
                <div className="flex items-center space-x-3 text-xs">
                  <span className="flex items-center space-x-1.5 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0B2545]" />
                    <span className="font-semibold">Total</span>
                  </span>
                  <span className="flex items-center space-x-1.5 text-emerald-600 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span>Disetujui</span>
                  </span>
                  <span className="flex items-center space-x-1.5 text-amber-600 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span>Menunggu</span>
                  </span>
                </div>
              </div>

              {/* Area Chart Container */}
              <div className="w-full h-64 sm:h-72 mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0B2545" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#0B2545" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorApproved" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorPending" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#94a3b8"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={{ stroke: '#e2e8f0' }}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip content={renderTrendTooltip} />
                    <Area
                      type="monotone"
                      dataKey="total"
                      name="Total Tiket"
                      stroke="#0B2545"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorTotal)"
                      dot={{ r: 3, fill: '#0B2545', strokeWidth: 1 }}
                      activeDot={{ r: 6, fill: '#0B2545' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="approved"
                      name="Disetujui"
                      stroke="#10B981"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorApproved)"
                      dot={{ r: 3, fill: '#10B981' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="pending"
                      name="Menunggu"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      fillOpacity={1}
                      fill="url(#colorPending)"
                      dot={{ r: 2.5, fill: '#F59E0B' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Data disinkronkan real-time dari sistem internal HRGA
              </span>
              <button
                onClick={onGoToRequests}
                className="font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1 cursor-pointer"
              >
                <span>Kelola Semua Tiket</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Right Chart: Donut Chart of 6 Services */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                  <PieIcon className="w-4 h-4 text-blue-600" />
                  <span>Komposisi 6 Layanan HRGA</span>
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Proporsi permintaan fasilitas pabrik oleh karyawan
              </p>

              {/* Donut Chart with Center Text */}
              <div className="relative w-full h-48 sm:h-52 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      stroke="#ffffff"
                      strokeWidth={2}
                      onMouseEnter={(_, index) => setActiveCategoryIndex(index)}
                      onMouseLeave={() => setActiveCategoryIndex(null)}
                    >
                      {categoryPieData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.fill}
                          opacity={activeCategoryIndex === null || activeCategoryIndex === index ? 1 : 0.4}
                          className="transition-opacity duration-200 cursor-pointer"
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: any, name: any, item: any) => [
                        `${value} tiket (${item.payload.percentage}%)`,
                        name,
                      ]}
                      contentStyle={{
                        backgroundColor: '#0B2545',
                        borderRadius: '12px',
                        border: 'none',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 'bold',
                        boxShadow: '0 10px 15px -3px rgba(0,0,0,0.3)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Stats in Donut */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-black text-[#0B2545] leading-none">
                    {totalTickets}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">
                    Total Tiket
                  </span>
                </div>
              </div>

              {/* Legend with Interactive Buttons */}
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                {categoryPieData.map((item, idx) => {
                  const Icon = item.icon;
                  const isHovered = activeCategoryIndex === idx;
                  return (
                    <div
                      key={item.key}
                      onMouseEnter={() => setActiveCategoryIndex(idx)}
                      onMouseLeave={() => setActiveCategoryIndex(null)}
                      onClick={() => onOpenNewRequest(item.key)}
                      className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                        isHovered
                          ? 'border-blue-400 bg-blue-50/80 shadow-xs'
                          : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center space-x-2 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.fill }}
                        />
                        <span className="font-semibold text-slate-700 truncate">{item.name}</span>
                      </div>
                      <div className="font-mono text-[11px] font-bold text-[#0B2545] shrink-0 ml-1">
                        {item.value}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 text-center">
              Klik salah satu kategori di atas untuk membuat permohonan baru
            </div>
          </div>
        </div>
      </div>

      {/* 3. TOTAL TIKET PERIODE INI, TINGKAT PERSETUJUAN (SLA), DALAM PROSES REVIEW, KATEGORI TERBANYAK */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Total Tiket Periode Ini */}
        <div 
          onClick={onGoToRequests}
          className="bg-white border border-slate-200/90 hover:border-blue-400 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Tiket Periode Ini
            </span>
            <div className="p-2 rounded-xl bg-blue-50 text-[#0B2545] group-hover:scale-110 transition-transform">
              <TrendingUp className="w-4 h-4 text-blue-700" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-[#0B2545]">{totalTickets}</span>
            <span className="text-xs text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100">
              100% Vol
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Permohonan aktif sistem HRGA
          </p>
        </div>

        {/* Card 2: Tingkat Persetujuan (SLA) */}
        <div 
          onClick={onGoToRequests}
          className="bg-white border border-emerald-200 hover:border-emerald-400 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Tingkat Persetujuan (SLA)
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-110 transition-transform">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600">{approvalRate}%</span>
            <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100">
              {approvedTickets} Disetujui
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Rasio kelolosan verifikasi
          </p>
        </div>

        {/* Card 3: Dalam Proses Review */}
        <div 
          onClick={onGoToRequests}
          className="bg-white border border-amber-200 hover:border-amber-400 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Dalam Proses Review
            </span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 group-hover:scale-110 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-amber-600">{pendingTickets}</span>
            <span className="text-xs text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
              Menunggu
            </span>
          </div>
          <p className="text-[11px] text-amber-700 font-medium mt-1">
            Antrian verifikasi HRGA & atasan
          </p>
        </div>

        {/* Card 4: Kategori Terbanyak */}
        <div 
          onClick={onGoToRequests}
          className="bg-white border border-slate-200/90 hover:border-indigo-400 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Kategori Terbanyak
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-110 transition-transform">
              <PieIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-base sm:text-lg font-black text-[#0B2545] truncate max-w-[120px]">
              {categoryPieData[0]?.name || 'Cuti Tahunan'}
            </span>
            <span className="text-xs text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100">
              {categoryPieData[0]?.value || 0} Tiket
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Fasilitas paling sering diajukan
          </p>
        </div>
      </div>

      {/* 4. PUSAT ANALISIS & DIAGRAM STATISTIK HRGA */}
      <div className="space-y-4">
        {/* Header Bar for Pusat Analisis & Diagram Statistik HRGA */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-blue-50 text-[#0B2545]">
              <Layers className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0B2545]">
                Pusat Analisis & Diagram Statistik HRGA
              </h3>
              <p className="text-xs text-slate-500">
                Analisis perbandingan performa antar divisi/departemen pabrik & matriks efisiensi layanan
              </p>
            </div>
          </div>

          {/* Tab Selector */}
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-semibold self-start sm:self-auto">
            <button
              onClick={() => setActiveTab('dept')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeTab === 'dept'
                  ? 'bg-white text-[#0B2545] font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Analisis Departemen</span>
            </button>
            <button
              onClick={() => setActiveTab('services')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeTab === 'services'
                  ? 'bg-white text-[#0B2545] font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Matriks Layanan</span>
            </button>
          </div>
        </div>
      {activeTab === 'dept' && (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                <span>Distribusi Volume Permohonan per Departemen Pabrik</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan pengajuan yang disetujui, menunggu, dan ditolak di tiap divisi
              </p>
            </div>
            <div className="flex items-center space-x-3 text-xs">
              <span className="flex items-center space-x-1.5 text-emerald-600 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>Disetujui</span>
              </span>
              <span className="flex items-center space-x-1.5 text-amber-600 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span>Menunggu</span>
              </span>
              <span className="flex items-center space-x-1.5 text-rose-600 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span>Ditolak</span>
              </span>
            </div>
          </div>

          {departmentData.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              Belum ada data departemen pada periode ini.
            </div>
          ) : (
            <div className="w-full h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={departmentData}
                  margin={{ top: 10, right: 10, left: -10, bottom: 25 }}
                  barCategoryGap={16}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    stroke="#94a3b8"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickLine={false}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                  />
                  <YAxis
                    stroke="#94a3b8"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={renderDeptTooltip} />
                  <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="approved"
                    name="Disetujui"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                  <Bar
                    dataKey="pending"
                    name="Menunggu Review"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                  <Bar
                    dataKey="rejected"
                    name="Ditolak"
                    fill="#F43F5E"
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Table summary of departments */}
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                  <th className="py-2.5 px-3">Departemen</th>
                  <th className="py-2.5 px-3 text-center">Total Tiket</th>
                  <th className="py-2.5 px-3 text-center">Disetujui</th>
                  <th className="py-2.5 px-3 text-center">Menunggu</th>
                  <th className="py-2.5 px-3 text-center">Ditolak</th>
                  <th className="py-2.5 px-3 text-right">Tingkat Persetujuan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departmentData.map((d) => {
                  const rate = d.total > 0 ? Math.round((d.approved / d.total) * 100) : 0;
                  return (
                    <tr key={d.department} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-bold text-[#0B2545]">{d.department}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">
                        {d.total}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-mono font-bold">
                          {d.approved}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 font-mono font-bold">
                          {d.pending}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-mono font-bold">
                          {d.rejected}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <div className="w-20 bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-emerald-500 h-full rounded-full"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-slate-700 w-10 text-right">
                            {rate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Matriks Layanan & Kinerja SLA */}
      {activeTab === 'services' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categoryPieData.map((cat) => {
            const Icon = cat.icon;
            const categoryRequests = filteredRequests.filter((r) => r.category === cat.key);
            const total = categoryRequests.length;
            const approved = categoryRequests.filter((r) => r.status === 'approved').length;
            const pending = categoryRequests.filter(
              (r) => r.status === 'pending' || r.status === 'pending_supervisor' || r.status === 'pending_hrga'
            ).length;
            const rejected = categoryRequests.filter((r) => r.status === 'rejected').length;
            const rate = total > 0 ? Math.round((approved / total) * 100) : 0;

            return (
              <div
                key={cat.key}
                className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-blue-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-2.5">
                      <div className={`p-2 rounded-xl ${cat.bg} ${cat.text}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-[#0B2545]">{cat.name}</h4>
                        <span className="text-[11px] text-slate-500">{total} permohonan diajukan</span>
                      </div>
                    </div>
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: cat.fill }}
                    />
                  </div>

                  {/* Progress SLA Bar */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-500">Tingkat Persetujuan</span>
                      <span className="font-mono font-bold text-[#0B2545]">{rate}%</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden flex">
                      <div
                        className="bg-emerald-500 h-full transition-all duration-500"
                        style={{ width: `${total > 0 ? (approved / total) * 100 : 0}%` }}
                        title={`${approved} Disetujui`}
                      />
                      <div
                        className="bg-amber-400 h-full transition-all duration-500"
                        style={{ width: `${total > 0 ? (pending / total) * 100 : 0}%` }}
                        title={`${pending} Menunggu`}
                      />
                      <div
                        className="bg-rose-500 h-full transition-all duration-500"
                        style={{ width: `${total > 0 ? (rejected / total) * 100 : 0}%` }}
                        title={`${rejected} Ditolak`}
                      />
                    </div>
                  </div>

                  {/* Micro stats */}
                  <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                    <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-100">
                      <div className="text-[10px] font-bold text-emerald-800 uppercase">Disetujui</div>
                      <div className="text-base font-extrabold text-emerald-600 font-mono mt-0.5">
                        {approved}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-100">
                      <div className="text-[10px] font-bold text-amber-800 uppercase">Menunggu</div>
                      <div className="text-base font-extrabold text-amber-600 font-mono mt-0.5">
                        {pending}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-100">
                      <div className="text-[10px] font-bold text-rose-800 uppercase">Ditolak</div>
                      <div className="text-base font-extrabold text-rose-600 font-mono mt-0.5">
                        {rejected}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-600">
                  <button
                    onClick={() => onOpenNewRequest(cat.key)}
                    className="hover:underline cursor-pointer flex items-center space-x-1"
                  >
                    <span>+ Buat Permohonan</span>
                  </button>
                  <span className="text-[11px] text-slate-400 font-normal">
                    {Math.round(cat.percentage)}% total
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
};
