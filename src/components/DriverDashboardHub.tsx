import React, { useState, useMemo, useEffect } from 'react';
import {
  User,
  Vehicle,
  RequestItem,
  DriverSchedule,
  DriverAttendance,
  DirectDriverTripParams,
  DriverTripTracking,
} from '../types';
import {
  isDriverUser,
  findActiveDriverTrip,
  formatActiveTripLockMessage,
} from '../utils/userUtils';
import { captureCurrentGpsPosition } from '../utils/geolocation';
import {
  formatOdometerInput,
  formatOdometerKm,
  validateStartOdometer,
  validateEndOdometer,
  getStartOdometerKm,
} from '../utils/odometer';
import {
  CalendarClock,
  CalendarOff,
  Clock,
  MapPin,
  Car,
  Play,
  Flag,
  CheckCircle2,
  AlertCircle,
  Gauge,
  Plus,
  Navigation,
  Lock,
  Search,
  ClipboardCheck,
} from 'lucide-react';

import { DriverTripHistoryTable } from './DriverTripHistoryTable';

interface DriverDashboardHubProps {
  currentUser: User;
  allUsers?: User[];
  allVehicles: Vehicle[];
  allRequests: RequestItem[];
  driverSchedules: DriverSchedule[];
  driverAttendances?: DriverAttendance[];
  onSaveDriverSchedule?: (schedule: DriverSchedule) => Promise<void>;
  onStartDirectDriverTrip?: (params: DirectDriverTripParams) => Promise<RequestItem>;
  onUpdateTripTracking?: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void>;
  onGoToDriverSchedules?: () => void;
  onGoToDriverTrips?: () => void;
  onGoToDailyVehicleCheck?: () => void;
  onOpenDetail: (req: RequestItem) => void;
}

function getWibDateStr(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function formatWibShortDate(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(y, (m || 1) - 1, d || 1));
  } catch {
    return dateStr;
  }
}

function formatTimeWib(iso?: string): string {
  if (!iso) return '-';
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(iso)) + ' WIB'
    );
  } catch {
    return iso;
  }
}

export const DriverDashboardHub: React.FC<DriverDashboardHubProps> = ({
  currentUser,
  allUsers = [],
  allVehicles,
  allRequests,
  driverSchedules,
  driverAttendances = [],
  onSaveDriverSchedule,
  onStartDirectDriverTrip,
  onUpdateTripTracking,
  onGoToDriverSchedules,
  onGoToDriverTrips,
  onGoToDailyVehicleCheck,
  onOpenDetail,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);

  const todayWib = useMemo(() => getWibDateStr(0), []);
  const tomorrowWib = useMemo(() => getWibDateStr(1), []);

  // Shared Admin Table filter state (visible to ALL drivers & Admin)
  const [boardDayFilter, setBoardDayFilter] = useState<'today' | 'tomorrow' | 'all'>('today');
  const [boardStatusFilter, setBoardStatusFilter] = useState<
    'all' | 'has_task' | 'ongoing_duty' | 'no_schedule'
  >('all');
  const [boardSearch, setBoardSearch] = useState<string>('');

  // Live clock for automatic system departure & return time display
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const liveClockStr = useMemo(() => {
    try {
      return (
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Jakarta',
        }).format(nowClock) + ' WIB'
      );
    } catch {
      return nowClock.toTimeString().slice(0, 5) + ' WIB';
    }
  }, [nowClock]);

  // Driver Direct 1-Click Start Form states
  const [selfDate, setSelfDate] = useState<string>(todayWib);
  const [selfPlannedTime, setSelfPlannedTime] = useState<string>('08:30');
  const [selfVehicleId, setSelfVehicleId] = useState<string>(allVehicles[0]?.id || '');
  const [selfTripType, setSelfTripType] = useState<'Dalam Kota' | 'Luar Kota'>('Dalam Kota');
  const [selfDestination, setSelfDestination] = useState<string>('');
  const [selfPurpose, setSelfPurpose] = useState<string>('');
  const [selfPassengers, setSelfPassengers] = useState<number>(1);
  const [selfStartKm, setSelfStartKm] = useState<string>('');

  // Active Trip End KM & Note
  const [activeEndKm, setActiveEndKm] = useState<string>('');
  const [activeEndNote, setActiveEndNote] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // =========================================================================
  // 1) JADWAL HARIAN SELURUH DRIVER YANG DIATUR ADMIN HRGA
  //    Tampil di Dashboard SEMUA Driver (Driver A tahu jadwal Driver B, dst.)
  //    Bentuk TABEL & 100% READ-ONLY bagi Driver (tidak bisa diutak-atik).
  // =========================================================================
  const allAdminBoardSchedules = useMemo(() => {
    return driverSchedules
      .filter((s) => (s.createdByRole ?? 'admin') === 'admin' && s.status !== 'cancelled')
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        const aNoSch = a.status === 'no_schedule' ? 1 : 0;
        const bNoSch = b.status === 'no_schedule' ? 1 : 0;
        if (aNoSch !== bNoSch) return aNoSch - bNoSch;
        if (aNoSch === 1 && bNoSch === 1) {
          return a.driverName.localeCompare(b.driverName);
        }
        return (a.plannedTime || '99:99').localeCompare(b.plannedTime || '99:99');
      });
  }, [driverSchedules]);

  const adminTodayCount = useMemo(
    () => allAdminBoardSchedules.filter((s) => s.date === todayWib).length,
    [allAdminBoardSchedules, todayWib]
  );

  const adminTomorrowCount = useMemo(
    () => allAdminBoardSchedules.filter((s) => s.date === tomorrowWib).length,
    [allAdminBoardSchedules, tomorrowWib]
  );

  const activeDriverCount = useMemo(
    () => allUsers.filter((u) => u.isActive && isDriverUser(u)).length,
    [allUsers]
  );

  const unscheduledCountOnFilter = useMemo(() => {
    if (activeDriverCount === 0 || boardDayFilter === 'all') return 0;
    const targetDate = boardDayFilter === 'tomorrow' ? tomorrowWib : todayWib;
    const activeDrivers = allUsers.filter((u) => u.isActive && isDriverUser(u));
    const onDate = allAdminBoardSchedules.filter((s) => s.date === targetDate);
    const ids = new Set(onDate.map((s) => s.driverId));
    const niks = new Set(onDate.map((s) => s.driverNik));
    return activeDrivers.filter((d) => !ids.has(d.id) && !niks.has(d.nik)).length;
  }, [activeDriverCount, boardDayFilter, tomorrowWib, todayWib, allUsers, allAdminBoardSchedules]);

  const displayedBoardSchedules = useMemo(() => {
    return allAdminBoardSchedules.filter((s) => {
      if (boardDayFilter === 'today' && s.date !== todayWib) return false;
      if (boardDayFilter === 'tomorrow' && s.date !== tomorrowWib) return false;
      if (boardStatusFilter === 'has_task' && s.status === 'no_schedule') return false;
      if (boardStatusFilter === 'ongoing_duty' && s.status !== 'ongoing_duty') return false;
      if (boardStatusFilter === 'no_schedule' && s.status !== 'no_schedule') return false;
      if (boardSearch.trim()) {
        const q = boardSearch.toLowerCase();
        const hit =
          s.driverName.toLowerCase().includes(q) ||
          s.driverNik.toLowerCase().includes(q) ||
          s.destination.toLowerCase().includes(q) ||
          s.purpose.toLowerCase().includes(q) ||
          s.plateNumber.toLowerCase().includes(q) ||
          s.vehicleName.toLowerCase().includes(q) ||
          (s.status === 'no_schedule' && 'belum ada jadwal standby'.includes(q)) ||
          (s.status === 'ongoing_duty' && 'masih bertugas tugas lanjutan sedang bertugas'.includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [
    allAdminBoardSchedules,
    boardDayFilter,
    boardStatusFilter,
    todayWib,
    tomorrowWib,
    boardSearch,
  ]);

  // Driver's currently active in-progress trip
  const myActiveTrip = useMemo(() => {
    if (!isDriver) return null;
    return findActiveDriverTrip(allRequests, currentUser);
  }, [allRequests, isDriver, currentUser]);

  if (!isAdmin && !isDriver) return null;

  const resetSelfForm = () => {
    setSelfDate(todayWib);
    setSelfPlannedTime('08:30');
    setSelfDestination('');
    setSelfPurpose('');
    setSelfPassengers(1);
    setSelfStartKm('');
  };

  // Langsung Mulai Perjalanan Sekarang (1-Klik)
  const handleStartDirectNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStartDirectDriverTrip) return;
    setMsg(null);

    if (myActiveTrip) {
      setMsg({
        type: 'error',
        text: formatActiveTripLockMessage(myActiveTrip),
      });
      return;
    }

    if (!selfDestination.trim()) {
      setMsg({ type: 'error', text: 'Tujuan perjalanan wajib diisi.' });
      return;
    }

    const kmVal = validateStartOdometer(selfStartKm);
    if (!kmVal.valid) {
      setMsg({ type: 'error', text: kmVal.error });
      return;
    }

    const vhc = allVehicles.find((v) => v.id === selfVehicleId) || allVehicles[0];
    setBusyId('start-now');
    try {
      const nowIso = new Date().toISOString();
      const scheduleId = `drv-direct-${Date.now()}`;
      const purposeText = selfPurpose.trim() || 'Tugas Operasional Driver PT Seikou Seat Cover';

      if (onSaveDriverSchedule && vhc) {
        const selfSchedulePayload: DriverSchedule = {
          id: scheduleId,
          driverId: currentUser.id,
          driverNik: currentUser.nik,
          driverName: currentUser.name,
          driverDepartment: currentUser.department,
          date: selfDate || todayWib,
          plannedTime: selfPlannedTime || undefined,
          destination: selfDestination.trim(),
          purpose: purposeText,
          passengersCount: Math.max(1, Number(selfPassengers) || 1),
          tripType: selfTripType,
          vehicleId: vhc.id,
          vehicleName: vhc.name,
          plateNumber: vhc.plateNumber,
          status: 'in_progress',
          startedAt: nowIso,
          startOdometerKm: kmVal.km,
          createdBy: currentUser.name,
          createdByRole: 'driver',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await onSaveDriverSchedule(selfSchedulePayload);
      }

      const created = await onStartDirectDriverTrip({
        driver: currentUser,
        vehicleId: vhc?.id || selfVehicleId || 'vhc-1',
        destination: selfDestination.trim(),
        purpose: purposeText,
        passengersCount: Math.max(1, Number(selfPassengers) || 1),
        tripType: selfTripType,
        startOdometerKm: kmVal.km,
        scheduleId: onSaveDriverSchedule ? scheduleId : undefined,
      });

      resetSelfForm();
      setMsg({
        type: 'success',
        text: `Perjalanan 1-klik dimulai (${created.ticketNumber})! Jam berangkat tercatat otomatis mengikuti waktu sistem.`,
      });
    } catch (err) {
      console.error(err);
      setMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memulai perjalanan langsung.',
      });
    } finally {
      setBusyId(null);
    }
  };

  // Selesaikan Perjalanan Aktif (Wajib KM Akhir & Jam Kembali Otomatis Sistem)
  const handleCompleteActiveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myActiveTrip || myActiveTrip.details.type !== 'kendaraan' || !onUpdateTripTracking) return;
    setMsg(null);

    const prevTracking = myActiveTrip.details.data.tripTracking;
    const startKm = getStartOdometerKm(prevTracking);
    const endCheck = validateEndOdometer(activeEndKm, startKm);
    if (!endCheck.valid) {
      setMsg({ type: 'error', text: endCheck.error });
      return;
    }

    setBusyId('complete-active');
    try {
      const loc = await captureCurrentGpsPosition(
        { name: currentUser.name, nik: currentUser.nik },
        {
          odometerKm: endCheck.formatted,
          note: activeEndNote.trim() || undefined,
          isDestination: true,
        }
      );
      const completedAtIso = new Date().toISOString();
      await onUpdateTripTracking(
        myActiveTrip.id,
        {
          ...prevTracking,
          status: 'completed',
          startOdometerKm: startKm ?? prevTracking?.startOdometerKm,
          completedAt: completedAtIso,
          endOdometerKm: endCheck.km,
          totalDistanceKm: endCheck.distanceKm,
          completeLocation: loc,
          driverNotes: activeEndNote.trim() || prevTracking?.driverNotes,
        },
        myActiveTrip.details.data.vehicleId,
        'Tersedia'
      );
      setActiveEndKm('');
      setActiveEndNote('');
      setMsg({
        type: 'success',
        text: `Perjalanan selesai! Jam kembali tercatat otomatis mengikuti waktu sistem & KM Akhir ${endCheck.formatted}.`,
      });
    } catch (err) {
      console.error(err);
      setMsg({ type: 'error', text: 'Gagal mengakhiri perjalanan. Silakan coba lagi.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* =====================================================================
          BAGIAN 1: TABEL JADWAL HARIAN SELURUH DRIVER (DIATUR ADMIN HRGA)
          Tampil di Dashboard SEMUA Driver (Driver A tahu jadwal Driver B, dst.)
          Murni Tabel Read-Only bagi Driver — tidak bisa diutak-atik oleh Driver!
         ===================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B2545] text-white flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Tabel Jadwal Harian Seluruh Driver
                </h2>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <span>·</span>
                    <Lock className="w-3 h-3 text-slate-400" />
                    <span>Hanya Lihat (Diatur Admin HRGA)</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin
                  ? 'Jadwal harian yang Anda atur di sini tampil otomatis dalam bentuk tabel baca-saja di Dashboard seluruh driver.'
                  : 'Daftar penugasan harian resmi seluruh rekan driver dari Admin HRGA. Tabel ini hanya untuk dilihat dan tidak dapat diubah oleh driver.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onGoToDailyVehicleCheck && (
              <button
                type="button"
                onClick={onGoToDailyVehicleCheck}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center space-x-1.5 shadow-2xs"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Cek Harian Mobil</span>
              </button>
            )}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setBoardDayFilter('today')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  boardDayFilter === 'today'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hari Ini ({adminTodayCount})
              </button>
              <button
                type="button"
                onClick={() => setBoardDayFilter('tomorrow')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  boardDayFilter === 'tomorrow'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Besok ({adminTomorrowCount})
              </button>
              <button
                type="button"
                onClick={() => setBoardDayFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  boardDayFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua ({allAdminBoardSchedules.length})
              </button>
            </div>

            <select
              value={boardStatusFilter}
              onChange={(e) =>
                setBoardStatusFilter(
                  e.target.value as 'all' | 'has_task' | 'ongoing_duty' | 'no_schedule'
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
            >
              <option value="all">Semua Status</option>
              <option value="has_task">Ada Tugas / Masih Bertugas</option>
              <option value="ongoing_duty">Masih Bertugas (Lanjutan)</option>
              <option value="no_schedule">Belum Ada Jadwal</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={boardSearch}
                onChange={(e) => setBoardSearch(e.target.value)}
                placeholder="Cari driver / tujuan..."
                className="w-44 sm:w-52 pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {isAdmin && onGoToDriverSchedules && (
              <button
                type="button"
                onClick={onGoToDriverSchedules}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  Atur Jadwal Harian
                  {unscheduledCountOnFilter > 0 ? ` (${unscheduledCountOnFilter} Belum Diatur)` : ''}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Pure Read-Only Table View */}
        <div className="overflow-x-auto">
          {displayedBoardSchedules.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada jadwal harian driver dari Admin HRGA untuk filter{' '}
              <strong>
                {boardDayFilter === 'today'
                  ? 'Hari Ini'
                  : boardDayFilter === 'tomorrow'
                  ? 'Besok'
                  : 'Semua Tanggal'}
              </strong>
              .
            </div>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider w-10">
                    No
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider whitespace-nowrap">
                    Tanggal &amp; Jam
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider whitespace-nowrap">
                    Nama Driver
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider min-w-[220px]">
                    Tujuan / Rute Perjalanan
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider whitespace-nowrap">
                    Unit Kendaraan
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider min-w-[200px]">
                    Keperluan &amp; Catatan
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-bold uppercase tracking-wider whitespace-nowrap">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {displayedBoardSchedules.map((sch, idx) => {
                  const isMe =
                    isDriver &&
                    (sch.driverId === currentUser.id || sch.driverNik === currentUser.nik);
                  const isNoSchedule = sch.status === 'no_schedule';
                  const isOngoingDuty = sch.status === 'ongoing_duty';
                  const hasAssignedVehicle =
                    Boolean(sch.plateNumber) && sch.plateNumber !== '-';
                  return (
                    <tr
                      key={sch.id}
                      className={
                        isMe
                          ? 'bg-sky-50/50'
                          : isNoSchedule
                          ? 'bg-slate-50/40 hover:bg-slate-50/80'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-4 py-3.5 font-mono text-slate-500 align-top">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="font-semibold text-slate-900">
                          {formatWibShortDate(sch.date)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {isNoSchedule
                            ? sch.plannedTime
                              ? `Standby ${sch.plannedTime} WIB`
                              : 'Standby / Menunggu'
                            : isOngoingDuty
                            ? sch.plannedTime
                              ? `Lanjut ${sch.plannedTime} WIB`
                              : 'Tugas Berlanjut'
                            : sch.plannedTime
                            ? `Pukul ${sch.plannedTime} WIB`
                            : 'Menyesuaikan'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{sch.driverName}</span>
                          {isMe && (
                            <span className="text-[11px] font-semibold text-blue-700">
                              (Anda)
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          NIK: {sch.driverNik}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        {isNoSchedule ? (
                          <div>
                            <div className="font-semibold text-slate-500 flex items-start gap-1.5">
                              <CalendarOff className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span>{sch.destination || 'Belum Ada Jadwal Antar / Jemput'}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 pl-5">
                              Belum ada penugasan antar / jemput
                            </div>
                          </div>
                        ) : isOngoingDuty ? (
                          <div>
                            <div className="font-bold text-indigo-950 flex items-start gap-1.5">
                              <Navigation className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                              <span>{sch.destination || 'Masih Dalam Penugasan Operasional'}</span>
                            </div>
                            <div className="text-[11px] text-indigo-700/80 mt-0.5 pl-5">
                              Lanjutan tugas aktif — Tidak standby di kantor
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="font-bold text-slate-900 flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                              <span>{sch.destination}</span>
                            </div>
                            {sch.tripType && sch.tripType !== '-' && (
                              <div className="text-[11px] text-slate-500 mt-0.5 pl-5">
                                Wilayah:{' '}
                                <span className="font-medium text-slate-700">{sch.tripType}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        {hasAssignedVehicle ? (
                          <>
                            <div className="font-semibold text-slate-900">{sch.vehicleName}</div>
                            <div className="font-mono text-[11px] font-bold text-slate-600 mt-0.5">
                              {sch.plateNumber}
                            </div>
                          </>
                        ) : isOngoingDuty ? (
                          <>
                            <div className="font-medium text-indigo-900">
                              {sch.vehicleName || 'Sesuai Tugas Aktif'}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">Unit sedang dibawa</div>
                          </>
                        ) : (
                          <>
                            <div className="font-medium text-slate-500">Belum Ditentukan</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">Standby Pool</div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-slate-700">
                        <div className={isNoSchedule ? 'text-slate-500' : 'text-slate-800'}>
                          {sch.purpose}
                        </div>
                        {!isNoSchedule && !isOngoingDuty && (sch.passengersInfo || sch.passengersCount) && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Penumpang: {sch.passengersInfo || `${sch.passengersCount} orang`}
                          </div>
                        )}
                        {sch.notes && (
                          <div className="text-[11px] text-amber-800 mt-1">
                            Ket: {sch.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        {sch.status === 'in_progress' ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                            Sedang Jalan
                          </span>
                        ) : sch.status === 'ongoing_duty' ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700">
                            <span className="w-2 h-2 rounded-full bg-indigo-500" />
                            Masih Bertugas
                          </span>
                        ) : sch.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            Selesai
                          </span>
                        ) : sch.status === 'no_schedule' ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
                            <span className="w-2 h-2 rounded-full bg-slate-400" />
                            Belum Ada Jadwal
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
                            <span className="w-2 h-2 rounded-full bg-blue-600" />
                            Terjadwal
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* =====================================================================
          BAGIAN 2 (KHUSUS DRIVER): ATUR JADWAL SENDIRI & MULAI PERJALANAN (1-KLIK)
          Para driver bisa mengatur jadwal sendiri yang sama fungsinya dengan
          MULAI PERJALANAN (1-KLIK) + jam berangkat & kembali otomatis sistem.
         ===================================================================== */}
      {isDriver && (
        <>
          {msg && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                msg.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
              }`}
            >
              {msg.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <span>{msg.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT COLUMN (7 Cols): FORM ATUR JADWAL SENDIRI & MULAI PERJALANAN (1-KLIK) */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Navigation className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Form Mulai Perjalanan Driver (1-Klik)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Langsung berangkat sekarang dalam 1 klik tanpa perlu membuat jadwal mandiri.
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleStartDirectNow} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-700">
                        Tanggal Rencana
                      </label>
                      <div className="flex items-center gap-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setSelfDate(todayWib)}
                          className="text-blue-700 hover:underline font-semibold cursor-pointer"
                        >
                          Hari Ini
                        </button>
                        <span className="text-slate-300">/</span>
                        <button
                          type="button"
                          onClick={() => setSelfDate(tomorrowWib)}
                          className="text-indigo-700 hover:underline font-semibold cursor-pointer"
                        >
                          Besok
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      value={selfDate}
                      onChange={(e) => setSelfDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Jam Rencana
                    </label>
                    <input
                      type="time"
                      value={selfPlannedTime}
                      onChange={(e) => setSelfPlannedTime(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Wilayah
                    </label>
                    <select
                      value={selfTripType}
                      onChange={(e) =>
                        setSelfTripType(e.target.value as 'Dalam Kota' | 'Luar Kota')
                      }
                      className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    >
                      <option value="Dalam Kota">Dalam Kota</option>
                      <option value="Luar Kota">Luar Kota</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Unit Mobil Operasional *
                    </label>
                    <select
                      value={selfVehicleId}
                      onChange={(e) => setSelfVehicleId(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    >
                      {allVehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.plateNumber} — {v.name} ({v.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Penumpang
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={selfPassengers}
                      onChange={(e) => setSelfPassengers(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tujuan Perjalanan *
                    </label>
                    <input
                      type="text"
                      value={selfDestination}
                      onChange={(e) => setSelfDestination(e.target.value)}
                      placeholder="Contoh: Bandung / Jakarta / KIIC Karawang"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Keperluan Dinas
                    </label>
                    <input
                      type="text"
                      value={selfPurpose}
                      onChange={(e) => setSelfPurpose(e.target.value)}
                      placeholder="Pengantaran sampel / dokumen / tamu..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-800">
                      KM Awal Speedometer (Wajib diisi bila langsung Mulai Perjalanan 1-Klik) *
                    </label>
                    {(() => {
                      const selV = allVehicles.find((v) => v.id === selfVehicleId);
                      if (!selV?.currentOdometerKm) return null;
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setSelfStartKm(formatOdometerInput(String(selV.currentOdometerKm)))
                          }
                          className="text-[10px] font-mono text-blue-700 hover:underline cursor-pointer"
                        >
                          Isi {selV.currentOdometerKm.toLocaleString('id-ID')} KM
                        </button>
                      );
                    })()}
                  </div>
                  <div className="relative">
                    <Gauge className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={selfStartKm}
                      onChange={(e) => setSelfStartKm(formatOdometerInput(e.target.value))}
                      placeholder="Contoh: 45.210 (isi saat langsung berangkat)"
                      className="w-full pl-9 pr-11 py-2 text-xs font-mono font-bold bg-white border border-emerald-400 rounded-lg text-slate-900"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-slate-400">
                      KM
                    </span>
                  </div>
                </div>

                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    Jam Berangkat &amp; Kembali Aktual:
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    Otomatis Sistem ({liveClockStr})
                  </span>
                </div>

                {myActiveTrip && myActiveTrip.details.type === 'kendaraan' && (
                  <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-amber-900">
                        Mulai Perjalanan Baru Terkunci Sementara
                      </div>
                      <p className="text-[11px] text-amber-900/90 leading-relaxed">
                        Perjalanan Anda sebelumnya (
                        <strong className="font-mono">{myActiveTrip.ticketNumber}</strong> ·{' '}
                        <strong className="font-mono">{myActiveTrip.details.data.plateNumber}</strong>{' '}
                        tujuan <strong>{myActiveTrip.details.data.destination}</strong>) belum selesai. Selesaikan perjalanan aktif di panel sebelah kanan terlebih dahulu sebelum memulai perjalanan baru.
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={busyId === 'start-now' || Boolean(myActiveTrip)}
                    className={`w-full py-2.5 px-4 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-xs ${
                      myActiveTrip
                        ? 'bg-slate-400 cursor-not-allowed opacity-80'
                        : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer'
                    }`}
                  >
                    {myActiveTrip ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Selesaikan Perjalanan Aktif Dulu</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          {busyId === 'start-now'
                            ? 'Memulai Perjalanan...'
                            : 'Mulai Perjalanan Sekarang (1-Klik)'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* RIGHT COLUMN (5 Cols): PERJALANAN AKTIF & STATUS OPERASIONAL DRIVER */}
            <div className="lg:col-span-5 space-y-4">
              {/* Active Trip Completion Card */}
              {myActiveTrip && myActiveTrip.details.type === 'kendaraan' ? (
                <div className="bg-white rounded-2xl border-2 border-amber-400 p-5 shadow-xs space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <span className="w-2 h-2 rounded-full bg-amber-600 animate-pulse" />
                      Perjalanan Aktif Anda
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(myActiveTrip)}
                      className="text-xs font-mono font-bold text-blue-700 hover:underline cursor-pointer"
                    >
                      {myActiveTrip.ticketNumber}
                    </button>
                  </div>

                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {myActiveTrip.details.data.destination}
                    </div>
                    <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-slate-500" />
                      <span className="font-semibold text-slate-800">
                        {myActiveTrip.details.data.vehicleName}
                      </span>
                      <span className="font-mono text-slate-700">
                        ({myActiveTrip.details.data.plateNumber})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Jam Berangkat (Sistem)</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatTimeWib(
                          myActiveTrip.details.data.tripTracking?.startedAt ||
                            myActiveTrip.details.data.departureDateTime
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">KM Awal Tercatat</div>
                      <div className="font-mono font-bold text-emerald-700 mt-0.5">
                        {formatOdometerKm(
                          getStartOdometerKm(myActiveTrip.details.data.tripTracking)
                        )}
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleCompleteActiveTrip} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        Kilometer Akhir Speedometer Saat Kembali *
                      </label>
                      <div className="relative">
                        <Gauge className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={activeEndKm}
                          onChange={(e) => setActiveEndKm(formatOdometerInput(e.target.value))}
                          required
                          placeholder="Masukkan angka KM Akhir..."
                          className="w-full pl-9 pr-12 py-2 text-sm font-mono font-bold bg-white border border-amber-400 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                          KM
                        </span>
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        value={activeEndNote}
                        onChange={(e) => setActiveEndNote(e.target.value)}
                        placeholder="Catatan kepulangan (opsional)..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                      />
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center justify-between px-1">
                      <span>Jam Kembali Otomatis Sistem:</span>
                      <span className="font-mono font-semibold text-slate-800">{liveClockStr}</span>
                    </div>

                    <button
                      type="submit"
                      disabled={busyId === 'complete-active'}
                      className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                      <span>
                        {busyId === 'complete-active'
                          ? 'Menyimpan Kepulangan...'
                          : 'Selesaikan Perjalanan Sekarang'}
                      </span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Status: Standby &amp; Siap Bertugas
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Tidak ada perjalanan aktif yang sedang berjalan
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-2.5">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-blue-600" />
                      <span>Petunjuk Alur Driver:</span>
                    </div>
                    <ul className="text-[11px] space-y-1.5 text-slate-600 list-disc pl-4">
                      <li>
                        Lihat <strong>Tabel Jadwal Harian</strong> di atas untuk penugasan resmi dari HRGA.
                      </li>
                      <li>
                        Untuk mulai jalan, cukup isi form di sebelah kiri lalu klik{' '}
                        <strong className="text-emerald-700">Mulai Perjalanan Sekarang (1-Klik)</strong>.
                      </li>
                      <li>
                        Jam keberangkatan dan kepulangan otomatis tercatat sesuai jam sistem saat ini ({liveClockStr}).
                      </li>
                      <li>
                        Setelah kembali ke kantor, masukkan KM akhir speedometer pada panel ini untuk menyelesaikan perjalanan.
                      </li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Tabel Sederhana Riwayat Perjalanan Seluruh Driver */}
      <DriverTripHistoryTable
        currentUser={currentUser}
        trips={allRequests.filter(
          (r) =>
            r.category === 'kendaraan' &&
            r.details.type === 'kendaraan' &&
            r.status !== 'rejected' &&
            r.details.data.vehicleApprovalStatus !== 'rejected' &&
            (r.details.data.tripTracking?.status === 'in_progress' ||
              r.details.data.tripTracking?.status === 'completed' ||
              r.status === 'approved')
        )}
        allVehicles={allVehicles}
        allUsers={allUsers}
        driverSchedules={driverSchedules}
        driverAttendances={driverAttendances}
        onOpenDetail={onOpenDetail}
        title="Riwayat Perjalanan Driver"
        subtitle={
          currentUser.role === 'admin'
            ? 'Daftar keberangkatan, kepulangan, KM awal/akhir, jarak tempuh, dan jam lembur pengemudi'
            : 'Daftar keberangkatan, kepulangan, KM awal/akhir, dan jarak tempuh pengemudi'
        }
        showToolbar={true}
        showDriverFilter={true}
        maxRows={10}
        onViewAll={onGoToDriverTrips}
      />
    </div>
  );
};
