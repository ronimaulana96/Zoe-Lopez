import React, { useState, useEffect } from 'react';
import { 
  User, 
  RequestCategory, 
  RequestStatus, 
  RequestItem, 
  Vehicle, 
  AtkItem, 
  ObatItem, 
  WorkShift, 
  ServiceDefinition,
  INITIAL_SERVICES,
  INITIAL_SHIFTS,
  INITIAL_MILK_OPTIONS,
  DirectDriverTripParams
} from '../types';
import { generateTicketNumber, formatRupiah } from '../utils/storage';
import {
  isDriverUser,
  findActiveDriverTrip,
  formatActiveTripLockMessage,
} from '../utils/userUtils';
import { formatOdometerInput, validateStartOdometer } from '../utils/odometer';
import confetti from 'canvas-confetti';
import { 
  X, 
  Palmtree, 
  Milk, 
  Paperclip, 
  Car, 
  Pill, 
  Clock, 
  Send, 
  Plus, 
  Trash2, 
  AlertCircle,
  Sparkles,
  FileText,
  Calendar,
  Layers,
  Banknote,
  MapPin,
  CheckCircle2,
  Navigation,
  Gauge,
  Play,
  Lock
} from 'lucide-react';

interface RequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  allUsers: User[];
  allVehicles: Vehicle[];
  allRequests?: RequestItem[];
  initialCategory?: RequestCategory;
  departments?: string[];
  shifts?: WorkShift[];
  services?: ServiceDefinition[];
  milkOptions?: string[];
  onSubmitSuccess: (newRequest: RequestItem) => void;
  onStartDirectDriverTrip?: (params: DirectDriverTripParams) => Promise<RequestItem>;
  onOpenActiveTrip?: (req: RequestItem) => void;
}

export const RequestModal: React.FC<RequestModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  allUsers,
  allVehicles,
  allRequests = [],
  initialCategory = 'cuti',
  departments = [],
  shifts = [],
  services = [],
  milkOptions = [],
  onSubmitSuccess,
  onStartDirectDriverTrip,
  onOpenActiveTrip,
}) => {
  const [category, setCategory] = useState<RequestCategory>(initialCategory);
  const [selectedUserId, setSelectedUserId] = useState<string>(currentUser.id);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingDirect, setIsSubmittingDirect] = useState(false);

  const effectiveServices = services && services.length > 0 ? services : INITIAL_SERVICES;
  const effectiveShifts = shifts && shifts.length > 0 ? shifts : INITIAL_SHIFTS;
  const effectiveMilkOptions = milkOptions && milkOptions.length > 0 ? milkOptions : INITIAL_MILK_OPTIONS;

  // Sync category when initialCategory changes
  useEffect(() => {
    if (initialCategory) {
      setCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    setSelectedUserId(currentUser.id);
    setDriverName(currentUser.name);
    setDriverType(isDriverUser(currentUser) || currentUser.role === 'admin' ? 'Bawa Sendiri (Self-Drive)' : 'Driver Kantor');
  }, [currentUser.id, currentUser.name, currentUser.role]);

  useEffect(() => {
    const targetUser = allUsers.find((u) => u.id === selectedUserId) || currentUser;
    if (isDriverUser(targetUser)) {
      setDriverType('Bawa Sendiri (Self-Drive)');
      setDriverName(targetUser.name);
    } else if (currentUser.role !== 'admin') {
      setDriverType('Driver Kantor');
    }
  }, [selectedUserId, allUsers, currentUser]);

  // Form states: Cuti
  const [cutiType, setCutiType] = useState<string>('Tahunan');
  const [cutiStartDate, setCutiStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [cutiEndDate, setCutiEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [cutiDays, setCutiDays] = useState(1);
  const [cutiReason, setCutiReason] = useState('');
  const [cutiEmergency, setCutiEmergency] = useState(currentUser.phone || '');
  const [cutiAttachment, setCutiAttachment] = useState('');

  // Form states: Susu (manual text input + quick pill suggestions)
  const [milkType, setMilkType] = useState<string>('Ultra Milk 250ml');
  const [milkQuantity, setMilkQuantity] = useState(2);
  const [milkShift, setMilkShift] = useState(shifts[0] ? `${shifts[0].name} (${shifts[0].timeRange})` : 'Shift 1 (07:00 - 15:00)');
  const [milkDate, setMilkDate] = useState(new Date().toISOString().slice(0, 10));
  const [milkHazard, setMilkHazard] = useState<string>('Area Penjahitan & Busa');

  // Form states: ATK
  const [atkItems, setAtkItems] = useState<AtkItem[]>([
    { name: 'Spidol Penanda Kain / Chalk Silver', quantity: 2, unit: 'Batang' }
  ]);
  const [atkPurpose, setAtkPurpose] = useState('');
  const [atkTargetLine, setAtkTargetLine] = useState('');
  const [atkUrgency, setAtkUrgency] = useState<string>('Biasa');

  // Form states: Kendaraan & Fasilitas Uang SPJ (Luar Kota)
  const [vehicleId, setVehicleId] = useState(allVehicles[0]?.id || '');
  const [vehicleDestination, setVehicleDestination] = useState('');
  const [vehicleDepart, setVehicleDepart] = useState(`${new Date().toISOString().slice(0, 10)}T08:00`);
  const [vehicleReturn, setVehicleReturn] = useState(`${new Date().toISOString().slice(0, 10)}T17:00`);
  const [vehiclePurpose, setVehiclePurpose] = useState('');
  const [passengersCount, setPassengersCount] = useState(1);
  const [driverType, setDriverType] = useState<string>('Bawa Sendiri (Self-Drive)');
  const [driverName, setDriverName] = useState(currentUser.name);
  const [tripType, setTripType] = useState<'Dalam Kota' | 'Luar Kota'>('Dalam Kota');
  const [requiresSpj, setRequiresSpj] = useState<boolean>(false);
  const [spjAmount, setSpjAmount] = useState<number>(0);
  const [spjNotes, setSpjNotes] = useState<string>('Uang Saku & Uang Makan Dinas Luar Kota');
  const [driverStartKm, setDriverStartKm] = useState<string>('');
  const [driverSpjDays, setDriverSpjDays] = useState<number>(1);

  const selectedApplicantPreview = allUsers.find((u) => u.id === selectedUserId) || currentUser;
  const isDriverApplicantPreview = isDriverUser(selectedApplicantPreview);

  // Auto calculate SPJ days
  const spjDays = React.useMemo(() => {
    if (isDriverApplicantPreview) {
      return Math.max(1, driverSpjDays || 1);
    }
    try {
      const d1 = new Date(vehicleDepart).getTime();
      const d2 = new Date(vehicleReturn).getTime();
      const diffMs = Math.max(0, d2 - d1);
      return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    } catch {
      return 1;
    }
  }, [isDriverApplicantPreview, driverSpjDays, vehicleDepart, vehicleReturn]);

  // Form states: Obat
  const [obatItems, setObatItems] = useState<ObatItem[]>([
    { medicineName: 'Paracetamol 500mg (Pusing / Demam)', quantity: 2, unit: 'Tablet' }
  ]);
  const [obatSymptoms, setObatSymptoms] = useState('');
  const [obatSeverity, setObatSeverity] = useState<string>('Ringan');

  // Form states: Lembur
  const [overtimeDate, setOvertimeDate] = useState(new Date().toISOString().slice(0, 10));
  const [overtimeStart, setOvertimeStart] = useState('16:00');
  const [overtimeEnd, setOvertimeEnd] = useState('19:00');
  const [overtimeBreak, setOvertimeBreak] = useState(30);
  const [overtimeHours, setOvertimeHours] = useState(2.5);
  const [overtimeJob, setOvertimeJob] = useState('');
  const [overtimeTarget, setOvertimeTarget] = useState('');
  const [overtimeSpv, setOvertimeSpv] = useState('');
  const [overtimeComp, setOvertimeComp] = useState<string>('Uang Lembur (Sesuai PP/Kemenaker)');

  // Form states: Custom Service Form
  const [customSubject, setCustomSubject] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customQuantity, setCustomQuantity] = useState<number | ''>('');
  const [customNeededDate, setCustomNeededDate] = useState(new Date().toISOString().slice(0, 10));
  const [customLocation, setCustomLocation] = useState('');

  // Auto calculate cuti days
  useEffect(() => {
    try {
      const d1 = new Date(cutiStartDate).getTime();
      const d2 = new Date(cutiEndDate).getTime();
      const diffDays = Math.max(1, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1);
      setCutiDays(diffDays);
    } catch {
      setCutiDays(1);
    }
  }, [cutiStartDate, cutiEndDate]);

  // Auto calculate overtime hours
  useEffect(() => {
    try {
      const [sh, sm] = overtimeStart.split(':').map(Number);
      const [eh, em] = overtimeEnd.split(':').map(Number);
      let diffMinutes = (eh * 60 + em) - (sh * 60 + sm) - overtimeBreak;
      if (diffMinutes < 0) diffMinutes += 24 * 60;
      const hrs = Math.max(0.5, Math.round((diffMinutes / 60) * 10) / 10);
      setOvertimeHours(hrs);
    } catch {
      setOvertimeHours(2);
    }
  }, [overtimeStart, overtimeEnd, overtimeBreak]);

  if (!isOpen) return null;

  // Selected applicant info
  const applicant = allUsers.find((u) => u.id === selectedUserId) || currentUser;
  const isDriverRestricted = isDriverUser(currentUser) && currentUser.role !== 'admin';
  const selectedVehicleObj = allVehicles.find((v) => v.id === vehicleId) || allVehicles[0];
  const applicantActiveTrip = isDriverUser(applicant)
    ? findActiveDriverTrip(allRequests, applicant)
    : null;

  const liveSystemTimeLabel = (() => {
    try {
      return (
        new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Jakarta',
        }).format(new Date()) + ' WIB'
      );
    } catch {
      return new Date().toLocaleString('id-ID');
    }
  })();

  // Selected Service Definition
  const currentServiceDef = effectiveServices.find(s => s.id === category);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const allowedServices = applicant.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur'];
    if (currentUser.role !== 'admin' && !allowedServices.includes(category)) {
      setFormError('Maaf, akun Anda tidak memiliki izin akses untuk mengajukan permohonan ini. Hubungi Administrator HRGA.');
      return;
    }

    // KHUSUS DRIVER PADA KATEGORI KENDARAAN: TIDAK BISA MULAI PERJALANAN BARU SEBELUM PERJALANAN SEBELUMNYA SELESAI
    if (category === 'kendaraan' && isDriverUser(applicant)) {
      if (applicantActiveTrip) {
        const subjectLabel =
          applicant.id === currentUser.id ? 'Anda' : `Driver ${applicant.name}`;
        setFormError(formatActiveTripLockMessage(applicantActiveTrip, subjectLabel));
        return;
      }

      if (onStartDirectDriverTrip) {
        const kmCheck = validateStartOdometer(driverStartKm);
        if (!kmCheck.valid) {
          setFormError(kmCheck.error);
          return;
        }
        if (!vehicleDestination.trim()) {
          setFormError('Tujuan perjalanan wajib diisi sebelum memulai perjalanan.');
          return;
        }
        setIsSubmittingDirect(true);
        try {
          const isCallerAdmin = currentUser.role === 'admin';
          const adminWantsSpj = isCallerAdmin && (tripType === 'Luar Kota' || requiresSpj) && Number(spjAmount || 0) > 0;
          await onStartDirectDriverTrip({
            driver: applicant,
            vehicleId: selectedVehicleObj?.id || vehicleId,
            destination: vehicleDestination.trim(),
            purpose: vehiclePurpose.trim() || 'Tugas Operasional Driver PT Seikou Seat Cover',
            passengersCount: Math.max(1, Number(passengersCount) || 1),
            tripType,
            startOdometerKm: kmCheck.km,
            requiresSpj: adminWantsSpj,
            spjAmount: adminWantsSpj ? Number(spjAmount || 0) : 0,
            spjDays: isCallerAdmin ? spjDays : 1,
            spjNotes: adminWantsSpj ? spjNotes : undefined,
          });
          try {
            confetti({
              particleCount: 50,
              spread: 60,
              origin: { y: 0.7 },
            });
          } catch {}
          setDriverStartKm('');
          setVehicleDestination('');
          setVehiclePurpose('');
          onClose();
        } catch (err) {
          console.error(err);
          setFormError(
            err instanceof Error ? err.message : 'Gagal memulai perjalanan. Silakan coba lagi.'
          );
        } finally {
          setIsSubmittingDirect(false);
        }
        return;
      }
    }

    const ticketNumber = generateTicketNumber(category);
    let details: RequestItem['details'];

    if (category === 'cuti') {
      details = {
        type: 'cuti',
        data: {
          leaveType: cutiType,
          startDate: cutiStartDate,
          endDate: cutiEndDate,
          totalDays: cutiDays,
          reason: cutiReason || 'Keperluan mendesak karyawan',
          emergencyContact: cutiEmergency || applicant.phone,
          ...(cutiAttachment ? { attachmentName: cutiAttachment } : {}),
        },
      };
    } else if (category === 'susu') {
      details = {
        type: 'susu',
        data: {
          milkType: milkType.trim() || 'Susu UHT / Steril',
          quantity: Number(milkQuantity) || 1,
          shift: milkShift,
          distributionDate: milkDate,
          hazardReason: milkHazard,
        },
      };
    } else if (category === 'atk') {
      details = {
        type: 'atk',
        data: {
          items: atkItems.filter((i) => i.name.trim() !== ''),
          purpose: atkPurpose || 'Kebutuhan perlengkapan kerja harian',
          targetLineOrProject: atkTargetLine || applicant.department,
          urgency: atkUrgency,
        },
      };
    } else if (category === 'kendaraan') {
      const vhc = allVehicles.find((v) => v.id === vehicleId) || allVehicles[0];
      const isOut = tripType === 'Luar Kota';
      const isApplicantDriver = isDriverUser(applicant);
      const effectiveDriverType = isApplicantDriver
        ? driverType || 'Bawa Sendiri (Self-Drive)'
        : !(currentUser.role === 'admin')
        ? 'Driver Kantor'
        : driverType;
      const effectiveDriverName =
        effectiveDriverType === 'Bawa Sendiri (Self-Drive)'
          ? driverName.trim() || applicant.name
          : driverName.trim() && driverName.trim() !== currentUser.name
          ? driverName.trim()
          : 'Driver Kantor GA';

      const isCallerAdmin = currentUser.role === 'admin';
      const adminConfiguredSpj = isCallerAdmin && (isOut || requiresSpj) && Number(spjAmount || 0) > 0;

      details = {
        type: 'kendaraan',
        data: {
          vehicleId: vhc ? vhc.id : 'vhc-1',
          vehicleName: vhc ? vhc.name : 'Mobil Operasional',
          plateNumber: vhc ? vhc.plateNumber : 'D 1284 SKO',
          destination: vehicleDestination || 'Keperluan Luar / Vendor',
          departureDateTime: vehicleDepart,
          returnDateTime: vehicleReturn,
          purpose: vehiclePurpose || 'Tugas Kedinasan PT Seikou Seat Cover',
          passengersCount: Number(passengersCount),
          driverType: effectiveDriverType,
          driverName: effectiveDriverName,
          tripType,
          isOutOfTown: isOut,
          requiresSpj: adminConfiguredSpj,
          spjAmount: adminConfiguredSpj ? Number(spjAmount || 0) : 0,
          spjDays: isCallerAdmin ? spjDays : 1,
          spjSetByAdmin: adminConfiguredSpj,
          spjNotes: adminConfiguredSpj ? spjNotes : undefined,
          vehicleApprovalStatus: isApplicantDriver ? 'approved' : 'pending',
          ...(isApplicantDriver
            ? {
                vehicleApprovalNotes:
                  'Otomatis aktif (Akses Langsung Khusus Driver tanpa menunggu persetujuan Admin).',
              }
            : {}),
          spjApprovalStatus: adminConfiguredSpj ? 'approved' : isOut ? 'pending' : undefined,
        },
      };
    } else if (category === 'obat') {
      details = {
        type: 'obat',
        data: {
          medicines: obatItems.filter((m) => m.medicineName.trim() !== ''),
          symptoms: obatSymptoms || 'Keluhan stamina & penanganan pertama',
          severity: obatSeverity,
          administeredAtShift: applicant.shift,
        },
      };
    } else if (category === 'lembur') {
      details = {
        type: 'lembur',
        data: {
          overtimeDate,
          startTime: overtimeStart,
          endTime: overtimeEnd,
          breakDurationMinutes: Number(overtimeBreak),
          totalHours: overtimeHours,
          jobDescription: overtimeJob || 'Pekerjaan kejar target lini pabrik',
          targetOutput: overtimeTarget || 'Penyelesaian target seat cover',
          supervisorName: overtimeSpv || 'Foreman Lini',
          compensationType: overtimeComp,
        },
      };
    } else {
      // Custom Dynamic Service Form
      details = {
        type: 'custom',
        data: {
          serviceName: currentServiceDef?.label || 'Layanan Khusus',
          requestSubject: customSubject.trim() || `Pengajuan ${currentServiceDef?.label}`,
          description: customDesc.trim() || 'Tidak ada deskripsi tambahan',
          ...(customQuantity ? { quantity: Number(customQuantity) } : {}),
          ...(customNeededDate ? { neededDate: customNeededDate } : {}),
          ...(customLocation ? { lineOrLocation: customLocation } : {}),
        },
      };
    }

    let initialStatus: RequestStatus = 'pending';
    let supervisorId: string | undefined = undefined;
    let supervisorName: string | undefined = undefined;
    let supervisorStatus: 'pending' | 'approved' | 'rejected' | undefined = undefined;

    const isDriverDirectVehicleBooking = category === 'kendaraan' && isDriverUser(applicant);
    const requiresSpv =
      !isDriverDirectVehicleBooking &&
      (category === 'cuti' || currentServiceDef?.requiresSupervisorApproval);

    if (isDriverDirectVehicleBooking) {
      initialStatus = 'approved'; // Khusus Driver: Booking kendaraan langsung aktif tanpa menunggu Admin
    } else if (requiresSpv && applicant.supervisorId) {
      supervisorId = applicant.supervisorId;
      supervisorName = applicant.supervisorName;
      supervisorStatus = 'pending';
      initialStatus = 'pending_supervisor'; // Tahap 1: Verifikasi Atasan
    } else {
      initialStatus = 'pending_hrga'; // Langsung ke HRGA
    }

    const nowIso = new Date().toISOString();

    const newReq: RequestItem = {
      id: `req-${Date.now()}`,
      ticketNumber,
      userId: applicant.id,
      userName: applicant.name,
      userNik: applicant.nik,
      userDepartment: applicant.department,
      userPosition: applicant.position,
      category,
      categoryLabel: currentServiceDef?.label || category,
      status: initialStatus,
      createdAt: nowIso,
      ...(isDriverDirectVehicleBooking
        ? {
            reviewedAt: nowIso,
            reviewedBy: 'Akses Langsung Driver',
            reviewNotes:
              'Khusus Driver: Booking kendaraan langsung aktif & siap memulai perjalanan tanpa menunggu persetujuan Admin.',
          }
        : {}),
      ...(supervisorId ? { supervisorId } : {}),
      ...(supervisorName ? { supervisorName } : {}),
      ...(supervisorStatus ? { supervisorStatus } : {}),
      details,
    };

    // Confetti celebration
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
      });
    } catch {}

    onSubmitSuccess(newReq);
    onClose();
  };

  const getIconForService = (iconName: string) => {
    switch (iconName) {
      case 'Palmtree': return Palmtree;
      case 'Milk': return Milk;
      case 'Paperclip': return Paperclip;
      case 'Car': return Car;
      case 'Pill': return Pill;
      case 'Clock': return Clock;
      case 'Sparkles': return Sparkles;
      default: return Layers;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B2545] flex items-center space-x-2">
              <span>Formulir Pengajuan Layanan HRGA</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              PT Seikou Seat Cover • Kab. Bandung
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic Category Tabs */}
        <div className="px-6 pt-4 pb-3 bg-white border-b border-slate-200">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Pilih Kategori Layanan:
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 max-h-36 overflow-y-auto pr-1">
            {effectiveServices.map((svc) => {
              const Icon = getIconForService(svc.iconName);
              const isSelected = category === svc.id;
              const allowed = currentUser.role === 'admin' || (applicant.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur']).includes(svc.id);

              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setCategory(svc.id)}
                  className={`py-2 px-2 rounded-2xl text-xs font-bold flex flex-col items-center space-y-1 transition-all cursor-pointer relative border ${
                    isSelected
                      ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-md shadow-blue-950/20'
                      : 'bg-slate-50/80 text-slate-600 border-slate-200 hover:text-[#0B2545] hover:bg-slate-100 hover:border-slate-300'
                  } ${!allowed ? 'opacity-50' : ''}`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate w-full text-center">{svc.label}</span>
                  {!allowed && (
                    <span className="absolute top-1 right-1 text-[9px] text-amber-500 font-bold">🔒</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          
          {formError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center space-x-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Permission warning banner if not allowed */}
          {currentUser.role !== 'admin' && !(applicant.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur']).includes(category) && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-[#0B2545]">Akses Layanan Tidak Diizinkan</strong>
                Akun Anda belum diberikan hak akses untuk mengajukan formulir ini oleh Administrator HRGA. Silakan ajukan layanan lain atau hubungi HRGA.
              </div>
            </div>
          )}

          {/* Applicant Info Section */}
          <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                Pemohon:
              </span>
              <div className="font-bold text-[#0B2545] mt-0.5">
                {applicant.name} <span className="font-mono text-slate-500">({applicant.nik})</span>
              </div>
              <div className="text-slate-600 text-[11px]">
                {applicant.department} • {applicant.position}
              </div>
              {category === 'cuti' && applicant.supervisorName && (
                <div className="text-blue-700 text-[10px] mt-1 font-bold">
                  ↳ Verifikasi Tahap 1: {applicant.supervisorName}
                </div>
              )}
            </div>

            {/* If Admin, they can select on behalf of employee */}
            {currentUser.role === 'admin' && (
              <div className="text-right">
                <label className="text-[10px] text-amber-700 font-bold block mb-1">
                  (Admin) Ajukan untuk:
                </label>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="bg-white border border-slate-200 text-xs rounded-xl px-2.5 py-1 text-slate-800 outline-none font-medium"
                >
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nik} - {u.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 1. CUTI FORM */}
          {category === 'cuti' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jenis Cuti
                  </label>
                  <select
                    value={cutiType}
                    onChange={(e) => setCutiType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    <option value="Tahunan">Cuti Tahunan (Sisa: {applicant.leaveQuota - applicant.leaveUsed} Hari)</option>
                    <option value="Sakit (Surat Dokter)">Cuti Sakit (Wajib Surat Dokter)</option>
                    <option value="Melahirkan">Cuti Melahirkan / Bersalin</option>
                    <option value="Menikah">Cuti Menikah (3 Hari)</option>
                    <option value="Kemalangan/Duka">Cuti Duka / Kemalangan</option>
                    <option value="Khusus/Ibadah">Cuti Khusus / Ibadah Keagamaan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jumlah Hari Kerja
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={cutiDays}
                      onChange={(e) => setCutiDays(Number(e.target.value))}
                      className="w-24 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-bold outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                    />
                    <span className="text-xs text-slate-600 font-medium">Hari Kerja</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tanggal Mulai Cuti
                  </label>
                  <input
                    type="date"
                    value={cutiStartDate}
                    onChange={(e) => setCutiStartDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tanggal Selesai Cuti
                  </label>
                  <input
                    type="date"
                    value={cutiEndDate}
                    onChange={(e) => setCutiEndDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Alasan / Keperluan Cuti
                </label>
                <textarea
                  rows={2}
                  value={cutiReason}
                  onChange={(e) => setCutiReason(e.target.value)}
                  placeholder="Jelaskan keperluan cuti..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nomor Kontak Darurat Selama Cuti
                </label>
                <input
                  type="text"
                  value={cutiEmergency}
                  onChange={(e) => setCutiEmergency(e.target.value)}
                  placeholder="Contoh: 0812-xxxx-xxxx / Nomor Telepon Keluarga"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>
            </div>
          )}

          {/* 2. SUSU FORM (DAPAT DITULIS MANUAL ATAU PILIH DARI STOK) */}
          {category === 'susu' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start space-x-2">
                <Milk className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Jatah susu K3 diberikan sebagai nutrisi kerja & penetralisir racun debu / bau lem busa. Anda dapat <strong>mengetik manual</strong> merek susu sesuai ketersediaan di perusahaan.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Merek / Varian Susu (Bisa Ditulis Manual):
                </label>
                <input
                  type="text"
                  value={milkType}
                  onChange={(e) => setMilkType(e.target.value)}
                  placeholder="Ketik manual nama / merek susu, misal: Ultra Milk Cokelat 250ml / Susu Steril"
                  required
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-bold"
                />

                {/* Quick Selection Pills */}
                {effectiveMilkOptions.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[11px] text-slate-500 font-semibold mr-1">Pilihan Cepat:</span>
                    {effectiveMilkOptions.map((opt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setMilkType(opt)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                          milkType === opt 
                            ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs' 
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jumlah (Kaleng / Pack)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={milkQuantity}
                    onChange={(e) => setMilkQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-bold outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Shift Kerja
                  </label>
                  <select
                    value={milkShift}
                    onChange={(e) => setMilkShift(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    {effectiveShifts.map((s) => (
                      <option key={s.id} value={`${s.name} (${s.timeRange})`}>
                        {s.name} ({s.timeRange})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tanggal Pengambilan
                  </label>
                  <input
                    type="date"
                    value={milkDate}
                    onChange={(e) => setMilkDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Faktor Risiko / Kebutuhan Nutrisi K3
                </label>
                <input
                  type="text"
                  value={milkHazard}
                  onChange={(e) => setMilkHazard(e.target.value)}
                  placeholder="Contoh: Area Penjahitan & Busa, Paparan Lem, atau Lembur Malam"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>
            </div>
          )}

          {/* 3. ATK FORM */}
          {category === 'atk' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Daftar Barang ATK / Alat Kerja yang Diminta:
                </label>
                <button
                  type="button"
                  onClick={() => setAtkItems([...atkItems, { name: '', quantity: 1, unit: 'Pcs' }])}
                  className="text-xs font-bold text-blue-800 hover:text-blue-950 flex items-center space-x-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Item</span>
                </button>
              </div>

              <div className="space-y-2">
                {atkItems.map((item, idx) => (
                  <div key={idx} className="flex items-center space-x-2">
                    <input
                      type="text"
                      placeholder="Nama ATK (contoh: Spidol Marker Kain / Gunting Benang)"
                      value={item.name}
                      onChange={(e) => {
                        const copy = [...atkItems];
                        copy[idx].name = e.target.value;
                        setAtkItems(copy);
                      }}
                      required
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => {
                        const copy = [...atkItems];
                        copy[idx].quantity = Number(e.target.value);
                        setAtkItems(copy);
                      }}
                      className="w-16 px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs text-center font-bold outline-none focus:bg-white focus:border-[#0B2545]"
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => {
                        const copy = [...atkItems];
                        copy[idx].unit = e.target.value;
                        setAtkItems(copy);
                      }}
                      className="w-24 px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] font-medium cursor-pointer"
                    >
                      <option value="Pcs">Pcs</option>
                      <option value="Batang">Batang</option>
                      <option value="Rim">Rim</option>
                      <option value="Box">Box</option>
                      <option value="Roll">Roll</option>
                      <option value="Set">Set</option>
                    </select>
                    {atkItems.length > 1 && !isDriverRestricted && (
                      <button
                        type="button"
                        onClick={() => setAtkItems(atkItems.filter((_, i) => i !== idx))}
                        className="p-2 text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Lini Kerja / Proyek Penggunaan
                  </label>
                  <input
                    type="text"
                    value={atkTargetLine}
                    onChange={(e) => setAtkTargetLine(e.target.value)}
                    placeholder="Contoh: Line Sewing Jok / Meja QC Final"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tingkat Urgensi
                  </label>
                  <select
                    value={atkUrgency}
                    onChange={(e) => setAtkUrgency(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    <option value="Biasa">Biasa (Stok Rutin)</option>
                    <option value="Penting">Penting (Dibutuhkan Segera)</option>
                    <option value="Mendesak">Mendesak (Line Berhenti jika Kosong)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tujuan & Keperluan
                </label>
                <textarea
                  rows={2}
                  value={atkPurpose}
                  onChange={(e) => setAtkPurpose(e.target.value)}
                  placeholder="Jelaskan kebutuhan barang..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>
            </div>
          )}

          {/* 4. KENDARAAN FORM DENGAN FASILITAS UANG SPJ */}
          {category === 'kendaraan' && (
            <div className="space-y-4">
              {isDriverUser(applicant) &&
                (applicantActiveTrip && applicantActiveTrip.details.type === 'kendaraan' ? (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-bold block text-amber-900">
                          Tidak Dapat Memulai Perjalanan Baru Sebelum Perjalanan Sebelumnya Selesai
                        </strong>
                        <span className="text-[11px] text-amber-900/90 leading-relaxed">
                          {applicant.id === currentUser.id ? 'Anda' : `Driver ${applicant.name}`}{' '}
                          masih memiliki perjalanan aktif{' '}
                          <strong className="font-mono">{applicantActiveTrip.ticketNumber}</strong>{' '}
                          (<strong className="font-mono">{applicantActiveTrip.details.data.plateNumber}</strong>{' '}
                          tujuan <strong>{applicantActiveTrip.details.data.destination}</strong>).
                          Selesaikan perjalanan tersebut terlebih dahulu.
                        </span>
                      </div>
                    </div>
                    {onOpenActiveTrip && (
                      <button
                        type="button"
                        onClick={() => onOpenActiveTrip(applicantActiveTrip)}
                        className="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                      >
                        Buka Perjalanan Aktif
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-start space-x-2.5 shadow-2xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-bold block text-emerald-900">
                        Mulai Perjalanan Langsung (1-Klik Tanpa Booking Terpisah)
                      </strong>
                      <span className="text-[11px] text-emerald-800 leading-relaxed">
                        Khusus Driver, Anda tidak perlu booking dulu lalu klik mulai lagi. Cukup isi tujuan &amp; <strong>Kilometer Awal</strong> di bawah, lalu klik <strong>Mulai Perjalanan Sekarang</strong> — perjalanan langsung aktif dan <strong>Jam Berangkat maupun Kembali dicatat otomatis mengikuti waktu sistem</strong>.
                      </span>
                    </div>
                  </div>
                ))}
              
              {/* Jenis Wilayah Perjalanan (Dalam Kota vs Luar Kota) */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-[#0B2545] mb-2 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-700" />
                    <span>Wilayah Tugas Perjalanan Dinas</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    {currentUser.role === 'admin'
                      ? 'Pilih Luar Kota untuk mengatur Uang SPJ'
                      : 'Pilih cakupan wilayah perjalanan tugas'}
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTripType('Dalam Kota');
                      setRequiresSpj(false);
                      if (currentUser.role !== 'admin') {
                        setSpjAmount(0);
                      }
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center flex items-center justify-center space-x-1.5 ${
                      tripType === 'Dalam Kota'
                        ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>Dalam Kota</span>
                    <span className="text-[10px] font-normal opacity-80">(Bandung Raya)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTripType('Luar Kota');
                      if (currentUser.role === 'admin') {
                        setRequiresSpj(true);
                      } else {
                        setRequiresSpj(false);
                        setSpjAmount(0);
                      }
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center flex items-center justify-center space-x-1.5 ${
                      tripType === 'Luar Kota'
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    <span>Luar Kota</span>
                    {currentUser.role === 'admin' && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-300 text-amber-950 uppercase">
                        Atur SPJ
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Pilih Mobil Operasional
                </label>
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-bold cursor-pointer"
                >
                  {allVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.plateNumber}) - Status: {v.status} [{v.capacity}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tujuan Perjalanan (Alamat / Perusahaan / Kota)
                </label>
                <input
                  type="text"
                  value={vehicleDestination}
                  onChange={(e) => setVehicleDestination(e.target.value)}
                  placeholder={tripType === 'Luar Kota' ? "Contoh: Pabrik OEM Karawang / Cikarang / Jakarta Barat" : "Contoh: Mitra Vendor Kab. Bandung / Cimahi / Disnaker Jabar"}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              {isDriverUser(applicant) ? (
                <div className="space-y-3.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Jam Pemberangkatan (Otomatis Sistem)
                      </span>
                      <span className="text-xs font-mono font-bold text-emerald-700 mt-1 block">
                        Otomatis Saat Klik Mulai ({liveSystemTimeLabel})
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Jam Kembali (Otomatis Sistem)
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-700 mt-1 block">
                        Otomatis Saat Klik Selesaikan Perjalanan
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Gauge className="w-4 h-4 text-emerald-700" />
                        <span>Kilometer Awal Speedometer (Wajib Diisi Driver) *</span>
                      </label>
                      {selectedVehicleObj?.currentOdometerKm ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDriverStartKm(
                              formatOdometerInput(String(selectedVehicleObj.currentOdometerKm))
                            )
                          }
                          className="text-[11px] font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Isi KM Terakhir ({selectedVehicleObj.currentOdometerKm.toLocaleString('id-ID')} KM)
                        </button>
                      ) : null}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={driverStartKm}
                        onChange={(e) => setDriverStartKm(formatOdometerInput(e.target.value))}
                        placeholder="Contoh: 45.210"
                        required
                        className="w-full pl-3.5 pr-12 py-2.5 bg-white border border-emerald-400 rounded-xl text-slate-900 font-mono text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-200"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                        KM
                      </span>
                    </div>
                  </div>

                  {currentUser.role === 'admin' && tripType === 'Luar Kota' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Jumlah Hari Dinas Luar Kota (Khusus Admin HRGA)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={14}
                        value={driverSpjDays}
                        onChange={(e) => {
                          const d = Math.max(1, Number(e.target.value) || 1);
                          setDriverSpjDays(d);
                        }}
                        className="w-32 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Tanggal & Jam Berangkat
                    </label>
                    <input
                      type="datetime-local"
                      value={vehicleDepart}
                      onChange={(e) => setVehicleDepart(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Estimasi Jam Kembali
                    </label>
                    <input
                      type="datetime-local"
                      value={vehicleReturn}
                      onChange={(e) => setVehicleReturn(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                    />
                  </div>
                </div>
              )}

              {/* CARD PENGATURAN UANG SPJ — HANYA KHUSUS ADMIN HRGA */}
              {currentUser.role === 'admin' && (tripType === 'Luar Kota' || requiresSpj) ? (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-xs space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2.5">
                    <div className="flex items-center space-x-2">
                      <div className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-xs">
                        <Banknote className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-extrabold text-[#0B2545] text-xs block">
                          Pengaturan Uang SPJ (Khusus Admin HRGA)
                        </span>
                        <span className="text-[10px] text-emerald-800 font-medium">
                          Hanya Admin HRGA yang dapat menentukan nominal Uang SPJ perjalanan dinas
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-600 text-white">
                      {spjDays} Hari Dinas
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-[#0B2545] mb-1">
                        Nominal Uang SPJ (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={spjAmount}
                        onChange={(e) => setSpjAmount(Math.max(0, Number(e.target.value)))}
                        placeholder="0 (Tanpa SPJ)"
                        className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-slate-900 font-mono tabular-nums text-sm font-bold outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                      />
                      <div className="text-[11px] text-emerald-700 font-bold font-mono tabular-nums mt-1">
                        {spjAmount > 0 ? `Total: ${formatRupiah(spjAmount)}` : 'Tanpa SPJ (Rp 0)'}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Pilihan Cepat Nominal (Admin):
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { label: 'Tanpa SPJ (Rp 0)', val: 0 },
                          { label: 'Rp 100rb/hr', val: spjDays * 100000 },
                          { label: 'Rp 150rb/hr', val: spjDays * 150000 },
                          { label: 'Rp 200rb/hr', val: spjDays * 200000 },
                        ].map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => setSpjAmount(chip.val)}
                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                              spjAmount === chip.val
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Keterangan / Rincian Uang SPJ:
                    </label>
                    <input
                      type="text"
                      value={spjNotes}
                      onChange={(e) => setSpjNotes(e.target.value)}
                      placeholder="Contoh: Uang saku harian + uang makan dinas luar kota"
                      className="w-full px-3 py-1.5 bg-white border border-emerald-200 rounded-xl text-slate-800 text-xs outline-none focus:border-emerald-500 font-medium"
                    />
                  </div>
                </div>
              ) : currentUser.role !== 'admin' && tripType === 'Luar Kota' ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  <strong className="text-slate-800 font-semibold block mb-0.5">
                    Ketentuan Uang SPJ Luar Kota
                  </strong>
                  Penentuan ada/tidaknya serta besaran Uang SPJ (Surat Perintah Jalan) hanya dapat diatur dan disetujui oleh <strong>Admin HRGA</strong>.
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Jenis Pengemudi
                    </label>
                    {!(isDriverUser(applicant) || currentUser.role === 'admin') && (
                      <span className="text-[10px] text-amber-700 font-semibold">
                        Driver Ditugaskan Pabrik
                      </span>
                    )}
                  </div>
                  <select
                    value={!(isDriverUser(applicant) || currentUser.role === 'admin') ? 'Driver Kantor' : driverType}
                    onChange={(e) => setDriverType(e.target.value)}
                    disabled={!(isDriverUser(applicant) || currentUser.role === 'admin')}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer disabled:opacity-75 disabled:bg-slate-100"
                  >
                    {(isDriverUser(applicant) || currentUser.role === 'admin') && (
                      <option value="Bawa Sendiri (Self-Drive)">Bawa Sendiri (Driver Resmi)</option>
                    )}
                    <option value="Driver Kantor">Butuh Driver Kantor (Ditugaskan Supir)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Nama Driver
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder={driverType === 'Driver Kantor' ? 'Akan ditugaskan HRGA' : applicant.name}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jumlah Penumpang
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={passengersCount}
                    onChange={(e) => setPassengersCount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-bold outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Keperluan / Tugas Dinas
                </label>
                <textarea
                  rows={2}
                  value={vehiclePurpose}
                  onChange={(e) => setVehiclePurpose(e.target.value)}
                  placeholder="Contoh: Mengantar sampel cover jok prototipe & evaluasi kualitas..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>
            </div>
          )}

          {/* 5. OBAT FORM */}
          {category === 'obat' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Daftar Obat P3K yang Diminta:
                </label>
                <button
                  type="button"
                  onClick={() => setObatItems([...obatItems, { medicineName: '', quantity: 1, unit: 'Tablet' }])}
                  className="text-xs font-bold text-rose-700 hover:text-rose-900 flex items-center space-x-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Obat</span>
                </button>
              </div>

              <div className="space-y-2">
                {obatItems.map((item, idx) => (
                  <div key={idx} className="flex items-center space-x-2">
                    <input
                      type="text"
                      placeholder="Nama Obat (misal: Paracetamol 500mg, Promag, Salonpas)"
                      value={item.medicineName}
                      onChange={(e) => {
                        const copy = [...obatItems];
                        copy[idx].medicineName = e.target.value;
                        setObatItems(copy);
                      }}
                      required
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => {
                        const copy = [...obatItems];
                        copy[idx].quantity = Number(e.target.value);
                        setObatItems(copy);
                      }}
                      className="w-16 px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs text-center font-bold outline-none focus:bg-white focus:border-[#0B2545]"
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => {
                        const copy = [...obatItems];
                        copy[idx].unit = e.target.value;
                        setObatItems(copy);
                      }}
                      className="w-24 px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] font-medium cursor-pointer"
                    >
                      <option value="Tablet">Tablet</option>
                      <option value="Sachet">Sachet</option>
                      <option value="Botol">Botol</option>
                      <option value="Pcs">Pcs</option>
                      <option value="Lembar">Lembar</option>
                    </select>
                    {obatItems.length > 1 && !isDriverRestricted && (
                      <button
                        type="button"
                        onClick={() => setObatItems(obatItems.filter((_, i) => i !== idx))}
                        className="p-2 text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Gejala / Keluhan Fisik
                  </label>
                  <input
                    type="text"
                    value={obatSymptoms}
                    onChange={(e) => setObatSymptoms(e.target.value)}
                    placeholder="Contoh: Pusing demam, maag perih, nyeri otot..."
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Kondisi Pasien
                  </label>
                  <select
                    value={obatSeverity}
                    onChange={(e) => setObatSeverity(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    <option value="Ringan">Ringan (Masih bisa beraktivitas)</option>
                    <option value="Sedang (Perlu Istirahat P3K)">Sedang (Perlu Rehat di Ruang P3K)</option>
                    <option value="Penanganan Cepat">Penanganan Cepat (Luka Gores / Alergi)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 6. LEMBUR FORM */}
          {category === 'lembur' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tanggal Lembur
                  </label>
                  <input
                    type="date"
                    value={overtimeDate}
                    onChange={(e) => setOvertimeDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jam Mulai s/d Selesai
                  </label>
                  <div className="flex items-center space-x-1.5">
                    <input
                      type="time"
                      value={overtimeStart}
                      onChange={(e) => setOvertimeStart(e.target.value)}
                      required
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] font-bold"
                    />
                    <span className="text-slate-500 text-xs">-</span>
                    <input
                      type="time"
                      value={overtimeEnd}
                      onChange={(e) => setOvertimeEnd(e.target.value)}
                      required
                      className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] font-bold"
                    />
                  </div>
                </div>
                {currentUser.role === 'admin' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Total Waktu Lembur (Admin)
                    </label>
                    <div className="px-3 py-2 bg-blue-50 border border-blue-200 rounded-xl text-[#0B2545] text-xs font-bold flex items-center justify-between font-mono tabular-nums">
                      <span>{overtimeHours} Jam Kerja</span>
                      <span className="text-[10px] text-slate-500 font-sans font-normal">Istirahat {overtimeBreak}m</span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Durasi Istirahat (Menit)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      step={15}
                      value={overtimeBreak}
                      onChange={(e) => setOvertimeBreak(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-mono tabular-nums font-bold outline-none focus:bg-white focus:border-[#0B2545]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Uraian Pekerjaan Lembur (SPV / PPIC Order)
                </label>
                <textarea
                  rows={2}
                  value={overtimeJob}
                  onChange={(e) => setOvertimeJob(e.target.value)}
                  placeholder="Contoh: Kejar target perakitan cover jok batch 50 set..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Target Output Lembur (Qty / Hasil)
                  </label>
                  <input
                    type="text"
                    value={overtimeTarget}
                    onChange={(e) => setOvertimeTarget(e.target.value)}
                    placeholder="Contoh: 30 set jok selesai & lolos QC"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Supervisor / Foreman Penanggungjawab
                  </label>
                  <input
                    type="text"
                    value={overtimeSpv}
                    onChange={(e) => setOvertimeSpv(e.target.value)}
                    placeholder="Contoh: Hendrawan (Foreman)"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Bentuk Kompensasi Lembur
                </label>
                <select
                  value={overtimeComp}
                  onChange={(e) => setOvertimeComp(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                >
                  <option value="Uang Lembur (Sesuai PP/Kemenaker)">Uang Lembur (Dihitung Sesuai Tarif PP / Kemenaker)</option>
                  <option value="Pengganti Hari Kerja (Off)">Hari Pengganti Kerja (Day-Off Kompensasi)</option>
                </select>
              </div>
            </div>
          )}

          {/* 7. CUSTOM DYNAMIC SERVICE FORM */}
          {category !== 'cuti' && category !== 'susu' && category !== 'atk' && category !== 'kendaraan' && category !== 'obat' && category !== 'lembur' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start space-x-2">
                <Sparkles className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Formulir Layanan Khusus: <strong>{currentServiceDef?.label}</strong>. Silakan isi perincian kebutuhan Anda di bawah ini.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Perihal / Judul Permintaan
                </label>
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder={`Contoh: Permohonan ${currentServiceDef?.label || 'Kebutuhan Kerja'}`}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jumlah / Kuantitas (Opsional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={customQuantity}
                    onChange={(e) => setCustomQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Contoh: 1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Dibutuhkan Tanggal
                  </label>
                  <input
                    type="date"
                    value={customNeededDate}
                    onChange={(e) => setCustomNeededDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Lini / Lokasi Penggunaan
                  </label>
                  <input
                    type="text"
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    placeholder="Contoh: Area Pabrik / Line 1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Uraian Keterangan & Alasan Pengajuan
                </label>
                <textarea
                  rows={3}
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Jelaskan kebutuhan dan alasan permohonan secara jelas..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>
            </div>
          )}

          {/* Footer Submit Buttons */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={
                isSubmittingDirect ||
                (category === 'kendaraan' &&
                  isDriverUser(applicant) &&
                  Boolean(applicantActiveTrip)) ||
                (currentUser.role !== 'admin' &&
                  !(
                    applicant.allowedServices || [
                      'cuti',
                      'susu',
                      'atk',
                      'kendaraan',
                      'obat',
                      'lembur',
                    ]
                  ).includes(category))
              }
              className={`px-6 py-2.5 rounded-xl font-bold text-xs text-white shadow-md transition-all cursor-pointer flex items-center space-x-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                category === 'kendaraan' && isDriverUser(applicant)
                  ? applicantActiveTrip
                    ? 'bg-slate-400 shadow-none'
                    : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-950/20'
                  : 'bg-[#0B2545] hover:bg-[#071930] shadow-blue-950/20'
              }`}
            >
              {category === 'kendaraan' && isDriverUser(applicant) ? (
                applicantActiveTrip ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Selesaikan Perjalanan Aktif Dulu</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {isSubmittingDirect
                        ? 'Memulai Perjalanan...'
                        : 'Mulai Perjalanan Sekarang (1-Klik)'}
                    </span>
                  </>
                )
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Kirim Pengajuan</span>
                </>
              )}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
