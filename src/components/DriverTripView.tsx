import React, { useState, useMemo, useEffect } from 'react';
import {
  User,
  RequestItem,
  Vehicle,
  DriverTripTracking,
  LiveTelemetryPing,
  DirectDriverTripParams,
  DriverSchedule,
  DriverAttendance,
} from '../types';
import {
  isDriverUser,
  findActiveDriverTrip,
  formatActiveTripLockMessage,
  isGenericOfficeDriverLabel,
} from '../utils/userUtils';
import { captureCurrentGpsPosition } from '../utils/geolocation';
import {
  formatOdometerInput,
  formatOdometerKm,
  getStartOdometerKm,
  parseOdometerKm,
  validateEndOdometer,
  validateStartOdometer,
} from '../utils/odometer';
import {
  Car,
  Clock,
  Play,
  Flag,
  CheckCircle2,
  AlertCircle,
  Compass,
  Lock,
  Plus,
  Fuel,
  CalendarClock,
  Radio,
  Gauge,
} from 'lucide-react';
import { DriverTripHistoryTable } from './DriverTripHistoryTable';

interface DriverTripViewProps {
  currentUser: User;
  allRequests: RequestItem[];
  allVehicles: Vehicle[];
  allUsers: User[];
  driverSchedules?: DriverSchedule[];
  driverAttendances?: DriverAttendance[];
  onUpdateTripTracking: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void>;
  onStartDirectDriverTrip?: (params: DirectDriverTripParams) => Promise<RequestItem>;
  onGoToDriverSchedules?: () => void;
  onOpenDetail: (request: RequestItem) => void;
  onOpenNewBooking?: () => void;
  onGoToVehicles?: () => void;
  onGoToMonitoring?: () => void;
  onGoToVehicleManagement?: () => void;
  onGoToDriverAttendance?: () => void;
  onGoToDriverFuel?: (vehicleId?: string, tripId?: string) => void;
}

export const DriverTripView: React.FC<DriverTripViewProps> = ({
  currentUser,
  allRequests,
  allVehicles,
  allUsers,
  driverSchedules = [],
  driverAttendances = [],
  onUpdateTripTracking,
  onStartDirectDriverTrip,
  onGoToDriverSchedules,
  onOpenDetail,
  onOpenNewBooking,
  onGoToVehicles,
  onGoToMonitoring,
  onGoToDriverAttendance,
  onGoToDriverFuel,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);

  // Interactive trip inputs per requestId (for active / ready trips needing KM Awal / KM Akhir)
  const [odometerInputs, setOdometerInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [loadingTripId, setLoadingTripId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<{ id: string; text: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<{ id: string; text: string } | null>(null);

  // 1-Click Direct Start Trip Panel State
  const [showQuickStartPanel, setShowQuickStartPanel] = useState<boolean>(false);
  const [quickVehicleId, setQuickVehicleId] = useState<string>(allVehicles[0]?.id || '');
  const [quickTripType, setQuickTripType] = useState<'Dalam Kota' | 'Luar Kota'>('Dalam Kota');
  const [quickDestination, setQuickDestination] = useState<string>('');
  const [quickPassengerName, setQuickPassengerName] = useState<string>('');
  const [quickPurpose, setQuickPurpose] = useState<string>('');
  const [quickPassengers, setQuickPassengers] = useState<number>(1);
  const [quickStartKm, setQuickStartKm] = useState<string>('');
  const [quickNote, setQuickNote] = useState<string>('');
  const [isQuickStarting, setIsQuickStarting] = useState<boolean>(false);
  const [quickFeedback, setQuickFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const liveWibClock = useMemo(() => {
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

  const vehicleRequests = useMemo(() => {
    return allRequests.filter((r) => {
      if (r.category !== 'kendaraan' || r.details.type !== 'kendaraan') return false;
      const isRejected =
        r.status === 'rejected' || r.details.data.vehicleApprovalStatus === 'rejected';
      if (isRejected) return false;
      if (isAdmin) {
        return (
          r.status === 'approved' ||
          r.details.data.vehicleApprovalStatus === 'approved' ||
          r.details.data.tripTracking?.status === 'in_progress' ||
          r.details.data.tripTracking?.status === 'completed'
        );
      }
      return true;
    });
  }, [allRequests, isAdmin]);

  // All non-rejected trips visible in the shared simple Driver Trip History table
  // Both Admin and Drivers can see the clean driver trip history table, while interactive controls below only show for own/assigned trips
  const historyTableTrips = useMemo(() => {
    return vehicleRequests.filter((r) => {
      if (r.details.type !== 'kendaraan') return false;
      const status = r.details.data.tripTracking?.status || 'not_started';
      return status === 'in_progress' || status === 'completed' || r.status === 'approved';
    });
  }, [vehicleRequests]);

  // Trips requiring interactive KM Awal / KM Akhir action by current user
  const actionableTrips = useMemo(() => {
    return vehicleRequests.filter((r) => {
      if (r.details.type !== 'kendaraan') return false;
      const d = r.details.data;
      const status = d.tripTracking?.status || 'not_started';
      if (status === 'completed') return false;

      if (!isAdmin) {
        const isAssignedToCurrentDriver =
          d.driverName?.toLowerCase() === currentUser.name.toLowerCase() ||
          r.userName?.toLowerCase() === currentUser.name.toLowerCase() ||
          r.userId === currentUser.id;
        const isOpenOfficeDriverTask =
          d.driverType === 'Driver Kantor' &&
          (!d.driverName || d.driverName.toLowerCase().includes('driver kantor'));
        return isAssignedToCurrentDriver || isOpenOfficeDriverTask;
      }

      // For Admin, keep the view clean: only show active in_progress trips in the quick-complete strip if needed
      return status === 'in_progress';
    });
  }, [vehicleRequests, isAdmin, currentUser]);

  const myActiveTrip = useMemo(() => {
    if (!isDriver) return null;
    return findActiveDriverTrip(allRequests, currentUser);
  }, [allRequests, isDriver, currentUser]);

  const activeDriverTrip = useMemo(() => {
    if (!isAdmin && isDriver) return myActiveTrip || undefined;
    return actionableTrips.find(
      (r) =>
        r.details.type === 'kendaraan' &&
        r.details.data.tripTracking?.status === 'in_progress'
    );
  }, [isAdmin, isDriver, myActiveTrip, actionableTrips]);

  const getBlockingActiveTripForCard = (req: RequestItem): RequestItem | null => {
    if (req.details.type !== 'kendaraan') return null;
    if (!isAdmin && isDriver && myActiveTrip && myActiveTrip.id !== req.id) {
      return myActiveTrip;
    }
    const rawAssignedName = req.details.data.driverName;
    if (rawAssignedName && !isGenericOfficeDriverLabel(rawAssignedName)) {
      const matchedUser = allUsers.find(
        (u) => u.name.trim().toLowerCase() === rawAssignedName.trim().toLowerCase()
      );
      return findActiveDriverTrip(
        allRequests,
        matchedUser || { name: rawAssignedName },
        req.id
      );
    }
    return null;
  };

  const handleStartTrip = async (request: RequestItem) => {
    if (request.category !== 'kendaraan' || request.details.type !== 'kendaraan') return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const blockingTrip = getBlockingActiveTripForCard(request);
    if (blockingTrip) {
      const subjectLabel =
        !isAdmin ||
        (request.details.data.driverName || '').trim().toLowerCase() ===
          currentUser.name.trim().toLowerCase()
          ? 'Anda'
          : `Driver ${request.details.data.driverName || currentUser.name}`;
      setErrorMessage({
        id: request.id,
        text: formatActiveTripLockMessage(blockingTrip, subjectLabel),
      });
      return;
    }

    const validation = validateStartOdometer(odometerInputs[request.id] ?? '');
    if (!validation.valid) {
      setErrorMessage({
        id: request.id,
        text: validation.error,
      });
      return;
    }

    setLoadingTripId(request.id);
    const odometer = validation.formatted;
    const note = noteInputs[request.id]?.trim() || undefined;

    try {
      const locationLog = await captureCurrentGpsPosition(
        { name: currentUser.name, nik: currentUser.nik },
        { odometerKm: odometer, note }
      );

      const initialPing: LiveTelemetryPing = {
        latitude: locationLog.latitude,
        longitude: locationLog.longitude,
        speedKmh: 0,
        headingDeg: 0,
        accuracy: locationLog.accuracy || 10,
        timestamp: locationLog.timestamp,
        movementStatus: 'idle',
        addressHint: locationLog.addressHint || 'Pabrik PT Seikou Seat Cover (Kab. Bandung)',
        odometerKm: odometer,
        trafficStatus: 'Lancar',
      };

      const existingTracking = request.details.data.tripTracking;
      const updatedTracking: DriverTripTracking = {
        ...existingTracking,
        status: 'in_progress',
        startedAt: locationLog.timestamp,
        startOdometerKm: validation.km,
        startLocation: locationLog,
        currentLocation: initialPing,
        lastPingAt: locationLog.timestamp,
        routeHistory: [initialPing],
      };

      await onUpdateTripTracking(
        request.id,
        updatedTracking,
        request.details.data.vehicleId,
        'Sedang Digunakan'
      );

      setSuccessMessage({
        id: request.id,
        text: `Perjalanan dimulai pada Kilometer Awal ${odometer}.`,
      });
      setOdometerInputs((prev) => ({ ...prev, [request.id]: '' }));
      setNoteInputs((prev) => ({ ...prev, [request.id]: '' }));
    } catch (err) {
      console.error(err);
      setErrorMessage({
        id: request.id,
        text:
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat memulai perjalanan. Silakan coba lagi.',
      });
    } finally {
      setLoadingTripId(null);
    }
  };

  const handleCompleteTrip = async (request: RequestItem) => {
    if (request.category !== 'kendaraan' || request.details.type !== 'kendaraan') return;
    setErrorMessage(null);
    setSuccessMessage(null);

    const existingTracking = request.details.data.tripTracking;
    const startKm = getStartOdometerKm(existingTracking);
    const validation = validateEndOdometer(odometerInputs[request.id] ?? '', startKm);
    if (!validation.valid) {
      setErrorMessage({
        id: request.id,
        text: validation.error,
      });
      return;
    }

    setLoadingTripId(request.id);
    const odometer = validation.formatted;
    const note = noteInputs[request.id]?.trim() || undefined;

    try {
      const locationLog = await captureCurrentGpsPosition(
        { name: currentUser.name, nik: currentUser.nik },
        { odometerKm: odometer, note, isDestination: true }
      );

      const updatedTracking: DriverTripTracking = {
        ...existingTracking,
        status: 'completed',
        startOdometerKm: startKm ?? existingTracking?.startOdometerKm,
        completedAt: locationLog.timestamp,
        endOdometerKm: validation.km,
        totalDistanceKm: validation.distanceKm,
        completeLocation: locationLog,
      };

      await onUpdateTripTracking(
        request.id,
        updatedTracking,
        request.details.data.vehicleId,
        'Tersedia'
      );

      setSuccessMessage({
        id: request.id,
        text: `Perjalanan selesai tercatat (KM Akhir ${odometer}).`,
      });
      setOdometerInputs((prev) => ({ ...prev, [request.id]: '' }));
      setNoteInputs((prev) => ({ ...prev, [request.id]: '' }));
    } catch (err) {
      console.error(err);
      setErrorMessage({
        id: request.id,
        text: 'Terjadi kendala saat menyelesaikan perjalanan. Silakan coba lagi.',
      });
    } finally {
      setLoadingTripId(null);
    }
  };

  const handleQuickStartDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onStartDirectDriverTrip) return;
    setQuickFeedback(null);

    const existingOwnActive = findActiveDriverTrip(allRequests, currentUser);
    if (existingOwnActive) {
      setQuickFeedback({
        type: 'error',
        text: formatActiveTripLockMessage(existingOwnActive, 'Anda'),
      });
      return;
    }

    if (!quickDestination.trim()) {
      setQuickFeedback({
        type: 'error',
        text: 'Tujuan perjalanan wajib diisi sebelum memulai perjalanan.',
      });
      return;
    }

    const kmCheck = validateStartOdometer(quickStartKm);
    if (!kmCheck.valid) {
      setQuickFeedback({
        type: 'error',
        text: kmCheck.error,
      });
      return;
    }

    setIsQuickStarting(true);
    try {
      const passengerClean = quickPassengerName.trim();
      const created = await onStartDirectDriverTrip({
        driver: currentUser,
        vehicleId: quickVehicleId || allVehicles[0]?.id || 'vhc-1',
        destination: quickDestination.trim(),
        purpose: quickPurpose.trim() || 'Tugas Operasional Driver PT Seikou Seat Cover',
        passengersInfo: passengerClean || undefined,
        passengersCount: Math.max(1, Number(quickPassengers) || 1),
        tripType: quickTripType,
        startOdometerKm: kmCheck.km,
        driverNotes: quickNote.trim() || undefined,
      });

      setQuickDestination('');
      setQuickPassengerName('');
      setQuickPurpose('');
      setQuickStartKm('');
      setQuickNote('');
      setShowQuickStartPanel(false);
      setQuickFeedback({
        type: 'success',
        text: `Perjalanan dimulai (${created.ticketNumber}) dengan KM Awal ${kmCheck.formatted}.`,
      });
    } catch (err) {
      console.error(err);
      setQuickFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memulai perjalanan langsung. Silakan coba lagi.',
      });
    } finally {
      setIsQuickStarting(false);
    }
  };

  if (!isAdmin && !isDriver) {
    return (
      <div className="max-w-4xl mx-auto py-8 px-4">
        <div className="p-8 rounded-2xl bg-white border border-slate-200/90 shadow-2xs text-center space-y-4">
          <div className="w-14 h-14 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0B2545]">
              Hak Akses Khusus Driver / Pengemudi Mobil
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
              Halaman ini diperuntukkan bagi personil Driver dan Admin HRGA PT Seikou Seat Cover.
            </p>
          </div>
          {onGoToVehicles && (
            <button
              onClick={onGoToVehicles}
              className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold transition-all cursor-pointer"
            >
              Lihat Jadwal &amp; Ketersediaan Mobil
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Clean Header */}
      <div className="bg-white border border-slate-200/90 rounded-xl px-5 py-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Riwayat Perjalanan Driver
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAdmin
              ? 'Logsheet keberangkatan, kepulangan otomatis sistem, odometer KM awal/akhir, jarak tempuh, dan jam lembur pengemudi.'
              : 'Logsheet keberangkatan, kepulangan otomatis sistem, odometer KM awal/akhir, dan jarak tempuh pengemudi.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDriver && onStartDirectDriverTrip ? (
            <button
              type="button"
              onClick={() => setShowQuickStartPanel((prev) => !prev)}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {showQuickStartPanel
                  ? 'Tutup Form Mulai Jalan'
                  : 'Mulai Perjalanan (1-Klik)'}
              </span>
            </button>
          ) : (
            onOpenNewBooking && (
              <button
                type="button"
                onClick={onOpenNewBooking}
                className="px-3.5 py-2 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white font-semibold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Perjalanan</span>
              </button>
            )
          )}

          {onGoToDriverSchedules && (
            <button
              type="button"
              onClick={onGoToDriverSchedules}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5 text-slate-600" />
              <span>{isAdmin ? 'Jadwal Driver' : 'Jadwal Saya'}</span>
            </button>
          )}

          {onGoToDriverFuel && (
            <button
              type="button"
              onClick={() =>
                onGoToDriverFuel(
                  activeDriverTrip && activeDriverTrip.details.type === 'kendaraan'
                    ? activeDriverTrip.details.data.vehicleId
                    : undefined,
                  activeDriverTrip?.id
                )
              }
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Fuel className="w-3.5 h-3.5 text-amber-600" />
              <span>Isi BBM</span>
            </button>
          )}

          {onGoToDriverAttendance && (
            <button
              type="button"
              onClick={onGoToDriverAttendance}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-slate-600" />
              <span>Absensi</span>
            </button>
          )}

          {isAdmin && onGoToMonitoring && (
            <button
              type="button"
              onClick={onGoToMonitoring}
              className="px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-medium text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5 text-emerald-600" />
              <span>Live GPS</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {quickFeedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            quickFeedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900 font-medium'
          }`}
        >
          <div className="flex items-center gap-2">
            {quickFeedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{quickFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setQuickFeedback(null)}
            className="text-slate-400 hover:text-slate-700 text-xs cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Collapsible 1-Click Direct Start Trip Form for Drivers */}
      {isDriver && onStartDirectDriverTrip && showQuickStartPanel && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Mulai Perjalanan Langsung (1-Klik)
              </h3>
              <p className="text-xs text-slate-500">
                Jam berangkat &amp; pulang tercatat otomatis oleh sistem ({liveWibClock}).
              </p>
            </div>
          </div>

          {myActiveTrip && myActiveTrip.details.type === 'kendaraan' && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Perjalanan aktif <strong>{myActiveTrip.details.data.plateNumber}</strong> ke{' '}
                <strong>{myActiveTrip.details.data.destination}</strong> belum selesai. Selesaikan terlebih dahulu sebelum memulai perjalanan baru.
              </span>
            </div>
          )}

          <form
            onSubmit={handleQuickStartDirectSubmit}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor Polisi / Unit *
              </label>
              <select
                value={quickVehicleId}
                onChange={(e) => setQuickVehicleId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-500"
              >
                {allVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} - {v.plateNumber}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tujuan &amp; Lokasi *
              </label>
              <input
                type="text"
                value={quickDestination}
                onChange={(e) => setQuickDestination(e.target.value)}
                required
                placeholder="Contoh: Holis / PT. Aski - Cibitung"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Penumpang
              </label>
              <input
                type="text"
                value={quickPassengerName}
                onChange={(e) => setQuickPassengerName(e.target.value)}
                placeholder="Contoh: Vivi Valentina (kosongkan jika tidak ada)"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="md:col-span-3">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  KM Awal *
                </label>
                {(() => {
                  const selV = allVehicles.find((v) => v.id === quickVehicleId);
                  if (!selV?.currentOdometerKm) return null;
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setQuickStartKm(formatOdometerInput(String(selV.currentOdometerKm)))
                      }
                      className="text-[11px] text-blue-700 hover:underline cursor-pointer"
                    >
                      Isi {selV.currentOdometerKm}
                    </button>
                  );
                })()}
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={quickStartKm}
                onChange={(e) => setQuickStartKm(formatOdometerInput(e.target.value))}
                required
                placeholder="Contoh: 123284"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Wilayah
              </label>
              <select
                value={quickTripType}
                onChange={(e) => setQuickTripType(e.target.value as 'Dalam Kota' | 'Luar Kota')}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="Dalam Kota">Dalam Kota</option>
                <option value="Luar Kota">Luar Kota</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keperluan (Opsional)
              </label>
              <input
                type="text"
                value={quickPurpose}
                onChange={(e) => setQuickPurpose(e.target.value)}
                placeholder="Contoh: Pengantaran dokumen / jemput tamu"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jml Penumpang
              </label>
              <input
                type="number"
                min={1}
                max={15}
                value={quickPassengers}
                onChange={(e) => setQuickPassengers(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>

            <div className="md:col-span-4">
              <button
                type="submit"
                disabled={isQuickStarting || Boolean(myActiveTrip)}
                className={`w-full py-2 px-4 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 ${
                  myActiveTrip
                    ? 'bg-slate-400 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {isQuickStarting
                    ? 'Memulai...'
                    : 'Mulai Perjalanan Sekarang'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Compact Action Strip ONLY when a trip needs KM Awal / KM Akhir input */}
      {actionableTrips.length > 0 && (
        <div className="space-y-2.5">
          {actionableTrips.map((req) => {
            if (req.details.type !== 'kendaraan') return null;
            const d = req.details.data;
            const tracking = d.tripTracking || { status: 'not_started' };
            const isInProgress = tracking.status === 'in_progress';
            const isThisLoading = loadingTripId === req.id;
            const recordedStartKm = getStartOdometerKm(tracking);
            const typedKm = parseOdometerKm(odometerInputs[req.id]);
            const liveDelta =
              isInProgress && recordedStartKm !== null && typedKm !== null
                ? typedKm - recordedStartKm
                : null;
            const blockingTrip =
              !isInProgress ? getBlockingActiveTripForCard(req) : null;
            const err = errorMessage?.id === req.id ? errorMessage.text : null;
            const ok = successMessage?.id === req.id ? successMessage.text : null;

            return (
              <div
                key={req.id}
                className={`rounded-xl border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  isInProgress
                    ? 'bg-[#ADF0D6]/55 border-emerald-300'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-900">
                    <span className="font-bold">
                      {d.driverName || req.userName}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-medium">
                      {d.vehicleName} - {d.plateNumber}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span>Tujuan: <strong>{d.destination}</strong></span>
                    {isInProgress && recordedStartKm !== null && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-700">
                          KM Awal: <strong>{recordedStartKm}</strong>
                        </span>
                      </>
                    )}
                  </div>
                  {liveDelta !== null && (
                    <div
                      className={`text-[11px] font-mono ${
                        liveDelta >= 0 ? 'text-emerald-900' : 'text-rose-700'
                      }`}
                    >
                      {liveDelta >= 0
                        ? `Jarak tempuh: ${liveDelta} KM`
                        : `KM Akhir kurang dari KM Awal (${liveDelta})`}
                    </div>
                  )}
                  {err && <div className="text-[11px] text-rose-700 font-medium">{err}</div>}
                  {ok && <div className="text-[11px] text-emerald-800 font-medium">{ok}</div>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="relative">
                    <Gauge className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={odometerInputs[req.id] ?? ''}
                      onChange={(e) => {
                        setOdometerInputs({
                          ...odometerInputs,
                          [req.id]: formatOdometerInput(e.target.value),
                        });
                        if (errorMessage?.id === req.id) setErrorMessage(null);
                      }}
                      placeholder={
                        isInProgress
                          ? `Isi KM Akhir (min ${recordedStartKm ?? 0})`
                          : 'Isi KM Awal *'
                      }
                      className="pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 w-44 focus:outline-none focus:border-slate-500"
                    />
                  </div>

                  {isInProgress ? (
                    <button
                      type="button"
                      disabled={isThisLoading}
                      onClick={() => handleCompleteTrip(req)}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isThisLoading ? (
                        <Compass className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Flag className="w-3.5 h-3.5" />
                      )}
                      <span>Selesai Perjalanan</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isThisLoading || Boolean(blockingTrip)}
                      onClick={() => handleStartTrip(req)}
                      title={
                        blockingTrip
                          ? 'Selesaikan perjalanan aktif sebelumnya terlebih dahulu'
                          : undefined
                      }
                      className={`px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 ${
                        blockingTrip
                          ? 'bg-slate-400 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                      }`}
                    >
                      {blockingTrip ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>
                        {blockingTrip ? 'Terkunci' : 'Mulai Perjalanan'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenDetail(req)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white border border-slate-200 text-xs text-slate-700 cursor-pointer"
                  >
                    Detail
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MAIN SIMPLE DRIVER TRIP HISTORY TABLE (MATCHING REFERENCE LAYOUT) */}
      <DriverTripHistoryTable
        currentUser={currentUser}
        trips={historyTableTrips}
        allVehicles={allVehicles}
        allUsers={allUsers}
        driverSchedules={driverSchedules}
        driverAttendances={driverAttendances}
        onOpenDetail={onOpenDetail}
        showToolbar={true}
        showDriverFilter={true}
      />
    </div>
  );
};
