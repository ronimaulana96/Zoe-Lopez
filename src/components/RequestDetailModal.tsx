import React, { useState, useEffect } from 'react';
import { RequestItem, User, KendaraanRequestDetails, DriverTripTracking, TripLocationLog, Vehicle } from '../types';
import { formatDateIndo, formatDateTimeIndo, formatRupiah } from '../utils/storage';
import { captureCurrentGpsPosition } from '../utils/geolocation';
import {
  isDriverUser,
  findActiveDriverTrip,
  formatActiveTripLockMessage,
  isGenericOfficeDriverLabel,
  isSpjConfiguredByAdmin,
} from '../utils/userUtils';
import {
  formatOdometerInput,
  formatOdometerKm,
  getEndOdometerKm,
  getStartOdometerKm,
  getTripDistanceKm,
  parseOdometerKm,
  validateEndOdometer,
  validateStartOdometer,
} from '../utils/odometer';
import { 
  X, 
  CheckCircle2, 
  XCircle, 
  Clock3, 
  Printer, 
  ShieldCheck, 
  Palmtree, 
  Milk, 
  Paperclip, 
  Car, 
  Pill, 
  Clock, 
  Lock,
  UserCheck,
  AlertCircle,
  Banknote,
  Navigation,
  MapPin,
  Compass,
  Radio,
  ExternalLink,
  LocateFixed,
  Play,
  CheckCircle,
  Copy,
  Check,
  ShieldAlert,
  Flag
} from 'lucide-react';

interface RequestDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: RequestItem | null;
  currentUser: User;
  allUsers?: User[];
  allRequests?: RequestItem[];
  onUpdateStatus: (
    requestId: string, 
    status: 'approved' | 'rejected', 
    notes: string,
    vehicleDetailsUpdate?: Partial<KendaraanRequestDetails>
  ) => void;
  onSupervisorAction?: (requestId: string, action: 'approved' | 'rejected', notes: string) => void;
  onOpenPrintSlip: (request: RequestItem) => void;
  onUpdateTripTracking?: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void> | void;
  onSwitchRequest?: (request: RequestItem) => void;
}

export const RequestDetailModal: React.FC<RequestDetailModalProps> = ({
  isOpen,
  onClose,
  request,
  currentUser,
  allUsers = [],
  allRequests = [],
  onUpdateStatus,
  onSupervisorAction,
  onOpenPrintSlip,
  onUpdateTripTracking,
  onSwitchRequest,
}) => {
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [vehicleDecision, setVehicleDecision] = useState<'approved' | 'rejected'>('approved');
  const [spjDecision, setSpjDecision] = useState<'approved' | 'rejected'>('approved');
  const [showEditApproval, setShowEditApproval] = useState(false);
  const [adminSpjAmount, setAdminSpjAmount] = useState<number>(0);
  const [adminSpjDays, setAdminSpjDays] = useState<number>(1);
  const [adminSpjNotes, setAdminSpjNotes] = useState<string>('');
  const [spjSavedNotice, setSpjSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (request && request.category === 'kendaraan' && request.details.type === 'kendaraan') {
      const d = request.details.data;
      const vStat = d.vehicleApprovalStatus;
      const sStat = d.spjApprovalStatus;
      const configured = isSpjConfiguredByAdmin(d);
      setVehicleDecision(vStat === 'rejected' ? 'rejected' : 'approved');
      setSpjDecision(sStat === 'rejected' ? 'rejected' : 'approved');
      setAdminSpjAmount(configured ? Math.max(0, Number(d.spjAmount || 0)) : 0);
      setAdminSpjDays(Math.max(1, Number(d.spjDays || 1)));
      setAdminSpjNotes(
        configured && d.spjNotes
          ? d.spjNotes
          : 'Uang Saku & Uang Makan Dinas Luar Kota (Ditetapkan Admin HRGA)'
      );
    }
    setReviewNotes('');
    setActionError(null);
    setShowEditApproval(false);
    setSpjSavedNotice(null);
    setLocationError(null);
    setOdometerValidationError(null);
    setTripLockError(null);
    setGpsSuccessNotice(null);
    setOdometerInput('');
    setTripNoteInput('');
  }, [request?.id]);

  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [odometerValidationError, setOdometerValidationError] = useState<string | null>(null);
  const [tripLockError, setTripLockError] = useState<string | null>(null);
  const [gpsSuccessNotice, setGpsSuccessNotice] = useState<string | null>(null);
  const [odometerInput, setOdometerInput] = useState('');
  const [tripNoteInput, setTripNoteInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const getBlockingActiveTripForCurrentModal = (): RequestItem | null => {
    if (!request || request.category !== 'kendaraan' || request.details.type !== 'kendaraan') {
      return null;
    }
    if (currentUser.role !== 'admin' && isDriverUser(currentUser)) {
      const ownActive = findActiveDriverTrip(allRequests, currentUser, request.id);
      if (ownActive) return ownActive;
    }
    const rawAssignedName = request.details.data.driverName;
    if (rawAssignedName && !isGenericOfficeDriverLabel(rawAssignedName)) {
      const matchedAssigned = allUsers.find(
        (u) => u.name.trim().toLowerCase() === rawAssignedName.trim().toLowerCase()
      );
      return findActiveDriverTrip(
        allRequests,
        matchedAssigned || { name: rawAssignedName },
        request.id
      );
    }
    return null;
  };

  const handleStartTrip = async (forceFallback = false) => {
    if (!request || request.category !== 'kendaraan' || request.details.type !== 'kendaraan') return;
    setLocationError(null);
    setOdometerValidationError(null);
    setTripLockError(null);
    setGpsSuccessNotice(null);

    const blockingActive = getBlockingActiveTripForCurrentModal();
    if (blockingActive) {
      const subjectLabel =
        currentUser.role !== 'admin' ||
        (request.details.data.driverName || '').trim().toLowerCase() ===
          currentUser.name.trim().toLowerCase()
          ? 'Anda'
          : `Driver ${request.details.data.driverName || currentUser.name}`;
      setTripLockError(formatActiveTripLockMessage(blockingActive, subjectLabel));
      return;
    }

    const validation = validateStartOdometer(odometerInput);
    if (!validation.valid) {
      setOdometerValidationError(validation.error);
      return;
    }

    setIsLocating(true);

    try {
      const locationLog = await captureCurrentGpsPosition(
        { name: currentUser.name, nik: currentUser.nik },
        { odometerKm: validation.formatted, note: tripNoteInput.trim() || undefined, forceFallback }
      );

      const existingTracking = request.details.data.tripTracking;
      const updatedTracking: DriverTripTracking = {
        ...existingTracking,
        status: 'in_progress',
        startedAt: locationLog.timestamp,
        startOdometerKm: validation.km,
        startLocation: locationLog,
      };

      if (onUpdateTripTracking) {
        await onUpdateTripTracking(
          request.id,
          updatedTracking,
          request.details.data.vehicleId,
          'Sedang Digunakan'
        );
      }

      if (currentUser.role === 'admin') {
        setGpsSuccessNotice(`Keberangkatan & KM Awal (${validation.formatted}) dicatat • GPS: ${locationLog.latitude}, ${locationLog.longitude} (±${locationLog.accuracy}m)`);
      } else {
        setGpsSuccessNotice(`Keberangkatan perjalanan & Kilometer Awal (${validation.formatted}) berhasil dicatat. Selamat bertugas!`);
      }
      setOdometerInput('');
      setTripNoteInput('');
    } catch (err) {
      console.error(err);
      if (err instanceof Error && err.message.includes('perjalanan sebelumnya')) {
        setTripLockError(err.message);
      } else {
        setLocationError(
          currentUser.role === 'admin'
            ? err instanceof Error
              ? err.message
              : 'Gagal memperoleh koordinat GPS.'
            : 'Terjadi kendala saat mencatat data perjalanan. Silakan coba lagi.'
        );
      }
    } finally {
      setIsLocating(false);
    }
  };

  const handleCompleteTrip = async (forceFallback = false) => {
    if (!request || request.category !== 'kendaraan' || request.details.type !== 'kendaraan') return;
    setLocationError(null);
    setOdometerValidationError(null);
    setGpsSuccessNotice(null);

    const existingTracking = request.details.data.tripTracking;
    const startKm = getStartOdometerKm(existingTracking);
    const validation = validateEndOdometer(odometerInput, startKm);
    if (!validation.valid) {
      setOdometerValidationError(validation.error);
      return;
    }

    setIsLocating(true);

    try {
      const locationLog = await captureCurrentGpsPosition(
        { name: currentUser.name, nik: currentUser.nik },
        { odometerKm: validation.formatted, note: tripNoteInput.trim() || undefined, forceFallback, isDestination: true }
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

      if (onUpdateTripTracking) {
        await onUpdateTripTracking(
          request.id,
          updatedTracking,
          request.details.data.vehicleId,
          'Tersedia'
        );
      }

      const distLabel = validation.distanceKm !== undefined ? ` (Jarak tempuh: ${validation.distanceKm.toLocaleString('id-ID')} KM)` : '';
      if (currentUser.role === 'admin') {
        setGpsSuccessNotice(` Perjalanan Selesai • KM Akhir: ${validation.formatted}${distLabel} • GPS: ${locationLog.latitude}, ${locationLog.longitude}`);
      } else {
        setGpsSuccessNotice(`Perjalanan selesai dengan Kilometer Akhir ${validation.formatted}${distLabel}. Unit kendaraan siap digunakan kembali.`);
      }
      setOdometerInput('');
      setTripNoteInput('');
    } catch (err) {
      console.error(err);
      setLocationError(currentUser.role === 'admin'
        ? (err instanceof Error ? err.message : 'Gagal memperoleh koordinat GPS.')
        : 'Terjadi kendala saat mencatat data perjalanan. Silakan coba lagi.');
    } finally {
      setIsLocating(false);
    }
  };

  const handleCopyCoord = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const calculateDuration = (startIso?: string, endIso?: string) => {
    if (!startIso || !endIso) return null;
    const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
    if (diffMs <= 0) return '0 Menit';
    const mins = Math.floor(diffMs / (1000 * 60));
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours > 0) {
      return `${hours} Jam ${remMins} Menit`;
    }
    return `${mins} Menit`;
  };

  if (!isOpen || !request) return null;

  const isAdmin = currentUser.role === 'admin';
  const isSupervisorOfRequest = request.supervisorId === currentUser.id;
  const isApplicant = request.userId === currentUser.id;

  // Active HRGA Administrator from the employee database
  const activeHrgaAdmin = 
    allUsers.find(u => u.role === 'admin' && u.isActive && (u.department === 'Departemen HRGA' || u.position?.toLowerCase().includes('hr') || u.position?.toLowerCase().includes('general'))) ||
    allUsers.find(u => u.role === 'admin' && u.isActive) ||
    (currentUser?.role === 'admin' ? currentUser : null);

  const activeHrgaName = activeHrgaAdmin?.name || 'Roni Maulana (HRGA Supervisor)';

  // Check if request.reviewedBy matches a valid, ACTIVE admin currently in the database
  const isDeletedReviewer = !request.reviewedBy ||
    request.reviewedBy.toLowerCase().includes('siti rahmawati') ||
    request.reviewedBy.toLowerCase().includes('rahmawati') ||
    (allUsers.length > 0 && !allUsers.some(u => 
      u.role === 'admin' && 
      u.isActive && 
      (u.name.trim().toLowerCase() === request.reviewedBy?.trim().toLowerCase() ||
       request.reviewedBy?.toLowerCase().includes(u.name.trim().toLowerCase()))
    ));

  const displayReviewerName = isDeletedReviewer ? activeHrgaName : request.reviewedBy;

  // Determine valid supervisor name (never display deleted Siti Rahmawati)
  const isDeletedSupervisor = Boolean(
    request.supervisorName && (
      request.supervisorName.toLowerCase().includes('siti rahmawati') ||
      request.supervisorName.toLowerCase().includes('rahmawati') ||
      (allUsers.length > 0 && !allUsers.some(u => 
        u.isActive && 
        (u.id === request.supervisorId ||
         u.name.trim().toLowerCase() === request.supervisorName?.trim().toLowerCase() ||
         request.supervisorName?.toLowerCase().includes(u.name.trim().toLowerCase()))
      ))
    )
  );

  const applicantUser = allUsers.find(u => u.id === request.userId || u.nik === request.userNik);
  const applicantCurrentSupervisor = applicantUser?.supervisorName && 
    !applicantUser.supervisorName.toLowerCase().includes('siti rahmawati') &&
    !applicantUser.supervisorName.toLowerCase().includes('rahmawati')
    ? applicantUser.supervisorName
    : null;

  const displaySupervisorName = isDeletedSupervisor 
    ? (applicantCurrentSupervisor || 'Supervisor / Foreman Lini') 
    : (request.supervisorName || 'Supervisor / Foreman Lini');

  const categoryIcons: Record<string, React.ElementType> = {
    cuti: Palmtree,
    susu: Milk,
    atk: Paperclip,
    kendaraan: Car,
    obat: Pill,
    lembur: Clock,
  };

  const Icon = categoryIcons[request.category] || Clock;

  // Dual Approval State for Vehicle Booking with SPJ
  const isVehicleWithSpj =
    request?.category === 'kendaraan' &&
    request?.details.type === 'kendaraan' &&
    Boolean(
      request.details.data.isOutOfTown ||
        request.details.data.tripType === 'Luar Kota' ||
        (isSpjConfiguredByAdmin(request.details.data) && (request.details.data.spjAmount || 0) > 0)
    );

  // Simpan pengaturan nominal Uang SPJ langsung oleh Admin HRGA (berlaku kapan saja)
  const handleAdminSaveSpj = (mode: 'approve' | 'none') => {
    if (!request || request.category !== 'kendaraan' || request.details.type !== 'kendaraan') return;
    setActionError(null);
    setSpjSavedNotice(null);

    const cleanAmount = mode === 'approve' ? Math.max(0, Number(adminSpjAmount || 0)) : 0;
    if (mode === 'approve' && cleanAmount <= 0) {
      setActionError('Masukkan nominal Uang SPJ lebih dari Rp 0, atau klik tombol "Tanpa SPJ (Rp 0)".');
      return;
    }

    const cleanDays = Math.max(1, Number(adminSpjDays || 1));
    const effectiveStatus: 'approved' | 'rejected' =
      request.status === 'rejected' ? 'rejected' : 'approved';
    const currentVehicleApproval =
      request.details.data.vehicleApprovalStatus === 'rejected' ? 'rejected' : 'approved';

    const noteSummary =
      cleanAmount > 0
        ? `Uang SPJ ditetapkan & disetujui oleh Admin HRGA sebesar ${formatRupiah(cleanAmount)} (${cleanDays} hari dinas).`
        : `Ditetapkan oleh Admin HRGA: Perjalanan tanpa fasilitas Uang SPJ (Rp 0).`;

    onUpdateStatus(request.id, effectiveStatus, reviewNotes.trim() || request.reviewNotes || noteSummary, {
      vehicleApprovalStatus: currentVehicleApproval,
      requiresSpj: cleanAmount > 0,
      spjAmount: cleanAmount,
      spjDays: cleanDays,
      spjSetByAdmin: true,
      spjNotes:
        cleanAmount > 0
          ? adminSpjNotes.trim() || 'Uang Saku & Uang Makan Dinas Luar Kota (Ditetapkan Admin HRGA)'
          : 'Tanpa Uang SPJ (Ditetapkan Admin HRGA)',
      spjApprovalStatus: cleanAmount > 0 ? 'approved' : 'rejected',
      spjApprovalNotes: noteSummary,
    });

    setAdminSpjAmount(cleanAmount);
    setSpjDecision(cleanAmount > 0 ? 'approved' : 'rejected');
    setSpjSavedNotice(
      cleanAmount > 0
        ? `Nominal Uang SPJ ${formatRupiah(cleanAmount)} berhasil disimpan & disetujui!`
        : 'Berhasil disimpan: Perjalanan ditetapkan Tanpa Uang SPJ (Rp 0).'
    );
  };

  const handleSaveDualApproval = () => {
    if (!request || request.category !== 'kendaraan' || request.details.type !== 'kendaraan') return;
    setIsSubmitting(true);

    const finalStatus: 'approved' | 'rejected' = vehicleDecision === 'approved' ? 'approved' : 'rejected';
    const effectiveSpjAmount =
      spjDecision === 'approved' ? Math.max(0, Number(adminSpjAmount || 0)) : 0;
    const finalSpjStatus: 'approved' | 'rejected' =
      spjDecision === 'approved' && effectiveSpjAmount > 0 ? 'approved' : 'rejected';
    const cleanDays = Math.max(1, Number(adminSpjDays || 1));

    const defaultNote =
      vehicleDecision === 'approved' && finalSpjStatus === 'approved'
        ? `Unit Kendaraan & Uang SPJ (${formatRupiah(effectiveSpjAmount)}) Disetujui penuh oleh Admin HRGA.`
        : vehicleDecision === 'approved' && finalSpjStatus === 'rejected'
        ? `Unit Kendaraan Disetujui, tanpa fasilitas Uang SPJ (Rp 0) sesuai ketetapan Admin HRGA.`
        : `Permohonan booking kendaraan ditolak oleh HRGA.`;

    const noteToSave = reviewNotes.trim() || defaultNote;

    onUpdateStatus(request.id, finalStatus, noteToSave, {
      vehicleApprovalStatus: vehicleDecision,
      vehicleApprovalNotes:
        vehicleDecision === 'approved'
          ? 'Unit mobil dinas disetujui untuk dinas.'
          : 'Peminjaman kendaraan dinas ditolak.',
      requiresSpj: finalSpjStatus === 'approved',
      spjAmount: effectiveSpjAmount,
      spjDays: cleanDays,
      spjSetByAdmin: true,
      spjNotes:
        finalSpjStatus === 'approved'
          ? adminSpjNotes.trim() || 'Uang Saku & Uang Makan Dinas Luar Kota (Ditetapkan Admin HRGA)'
          : 'Tanpa Uang SPJ (Ditetapkan Admin HRGA)',
      spjApprovalStatus: finalSpjStatus,
      spjApprovalNotes:
        finalSpjStatus === 'approved'
          ? `Uang SPJ ${formatRupiah(effectiveSpjAmount)} disetujui oleh Admin HRGA.`
          : 'Tanpa fasilitas Uang SPJ sesuai ketetapan Admin HRGA.',
    });
    setIsSubmitting(false);
    onClose();
  };

  // Handle Admin Final Approval
  const handleApprove = () => {
    setIsSubmitting(true);
    onUpdateStatus(
      request.id, 
      'approved', 
      reviewNotes || 'Disetujui penuh oleh HRGA PT Seikou Seat Cover.'
    );
    setIsSubmitting(false);
    onClose();
  };

  // Handle Admin Rejection
  const handleReject = () => {
    setActionError(null);
    if (!reviewNotes.trim()) {
      setActionError('Harap masukkan alasan penolakan pada kolom catatan HRGA di bawah.');
      return;
    }
    setIsSubmitting(true);
    onUpdateStatus(request.id, 'rejected', reviewNotes.trim());
    setIsSubmitting(false);
    onClose();
  };

  // Handle Tier 1 Supervisor Approval
  const handleSupervisorApprove = () => {
    if (!onSupervisorAction) return;
    setIsSubmitting(true);
    onSupervisorAction(
      request.id,
      'approved',
      reviewNotes || 'Disetujui oleh Atasan Langsung. Diteruskan ke HRGA.'
    );
    setIsSubmitting(false);
    onClose();
  };

  // Handle Tier 1 Supervisor Rejection
  const handleSupervisorReject = () => {
    if (!onSupervisorAction) return;
    setActionError(null);
    if (!reviewNotes.trim()) {
      setActionError('Harap masukkan alasan penolakan cuti pada kolom catatan.');
      return;
    }
    setIsSubmitting(true);
    onSupervisorAction(request.id, 'rejected', reviewNotes.trim());
    setIsSubmitting(false);
    onClose();
  };

  const getStatusBadge = () => {
    if (request.status === 'approved') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase bg-emerald-500/15 text-emerald-300 border-emerald-500/30 flex items-center space-x-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>Disetujui Penuh</span>
        </span>
      );
    }
    if (request.status === 'rejected') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase bg-rose-500/15 text-rose-300 border-rose-500/30 flex items-center space-x-1">
          <XCircle className="w-3 h-3" />
          <span>Ditolak</span>
        </span>
      );
    }
    if (request.status === 'pending_supervisor') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase bg-sky-500/15 text-sky-300 border-sky-500/30 flex items-center space-x-1">
          <Clock3 className="w-3 h-3" />
          <span>Menunggu Persetujuan Atasan (Tahap 1)</span>
        </span>
      );
    }
    if (request.status === 'pending_hrga') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase bg-amber-500/15 text-amber-300 border-amber-500/30 flex items-center space-x-1">
          <Clock3 className="w-3 h-3" />
          <span>Menunggu Persetujuan HRGA (Tahap 2)</span>
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase bg-amber-500/15 text-amber-300 border-amber-500/30 flex items-center space-x-1">
        <Clock3 className="w-3 h-3" />
        <span>Menunggu Review</span>
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-blue-50 text-[#0B2545] border border-blue-200/90 shadow-2xs">
              <Icon className="w-5 h-5 text-blue-700" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base font-bold text-[#0B2545] font-mono tracking-tight">
                  {request.ticketNumber}
                </h2>
                {getStatusBadge()}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Kategori: <span className="uppercase text-[#0B2545] font-bold">{request.category}</span> • Diajukan {formatDateTimeIndo(request.createdAt)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          
          {/* Employee Information Card */}
          <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Informasi Pemohon
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[11px]">Nama Lengkap</span>
                <span className="font-bold text-[#0B2545]">{request.userName}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">NIK</span>
                <span className="font-mono text-[#0B2545] font-bold">{request.userNik}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">Departemen</span>
                <span className="text-slate-700 font-medium">{request.userDepartment}</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500 block text-[11px]">Jabatan / Posisi</span>
                <span className="text-slate-700 font-medium">{request.userPosition}</span>
              </div>
              {request.supervisorName && (
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-slate-500 block text-[11px]">Atasan Langsung (SPV)</span>
                  <span className="text-blue-700 font-bold">{request.supervisorName}</span>
                </div>
              )}
            </div>
          </div>

          {/* Persetujuan Berjenjang Status Timeline (for Cuti) */}
          {request.category === 'cuti' && request.supervisorName && (
            <div className="p-4 rounded-2xl bg-blue-50/40 border border-blue-200/80 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-900 flex items-center space-x-1.5">
                <UserCheck className="w-4 h-4 text-blue-700" />
                <span>Alur Persetujuan Berjenjang (Multi-Tier Approval)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Step 1: Atasan Langsung */}
                <div className={`p-3 rounded-xl border ${
                  request.supervisorStatus === 'approved'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : request.supervisorStatus === 'rejected'
                    ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                    : 'bg-white border-slate-200'
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[#0B2545]">1. Atasan Langsung</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      request.supervisorStatus === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : request.supervisorStatus === 'rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {request.supervisorStatus === 'approved' ? 'Disetujui' : request.supervisorStatus === 'rejected' ? 'Ditolak' : 'Menunggu'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 font-medium">{displaySupervisorName}</div>
                  {request.supervisorReviewedAt && (
                    <div className="text-[10px] text-slate-500 mt-1">
                      Waktu: {formatDateTimeIndo(request.supervisorReviewedAt)}
                    </div>
                  )}
                  {request.supervisorReviewNotes && (
                    <div className="text-[10px] text-slate-700 italic mt-1 bg-white p-1.5 rounded-lg border border-slate-200">
                      "{request.supervisorReviewNotes}"
                    </div>
                  )}
                </div>

                {/* Step 2: HRGA Admin */}
                <div className={`p-3 rounded-xl border ${
                  request.status === 'approved'
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : request.status === 'rejected' && request.reviewedBy
                    ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                    : 'bg-white border-slate-200'
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[#0B2545]">2. Admin HRGA (Final)</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      request.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : request.status === 'rejected' && request.reviewedBy
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {request.status === 'approved' ? 'Disetujui Penuh' : request.status === 'rejected' && request.reviewedBy ? 'Ditolak' : 'Menunggu'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 font-medium">{displayReviewerName}</div>
                  {request.reviewedAt && (
                    <div className="text-[10px] text-slate-500 mt-1">
                      Waktu: {formatDateTimeIndo(request.reviewedAt)}
                    </div>
                  )}
                  {request.reviewNotes && (
                    <div className="text-[10px] text-slate-700 italic mt-1 bg-white p-1.5 rounded-lg border border-slate-200">
                      "{request.reviewNotes}"
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Detailed Request Specifics */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Rincian Formulir
            </div>

            {/* CUTI */}
            {request.category === 'cuti' && request.details.type === 'cuti' && (
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Tipe Cuti</span>
                    <strong className="text-amber-700 font-bold">{request.details.data.leaveType}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Total Hari</span>
                    <strong className="text-[#0B2545] font-bold">{request.details.data.totalDays} Hari Kerja</strong>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Periode Tanggal</span>
                  <span className="text-[#0B2545] font-bold">
                    {formatDateIndo(request.details.data.startDate)} s/d {formatDateIndo(request.details.data.endDate)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Alasan Keperluan</span>
                  <p className="text-slate-800 mt-0.5 bg-white p-2.5 rounded-xl border border-slate-200">
                    {request.details.data.reason}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Kontak Darurat</span>
                  <span className="font-mono text-[#0B2545] font-bold">{request.details.data.emergencyContact}</span>
                </div>
                {request.details.data.attachmentName && (
                  <div>
                    <span className="text-slate-500 block text-[11px]">Lampiran Berkas</span>
                    <span className="text-blue-700 font-mono text-[11px]">📎 {request.details.data.attachmentName}</span>
                  </div>
                )}
              </div>
            )}

            {/* SUSU */}
            {request.category === 'susu' && request.details.type === 'susu' && (
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Jenis Susu</span>
                    <strong className="text-blue-700 font-bold">{request.details.data.milkType}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Jumlah Ransum</span>
                    <strong className="text-[#0B2545] font-bold">{request.details.data.quantity} Kaleng / Pack</strong>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Shift Pengambilan</span>
                    <span className="text-slate-800 font-medium">{request.details.data.shift}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Tanggal Distribusi</span>
                    <span className="text-slate-800 font-medium">{formatDateIndo(request.details.data.distributionDate)}</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Faktor Risiko K3 / Alasan</span>
                  <p className="text-slate-800 mt-0.5 bg-white p-2.5 rounded-xl border border-slate-200">
                    {request.details.data.hazardReason}
                  </p>
                </div>
              </div>
            )}

            {/* ATK */}
            {request.category === 'atk' && request.details.type === 'atk' && (
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Lini / Lokasi Proyek</span>
                    <strong className="text-emerald-700 font-bold">{request.details.data.targetLineOrProject}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Tingkat Urgensi</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      request.details.data.urgency === 'Mendesak' ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {request.details.data.urgency}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-1.5">Daftar Barang Diminta</span>
                  <div className="space-y-1">
                    {request.details.data.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between p-2.5 rounded-xl bg-white border border-slate-200">
                        <span className="text-[#0B2545] font-semibold">{it.name}</span>
                        <span className="font-mono text-emerald-700 font-bold">{it.quantity} {it.unit}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Keperluan Penggunaan</span>
                  <p className="text-slate-800 mt-0.5 bg-white p-2.5 rounded-xl border border-slate-200">
                    {request.details.data.purpose}
                  </p>
                </div>
              </div>
            )}

            {/* KENDARAAN & FASILITAS UANG SPJ */}
            {request.category === 'kendaraan' && request.details.type === 'kendaraan' && (
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Mobil Dinas</span>
                    <strong className="text-[#0B2545] font-bold text-sm">{request.details.data.vehicleName}</strong>
                    <div className="font-mono text-[10px] text-slate-500 font-bold">{request.details.data.plateNumber}</div>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Pengemudi</span>
                    <strong className="text-[#0B2545] font-bold">{request.details.data.driverType}</strong>
                    <div className="text-[10px] text-slate-500">Driver: {request.details.data.driverName}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Wilayah Perjalanan</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[11px] mt-0.5 ${
                      request.details.data.tripType === 'Luar Kota' || request.details.data.isOutOfTown
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-blue-50 text-blue-800 border border-blue-200'
                    }`}>
                      {request.details.data.tripType === 'Luar Kota' || request.details.data.isOutOfTown ? '🏢 Perjalanan Luar Kota' : '🚗 Dalam Kota (Bandung Raya)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Jumlah Penumpang</span>
                    <strong className="text-slate-800 font-bold">{request.details.data.passengersCount} Orang</strong>
                  </div>
                </div>

                <div>
                  <span className="text-slate-500 block text-[11px]">Tujuan Perjalanan</span>
                  <strong className="text-[#0B2545] block mt-0.5 text-sm">{request.details.data.destination}</strong>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Berangkat</span>
                    <span className="font-mono text-[#0B2545] font-bold">{formatDateTimeIndo(request.details.data.departureDateTime)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Waktu Kembali (Otomatis Sistem)</span>
                    <span className="font-mono text-[#0B2545] font-bold">
                      {request.details.data.returnDateTime
                        ? formatDateTimeIndo(request.details.data.returnDateTime)
                        : 'Menunggu Selesai (Otomatis Sistem)'}
                    </span>
                  </div>
                </div>

                {/* PENGATURAN & INFORMASI UANG SPJ (HANYA ADMIN YANG BISA MENGATUR NOMINAL) */}
                {(() => {
                  const d = request.details.data;
                  const spjConfigured = isSpjConfiguredByAdmin(d);
                  const approvedSpjAmount =
                    spjConfigured && d.spjApprovalStatus === 'approved'
                      ? Number(d.spjAmount || 0)
                      : 0;
                  const isOutTrip = d.tripType === 'Luar Kota' || Boolean(d.isOutOfTown);

                  if (isAdmin) {
                    return (
                      <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-slate-900 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 pb-2">
                          <div className="flex items-center space-x-2">
                            <Banknote className="w-4 h-4 text-emerald-700" />
                            <div>
                              <span className="font-bold text-xs text-[#0B2545] block">
                                Pengaturan Uang SPJ (Khusus Admin HRGA)
                              </span>
                              <span className="text-[10px] text-slate-600">
                                Driver tidak dapat mengatur SPJ — tentukan nominal resmi di sini
                              </span>
                            </div>
                          </div>
                          {spjConfigured && d.spjApprovalStatus === 'approved' && approvedSpjAmount > 0 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white font-mono tabular-nums">
                              Aktif: {formatRupiah(approvedSpjAmount)}
                            </span>
                          ) : spjConfigured && d.spjApprovalStatus === 'rejected' ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                              Tanpa SPJ (Rp 0)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              Belum Diatur Admin
                            </span>
                          )}
                        </div>

                        {spjSavedNotice && (
                          <div className="p-2.5 rounded-lg bg-emerald-100/90 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center space-x-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>{spjSavedNotice}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Nominal Uang SPJ (Rp)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={10000}
                              value={adminSpjAmount}
                              onChange={(e) => {
                                setAdminSpjAmount(Math.max(0, Number(e.target.value) || 0));
                                setSpjSavedNotice(null);
                              }}
                              placeholder="Contoh: 150000"
                              className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-slate-900 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-600"
                            />
                            <div className="text-[11px] font-mono tabular-nums font-bold text-emerald-800 mt-1">
                              {adminSpjAmount > 0 ? formatRupiah(adminSpjAmount) : 'Rp 0 (Tanpa SPJ)'}
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Jumlah Hari Dinas
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={adminSpjDays}
                              onChange={(e) =>
                                setAdminSpjDays(Math.max(1, Number(e.target.value) || 1))
                              }
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-mono tabular-nums text-sm font-bold outline-none focus:border-[#0B2545]"
                            />
                          </div>
                        </div>

                        <div>
                          <span className="block text-[10px] font-bold text-slate-600 mb-1">
                            Pilihan Cepat Nominal SPJ:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: 'Rp 0 (Tanpa SPJ)', val: 0 },
                              { label: 'Rp 100.000', val: 100000 * adminSpjDays },
                              { label: 'Rp 150.000', val: 150000 * adminSpjDays },
                              { label: 'Rp 200.000', val: 200000 * adminSpjDays },
                              { label: 'Rp 250.000', val: 250000 * adminSpjDays },
                              { label: 'Rp 350.000', val: 350000 * adminSpjDays },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setAdminSpjAmount(preset.val);
                                  setSpjSavedNotice(null);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums font-bold border transition-colors cursor-pointer ${
                                  adminSpjAmount === preset.val
                                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-100'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Keterangan Rincian Uang SPJ
                          </label>
                          <input
                            type="text"
                            value={adminSpjNotes}
                            onChange={(e) => setAdminSpjNotes(e.target.value)}
                            placeholder="Contoh: Uang makan & saku dinas luar kota"
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B2545]"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleAdminSaveSpj('approve')}
                            className="flex-1 min-w-[180px] py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer flex items-center justify-center space-x-1.5 shadow-2xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Simpan &amp; Setujui Uang SPJ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdminSaveSpj('none')}
                            className="py-2 px-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs transition-colors cursor-pointer"
                          >
                            Tetapkan Tanpa SPJ (Rp 0)
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // Tampilan Non-Admin / Driver: HANYA tampilkan nominal jika sudah diatur & disetujui Admin HRGA
                  if (spjConfigured && d.spjApprovalStatus === 'approved' && approvedSpjAmount > 0) {
                    return (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2 font-bold text-xs text-emerald-900">
                            <Banknote className="w-4 h-4 text-emerald-600" />
                            <span>Uang SPJ (Ditetapkan Admin HRGA)</span>
                          </div>
                          <span className="text-[11px] font-semibold text-emerald-800">
                            {d.spjDays || 1} Hari Dinas
                          </span>
                        </div>
                        <div className="flex items-baseline space-x-2">
                          <span className="text-xs text-slate-600">Nominal Disetujui:</span>
                          <strong className="text-base font-extrabold text-emerald-700 font-mono tabular-nums">
                            {formatRupiah(approvedSpjAmount)}
                          </strong>
                        </div>
                        {d.spjNotes && (
                          <div className="text-[11px] text-slate-600">
                            Keterangan: <span className="font-medium text-slate-800">{d.spjNotes}</span>
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (spjConfigured && d.spjApprovalStatus === 'rejected') {
                    return (
                      <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center justify-between">
                        <span>Status Uang SPJ (Keputusan Admin HRGA):</span>
                        <strong className="text-slate-900">Tanpa Uang SPJ</strong>
                      </div>
                    );
                  }

                  if (isOutTrip) {
                    return (
                      <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
                        <span>Status Uang SPJ Perjalanan Luar Kota:</span>
                        <strong className="font-semibold">Menunggu Penentuan Admin HRGA</strong>
                      </div>
                    );
                  }

                  return null;
                })()}

                <div>
                  <span className="text-slate-500 block text-[11px]">Keperluan Kedinasan</span>
                  <p className="text-slate-800 mt-0.5 bg-white p-2.5 rounded-xl border border-slate-200">
                    {request.details.data.purpose}
                  </p>
                </div>

                {/* ========================================================================= */}
                {/* FITUR OPERASIONAL DRIVER (MULAI / SELESAI PERJALANAN DENGAN GPS OTOMATIS) */}
                {/* ========================================================================= */}
                {(() => {
                  const tracking = request.details.data.tripTracking || { status: 'not_started' };
                  const isVehicleRejected =
                    request.status === 'rejected' ||
                    request.details.data.vehicleApprovalStatus === 'rejected';
                  const isVehicleApproved =
                    request.status === 'approved' ||
                    request.details.data.vehicleApprovalStatus === 'approved';
                  const canDriverBypassApproval = !isVehicleRejected && isDriverUser(currentUser);
                  const canOperateVehicle = isVehicleApproved || canDriverBypassApproval;
                  const isDriverOrAdmin = 
                    (request.details.data.driverName && request.details.data.driverName.toLowerCase() === currentUser.name.toLowerCase()) ||
                    isDriverUser(currentUser) ||
                    isAdmin;
                  const recordedStartKm = getStartOdometerKm(tracking);
                  const recordedEndKm = getEndOdometerKm(tracking);
                  const recordedDistanceKm = getTripDistanceKm(tracking);
                  const typedKm = parseOdometerKm(odometerInput);
                  const liveDistanceDelta =
                    tracking.status === 'in_progress' && recordedStartKm !== null && typedKm !== null
                      ? typedKm - recordedStartKm
                      : null;
                  const blockingActiveTrip =
                    tracking.status === 'not_started'
                      ? getBlockingActiveTripForCurrentModal()
                      : null;

                  return (
                    <div className="mt-4 pt-3.5 border-t border-slate-300 space-y-3.5">
                      {/* Section Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <div className="w-7 h-7 rounded-lg bg-[#0B2545] text-white flex items-center justify-center shadow-xs">
                            <Navigation className="w-4 h-4 text-sky-300" />
                          </div>
                          <div>
                            <h4 className="font-bold text-xs text-[#0B2545] flex items-center space-x-1.5">
                              <span>{isAdmin ? 'Operasional Driver & Pelacakan GPS' : 'Operasional Driver & Log Perjalanan'}</span>
                              {tracking.status === 'in_progress' && (
                                <span className="flex h-2 w-2 relative">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                </span>
                              )}
                            </h4>
                            <p className="text-[10px] text-slate-500">
                              {isAdmin
                                ? 'Pencatatan waktu dan deteksi otomatis koordinat GPS keberangkatan serta kedatangan'
                                : 'Pencatatan konfirmasi waktu keberangkatan serta kedatangan perjalanan dinas'}
                            </p>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border flex items-center space-x-1 shrink-0 ${
                          tracking.status === 'in_progress'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 animate-pulse'
                            : tracking.status === 'completed'
                            ? 'bg-blue-50 text-blue-800 border-blue-300'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}>
                          {tracking.status === 'in_progress' ? (
                            <>
                              <Compass className="w-3 h-3 text-emerald-600 animate-spin" />
                              <span>Sedang Berjalan (Active Trip)</span>
                            </>
                          ) : tracking.status === 'completed' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-blue-600" />
                              <span>Perjalanan Selesai</span>
                            </>
                          ) : (
                            <>
                              <Clock3 className="w-3 h-3 text-slate-500" />
                              <span>Belum Berangkat (Standby)</span>
                            </>
                          )}
                        </span>
                      </div>

                      {/* Active trip lock alert */}
                      {tripLockError && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex items-start space-x-2">
                          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <strong className="font-bold block">Mulai Perjalanan Baru Terkunci:</strong>
                            <span>{tripLockError}</span>
                          </div>
                        </div>
                      )}

                      {/* Mandatory odometer validation alert */}
                      {odometerValidationError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start space-x-2 animate-in fade-in">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <strong className="font-bold block">Catatan Kilometer Wajib Diisi:</strong>
                            <span>{odometerValidationError}</span>
                          </div>
                        </div>
                      )}

                      {/* Notification alerts */}
                      {locationError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] space-y-2">
                          <div className="flex items-start space-x-2">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <div>
                              <strong className="font-bold block">Gagal Mendapatkan Koordinat GPS:</strong>
                              <span>{locationError}</span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2 pt-1 border-t border-rose-200">
                            <button
                              type="button"
                              onClick={() => tracking.status === 'in_progress' ? handleCompleteTrip(false) : handleStartTrip(false)}
                              className="px-2.5 py-1 rounded bg-rose-600 text-white font-bold text-[10px] hover:bg-rose-700 cursor-pointer"
                            >
                              Coba Lagi
                            </button>
                            <button
                              type="button"
                              onClick={() => tracking.status === 'in_progress' ? handleCompleteTrip(true) : handleStartTrip(true)}
                              className="px-2.5 py-1 rounded bg-white text-rose-800 border border-rose-300 font-bold text-[10px] hover:bg-rose-50 cursor-pointer"
                              title="Gunakan koordinat standar pabrik untuk mode pengujian"
                            >
                              Gunakan Titik Pabrik (Mode Uji Coba)
                            </button>
                          </div>
                        </div>
                      )}

                      {gpsSuccessNotice && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] flex items-center space-x-2">
                          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="font-semibold">{gpsSuccessNotice}</span>
                        </div>
                      )}

                      {/* Not approved / rejected notice */}
                      {isVehicleRejected ? (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center space-x-2">
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Permohonan kendaraan ini ditolak sehingga perjalanan tidak dapat dimulai.</span>
                        </div>
                      ) : !canOperateVehicle ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center space-x-2">
                          <Clock3 className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Menunggu persetujuan unit kendaraan oleh HRGA (atau dapat langsung dimulai oleh Driver resmi).</span>
                        </div>
                      ) : (
                        /* DRIVER INTERACTIVE ACTION BUTTONS */
                        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3">
                          {!isVehicleApproved && canDriverBypassApproval && tracking.status === 'not_started' && (
                            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] flex items-center space-x-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>
                                <strong>Akses Langsung Khusus Driver:</strong> Anda tidak perlu menunggu persetujuan Admin. Isi Kilometer Awal di bawah untuk langsung memulai perjalanan.
                              </span>
                            </div>
                          )}
                          {/* Recorded Odometer Summary when in_progress or completed */}
                          {(recordedStartKm !== null || recordedEndKm !== null) && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                                <span className="text-slate-500 font-medium">KM Awal:</span>
                                <strong className="font-mono text-[#0B2545]">
                                  {recordedStartKm !== null ? formatOdometerKm(recordedStartKm) : '-'}
                                </strong>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                                <span className="text-slate-500 font-medium">KM Akhir:</span>
                                <strong className="font-mono text-[#0B2545]">
                                  {recordedEndKm !== null ? formatOdometerKm(recordedEndKm) : (tracking.status === 'in_progress' ? 'Belum Tiba' : '-')}
                                </strong>
                              </div>
                              <div className="p-2 rounded-lg bg-blue-50/70 border border-blue-200 flex items-center justify-between">
                                <span className="text-blue-800 font-semibold">Jarak Tempuh:</span>
                                <strong className="font-mono text-blue-950">
                                  {recordedDistanceKm !== null
                                    ? `${recordedDistanceKm.toLocaleString('id-ID')} KM`
                                    : liveDistanceDelta !== null && liveDistanceDelta >= 0
                                    ? `+${liveDistanceDelta.toLocaleString('id-ID')} KM`
                                    : '-'}
                                </strong>
                              </div>
                            </div>
                          )}

                          {/* Inputs for mandatory odometer & optional driver note when trip not yet completed */}
                          {tracking.status !== 'completed' && isDriverOrAdmin && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[#0B2545] font-bold">
                                    {tracking.status === 'not_started'
                                      ? 'Kilometer Awal Speedometer *'
                                      : 'Kilometer Akhir Speedometer *'}
                                  </label>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                                    WAJIB DIISI
                                  </span>
                                </div>
                                <div className="relative">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={odometerInput}
                                    onChange={(e) => {
                                      setOdometerInput(formatOdometerInput(e.target.value));
                                      if (odometerValidationError) setOdometerValidationError(null);
                                    }}
                                    placeholder={
                                      tracking.status === 'not_started'
                                        ? 'Contoh: 45.120'
                                        : recordedStartKm !== null
                                        ? `Minimal ${recordedStartKm.toLocaleString('id-ID')}`
                                        : 'Masukkan angka KM akhir'
                                    }
                                    className={`w-full pl-2.5 pr-10 py-1.5 bg-slate-50 focus:bg-white border rounded-lg text-xs text-slate-900 font-bold font-mono outline-none transition-all ${
                                      odometerValidationError
                                        ? 'border-rose-400 ring-2 ring-rose-100 focus:border-rose-600'
                                        : 'border-slate-300 focus:border-blue-600'
                                    }`}
                                  />
                                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-slate-500 font-mono pointer-events-none">
                                    KM
                                  </span>
                                </div>
                              </div>
                              <div>
                                <label className="text-slate-600 font-semibold block mb-1">
                                  Catatan Singkat Driver / Kondisi (Opsional):
                                </label>
                                <input
                                  type="text"
                                  value={tripNoteInput}
                                  onChange={(e) => setTripNoteInput(e.target.value)}
                                  placeholder="Contoh: Berangkat via Tol Padaleunyi lancar"
                                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 outline-none focus:bg-white focus:border-blue-500"
                                />
                              </div>
                            </div>
                          )}

                          {blockingActiveTrip && blockingActiveTrip.details.type === 'kendaraan' && (
                            <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-300 text-[11px] text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex items-start gap-2">
                                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                                <div>
                                  <strong className="font-bold text-amber-900 block">
                                    Selesaikan Perjalanan Sebelumnya Terlebih Dahulu
                                  </strong>
                                  <span>
                                    {!isAdmin
                                      ? 'Anda'
                                      : `Driver ${request.details.data.driverName || currentUser.name}`}{' '}
                                    masih memiliki perjalanan aktif{' '}
                                    <strong className="font-mono">
                                      {blockingActiveTrip.ticketNumber}
                                    </strong>{' '}
                                    (
                                    <span className="font-mono">
                                      {blockingActiveTrip.details.data.plateNumber}
                                    </span>{' '}
                                    ke{' '}
                                    <strong>{blockingActiveTrip.details.data.destination}</strong>).
                                  </span>
                                </div>
                              </div>
                              {onSwitchRequest && (
                                <button
                                  type="button"
                                  onClick={() => onSwitchRequest(blockingActiveTrip)}
                                  className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-[11px] shrink-0 cursor-pointer transition-colors"
                                >
                                  Buka Perjalanan Aktif
                                </button>
                              )}
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-xs text-[#0B2545] block">
                                Kontrol Perjalanan Driver ({request.details.data.driverName || 'Driver Operasional'})
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {tracking.status === 'not_started' 
                                  ? blockingActiveTrip
                                    ? 'Tombol Mulai Perjalanan terkunci hingga perjalanan sebelumnya diselesaikan.'
                                    : 'Isi Kilometer Awal lalu tekan tombol Mulai saat kendaraan keluar pabrik.' 
                                  : tracking.status === 'in_progress'
                                  ? 'Isi Kilometer Akhir lalu tekan tombol Selesai saat kendaraan tiba kembali.'
                                  : 'Seluruh tahapan perjalanan dinas & catatan kilometer telah diselesaikan.'}
                              </span>
                            </div>

                            {/* Driver Action Button */}
                            {isDriverOrAdmin && (
                              <div className="shrink-0 flex items-center space-x-2">
                                {tracking.status === 'not_started' && (
                                  <button
                                    type="button"
                                    disabled={isLocating || Boolean(blockingActiveTrip)}
                                    onClick={() => handleStartTrip(false)}
                                    className={`w-full sm:w-auto px-4 py-2.5 rounded-xl font-bold text-xs text-white transition-all flex items-center justify-center space-x-2 ${
                                      blockingActiveTrip
                                        ? 'bg-slate-400 cursor-not-allowed opacity-80'
                                        : 'bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 active:scale-95 cursor-pointer disabled:opacity-50'
                                    }`}
                                  >
                                    {blockingActiveTrip ? (
                                      <>
                                        <Lock className="w-4 h-4 text-white" />
                                        <span>Selesaikan Perjalanan Aktif Dulu</span>
                                      </>
                                    ) : isLocating ? (
                                      <>
                                        <Compass className="w-4 h-4 animate-spin text-white" />
                                        <span>{isAdmin ? 'Melacak GPS...' : 'Menyimpan keberangkatan...'}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-4 h-4 text-white fill-white" />
                                        <span>{isAdmin ? 'Mulai Perjalanan (Catat GPS)' : 'Mulai Perjalanan'}</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                {tracking.status === 'in_progress' && (
                                  <button
                                    type="button"
                                    disabled={isLocating}
                                    onClick={() => handleCompleteTrip(false)}
                                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl font-bold text-xs text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/20 active:scale-95 transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                                  >
                                    {isLocating ? (
                                      <>
                                        <Compass className="w-4 h-4 animate-spin text-white" />
                                        <span>{isAdmin ? 'Melacak GPS...' : 'Menyimpan kedatangan...'}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Flag className="w-4 h-4 text-white" />
                                        <span>{isAdmin ? 'Selesai Perjalanan (Catat GPS)' : 'Selesai Perjalanan'}</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                {tracking.status === 'completed' && (
                                  <div className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center space-x-1.5 border border-blue-200">
                                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                                    <span>Tuntas</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ========================================================================= */}
                      {/* PRIVACY BOUNDARY: DATA LOKASI & KOORDINAT GPS HANYA BISA DILIHAT ADMIN   */}
                      {/* ========================================================================= */}
                      {isAdmin ? (
                        /* ADMIN-EXCLUSIVE GPS TELEMETRY & AUDIT PANEL */
                        <div className="p-4 rounded-2xl bg-[#0B2545] text-white space-y-3.5 shadow-md">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <span className="p-1 rounded-md bg-amber-400 text-slate-950 font-bold text-[9px] tracking-wider uppercase flex items-center space-x-1">
                                <Lock className="w-3 h-3 text-slate-950" />
                                <span>Khusus Akses Admin HRGA</span>
                              </span>
                              <h5 className="font-bold text-xs text-white">
                                Data Telemetri & Pelacakan GPS Real-Time
                              </h5>
                            </div>
                            <span className="text-[10px] text-blue-200 font-mono">
                              Audit Keamanan Logistik Pabrik
                            </span>
                          </div>

                          <p className="text-[11px] text-blue-200/90 leading-relaxed">
                            Data koordinat Latitude, Longitude, akurasi sensor GPS, dan riwayat waktu berikut tersimpan di server Cloud dan <strong>hanya dapat dilihat oleh Administrator</strong>.
                          </p>

                          {/* Cards for Departure and Arrival */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-900">
                            {/* 1. Titik Keberangkatan */}
                            <div className="p-3.5 rounded-xl bg-white border border-blue-200/40 space-y-2">
                              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <div className="flex items-center space-x-1.5 font-bold text-xs text-[#0B2545]">
                                  <MapPin className="w-4 h-4 text-emerald-600" />
                                  <span>1. Titik GPS Berangkat (Mulai)</span>
                                </div>
                                {tracking.startLocation ? (
                                  <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                    Tercatat ✓
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">
                                    Menunggu
                                  </span>
                                )}
                              </div>

                              {tracking.startLocation ? (
                                <div className="space-y-1.5 text-[11px]">
                                  <div className="flex justify-between text-slate-500">
                                    <span>Waktu Mulai:</span>
                                    <span className="font-mono text-slate-900 font-bold">
                                      {formatDateTimeIndo(tracking.startLocation.timestamp)}
                                    </span>
                                  </div>

                                  <div className="flex justify-between text-slate-500">
                                    <span>Dicatat Oleh:</span>
                                    <span className="font-medium text-slate-800">
                                      {tracking.startLocation.capturedBy} ({tracking.startLocation.capturedByNik || 'Driver'})
                                    </span>
                                  </div>

                                  {/* Coordinate Codes */}
                                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] text-slate-500 font-semibold">Kode Latitude:</span>
                                      <div className="flex items-center space-x-1">
                                        <span className="font-mono text-xs font-bold text-[#0B2545] bg-blue-100 px-1.5 py-0.5 rounded">
                                          {tracking.startLocation.latitude}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyCoord(String(tracking.startLocation?.latitude), 'startLat')}
                                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                          title="Salin Latitude"
                                        >
                                          {copiedKey === 'startLat' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] text-slate-500 font-semibold">Kode Longitude:</span>
                                      <div className="flex items-center space-x-1">
                                        <span className="font-mono text-xs font-bold text-[#0B2545] bg-blue-100 px-1.5 py-0.5 rounded">
                                          {tracking.startLocation.longitude}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyCoord(String(tracking.startLocation?.longitude), 'startLng')}
                                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                          title="Salin Longitude"
                                        >
                                          {copiedKey === 'startLng' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                                      <span>Akurasi Sensor:</span>
                                      <span className="font-mono text-emerald-700 font-bold">
                                        ±{tracking.startLocation.accuracy} meter
                                      </span>
                                    </div>
                                  </div>

                                  {tracking.startLocation.addressHint && (
                                    <div className="text-[10px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200">
                                      <span className="font-bold text-slate-700 block">Lokasi Deteksi:</span>
                                      {tracking.startLocation.addressHint}
                                    </div>
                                  )}

                                  <div className="flex justify-between items-center text-[10px] px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200">
                                    <span className="text-emerald-800 font-semibold">Kilometer Awal:</span>
                                    <strong className="font-mono text-emerald-950">
                                      {recordedStartKm !== null ? formatOdometerKm(recordedStartKm) : (tracking.startLocation.odometerKm || '-')}
                                    </strong>
                                  </div>

                                  {/* Map Action Button */}
                                  <a
                                    href={tracking.startLocation.mapsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full mt-2 px-3 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white text-[11px] font-bold flex items-center justify-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5 text-sky-300" />
                                    <span>Buka Pin Koordinat di Google Maps</span>
                                  </a>
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500 italic py-3 text-center">
                                  Driver belum menekan tombol Mulai. Koordinat akan otomatis tersimpan saat keberangkatan.
                                </p>
                              )}
                            </div>

                            {/* 2. Titik Kedatangan */}
                            <div className="p-3.5 rounded-xl bg-white border border-blue-200/40 space-y-2">
                              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <div className="flex items-center space-x-1.5 font-bold text-xs text-[#0B2545]">
                                  <Flag className="w-4 h-4 text-blue-600" />
                                  <span>2. Titik GPS Selesai (Tujuan)</span>
                                </div>
                                {tracking.completeLocation ? (
                                  <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800">
                                    Tercatat ✓
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">
                                    Menunggu
                                  </span>
                                )}
                              </div>

                              {tracking.completeLocation ? (
                                <div className="space-y-1.5 text-[11px]">
                                  <div className="flex justify-between text-slate-500">
                                    <span>Waktu Selesai:</span>
                                    <span className="font-mono text-slate-900 font-bold">
                                      {formatDateTimeIndo(tracking.completeLocation.timestamp)}
                                    </span>
                                  </div>

                                  <div className="flex justify-between text-slate-500">
                                    <span>Dicatat Oleh:</span>
                                    <span className="font-medium text-slate-800">
                                      {tracking.completeLocation.capturedBy} ({tracking.completeLocation.capturedByNik || 'Driver'})
                                    </span>
                                  </div>

                                  {/* Coordinate Codes */}
                                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] text-slate-500 font-semibold">Kode Latitude:</span>
                                      <div className="flex items-center space-x-1">
                                        <span className="font-mono text-xs font-bold text-[#0B2545] bg-blue-100 px-1.5 py-0.5 rounded">
                                          {tracking.completeLocation.latitude}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyCoord(String(tracking.completeLocation?.latitude), 'compLat')}
                                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                          title="Salin Latitude"
                                        >
                                          {copiedKey === 'compLat' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] text-slate-500 font-semibold">Kode Longitude:</span>
                                      <div className="flex items-center space-x-1">
                                        <span className="font-mono text-xs font-bold text-[#0B2545] bg-blue-100 px-1.5 py-0.5 rounded">
                                          {tracking.completeLocation.longitude}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyCoord(String(tracking.completeLocation?.longitude), 'compLng')}
                                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                          title="Salin Longitude"
                                        >
                                          {copiedKey === 'compLng' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                                      <span>Akurasi Sensor:</span>
                                      <span className="font-mono text-emerald-700 font-bold">
                                        ±{tracking.completeLocation.accuracy} meter
                                      </span>
                                    </div>
                                  </div>

                                  {tracking.completeLocation.addressHint && (
                                    <div className="text-[10px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200">
                                      <span className="font-bold text-slate-700 block">Lokasi Deteksi:</span>
                                      {tracking.completeLocation.addressHint}
                                    </div>
                                  )}

                                  <div className="flex justify-between items-center text-[10px] px-2 py-1 rounded-lg bg-blue-50 border border-blue-200">
                                    <span className="text-blue-800 font-semibold">Kilometer Akhir:</span>
                                    <strong className="font-mono text-blue-950">
                                      {recordedEndKm !== null ? formatOdometerKm(recordedEndKm) : (tracking.completeLocation.odometerKm || '-')}
                                      {recordedDistanceKm !== null ? ` (${recordedDistanceKm.toLocaleString('id-ID')} KM)` : ''}
                                    </strong>
                                  </div>

                                  {/* Map Action Button */}
                                  <a
                                    href={tracking.completeLocation.mapsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full mt-2 px-3 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white text-[11px] font-bold flex items-center justify-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5 text-sky-300" />
                                    <span>Buka Pin Koordinat di Google Maps</span>
                                  </a>
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500 italic py-3 text-center">
                                  Driver belum menekan tombol Selesai. Koordinat tujuan akan otomatis tersimpan saat tiba.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Trip Duration Summary for Admin */}
                          {tracking.startedAt && tracking.completedAt && (
                            <div className="p-3 rounded-xl bg-blue-950/70 border border-blue-400/30 flex items-center justify-between text-xs">
                              <span className="text-blue-200 font-medium">Total Waktu Tempuh Perjalanan (Durasi Nyata):</span>
                              <strong className="text-white font-mono text-sm bg-blue-900/80 px-2.5 py-0.5 rounded border border-blue-500/40">
                                ⏱ {calculateDuration(tracking.startedAt, tracking.completedAt)}
                              </strong>
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* OBAT */}
            {request.category === 'obat' && request.details.type === 'obat' && (
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Keluhan & Gejala</span>
                    <strong className="text-rose-700 font-bold">{request.details.data.symptoms}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Tingkat Kondisi</span>
                    <strong className="text-[#0B2545] font-bold">{request.details.data.severity}</strong>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px] mb-1.5">Daftar Obat P3K Diminta</span>
                  <div className="space-y-1">
                    {request.details.data.medicines.map((m, idx) => (
                      <div key={idx} className="flex justify-between p-2.5 rounded-xl bg-white border border-slate-200">
                        <span className="text-[#0B2545] font-semibold">{m.medicineName}</span>
                        <span className="font-mono text-rose-700 font-bold">{m.quantity} {m.unit}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* LEMBUR */}
            {request.category === 'lembur' && request.details.type === 'lembur' && (
              <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3 text-xs">
                <div className={`grid grid-cols-2 ${isAdmin ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Tanggal Pelaksanaan</span>
                    <strong className="text-[#0B2545] font-bold">{formatDateIndo(request.details.data.overtimeDate)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Rentang Jam</span>
                    <span className="font-mono tabular-nums text-purple-700 font-bold">{request.details.data.startTime} - {request.details.data.endTime}</span>
                  </div>
                  {isAdmin && (
                    <div>
                      <span className="text-slate-500 block text-[11px]">Total Waktu (Admin)</span>
                      <strong className="text-[#0B2545] font-bold font-mono tabular-nums">{request.details.data.totalHours} Jam Lembur</strong>
                    </div>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Uraian Tugas Lembur</span>
                  <p className="text-slate-800 mt-0.5 bg-white p-2.5 rounded-xl border border-slate-200">
                    {request.details.data.jobDescription}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Target Output</span>
                    <strong className="text-[#0B2545] font-bold">{request.details.data.targetOutput}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Supervisor Lini</span>
                    <span className="text-slate-800 font-medium">{request.details.data.supervisorName}</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Kompensasi</span>
                  <span className="text-slate-700 font-medium">{request.details.data.compensationType}</span>
                </div>
              </div>
            )}
          </div>

          {/* TIER 1 APPROVAL PANEL: FOR THE ASSIGNED SUPERVISOR */}
          {!isAdmin && isSupervisorOfRequest && !isApplicant && (request.status === 'pending_supervisor' || request.supervisorStatus === 'pending') && (
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3 animate-in fade-in">
              <div className="flex items-center space-x-2 text-xs font-bold text-blue-900">
                <UserCheck className="w-4 h-4 text-blue-700" />
                <span>Panel Persetujuan Tahap 1 (Atasan Langsung / Supervisor)</span>
              </div>
              <p className="text-[11px] text-slate-600">
                Sebagai atasan langsung dari <strong className="text-[#0B2545]">{request.userName}</strong>, Anda berwenang menyetujui atau menolak permohonan cuti ini sebelum diajukan ke HRGA.
              </p>
              <div>
                <label className="block text-[11px] text-slate-700 font-bold mb-1">
                  Catatan Verifikasi Atasan Langsung:
                </label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Contoh: Pekerjaan jahit telah di-handover, disetujui."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              {actionError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center space-x-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSupervisorApprove}
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Setujui Tahap 1 (Kirim ke HRGA)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSupervisorReject}
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-500 shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Tolak Cuti</span>
                </button>
              </div>
            </div>
          )}

          {/* ADMIN APPROVAL / REJECTION ACTION PANEL (TIER 2 OR GENERAL) */}
          {isAdmin && (request.status === 'pending' || request.status === 'pending_hrga' || request.status === 'pending_supervisor' || (isVehicleWithSpj && (showEditApproval || (request.details.type === 'kendaraan' && request.details.data.spjApprovalStatus === 'pending')))) && (
            <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-200/90 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-xs font-bold text-amber-900">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>
                    {isVehicleWithSpj 
                      ? 'Panel 2 Persetujuan HRGA (Booking Mobil & Uang SPJ)' 
                      : 'Panel Tindakan Administrator HRGA (Persetujuan Akhir)'}
                  </span>
                </div>
                {isVehicleWithSpj && showEditApproval && (
                  <button
                    type="button"
                    onClick={() => setShowEditApproval(false)}
                    className="text-[11px] text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                  >
                    Batal Ubah
                  </button>
                )}
              </div>
              
              {request.category === 'cuti' && (request.supervisorName || isApplicant) && (
                <div className="text-[11px] p-2.5 rounded-xl bg-white border border-amber-200/70 text-slate-700">
                  {request.supervisorStatus === 'approved' ? (
                    <span className="text-emerald-700 font-bold">
                      ✓ Atasan Langsung ({displaySupervisorName}) telah menyetujui pada {formatDateTimeIndo(request.supervisorReviewedAt || '')}.
                    </span>
                  ) : request.supervisorStatus === 'rejected' ? (
                    <span className="text-rose-700 font-bold">
                      ✕ Atasan Langsung ({displaySupervisorName}) telah menolak permohonan ini.
                    </span>
                  ) : (
                    <span className="text-amber-800 font-medium">
                      ⏱ Atasan Langsung ({displaySupervisorName}) belum memverifikasi. (Admin dapat menyetujui langsung sebagai override jika diperlukan).
                    </span>
                  )}
                </div>
              )}

              {/* DUAL APPROVAL CONTROLS FOR VEHICLE BOOKING WITH SPJ */}
              {isVehicleWithSpj && request.category === 'kendaraan' && request.details.type === 'kendaraan' ? (
                <div className="space-y-3.5 pt-1">
                  <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200 text-xs text-blue-950">
                    <span className="font-bold block mb-1">📋 Persetujuan Ganda (2 Approval HRGA):</span>
                    Sesuai instruksi operasional, Administrator dapat memutuskan secara terpisah: <strong>menyetujui unit mobil</strong> dan/atau <strong>menyetujui uang SPJ</strong> (karena booking mobil bisa saja disetujui tetapi uang SPJ tidak disetujui).
                  </div>

                  {/* 1. APPROVAL KENDARAAN */}
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Car className="w-4 h-4 text-[#0B2545]" />
                        <span className="text-xs font-bold text-slate-800">1. Keputusan Unit Kendaraan Dinas:</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        vehicleDecision === 'approved' 
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}>
                        {vehicleDecision === 'approved' ? 'Pilihan: Disetujui ✓' : 'Pilihan: Ditolak ✕'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Mobil: <strong className="text-[#0B2545]">{request.details.data.vehicleName}</strong> ({request.details.data.plateNumber}) tujuan <span className="font-medium">{request.details.data.destination}</span>.
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setVehicleDecision('approved')}
                        className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                          vehicleDecision === 'approved'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Setujui Kendaraan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setVehicleDecision('rejected')}
                        className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                          vehicleDecision === 'rejected'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak Kendaraan</span>
                      </button>
                    </div>
                  </div>

                  {/* 2. APPROVAL UANG SPJ */}
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Banknote className="w-4 h-4 text-emerald-600" />
                        <span className="text-xs font-bold text-slate-800">2. Keputusan Fasilitas Uang SPJ:</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        spjDecision === 'approved' 
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}>
                        {spjDecision === 'approved' ? 'Pilihan: Disetujui ✓' : 'Pilihan: Ditolak ✕'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Nominal Uang SPJ (diatur di atas):{' '}
                      <strong className="text-emerald-700 font-mono tabular-nums">
                        {formatRupiah(adminSpjAmount)}
                      </strong>{' '}
                      ({adminSpjDays} hari).
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSpjDecision('approved')}
                        className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                          spjDecision === 'approved'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Setujui Uang SPJ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpjDecision('rejected')}
                        className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                          spjDecision === 'rejected'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tanpa SPJ / Tolak</span>
                      </button>
                    </div>
                  </div>

                  {/* Ringkasan Dampak Keputusan */}
                  <div className={`p-3 rounded-xl border text-xs ${
                    vehicleDecision === 'approved' && spjDecision === 'approved' && adminSpjAmount > 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : vehicleDecision === 'approved'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}>
                    <div className="font-bold mb-0.5">Dampak Keputusan:</div>
                    {vehicleDecision === 'approved' && spjDecision === 'approved' && adminSpjAmount > 0 && (
                      <span>✓ <strong>Unit Mobil Disetujui</strong> &amp; <strong>Uang SPJ Disetujui</strong> ({formatRupiah(adminSpjAmount)} siap dicairkan kasir).</span>
                    )}
                    {vehicleDecision === 'approved' && (spjDecision === 'rejected' || adminSpjAmount <= 0) && (
                      <span>✓ <strong>Unit Mobil Disetujui</strong> (mobil dapat dipakai operasional), <strong>Tanpa Uang SPJ (Rp 0)</strong>.</span>
                    )}
                    {vehicleDecision === 'rejected' && (
                      <span>✕ <strong>Unit Mobil Ditolak</strong> (permohonan booking kendaraan tidak disetujui).</span>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-700 font-bold mb-1">
                      Catatan Evaluasi HRGA (Opsional):
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Ketik catatan evaluasi HRGA jika diperlukan..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveDualApproval}
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-[#0B2545]/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-sky-300" />
                    <span>Simpan 2 Keputusan Persetujuan HRGA</span>
                  </button>
                </div>
              ) : (
                /* STANDARD SINGLE APPROVAL CONTROLS */
                <>
                  <div>
                    <label className="block text-[11px] text-slate-700 font-bold mb-1">
                      Catatan Evaluasi / Keterangan Persetujuan / Alasan Penolakan HRGA:
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Ketik catatan evaluasi..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  {actionError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center space-x-2 animate-in fade-in">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{actionError}</span>
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleApprove}
                      disabled={isSubmitting}
                      className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Setujui Permohonan (Final)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      disabled={isSubmitting}
                      className="flex-1 py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-rose-600 hover:bg-rose-500 shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center justify-center space-x-2"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Tolak Permohonan</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ADMIN ACTION SHORTCUT FOR VEHICLE WITH SPJ IF ALREADY DECIDED */}
          {isAdmin && isVehicleWithSpj && !showEditApproval && request.status !== 'pending' && request.status !== 'pending_hrga' && request.status !== 'pending_supervisor' && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-[#0B2545]" />
                <span className="text-slate-700">
                  Keputusan 2 Approval telah tercatat. Ingin menyesuaikan persetujuan mobil atau uang SPJ?
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowEditApproval(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#0B2545] bg-white hover:bg-blue-50 border border-slate-300 shadow-2xs transition-all cursor-pointer"
              >
                Sesuaikan 2 Keputusan
              </button>
            </div>
          )}

          {/* EMPLOYEE VIEW - EXPLICIT RESTRICTION NOTICE */}
          {!isAdmin && (!isSupervisorOfRequest || isApplicant) && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start space-x-2.5">
              <Lock className="w-4 h-4 text-[#0B2545] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#0B2545] block">Hak Akses Karyawan Terbatas:</span>
                {isApplicant ? (
                  request.status === 'pending_supervisor' ? (
                    <span>Permohonan cuti Anda saat ini sedang menunggu persetujuan dari Atasan Langsung (<strong className="text-[#0B2545]">{displaySupervisorName}</strong>) sebelum diteruskan ke HRGA. Karyawan tidak dapat menyetujui pengajuannya sendiri.</span>
                  ) : request.status === 'pending_hrga' ? (
                    <span>Permohonan telah disetujui Atasan Langsung dan sedang menunggu persetujuan akhir dari Administrator HRGA.</span>
                  ) : request.status === 'approved' ? (
                    <span>Permohonan telah disetujui sepenuhnya oleh HRGA. Silakan cetak slip resmi di bawah.</span>
                  ) : (
                    <span>Permohonan telah diproses oleh perusahaan.</span>
                  )
                ) : (
                  <span>Karyawan hanya memiliki akses pengajuan mandiri dan tidak dapat mengubah status tiket karyawan lain.</span>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between">
          <button
            onClick={() => onOpenPrintSlip(request)}
            className="px-4 py-2 rounded-xl text-xs font-bold text-[#0B2545] bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer flex items-center space-x-2 shadow-2xs"
          >
            <Printer className="w-4 h-4 text-blue-700" />
            <span>Cetak Slip Resmi</span>
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
};
