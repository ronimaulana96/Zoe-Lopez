import React, { useState, useMemo, useEffect } from 'react';
import {
  User,
  RequestItem,
  RequestCategory,
  RequestStatus,
  Vehicle,
  DriverSchedule,
  DriverAttendance,
  DirectDriverTripParams,
  DriverTripTracking,
  Audit5SNotification,
} from '../types';
import { formatDateIndo, formatDateTimeIndo } from '../utils/storage';
import { subscribe5SNotifications } from '../services/audit5SSync';

import { 
  Palmtree, 
  Milk, 
  Paperclip, 
  Car, 
  Pill, 
  Clock, 
  CheckCircle2, 
  Clock3, 
  XCircle, 
  TrendingUp, 
  Users, 
  Sparkles, 
  ArrowRight, 
  FileText, 
  ChevronRight,
  SlidersHorizontal,
  Eye,
  EyeOff,
  RotateCcw,
  X,
  Check,
  LayoutDashboard,
  Navigation,
  MapPin,
  Compass,
  Lock,
  Play,
  Flag,
  Radio,
  BellRing
} from 'lucide-react';
import { DashboardCharts } from './DashboardCharts';
import { DriverDashboardHub } from './DriverDashboardHub';
import { isDriverUser, isSpjConfiguredByAdmin } from '../utils/userUtils';

export interface DashboardSections {
  charts: boolean;
  kpiCards: boolean;
  welcomeBanner: boolean;
  quickServices: boolean;
  fleetStatus: boolean;
  recentRequests: boolean;
}

const DEFAULT_SECTIONS: DashboardSections = {
  charts: true,
  kpiCards: true,
  welcomeBanner: true,
  quickServices: true,
  fleetStatus: true,
  recentRequests: true,
};

interface DashboardProps {
  currentUser: User;
  allRequests: RequestItem[];
  allUsers: User[];
  allVehicles: Vehicle[];
  driverSchedules?: DriverSchedule[];
  driverAttendances?: DriverAttendance[];
  onSaveDriverSchedule?: (schedule: DriverSchedule) => Promise<void>;
  onStartDirectDriverTrip?: (params: DirectDriverTripParams) => Promise<RequestItem>;
  onUpdateTripTracking?: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void>;
  onOpenNewRequest: (category: RequestCategory) => void;
  onOpenDetail: (request: RequestItem) => void;
  onApproveQuick?: (request: RequestItem) => void;
  onRejectQuick?: (request: RequestItem) => void;
  onGoToRequests: () => void;
  onGoToVehicles: () => void;
  onGoToEmployees: () => void;
  onGoToMaster?: () => void;
  onGoToDriverTrips?: () => void;
  onGoToDriverSchedules?: () => void;
  onGoToDriverMonitoring?: () => void;
  onGoToVehicleManagement?: () => void;
  onGoToDailyVehicleCheck?: () => void;
  onGoTo5S?: (initialSubTab?: 'dashboard' | 'schedules' | 'new-audit' | 'capa' | 'records') => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  currentUser,
  allRequests,
  allUsers,
  allVehicles,
  driverSchedules = [],
  driverAttendances = [],
  onSaveDriverSchedule,
  onStartDirectDriverTrip,
  onUpdateTripTracking,
  onOpenNewRequest,
  onOpenDetail,
  onApproveQuick,
  onRejectQuick,
  onGoToRequests,
  onGoToVehicles,
  onGoToEmployees,
  onGoToMaster,
  onGoToDriverTrips,
  onGoToDriverSchedules,
  onGoToDriverMonitoring,
  onGoToVehicleManagement,
  onGoToDailyVehicleCheck,
  onGoTo5S,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);

  // 5S Real-time Notifications for Employee Actions
  const [fiveSNotifications, setFiveSNotifications] = useState<Audit5SNotification[]>([]);
  useEffect(() => {
    const unsub = subscribe5SNotifications((data) => setFiveSNotifications(data));
    return () => unsub();
  }, []);

  const my5SNotifications = useMemo(() => {
    return fiveSNotifications.filter((n) => {
      const matchUserId = Boolean(n.recipientUserId && n.recipientUserId === currentUser.id);
      const matchNik = Boolean(n.recipientNik && n.recipientNik.trim() === currentUser.nik.trim());
      const matchName = Boolean(
        n.recipientName && (
          n.recipientName.trim().toLowerCase() === currentUser.name.trim().toLowerCase() ||
          n.recipientName.toLowerCase().includes(currentUser.name.toLowerCase()) ||
          currentUser.name.toLowerCase().includes(n.recipientName.toLowerCase())
        )
      );
      return (matchUserId || matchNik || matchName) && !n.isRead;
    });
  }, [fiveSNotifications, currentUser]);


  // Section visibility customization state persisted in localStorage
  const [sections, setSections] = useState<DashboardSections>(() => {
    try {
      const saved = localStorage.getItem('seikou_dashboard_section_prefs');
      if (saved) {
        return { ...DEFAULT_SECTIONS, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.error('Failed reading dashboard prefs', e);
    }
    return DEFAULT_SECTIONS;
  });
  const [isCustomizeModalOpen, setIsCustomizeModalOpen] = useState(false);

  const toggleSection = (key: keyof DashboardSections) => {
    setSections((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      localStorage.setItem('seikou_dashboard_section_prefs', JSON.stringify(updated));
      return updated;
    });
  };

  const handleShowAllSections = () => {
    const allOn: DashboardSections = {
      charts: true,
      kpiCards: true,
      welcomeBanner: true,
      quickServices: true,
      fleetStatus: true,
      recentRequests: true,
    };
    setSections(allOn);
    localStorage.setItem('seikou_dashboard_section_prefs', JSON.stringify(allOn));
  };

  const handleShowOnlyCharts = () => {
    const minimal: DashboardSections = {
      charts: true,
      kpiCards: true,
      welcomeBanner: false,
      quickServices: false,
      fleetStatus: false,
      recentRequests: true,
    };
    setSections(minimal);
    localStorage.setItem('seikou_dashboard_section_prefs', JSON.stringify(minimal));
  };

  const activeSectionsCount = Object.values(sections).filter(Boolean).length;

  // Filter requests depending on role
  const relevantRequests = useMemo(() => {
    if (isAdmin) {
      return allRequests;
    }
    // Employee can ONLY see their own requests
    return allRequests.filter((r) => r.userId === currentUser.id);
  }, [allRequests, isAdmin, currentUser.id]);

  const isPendingStatus = (s: RequestStatus) => s === 'pending' || s === 'pending_supervisor' || s === 'pending_hrga';

  // Subordinate leave requests waiting for current user as supervisor
  const subordinatePendingLeave = useMemo(() => {
    return allRequests.filter(
      (r) => r.category === 'cuti' && r.supervisorId === currentUser.id && r.status === 'pending_supervisor'
    );
  }, [allRequests, currentUser.id]);

  // Statistics
  const totalCount = relevantRequests.length;
  const pendingCount = relevantRequests.filter((r) => isPendingStatus(r.status)).length;
  const approvedCount = relevantRequests.filter((r) => r.status === 'approved').length;
  const rejectedCount = relevantRequests.filter((r) => r.status === 'rejected').length;

  const categoryCounts = useMemo(() => {
    const counts: Record<RequestCategory, number> = {
      cuti: 0,
      susu: 0,
      atk: 0,
      kendaraan: 0,
      obat: 0,
      lembur: 0,
    };
    relevantRequests.forEach((r) => {
      if (counts[r.category] !== undefined) {
        counts[r.category]++;
      }
    });
    return counts;
  }, [relevantRequests]);

  // Department distribution (only for admin or overall)
  const departmentCounts = useMemo(() => {
    const depts: Record<string, number> = {};
    allRequests.forEach((r) => {
      const deptShort = r.userDepartment.split('/')[0].trim();
      depts[deptShort] = (depts[deptShort] || 0) + 1;
    });
    return Object.entries(depts).sort((a, b) => b[1] - a[1]);
  }, [allRequests]);

  // Available vehicles count
  const availableVehiclesCount = allVehicles.filter((v) => v.status === 'Tersedia').length;

  // Recent 6 requests (including subordinate requests for supervisor)
  const recentRequests = useMemo(() => {
    const combined = [...relevantRequests];
    subordinatePendingLeave.forEach((subReq) => {
      if (!combined.some((c) => c.id === subReq.id)) {
        combined.push(subReq);
      }
    });
    return combined
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);
  }, [relevantRequests, subordinatePendingLeave]);

  // Active / Upcoming Driver Trips
  const activeDriverTrips = useMemo(() => {
    return allRequests.filter((r) => {
      if (r.category !== 'kendaraan' || r.details.type !== 'kendaraan') return false;
      const isRejected = r.status === 'rejected' || r.details.data.vehicleApprovalStatus === 'rejected';
      if (isRejected) return false;
      const tracking = r.details.data.tripTracking;
      if (tracking?.status === 'completed') return false;

      if (isAdmin) {
        const isApprovedOrActive =
          r.status === 'approved' ||
          r.details.data.vehicleApprovalStatus === 'approved' ||
          tracking?.status === 'in_progress';
        return isApprovedOrActive;
      }
      if (!isDriverUser(currentUser)) return false;

      const d = r.details.data;
      const isDriver =
        d.driverName?.toLowerCase() === currentUser.name.toLowerCase() ||
        r.userName?.toLowerCase() === currentUser.name.toLowerCase() ||
        r.userId === currentUser.id ||
        (d.driverType === 'Driver Kantor' &&
          (!d.driverName || d.driverName.toLowerCase().includes('driver kantor')));
      return isDriver;
    });
  }, [allRequests, currentUser, isAdmin]);

  const quickServices: {
    category: RequestCategory;
    title: string;
    subtitle: string;
    icon: React.ElementType;
    color: string;
    gradient: string;
    badge: string;
  }[] = [
    {
      category: 'cuti',
      title: 'Pengajuan Cuti',
      subtitle: 'Tahunan, Sakit, Khusus & Melahirkan',
      icon: Palmtree,
      color: 'text-amber-400',
      gradient: 'from-amber-500/20 to-orange-500/5 hover:border-amber-500/50',
      badge: `${categoryCounts.cuti} Pengajuan`,
    },
    {
      category: 'susu',
      title: 'Permintaan Susu K3',
      subtitle: 'Nutrisi Area Jahit, Debu, & Lem Busa',
      icon: Milk,
      color: 'text-sky-400',
      gradient: 'from-sky-500/20 to-cyan-500/5 hover:border-sky-500/50',
      badge: `${categoryCounts.susu} Pengajuan`,
    },
    {
      category: 'atk',
      title: 'Pengajuan ATK & Tool',
      subtitle: 'Spidol Kain, Gunting, Kertas, Logsheet',
      icon: Paperclip,
      color: 'text-emerald-400',
      gradient: 'from-emerald-500/20 to-teal-500/5 hover:border-emerald-500/50',
      badge: `${categoryCounts.atk} Pengajuan`,
    },
    {
      category: 'kendaraan',
      title: isDriver ? 'Mulai Perjalanan (1-Klik)' : 'Booking Kendaraan',
      subtitle: isDriver
        ? 'Tanpa booking terpisah • Jam otomatis sistem & wajib KM Awal'
        : 'Avanza, Innova, Gran Max Blind Van',
      icon: Car,
      color: 'text-indigo-400',
      gradient: 'from-indigo-500/20 to-purple-500/5 hover:border-indigo-500/50',
      badge: `${categoryCounts.kendaraan} Pengajuan`,
    },
    {
      category: 'obat',
      title: 'Permintaan Obat P3K',
      subtitle: 'Paracetamol, Koyo Otot, Maag, P3K',
      icon: Pill,
      color: 'text-rose-400',
      gradient: 'from-rose-500/20 to-pink-500/5 hover:border-rose-500/50',
      badge: `${categoryCounts.obat} Pengajuan`,
    },
    {
      category: 'lembur',
      title: 'Surat Lembur (SPL)',
      subtitle: 'Kejar Target Order & Perintah Lembur',
      icon: Clock,
      color: 'text-violet-400',
      gradient: 'from-violet-500/20 to-purple-500/5 hover:border-violet-500/50',
      badge: `${categoryCounts.lembur} Pengajuan`,
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      
      {/* Top Header Bar with Customization Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl sm:text-2xl font-black text-[#0B2545] tracking-tight">
              Dashboard Statistik & Layanan HRGA
            </h1>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-200">
              PT Seikou Seat Cover
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Pusat pemantauan kinerja permohonan fasilitas, armada pabrik, dan data analitik
          </p>
        </div>

        {/* Button: Edit / Atur Tampilan Menu Dashboard */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setIsCustomizeModalOpen(true)}
            className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-[#0B2545] text-xs font-bold shadow-xs transition-all cursor-pointer group"
            title="Sembunyikan atau tampilkan bagian dashboard sesuai kebutuhan Anda"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 group-hover:rotate-45 transition-transform" />
            <span>Atur Tampilan Menu</span>
            <span className="px-1.5 py-0.2 rounded-full bg-[#0B2545] text-white text-[10px] font-mono">
              {activeSectionsCount}/6
            </span>
          </button>
        </div>
      </div>

      {/* 5S Corrective Action Alert Banner for Assigned Employee */}
      {my5SNotifications.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 border-2 border-amber-400 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-start space-x-3.5">
            <div className="p-2.5 rounded-xl bg-amber-500 text-white shadow-md shadow-amber-600/30 shrink-0">
              <BellRing className="w-6 h-6 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                  Tindakan Perbaikan 5S (CAPA)
                </span>
                <span className="text-xs font-bold text-amber-950">
                  {my5SNotifications.length} Instruksi Perbaikan Menunggu Tindakan Anda
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 mt-1">
                {my5SNotifications[0].title}
              </h3>
              <p className="text-xs text-slate-700 mt-0.5 max-w-2xl leading-relaxed">
                {my5SNotifications[0].message}
              </p>
              {my5SNotifications[0].earliestDueDate && (
                <div className="text-[11px] font-bold text-amber-900 mt-1.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Batas Waktu Perbaikan: {my5SNotifications[0].earliestDueDate}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start md:self-auto">
            {onGoTo5S && (
              <button
                type="button"
                onClick={() => onGoTo5S('capa')}
                className="px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-slate-900 text-white text-xs font-black shadow-md transition-all cursor-pointer flex items-center gap-2 active:scale-95"
              >
                <span>Buka &amp; Unggah Foto After</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subordinate Pending Leave Banner for Supervisor (Always shown if action required) */}
      {subordinatePendingLeave.length > 0 && (
        <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-[#0B2545] text-sky-300 shrink-0">
              <Clock3 className="w-5 h-5 animate-spin" style={{ animationDuration: '6s' }} />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-[#0B2545] text-sm">
                  Tugas Persetujuan Atasan Langsung (Tahap 1)
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  {subordinatePendingLeave.length} Pengajuan Menunggu
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Terdapat permohonan cuti dari anggota tim Anda yang memerlukan verifikasi atasan langsung sebelum diproses ke HRGA.
              </p>
            </div>
          </div>
          <button
            onClick={onGoToRequests}
            className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center space-x-1.5 shrink-0 self-start sm:self-auto"
          >
            <span>Tinjau Sekarang</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KHUSUS DRIVER: Tabel Jadwal Harian Semua Driver (Read-Only) + Atur Jadwal Sendiri & 1-Klik Mulai Perjalanan */}
      {isDriver && (
        <DriverDashboardHub
          currentUser={currentUser}
          allUsers={allUsers}
          allVehicles={allVehicles}
          allRequests={allRequests}
          driverSchedules={driverSchedules}
          driverAttendances={driverAttendances}
          onSaveDriverSchedule={onSaveDriverSchedule}
          onStartDirectDriverTrip={onStartDirectDriverTrip}
          onUpdateTripTracking={onUpdateTripTracking}
          onGoToDriverSchedules={onGoToDriverSchedules}
          onGoToDriverTrips={onGoToDriverTrips}
          onGoToDailyVehicleCheck={onGoToDailyVehicleCheck}
          onOpenDetail={onOpenDetail}
        />
      )}

      {/* 1. BAGIAN PALING AWAL: Pusat Diagram & Analisis Statistik Interaktif (Recharts) */}
      {sections.charts && (
        <div className="animate-in fade-in duration-200">
          <DashboardCharts
            requests={relevantRequests}
            allUsers={allUsers}
            allVehicles={allVehicles}
            isAdmin={isAdmin}
            onOpenNewRequest={onOpenNewRequest}
            onGoToRequests={onGoToRequests}
          />
        </div>
      )}



      {/* 3. Aesthetic Hero Banner (Deep Navy Corporate Anchor) */}
      {sections.welcomeBanner && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B2545] via-[#0E325D] to-[#0B2545] border border-blue-900/60 p-6 sm:p-8 text-white shadow-xl shadow-[#0B2545]/15 animate-in fade-in duration-200">
          <div className="absolute top-0 right-0 w-80 h-80 bg-sky-400/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 w-60 h-60 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-sky-200 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                <span>PT SEIKOU SEAT COVER • HR & GENERAL AFFAIRS</span>
              </div>
              
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Selamat Datang, {currentUser.name}!
              </h2>
              
              <p className="text-sm text-blue-100/90 leading-relaxed">
                {isAdmin ? (
                  <>
                    Sebagai <span className="text-amber-300 font-bold">Admin HRGA</span>, Anda memiliki akses penuh persetujuan permohonan, manajemen armada mobil, struktur departemen, dan pengelolaan master akun karyawan.
                  </>
                ) : (
                  <>
                    Portal layanan terpadu karyawan departemen <span className="text-sky-300 font-bold">{currentUser.department}</span>. Ajukan kebutuhan kerja dengan cepat dan pantau persetujuan real-time.
                  </>
                )}
              </p>

              <div className="pt-2 flex flex-wrap gap-2 text-xs">
                <span className="px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-blue-100">
                  NIK: <strong className="font-mono text-white">{currentUser.nik}</strong>
                </span>
                <span className="px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-blue-100">
                  Jabatan: <strong className="text-white">{currentUser.position}</strong>
                </span>
                <span className="px-3 py-1 rounded-lg bg-white/10 border border-white/15 text-blue-100">
                  Shift: <strong className="text-white">{currentUser.shift}</strong>
                </span>
              </div>
            </div>

            {/* Quick Action Button in Hero */}
            <div className="shrink-0 flex flex-col sm:flex-row md:flex-col gap-2.5">
              {isAdmin && onGoToMaster ? (
                <>
                  <button
                    onClick={onGoToMaster}
                    className="px-5 py-3 rounded-xl bg-white hover:bg-blue-50 text-[#0B2545] font-extrabold text-xs shadow-md shadow-black/10 transition-all cursor-pointer flex items-center justify-center space-x-2"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-blue-700" />
                    <span>Pengaturan Master Data & Layanan</span>
                  </button>
                  <button
                    onClick={() => onOpenNewRequest('cuti')}
                    className="px-5 py-3 rounded-xl bg-blue-900/60 hover:bg-blue-800 border border-blue-700/70 text-white font-semibold text-xs transition-all cursor-pointer flex items-center justify-center space-x-2"
                  >
                    <Palmtree className="w-4 h-4 text-amber-300" />
                    <span>Buat Pengajuan Layanan</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => onOpenNewRequest('cuti')}
                    className="px-5 py-3 rounded-xl bg-white hover:bg-blue-50 text-[#0B2545] font-extrabold text-xs shadow-md shadow-black/10 transition-all cursor-pointer flex items-center justify-center space-x-2"
                  >
                    <Palmtree className="w-4 h-4 text-blue-700" />
                    <span>Buat Pengajuan Cuti</span>
                  </button>
                  {isDriver ? (
                    <button
                      onClick={() => onOpenNewRequest('kendaraan')}
                      className="px-5 py-3 rounded-xl bg-blue-900/60 hover:bg-blue-800 border border-blue-700/70 text-white font-semibold text-xs transition-all cursor-pointer flex items-center justify-center space-x-2"
                    >
                      <Car className="w-4 h-4 text-sky-300" />
                      <span>Mulai Perjalanan Kendaraan</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onOpenNewRequest('lembur')}
                      className="px-5 py-3 rounded-xl bg-blue-900/60 hover:bg-blue-800 border border-blue-700/70 text-white font-semibold text-xs transition-all cursor-pointer flex items-center justify-center space-x-2"
                    >
                      <Clock className="w-4 h-4 text-purple-300" />
                      <span>Buat Form Lembur (SPL)</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Quick Launchpad: 6 Service Cards (Bright White with Dark Navy Titles) */}
      {sections.quickServices && (
        <div className="animate-in fade-in duration-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#0B2545] flex items-center space-x-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>Layanan Mandiri HRGA (Klik untuk Mengajukan)</span>
              </h2>
              <p className="text-xs text-slate-500">
                Pilih salah satu dari 6 formulir permohonan resmi PT Seikou Seat Cover
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quickServices.map((service) => {
              const Icon = service.icon;
              const isAllowed = isAdmin || (currentUser.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur']).includes(service.category);
              return (
                <div
                  key={service.category}
                  onClick={() => onOpenNewRequest(service.category)}
                  className={`group relative overflow-hidden rounded-2xl bg-white border ${
                    isAllowed ? 'border-slate-200/90 hover:border-blue-300' : 'border-slate-200/60 opacity-60'
                  } p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md cursor-pointer flex flex-col justify-between shadow-sm`}
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="p-3 rounded-xl bg-blue-50 text-[#0B2545] group-hover:scale-110 transition-transform">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex items-center space-x-1">
                        {!isAllowed && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            🔒 Terkunci
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                          {service.badge}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-base font-bold text-[#0B2545] mt-4 group-hover:text-blue-700 transition-colors">
                      {service.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {service.subtitle}
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#0B2545] group-hover:text-blue-700">
                    <span>{isAllowed ? 'Isi Formulir' : 'Akses Dibatasi HRGA'}</span>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabel Jadwal Harian Seluruh Driver untuk Admin HRGA */}
      {isAdmin && (
        <DriverDashboardHub
          currentUser={currentUser}
          allUsers={allUsers}
          allVehicles={allVehicles}
          allRequests={allRequests}
          driverSchedules={driverSchedules}
          driverAttendances={driverAttendances}
          onSaveDriverSchedule={onSaveDriverSchedule}
          onStartDirectDriverTrip={onStartDirectDriverTrip}
          onUpdateTripTracking={onUpdateTripTracking}
          onGoToDriverSchedules={onGoToDriverSchedules}
          onGoToDriverTrips={onGoToDriverTrips}
          onGoToDailyVehicleCheck={onGoToDailyVehicleCheck}
          onOpenDetail={onOpenDetail}
        />
      )}

      {/* 4.5. Tugas Driver & Pemantauan Perjalanan GPS */}
      {activeDriverTrips.length > 0 && (
        <div className="bg-gradient-to-r from-[#0B2545] to-[#133A6B] text-white border border-blue-900 rounded-2xl p-5 sm:p-6 shadow-md animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20 shrink-0">
                <Navigation className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-base font-bold text-white">
                    {isAdmin ? 'Pemantauan GPS & Operasional Driver' : 'Tugas Penggunaan Mobil Operasional'}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500 text-white">
                    {activeDriverTrips.length} Aktif
                  </span>
                </div>
                <p className="text-xs text-blue-200 mt-0.5">
                  {isAdmin 
                    ? 'Armada yang sedang berjalan atau siap berangkat dengan pelacakan koordinat GPS otomatis.' 
                    : 'Konfirmasi keberangkatan saat mulai tugas dinas dan selesaikan saat tiba di tujuan.'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {isAdmin && onGoToDriverMonitoring && (
                <button
                  type="button"
                  onClick={onGoToDriverMonitoring}
                  className="px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer shadow-xs"
                >
                  <Radio className="w-3.5 h-3.5 text-slate-950 animate-pulse" />
                  <span>Monitoring Driver Live</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-950" />
                </button>
              )}

              {onGoToDriverTrips && (
                <button
                  type="button"
                  onClick={onGoToDriverTrips}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer border border-white/20 shadow-xs"
                >
                  <Car className="w-3.5 h-3.5 text-sky-300" />
                  <span>Buka Modul Driver</span>
                  <ChevronRight className="w-3.5 h-3.5 text-blue-200" />
                </button>
              )}

              {isAdmin && (
                <span className="p-1 px-2.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-[10px] tracking-wider uppercase flex items-center space-x-1 shrink-0">
                  <Lock className="w-3.5 h-3.5 text-slate-950" />
                  <span>Log GPS Admin</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {activeDriverTrips.map((trip) => {
              if (trip.details.type !== 'kendaraan') return null;
              const d = trip.details.data;
              const tracking = d.tripTracking || { status: 'not_started' };

              return (
                <div
                  key={trip.id}
                  onClick={() => onOpenDetail(trip)}
                  className="p-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 hover:border-sky-400/40 transition-all cursor-pointer flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white text-sm flex items-center space-x-1.5">
                        <Car className="w-4 h-4 text-sky-300" />
                        <span>{d.vehicleName}</span>
                        <span className="font-mono text-xs text-blue-200">({d.plateNumber})</span>
                      </div>
                      <div className="text-xs text-blue-100 flex items-center space-x-1 mt-1 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="line-clamp-1">{d.destination}</span>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 flex items-center space-x-1 ${
                      tracking.status === 'in_progress'
                        ? 'bg-emerald-500/30 text-emerald-300 border-emerald-400/50 animate-pulse'
                        : 'bg-white/10 text-blue-200 border-white/20'
                    }`}>
                      {tracking.status === 'in_progress' ? (
                        <>
                          <Compass className="w-3 h-3 text-emerald-300 animate-spin" />
                          <span>Sedang Berjalan</span>
                        </>
                      ) : (
                        <>
                          <Clock3 className="w-3 h-3 text-blue-300" />
                          <span>Siap Berangkat</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                    <div className="text-blue-200 text-[11px]">
                      Driver: <strong className="text-white">{d.driverName || 'Driver Kantor'}</strong>
                    </div>

                    <button
                      type="button"
                      className="px-3 py-1 rounded-lg bg-white text-[#0B2545] hover:bg-blue-50 font-bold text-xs flex items-center space-x-1 transition-colors shadow-2xs"
                    >
                      <span>{tracking.status === 'in_progress' ? 'Selesai Perjalanan' : 'Mulai Perjalanan'}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#0B2545]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Status Armada Mobil Pabrik (Clean 4-column grid, Program K3 removed) */}
      {sections.fleetStatus && (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-sm animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0B2545] flex items-center space-x-2">
                <Car className="w-4 h-4 text-blue-600" />
                <span>Status & Ketersediaan Armada Mobil Pabrik</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemantauan operasional kendaraan dinas & logistik PT Seikou Seat Cover
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onGoToVehicleManagement && (
                <button 
                  onClick={onGoToVehicleManagement}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs flex items-center space-x-1.5 font-bold cursor-pointer transition-colors"
                >
                  <BellRing className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Pengingat Otomatis & Servis</span>
                </button>
              )}
              <button 
                onClick={onGoToVehicles}
                className="text-xs text-blue-600 hover:text-blue-800 flex items-center space-x-1 font-bold cursor-pointer"
              >
                <span>Buka Jadwal Lengkap</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {allVehicles.map((v) => (
              <div 
                key={v.id}
                className="p-4 rounded-xl bg-slate-50/80 hover:bg-blue-50/40 border border-slate-200/80 hover:border-blue-200 transition-all flex flex-col justify-between text-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-[#0B2545] text-sm">{v.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">{v.plateNumber} • {v.capacity}</div>
                    <div className="text-[11px] text-slate-600 mt-1 line-clamp-1">{v.type}</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                    v.status === 'Tersedia'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : v.status === 'Sedang Digunakan'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    {v.status}
                  </span>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-500">
                  <span>BBM: <strong className="text-slate-700 font-mono">{v.fuelLevel}</strong></span>
                  <span>Odo: <strong className="text-slate-700 font-mono">{v.lastOdometer}</strong></span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span className="font-medium">
              <strong className="text-emerald-600 font-bold">{availableVehiclesCount}</strong> dari {allVehicles.length} unit kendaraan siap dipesan
            </span>
            <button 
              onClick={() => onOpenNewRequest('kendaraan')}
              className="text-white bg-[#0B2545] hover:bg-[#071930] px-3.5 py-1.5 rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center space-x-1"
            >
              <Car className="w-3.5 h-3.5" />
              <span>+ Pesan Mobil</span>
            </button>
          </div>
        </div>
      )}

      {/* 6. Recent Requests Feed (Bright White Card) */}
      {sections.recentRequests && (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-sm animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-bold text-[#0B2545] flex items-center space-x-2">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>{isAdmin ? 'Pengajuan Terbaru Seluruh Karyawan' : 'Riwayat Pengajuan Terakhir Anda'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin 
                  ? 'Klik untuk melihat rincian detail atau gunakan aksi cepat persetujuan' 
                  : 'Pantau status tiket Anda (Pending, Disetujui, Ditolak)'}
              </p>
            </div>
            <button
              onClick={onGoToRequests}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1 cursor-pointer self-start sm:self-auto"
            >
              <span>Buka Semua Riwayat</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {recentRequests.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl">
              <FileText className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-700">Belum ada pengajuan</div>
              <p className="text-xs text-slate-500 mt-1">Gunakan tombol layanan di atas untuk membuat pengajuan baru.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentRequests.map((req) => {
                const categoryDetails = quickServices.find((s) => s.category === req.category);
                const CategoryIcon = categoryDetails?.icon || FileText;

                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-xl bg-slate-50/70 hover:bg-blue-50/50 border border-slate-200/80 hover:border-blue-200 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    {/* Left: Info */}
                    <div 
                      onClick={() => onOpenDetail(req)}
                      className="flex items-start space-x-3.5 cursor-pointer flex-1"
                    >
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[#0B2545] shrink-0 mt-0.5 shadow-xs">
                        <CategoryIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0B2545]">
                            {req.ticketNumber}
                          </span>
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                            {categoryDetails?.title}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            • {formatDateTimeIndo(req.createdAt)}
                          </span>
                        </div>
                        <div className="text-xs text-slate-800 mt-1 font-semibold">
                          {req.userName} <span className="text-slate-500 font-mono text-[11px]">({req.userNik})</span>
                          <span className="text-slate-400 mx-1.5">•</span>
                          <span className="text-slate-600 font-normal">{req.userDepartment}</span>
                        </div>
                        {/* Brief details excerpt */}
                        <div className="text-xs text-slate-500 mt-1 line-clamp-1 italic">
                          {req.category === 'cuti' && req.details.type === 'cuti' && (
                            `Cuti ${req.details.data.leaveType}: ${req.details.data.totalDays} hari (${formatDateIndo(req.details.data.startDate)} s/d ${formatDateIndo(req.details.data.endDate)}) - ${req.details.data.reason}`
                          )}
                          {req.category === 'susu' && req.details.type === 'susu' && (
                            `${req.details.data.quantity}x ${req.details.data.milkType} - ${req.details.data.hazardReason}`
                          )}
                          {req.category === 'atk' && req.details.type === 'atk' && (
                            `Permintaan ${req.details.data.items.length} item ATK (${req.details.data.items.map(i => `${i.name} ${i.quantity} ${i.unit}`).join(', ')})`
                          )}
                          {req.category === 'kendaraan' && req.details.type === 'kendaraan' && (
                            `${req.details.data.vehicleName} ke ${req.details.data.destination}`
                          )}
                          {req.category === 'obat' && req.details.type === 'obat' && (
                            `Obat P3K: ${req.details.data.medicines.map(m => `${m.medicineName} (${m.quantity} ${m.unit})`).join(', ')} - Keluhan: ${req.details.data.symptoms}`
                          )}
                          {req.category === 'lembur' && req.details.type === 'lembur' && (
                            isAdmin
                              ? `Lembur ${req.details.data.totalHours} Jam (${formatDateIndo(req.details.data.overtimeDate)}) - ${req.details.data.jobDescription}`
                              : `Lembur (${formatDateIndo(req.details.data.overtimeDate)} • ${req.details.data.startTime}-${req.details.data.endTime}) - ${req.details.data.jobDescription}`
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Status Pill & Quick Action */}
                    <div className="flex items-center space-x-2 shrink-0 justify-end pt-2 md:pt-0 border-t md:border-t-0 border-slate-200">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold border flex items-center space-x-1.5 ${
                        req.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : req.status === 'rejected'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}>
                        {req.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {req.status === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
                        {req.status === 'pending' && <Clock3 className="w-3.5 h-3.5" />}
                        <span>
                          {req.category === 'kendaraan' && req.details.type === 'kendaraan' && isSpjConfiguredByAdmin(req.details.data) ? (
                            req.details.data.vehicleApprovalStatus === 'approved' && req.details.data.spjApprovalStatus === 'rejected'
                              ? 'Mobil Disetujui (Tanpa SPJ)'
                              : req.details.data.vehicleApprovalStatus === 'approved' && req.details.data.spjApprovalStatus === 'approved'
                              ? 'Mobil & SPJ Disetujui'
                              : req.status === 'approved'
                              ? 'Disetujui'
                              : req.status === 'rejected'
                              ? 'Ditolak'
                              : 'Menunggu'
                          ) : (
                            req.status === 'approved' ? 'Disetujui' : req.status === 'rejected' ? 'Ditolak' : 'Menunggu'
                          )}
                        </span>
                      </span>

                      {isAdmin &&
                        req.category === 'kendaraan' &&
                        req.details.type === 'kendaraan' &&
                        req.status === 'approved' &&
                        (req.details.data.tripType === 'Luar Kota' || req.details.data.isOutOfTown) &&
                        !isSpjConfiguredByAdmin(req.details.data) && (
                          <button
                            onClick={() => onOpenDetail(req)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                            title="Tentukan Uang SPJ Luar Kota (Khusus Admin HRGA)"
                          >
                            Atur SPJ
                          </button>
                        )}

                      {/* Admin Quick Approval buttons */}
                      {isAdmin && (req.status === 'pending' || req.status === 'pending_hrga') && (
                        req.category === 'kendaraan' && req.details.type === 'kendaraan' && (req.details.data.tripType === 'Luar Kota' || req.details.data.isOutOfTown || isSpjConfiguredByAdmin(req.details.data)) ? (
                          <button
                            onClick={() => onOpenDetail(req)}
                            className="px-2.5 py-1 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            title="Buka 2 Keputusan Persetujuan HRGA"
                          >
                            2 Approval HRGA
                          </button>
                        ) : onApproveQuick && onRejectQuick ? (
                          <div className="flex items-center space-x-1.5">
                            <button
                              onClick={() => onApproveQuick(req)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                              title="Setujui Cepat"
                            >
                              Setujui
                            </button>
                            <button
                              onClick={() => onRejectQuick(req)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                              title="Tolak Cepat"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : null
                      )}

                      <button
                        onClick={() => onOpenDetail(req)}
                        className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 hover:text-[#0B2545] transition-colors cursor-pointer border border-slate-200"
                        title="Lihat Detail Tiket"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Atur Tampilan Menu & Bagian Dashboard */}
      {isCustomizeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 bg-[#0B2545] text-white flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 rounded-xl bg-white/10 text-sky-300">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Atur Tampilan Menu Dashboard</h3>
                  <p className="text-xs text-blue-200 mt-0.5">
                    Sembunyikan atau tampilkan bagian menu sesuai kenyamanan Anda
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCustomizeModalOpen(false)}
                className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body: Toggles list */}
            <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
              {[
                {
                  id: 'charts',
                  title: 'Diagram Statistik & Pusat Analisis HRGA',
                  desc: 'DIAGRAM STATISTIK (Kurva tren & donat komposisi), 4 Kartu Metrik (Total Tiket, SLA, Review, Kategori Terbanyak), dan Pusat Analisis Departemen.',
                  enabled: sections.charts,
                  badge: 'Urutan #1',
                  badgeColor: 'bg-blue-100 text-[#0B2545]'
                },
                {
                  id: 'welcomeBanner',
                  title: 'Banner Sambutan & Info Akun Karyawan',
                  desc: 'Profil NIK, jabatan, shift kerja pabrik, dan ringkasan hak akses pengguna.',
                  enabled: sections.welcomeBanner,
                },
                {
                  id: 'quickServices',
                  title: 'Tombol Cepat 6 Formulir Layanan Mandiri',
                  desc: 'Pintasan langsung pengajuan Cuti, Susu K3, ATK, Kendaraan, Obat, dan Lembur SPL.',
                  enabled: sections.quickServices,
                },
                {
                  id: 'fleetStatus',
                  title: 'Status Ketersediaan Armada Mobil Pabrik',
                  desc: 'Daftar armada mobil dinas, plat nomor, kapasitas, BBM, dan jarak odometer.',
                  enabled: sections.fleetStatus,
                },
                {
                  id: 'recentRequests',
                  title: 'Tabel Riwayat Pengajuan Terbaru',
                  desc: 'Daftar permohonan terkini seluruh karyawan dan tombol aksi cepat persetujuan HRGA.',
                  enabled: sections.recentRequests,
                },
              ].map((item) => (
                <div
                  key={item.id}
                  onClick={() => toggleSection(item.id as keyof DashboardSections)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    item.enabled
                      ? 'bg-blue-50/50 border-blue-200'
                      : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex items-start space-x-3">
                    <div className={`p-2 rounded-xl mt-0.5 ${
                      item.enabled ? 'bg-[#0B2545] text-sky-300' : 'bg-slate-200 text-slate-500'
                    }`}>
                      {item.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold text-slate-900">{item.title}</span>
                        {item.badge && (
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${item.badgeColor}`}>
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <div className={`w-11 h-6 rounded-full transition-colors p-1 shrink-0 ${
                    item.enabled ? 'bg-[#0B2545]' : 'bg-slate-300'
                  }`}>
                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      item.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`} />
                  </div>
                </div>
              ))}
            </div>

            {/* Footer Buttons */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleShowAllSections}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-[#0B2545] text-xs font-bold transition-all cursor-pointer shadow-2xs"
                >
                  Tampilkan Semua
                </button>
                <button
                  type="button"
                  onClick={handleShowOnlyCharts}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-[#0B2545] text-xs font-bold transition-all cursor-pointer shadow-2xs"
                >
                  Fokus Diagram Saja
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsCustomizeModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                Selesai & Terapkan
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
