import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  User,
  Vehicle,
  RequestItem,
  VehicleFuelLog,
  VehicleAuditLog,
} from '../types';
import { isDriverUser } from '../utils/userUtils';
import {
  formatOdometerInput,
  formatOdometerKm,
  parseOdometerKm,
  validateFuelOdometer,
} from '../utils/odometer';
import { PasswordConfirmDeleteModal } from './PasswordConfirmDeleteModal';
import { PaginationControl } from './PaginationControl';
import {
  Fuel,
  Gauge,
  Camera,
  Upload,
  CheckCircle2,
  AlertCircle,
  Search,
  Download,
  Trash2,
  Eye,
  X,
  Calendar,
  FileText,
  ShieldCheck,
  Lock,
  Plus,
  ChevronUp,
  ChevronDown,
  MapPin,
  Check,
} from 'lucide-react';

interface DriverFuelViewProps {
  currentUser: User;
  allUsers: User[];
  allVehicles: Vehicle[];
  allRequests?: RequestItem[];
  fuelLogs: VehicleFuelLog[];
  onSaveFuelLog: (
    fuelLog: VehicleFuelLog,
    vehicleUpdate?: { odometerKm: number; fuelLevelAfter?: string }
  ) => Promise<void> | void;
  onDeleteFuelLog: (fuelLogId: string) => Promise<void> | void;
  onSaveAuditLog?: (log: VehicleAuditLog) => Promise<void> | void;
  preselectedVehicleId?: string | null;
  preselectedTripId?: string | null;
  onClearPreselection?: () => void;
  embedded?: boolean;
}

const FUEL_TYPES = [
  'Pertalite',
  'Pertamax',
  'Bio Solar',
  'Dexlite',
  'Pertamina Dex',
  'Pertamax Turbo',
];

const FUEL_LEVEL_OPTIONS = [
  '100% (Full Tank)',
  '90%',
  '80%',
  '70%',
  '60%',
  '50%',
  '40%',
];

function getNowWibDateTime(): { dateStr: string; timeStr: string } {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  return { dateStr, timeStr };
}

function formatRupiahInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('id-ID');
}

function parseRupiahNumber(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const num = parseInt(digits, 10);
  return Number.isFinite(num) ? num : 0;
}

function formatCurrencyId(amount: number): string {
  return `Rp ${(amount || 0).toLocaleString('id-ID')}`;
}

function formatDateReadableId(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export const DriverFuelView: React.FC<DriverFuelViewProps> = ({
  currentUser,
  allUsers,
  allVehicles,
  allRequests = [],
  fuelLogs,
  onSaveFuelLog,
  onDeleteFuelLog,
  onSaveAuditLog,
  preselectedVehicleId,
  preselectedTripId,
  onClearPreselection,
  embedded = false,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);

  // Refs for camera & gallery file upload
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const kmInputRef = useRef<HTMLInputElement | null>(null);

  // Active trips for linking optional trip ticket
  const activeDriverTrips = useMemo(() => {
    return allRequests.filter((r) => {
      if (r.category !== 'kendaraan' || r.details.type !== 'kendaraan') return false;
      if (r.status === 'rejected' || r.details.data.vehicleApprovalStatus === 'rejected') {
        return false;
      }
      const trk = r.details.data.tripTracking?.status;
      if (trk === 'completed') return false;
      if (isAdmin) return true;
      const dName = (r.details.data.driverName || '').toLowerCase();
      return (
        r.userId === currentUser.id ||
        dName === currentUser.name.toLowerCase()
      );
    });
  }, [allRequests, isAdmin, currentUser]);

  // Default vehicle detection for current driver
  const defaultVehicle = useMemo(() => {
    if (preselectedVehicleId) {
      const found = allVehicles.find((v) => v.id === preselectedVehicleId);
      if (found) return found;
    }
    const inProgressTrip = activeDriverTrips.find(
      (r) =>
        r.details.type === 'kendaraan' &&
        r.details.data.tripTracking?.status === 'in_progress'
    );
    if (inProgressTrip && inProgressTrip.details.type === 'kendaraan') {
      const tripVehicleId = inProgressTrip.details.data.vehicleId;
      const vFound = allVehicles.find((v) => v.id === tripVehicleId);
      if (vFound) return vFound;
    }
    return (
      allVehicles.find(
        (v) =>
          v.assignedDriverId === currentUser.id ||
          v.assignedDriverId === currentUser.nik ||
          (v.assignedDriverName || '').toLowerCase() ===
            currentUser.name.toLowerCase()
      ) || allVehicles[0]
    );
  }, [allVehicles, currentUser, preselectedVehicleId, activeDriverTrips]);

  const driverUsers = useMemo(() => {
    const list = allUsers.filter((u) => isDriverUser(u));
    return list.length > 0 ? list : allUsers;
  }, [allUsers]);

  // Form visibility & fields
  const [isFormExpanded, setIsFormExpanded] = useState<boolean>(true);
  const [selectedDriverId, setSelectedDriverId] = useState<string>(currentUser.id);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    defaultVehicle?.id || ''
  );
  const [selectedTripId, setSelectedTripId] = useState<string>(
    preselectedTripId || ''
  );
  const [fillDate, setFillDate] = useState<string>(() => getNowWibDateTime().dateStr);
  const [fillTime, setFillTime] = useState<string>(() => getNowWibDateTime().timeStr);
  const [odometerInput, setOdometerInput] = useState<string>('');
  const [fuelType, setFuelType] = useState<string>('Pertalite');
  const [litersInput, setLitersInput] = useState<string>('');
  const [totalCostInput, setTotalCostInput] = useState<string>('');
  const [fuelLevelAfter, setFuelLevelAfter] = useState<string>('100% (Full Tank)');
  const [stationName, setStationName] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Receipt image state (MANDATORY)
  const [receiptPhotoUrl, setReceiptPhotoUrl] = useState<string>('');
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [isCompressingReceipt, setIsCompressingReceipt] = useState<boolean>(false);

  // Feedback banners
  const [formError, setFormError] = useState<string | null>(null);
  const [missingFieldHighlight, setMissingFieldHighlight] = useState<
    'km' | 'receipt' | 'cost' | null
  >(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Sync preselected vehicle/trip when navigated from DriverTripView
  useEffect(() => {
    if (preselectedVehicleId) {
      setSelectedVehicleId(preselectedVehicleId);
      setIsFormExpanded(true);
    }
    if (preselectedTripId) {
      setSelectedTripId(preselectedTripId);
      setIsFormExpanded(true);
    }
    if ((preselectedVehicleId || preselectedTripId) && onClearPreselection) {
      const t = setTimeout(() => {
        kmInputRef.current?.focus();
        onClearPreselection();
      }, 150);
      return () => clearTimeout(t);
    }
  }, [preselectedVehicleId, preselectedTripId, onClearPreselection]);

  // Keep selectedVehicleId valid when vehicles load
  useEffect(() => {
    if (!selectedVehicleId && allVehicles.length > 0) {
      setSelectedVehicleId(defaultVehicle?.id || allVehicles[0].id);
    }
  }, [allVehicles, selectedVehicleId, defaultVehicle]);

  // Selected vehicle object & reference KM
  const selectedVehicle = useMemo(
    () => allVehicles.find((v) => v.id === selectedVehicleId) || null,
    [allVehicles, selectedVehicleId]
  );

  const vehicleLastKm = useMemo(() => {
    if (!selectedVehicle) return null;
    if (
      typeof selectedVehicle.currentOdometerKm === 'number' &&
      selectedVehicle.currentOdometerKm > 0
    ) {
      return selectedVehicle.currentOdometerKm;
    }
    return parseOdometerKm(selectedVehicle.lastOdometer);
  }, [selectedVehicle]);

  const typedKm = useMemo(() => parseOdometerKm(odometerInput), [odometerInput]);
  const typedCost = useMemo(() => parseRupiahNumber(totalCostInput), [totalCostInput]);
  const typedLiters = useMemo(() => {
    const cleaned = litersInput.replace(',', '.').trim();
    if (!cleaned) return undefined;
    const val = parseFloat(cleaned);
    return Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : undefined;
  }, [litersInput]);

  // Filters for Fuel History Table
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [fuelTypeFilter, setFuelTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Modal: Preview Struk Pembelian (Lightbox)
  const [previewLog, setPreviewLog] = useState<VehicleFuelLog | null>(null);
  const [verifyingLogId, setVerifyingLogId] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  // Modal: Password-confirmed Delete
  const [deleteTarget, setDeleteTarget] = useState<VehicleFuelLog | null>(null);

  // Client-side image compression for Receipt Photo (keeps payload ~40-130KB)
  const compressReceiptFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const resultStr = ev.target?.result as string;
        if (file.type === 'application/pdf') {
          if (file.size > 550 * 1024) {
            reject(
              new Error(
                'Ukuran file PDF struk maksimal 550 KB. Disarankan memfoto langsung struk menggunakan kamera.'
              )
            );
            return;
          }
          resolve(resultStr);
          return;
        }

        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_DIM = 950;
          let width = img.width;
          let height = img.height;

          if (width > height && width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(resultStr);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          let compressed = canvas.toDataURL('image/jpeg', 0.72);
          if (compressed.length > 650000) {
            compressed = canvas.toDataURL('image/jpeg', 0.55);
          }
          resolve(compressed);
        };
        img.onerror = () =>
          reject(
            new Error('Gagal memproses gambar struk. Pastikan file berupa foto JPG/PNG.')
          );
        img.src = resultStr;
      };
      reader.onerror = () => reject(new Error('Gagal membaca file struk dari perangkat.'));
      reader.readAsDataURL(file);
    });
  };

  const handleReceiptFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    if (missingFieldHighlight === 'receipt') setMissingFieldHighlight(null);
    setIsCompressingReceipt(true);

    try {
      const compressedDataUrl = await compressReceiptFile(file);
      setReceiptPhotoUrl(compressedDataUrl);
      setReceiptFileName(file.name || `struk_bbm_${Date.now()}.jpg`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah bukti struk pembelian.'
      );
    } finally {
      setIsCompressingReceipt(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitFuelLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessBanner(null);
    setMissingFieldHighlight(null);

    if (!selectedVehicle) {
      setFormError('Silakan pilih unit kendaraan operasional terlebih dahulu.');
      return;
    }

    // 1. Mandatory Odometer Validation
    const kmValidation = validateFuelOdometer(odometerInput);
    if (!kmValidation.valid) {
      setFormError(kmValidation.error);
      setMissingFieldHighlight('km');
      kmInputRef.current?.focus();
      return;
    }

    // 2. Mandatory Total Cost Validation
    if (typedCost <= 0) {
      setFormError(
        'Nominal total pembelian bahan bakar (Rp) sesuai struk wajib diisi!'
      );
      setMissingFieldHighlight('cost');
      return;
    }

    // 3. Mandatory Receipt Upload Validation
    if (!receiptPhotoUrl.trim()) {
      setFormError(
        'Bukti struk pembelian bahan bakar (BBM) WAJIB di-upload! Silakan foto struk SPBU atau pilih gambar/PDF struk terlebih dahulu.'
      );
      setMissingFieldHighlight('receipt');
      return;
    }

    setIsSubmitting(true);

    try {
      const actingDriver = isAdmin
        ? allUsers.find((u) => u.id === selectedDriverId) || currentUser
        : currentUser;

      const linkedTrip = selectedTripId
        ? allRequests.find((r) => r.id === selectedTripId)
        : undefined;

      const cleanLevelAfter = fuelLevelAfter.includes('100%')
        ? '100%'
        : fuelLevelAfter;

      const nowIso = new Date().toISOString();
      const newFuelLog: VehicleFuelLog = {
        id: `fuel-${Date.now()}`,
        vehicleId: selectedVehicle.id,
        plateNumber: selectedVehicle.plateNumber,
        vehicleName: selectedVehicle.name,
        driverId: actingDriver.id,
        driverNik: actingDriver.nik,
        driverName: actingDriver.name,
        department: actingDriver.department,
        date: fillDate || getNowWibDateTime().dateStr,
        time: fillTime || getNowWibDateTime().timeStr,
        odometerKm: kmValidation.km,
        fuelType,
        liters: typedLiters,
        totalCost: typedCost,
        stationName: stationName.trim() || undefined,
        fuelLevelAfter: cleanLevelAfter,
        receiptPhotoUrl,
        receiptFileName: receiptFileName || `struk_bbm_${selectedVehicle.plateNumber.replace(/\s+/g, '_')}.jpg`,
        tripRequestId: linkedTrip?.id,
        tripTicketNumber: linkedTrip?.ticketNumber,
        notes: notes.trim() || undefined,
        verifiedByAdmin: isAdmin ? true : false,
        verifiedBy: isAdmin ? currentUser.name : undefined,
        verifiedAt: isAdmin ? nowIso : undefined,
        createdAt: nowIso,
      };

      await onSaveFuelLog(newFuelLog, {
        odometerKm: kmValidation.km,
        fuelLevelAfter: cleanLevelAfter,
      });

      if (onSaveAuditLog) {
        await onSaveAuditLog({
          id: `log-fuel-${Date.now()}`,
          vehicleId: selectedVehicle.id,
          plateNumber: selectedVehicle.plateNumber,
          actionType: 'isi_bbm',
          title: `Pengisian BBM (${fuelType}) — ${kmValidation.formatted}`,
          description: `Driver ${actingDriver.name} (${actingDriver.nik}) mencatat pengisian ${fuelType}${
            typedLiters ? ` sebanyak ${typedLiters} Liter` : ''
          } senilai ${formatCurrencyId(typedCost)} pada speedometer ${
            kmValidation.formatted
          }${stationName.trim() ? ` di ${stationName.trim()}` : ''}. Bukti struk telah dilampirkan.`,
          userName: actingDriver.name,
          userNik: actingDriver.nik,
          userRole: actingDriver.role,
          timestamp: nowIso,
          cost: typedCost,
          attachmentUrl: receiptPhotoUrl,
        });
      }

      setSuccessBanner(
        `Data pengisian BBM ${selectedVehicle.plateNumber} pada ${kmValidation.formatted} (${formatCurrencyId(
          typedCost
        )}) beserta bukti struk pembelian berhasil disimpan!`
      );

      // Reset inputs for next entry
      const freshTime = getNowWibDateTime();
      setFillDate(freshTime.dateStr);
      setFillTime(freshTime.timeStr);
      setOdometerInput('');
      setLitersInput('');
      setTotalCostInput('');
      setStationName('');
      setNotes('');
      setReceiptPhotoUrl('');
      setReceiptFileName('');
      setSelectedTripId('');
    } catch (err) {
      console.error(err);
      setFormError('Terjadi kendala saat menyimpan data pengisian BBM. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleVerify = async (log: VehicleFuelLog) => {
    if (!isAdmin || verifyingLogId === log.id) return;
    setVerifyingLogId(log.id);
    try {
      const nextVerified = !log.verifiedByAdmin;
      const nowIso = new Date().toISOString();
      const updated: VehicleFuelLog = {
        ...log,
        verifiedByAdmin: nextVerified,
        verifiedBy: nextVerified ? currentUser.name : undefined,
        verifiedAt: nextVerified ? nowIso : undefined,
        updatedAt: nowIso,
      };
      await onSaveFuelLog(updated);
      if (previewLog && previewLog.id === log.id) {
        setPreviewLog(updated);
      }
      if (onSaveAuditLog) {
        await onSaveAuditLog({
          id: `log-verfuel-${Date.now()}`,
          vehicleId: log.vehicleId,
          plateNumber: log.plateNumber,
          actionType: 'status_berubah',
          title: nextVerified
            ? `Verifikasi Struk BBM (${log.plateNumber})`
            : `Pembatalan Verifikasi Struk BBM (${log.plateNumber})`,
          description: nextVerified
            ? `Admin HRGA (${currentUser.name}) memverifikasi bukti struk BBM ${log.fuelType} senilai ${formatCurrencyId(log.totalCost)} (${formatOdometerKm(log.odometerKm)}) atas nama driver ${log.driverName}.`
            : `Admin HRGA (${currentUser.name}) membatalkan status verifikasi struk BBM ${log.plateNumber} (${formatCurrencyId(log.totalCost)}).`,
          userName: currentUser.name,
          userNik: currentUser.nik,
          userRole: currentUser.role,
          timestamp: nowIso,
        });
      }
      setVerificationNotice(
        nextVerified
          ? `Bukti struk BBM ${log.plateNumber} (${formatCurrencyId(log.totalCost)} • ${log.driverName}) berhasil diverifikasi oleh ${currentUser.name}.`
          : `Status verifikasi struk BBM ${log.plateNumber} dikembalikan menjadi Menunggu Cek HRGA.`
      );
    } finally {
      setVerifyingLogId(null);
    }
  };

  const handleDownloadReceipt = (log: VehicleFuelLog) => {
    const link = document.createElement('a');
    link.href = log.receiptPhotoUrl;
    const ext = log.receiptPhotoUrl.startsWith('data:application/pdf')
      ? 'pdf'
      : log.receiptPhotoUrl.startsWith('data:image/svg')
      ? 'svg'
      : 'jpg';
    link.download =
      log.receiptFileName ||
      `Struk_BBM_${log.plateNumber.replace(/\s+/g, '_')}_${log.odometerKm}KM.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered logs: Drivers see their own logs + logs for vehicles assigned to them; Admins see all
  const visibleLogs = useMemo(() => {
    if (isAdmin) return fuelLogs;
    const myAssignedVehicleIds = new Set(
      allVehicles
        .filter(
          (v) =>
            v.assignedDriverId === currentUser.id ||
            v.assignedDriverId === currentUser.nik ||
            (v.assignedDriverName || '').toLowerCase() ===
              currentUser.name.toLowerCase()
        )
        .map((v) => v.id)
    );
    return fuelLogs.filter(
      (l) =>
        l.driverId === currentUser.id ||
        l.driverNik === currentUser.nik ||
        myAssignedVehicleIds.has(l.vehicleId)
    );
  }, [fuelLogs, isAdmin, allVehicles, currentUser]);

  const filteredLogs = useMemo(() => {
    return visibleLogs.filter((log) => {
      if (vehicleFilter !== 'all' && log.vehicleId !== vehicleFilter) return false;
      if (driverFilter !== 'all' && log.driverName !== driverFilter) return false;
      if (fuelTypeFilter !== 'all' && log.fuelType !== fuelTypeFilter) return false;
      if (dateFilter && log.date !== dateFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchPlate = log.plateNumber.toLowerCase().includes(q);
        const matchVeh = log.vehicleName.toLowerCase().includes(q);
        const matchDrv = log.driverName.toLowerCase().includes(q);
        const matchStation = (log.stationName || '').toLowerCase().includes(q);
        const matchNotes = (log.notes || '').toLowerCase().includes(q);
        const matchKm = String(log.odometerKm).includes(q);
        return (
          matchPlate || matchVeh || matchDrv || matchStation || matchNotes || matchKm
        );
      }

      return true;
    });
  }, [
    visibleLogs,
    vehicleFilter,
    driverFilter,
    fuelTypeFilter,
    dateFilter,
    searchQuery,
  ]);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [vehicleFilter, driverFilter, fuelTypeFilter, dateFilter, searchQuery]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  // Summary KPIs
  const summaryStats = useMemo(() => {
    const totalTx = filteredLogs.length;
    const totalCost = filteredLogs.reduce((acc, l) => acc + (l.totalCost || 0), 0);
    const totalLiters = filteredLogs.reduce((acc, l) => acc + (l.liters || 0), 0);
    const verifiedCount = filteredLogs.filter((l) => l.verifiedByAdmin).length;
    return {
      totalTx,
      totalCost,
      totalLiters: Number(totalLiters.toFixed(1)),
      verifiedCount,
    };
  }, [filteredLogs]);

  const handleExportCsv = () => {
    const headers = [
      'Tanggal',
      'Jam (WIB)',
      'Nomor Polisi',
      'Nama Kendaraan',
      'Nama Driver',
      'NIK Driver',
      'Kilometer Saat Isi (KM)',
      'Jenis BBM',
      'Volume (Liter)',
      'Total Biaya Struk (Rp)',
      'Lokasi SPBU',
      'Status Struk',
      'Verifikasi Admin',
      'Catatan',
    ];
    const rows = filteredLogs.map((l) => [
      `"${l.date}"`,
      `"${l.time}"`,
      `"${l.plateNumber}"`,
      `"${l.vehicleName}"`,
      `"${l.driverName}"`,
      `"${l.driverNik}"`,
      l.odometerKm,
      `"${l.fuelType}"`,
      l.liters ?? '',
      l.totalCost,
      `"${(l.stationName || '-').replace(/"/g, '""')}"`,
      '"Bukti Struk Terlampir"',
      `"${l.verifiedByAdmin ? `Terverifikasi (${l.verifiedBy || 'Admin'})` : 'Menunggu Cek HRGA'}"`,
      `"${(l.notes || '-').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan_BBM_Kendaraan_Seikou_${getNowWibDateTime().dateStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Restrict non-driver regular employees if accessed standalone
  if (!embedded && !isAdmin && !isDriver) {
    return (
      <div className="max-w-4xl mx-auto py-8 px-4">
        <div className="p-8 rounded-3xl bg-white border border-slate-200/90 shadow-sm text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#0B2545]">
              Modul Khusus Driver &amp; Admin HRGA
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
              Pencatatan pengisian bahan bakar (BBM) dan unggah struk pembelian diperuntukkan bagi personil Driver operasional dan Admin HRGA PT Seikou Seat Cover.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isPreviewPdf =
    previewLog?.receiptPhotoUrl.startsWith('data:application/pdf') ||
    previewLog?.receiptPhotoUrl.toLowerCase().endsWith('.pdf');

  return (
    <div className="space-y-6">
      {/* Page Hero Header (hidden if embedded inside VehicleManagementModule sub-tab) */}
      {!embedded && (
        <div className="p-6 rounded-3xl bg-linear-to-r from-[#0B2545] via-[#133E6E] to-[#1E5799] text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-8 -bottom-10 opacity-10 pointer-events-none">
            <Fuel className="w-60 h-60 text-white" />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 flex items-center space-x-1">
                  <Fuel className="w-3 h-3" />
                  <span>Wajib KM Speedometer &amp; Upload Struk SPBU</span>
                </span>
                {isAdmin && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-400/20 text-sky-200 border border-sky-400/30 flex items-center space-x-1">
                    <ShieldCheck className="w-3 h-3 text-sky-300" />
                    <span>Verifikasi Klaim &amp; Audit BBM</span>
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center space-x-2.5">
                <Fuel className="w-6 h-6 text-amber-300" />
                <span>Pengisian Bahan Bakar (BBM) &amp; Bukti Struk</span>
              </h2>

              <p className="text-xs text-blue-100 max-w-2xl leading-relaxed">
                Setiap pengisian bahan bakar armada operasional PT Seikou Seat Cover{' '}
                <strong className="text-white underline decoration-amber-400">
                  wajib mencantumkan angka Kilometer (KM) saat pengisian
                </strong>{' '}
                dan{' '}
                <strong className="text-white underline decoration-amber-400">
                  wajib mengunggah foto bukti struk pembelian asli
                </strong>{' '}
                untuk transparansi audit HRGA &amp; Finance.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsFormExpanded((prev) => !prev)}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition-all shadow-md flex items-center space-x-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {isFormExpanded ? 'Sembunyikan Formulir' : 'Catat Isi BBM Baru'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Banner */}
      {successBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs flex items-start justify-between gap-3 shadow-xs animate-in fade-in">
          <div className="flex items-start space-x-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold text-emerald-900">
                Pencatatan BBM &amp; Bukti Struk Berhasil Tersimpan
              </div>
              <p className="text-emerald-800 mt-0.5 leading-relaxed">{successBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FORM PENCATATAN PENGISIAN BBM (WAJIB KM SAAT ISI & WAJIB UPLOAD STRUK) */}
      {/* ===================================================================== */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div
          onClick={() => setIsFormExpanded((prev) => !prev)}
          className="px-5 py-4 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-[#0B2545] text-amber-300 shadow-xs">
              <Fuel className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0B2545]">
                Formulir Pencatatan Pengisian Bahan Bakar (BBM)
              </h3>
              <p className="text-[11px] text-slate-500">
                Isi angka speedometer pada saat pengisian di SPBU dan unggah foto struk pembelian asli
              </p>
            </div>
          </div>
          <button
            type="button"
            className="p-1.5 rounded-xl text-slate-500 hover:text-[#0B2545] hover:bg-slate-200/70 transition-colors cursor-pointer flex items-center space-x-1 text-xs font-bold"
          >
            <span>{isFormExpanded ? 'Tutup Form' : 'Buka Form'}</span>
            {isFormExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {isFormExpanded && (
          <form onSubmit={handleSubmitFuelLog} className="p-5 sm:p-6 space-y-5 text-xs">
            {formError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 flex items-start space-x-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="font-bold leading-relaxed">{formError}</div>
              </div>
            )}

            {/* Row 1: Driver (if Admin), Vehicle Selection, Date & Time */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {isAdmin && (
                <div className="md:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Personil Driver Pelaksana*
                  </label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    {driverUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.nik})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={isAdmin ? 'md:col-span-5' : 'md:col-span-6'}>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Unit Kendaraan Operasional*
                </label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-[#0B2545] focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                >
                  {allVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} — {v.name} (KM Terakhir: {v.lastOdometer})
                    </option>
                  ))}
                </select>
              </div>

              <div className={isAdmin ? 'md:col-span-2' : 'md:col-span-3'}>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Tanggal Isi*
                </label>
                <input
                  type="date"
                  value={fillDate}
                  onChange={(e) => setFillDate(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className={isAdmin ? 'md:col-span-2' : 'md:col-span-3'}>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Jam Pengisian (WIB)*
                </label>
                <input
                  type="time"
                  value={fillTime}
                  onChange={(e) => setFillTime(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>
            </div>

            {/* Row 2: Highlighted Mandatory Odometer KM + Fuel Type + Cost + Liters */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* MANDATORY ODOMETER AT FUELING */}
              <div
                className={`lg:col-span-4 p-4 rounded-2xl border-2 transition-all ${
                  missingFieldHighlight === 'km'
                    ? 'bg-rose-50/70 border-rose-400 ring-2 ring-rose-100'
                    : 'bg-blue-50/50 border-blue-200'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-extrabold text-[#0B2545] flex items-center space-x-1.5">
                    <Gauge className="w-4 h-4 text-blue-700" />
                    <span>Kilometer Saat Pengisian*</span>
                  </label>
                  <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-200 text-amber-950 border border-amber-400">
                    WAJIB DIISI
                  </span>
                </div>

                <div className="relative">
                  <input
                    ref={kmInputRef}
                    type="text"
                    inputMode="numeric"
                    value={odometerInput}
                    onChange={(e) => {
                      setOdometerInput(formatOdometerInput(e.target.value));
                      if (missingFieldHighlight === 'km') setMissingFieldHighlight(null);
                      if (formError) setFormError(null);
                    }}
                    placeholder={
                      vehicleLastKm
                        ? `Contoh: ${(vehicleLastKm + 45).toLocaleString('id-ID')}`
                        : 'Contoh: 45.250'
                    }
                    className="w-full pl-3.5 pr-12 py-2.5 bg-white border border-slate-300 focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 rounded-xl text-sm font-mono font-black text-slate-900 outline-none"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-slate-500 font-mono pointer-events-none">
                    KM
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="text-slate-600">
                    KM Terakhir Sistem:{' '}
                    <strong className="font-mono text-[#0B2545]">
                      {vehicleLastKm ? formatOdometerKm(vehicleLastKm) : '-'}
                    </strong>
                  </span>
                  {typedKm !== null && vehicleLastKm !== null && (
                    <span
                      className={`font-mono font-bold px-1.5 py-0.5 rounded ${
                        typedKm >= vehicleLastKm
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {typedKm >= vehicleLastKm
                        ? `+${(typedKm - vehicleLastKm).toLocaleString('id-ID')} KM`
                        : 'Cek ulang angka KM'}
                    </span>
                  )}
                </div>
              </div>

              {/* Fuel Details (Fuel Type, Total Cost Rp, Liters, Fuel Level After) */}
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Jenis Bahan Bakar (BBM)*
                  </label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    {FUEL_TYPES.map((ft) => (
                      <option key={ft} value={ft}>
                        {ft}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-slate-700">
                      Total Biaya Sesuai Struk (Rp)*
                    </label>
                    <span className="text-[10px] font-bold text-rose-600">Wajib</span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 font-mono">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={totalCostInput}
                      onChange={(e) => {
                        setTotalCostInput(formatRupiahInput(e.target.value));
                        if (missingFieldHighlight === 'cost') setMissingFieldHighlight(null);
                      }}
                      placeholder="Contoh: 250.000"
                      className={`w-full pl-9 pr-3 py-2.5 bg-slate-50 focus:bg-white border rounded-xl font-mono font-bold text-slate-900 outline-none ${
                        missingFieldHighlight === 'cost'
                          ? 'border-rose-400 ring-2 ring-rose-100'
                          : 'border-slate-300 focus:border-[#0B2545]'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Jumlah Liter (Sesuai Struk)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={litersInput}
                      onChange={(e) => setLitersInput(e.target.value)}
                      placeholder="Contoh: 25"
                      className="w-full pl-3 pr-14 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl font-mono font-bold text-slate-900 outline-none"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500">
                      Liter
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Posisi Indikator BBM Setelah Isi
                  </label>
                  <select
                    value={fuelLevelAfter}
                    onChange={(e) => setFuelLevelAfter(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    {FUEL_LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Row 3: MANDATORY RECEIPT UPLOAD + SPBU & Notes */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* MANDATORY STRUK UPLOAD CARD */}
              <div
                className={`lg:col-span-7 p-4 rounded-2xl border-2 transition-all flex flex-col justify-between ${
                  missingFieldHighlight === 'receipt'
                    ? 'bg-rose-50/80 border-rose-500 ring-2 ring-rose-100'
                    : receiptPhotoUrl
                    ? 'bg-emerald-50/50 border-emerald-300'
                    : 'bg-amber-50/40 border-amber-300 border-dashed'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label className="font-extrabold text-[#0B2545] flex items-center space-x-1.5 text-xs">
                      <FileText className="w-4 h-4 text-amber-600" />
                      <span>Upload Bukti Struk Pembelian BBM*</span>
                    </label>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white shadow-2xs">
                      WAJIB UPLOAD STRUK
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 mb-3 leading-relaxed">
                    Pastikan angka nominal Rupiah, jenis BBM, dan tanggal pada kertas struk SPBU terlihat jelas. Foto otomatis dikompresi agar cepat tersimpan.
                  </p>

                  {/* Hidden File Inputs */}
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleReceiptFileSelected}
                    className="hidden"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleReceiptFileSelected}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isCompressingReceipt}
                      onClick={() => cameraInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#133E6E] text-white font-bold text-xs shadow-sm transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="w-4 h-4 text-amber-300" />
                      <span>
                        {isCompressingReceipt
                          ? 'Memproses Foto...'
                          : 'Foto Struk (Kamera HP)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isCompressingReceipt}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0B2545] border border-slate-300 font-bold text-xs transition-all flex items-center space-x-2 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4 text-blue-700" />
                      <span>Pilih Foto / PDF dari Galeri</span>
                    </button>
                  </div>
                </div>

                {/* Live Receipt Preview inside Form */}
                {receiptPhotoUrl ? (
                  <div className="mt-3.5 p-3 bg-white border border-emerald-300 rounded-xl flex items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center space-x-3 overflow-hidden">
                      {receiptPhotoUrl.startsWith('data:application/pdf') ? (
                        <div className="w-14 h-14 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 border border-rose-200">
                          <FileText className="w-6 h-6" />
                        </div>
                      ) : (
                        <img
                          src={receiptPhotoUrl}
                          alt="Preview Struk BBM"
                          className="w-14 h-14 rounded-lg object-cover border border-slate-300 shrink-0 bg-slate-50"
                        />
                      )}
                      <div className="truncate">
                        <div className="text-xs font-extrabold text-emerald-800 flex items-center space-x-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Bukti Struk Siap Disimpan</span>
                        </div>
                        <span className="text-[11px] text-slate-600 font-medium block truncate mt-0.5">
                          {receiptFileName || 'Foto Struk Pembelian BBM'}
                        </span>
                      </div>
                    </div>

                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptPhotoUrl('');
                          setReceiptFileName('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer shrink-0 flex items-center space-x-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold cursor-pointer shrink-0 flex items-center space-x-1"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Ganti Struk</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 text-[11px] font-semibold text-amber-900 flex items-center space-x-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      Belum ada struk yang di-upload. Tombol simpan memerlukan foto/file struk pembelian.
                    </span>
                  </div>
                )}
              </div>

              {/* Optional SPBU Location, Trip Link & Notes */}
              <div className="lg:col-span-5 space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nama / Lokasi SPBU (Opsional)
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={stationName}
                      onChange={(e) => setStationName(e.target.value)}
                      placeholder="Contoh: SPBU Pertamina 34.409 Katapang"
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl text-xs text-slate-800 outline-none"
                    />
                  </div>
                </div>

                {activeDriverTrips.length > 0 && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Tautkan ke Perjalanan Aktif (Opsional)
                    </label>
                    <select
                      value={selectedTripId}
                      onChange={(e) => setSelectedTripId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:border-[#0B2545] outline-none"
                    >
                      <option value="">-- Tidak ditautkan ke tiket tertentu --</option>
                      {activeDriverTrips.map((t) => {
                        const kd =
                          t.details.type === 'kendaraan' ? t.details.data : null;
                        return (
                          <option key={t.id} value={t.id}>
                            {t.ticketNumber} • {kd?.plateNumber} ({kd?.destination})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Keterangan / Rute Operasional (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Pengisian sebelum perjalanan pengiriman sampel ke Karawang..."
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl text-xs text-slate-800 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Submit Bar */}
            <div className="pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500 flex items-center space-x-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Odometer armada akan otomatis diperbarui jika angka KM pengisian lebih tinggi dari KM sebelumnya.
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || isCompressingReceipt}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-xs shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center space-x-2 cursor-pointer shrink-0"
              >
                <Fuel className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Menyimpan Data & Struk...'
                    : 'Simpan Pengisian BBM & Bukti Struk'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* ===================================================================== */}
      {/* KPI SUMMARY CARDS                                                     */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Transaksi BBM
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0B2545] flex items-center justify-center">
              <Fuel className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-[#0B2545] mt-2">
            {summaryStats.totalTx}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Catatan pengisian bahan bakar
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Biaya Struk BBM
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-mono font-black text-xs">
              Rp
            </div>
          </div>
          <div className="text-xl font-black text-emerald-700 mt-2 font-mono">
            {formatCurrencyId(summaryStats.totalCost)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Akumulasi sesuai bukti struk
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Volume Pengisian
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Gauge className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">
            {summaryStats.totalLiters.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-bold text-slate-500">Liter</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Total liter tercatat dari struk
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Kelengkapan Bukti Struk
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-sky-700 mt-2">
            {summaryStats.verifiedCount}/{summaryStats.totalTx}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Struk diverifikasi Admin HRGA
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* FILTER & EXPORT BAR                                                   */}
      {/* ===================================================================== */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor polisi, nama driver, angka KM, atau lokasi SPBU..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133E6E] text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-sky-300" />
            <span>Ekspor CSV Laporan BBM</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">Semua Kendaraan</option>
            {allVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plateNumber} — {v.name}
              </option>
            ))}
          </select>

          <select
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">Semua Driver</option>
            {Array.from(new Set(visibleLogs.map((l) => l.driverName))).map((dName) => (
              <option key={dName} value={dName}>
                {dName}
              </option>
            ))}
          </select>

          <select
            value={fuelTypeFilter}
            onChange={(e) => setFuelTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">Semua Jenis BBM</option>
            {FUEL_TYPES.map((ft) => (
              <option key={ft} value={ft}>
                {ft}
              </option>
            ))}
          </select>

          <div className="flex items-center space-x-1.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                title="Reset Filter Tanggal"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* RIWAYAT PENGISIAN BBM & BUKTI STRUK TABLE                             */}
      {/* ===================================================================== */}
      {verificationNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs flex items-center justify-between gap-3 shadow-2xs animate-in fade-in">
          <div className="flex items-center space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-bold text-emerald-900">{verificationNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setVerificationNotice(null)}
            className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer shrink-0"
            title="Tutup pemberitahuan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3.5">Waktu &amp; Driver</th>
                <th className="p-3.5">Kendaraan</th>
                <th className="p-3.5">Kilometer Saat Isi</th>
                <th className="p-3.5">Rincian BBM &amp; Biaya</th>
                <th className="p-3.5">Bukti Struk Pembelian</th>
                <th className="p-3.5">Status Verifikasi HRGA</th>
                {isAdmin && <th className="p-3.5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="p-10 text-center text-slate-400">
                    Belum ada catatan pengisian bahan bakar pada filter ini.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => {
                  const isPdf =
                    log.receiptPhotoUrl.startsWith('data:application/pdf') ||
                    log.receiptPhotoUrl.toLowerCase().endsWith('.pdf');
                  // Driver tidak diizinkan menggunakan fungsi hapus di seluruh aplikasi
                  const canDelete = isAdmin;
                  const isVerifyingThis = verifyingLogId === log.id;

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/70 transition-colors align-top"
                    >
                      {/* Date, Time & Driver */}
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          <span>{formatDateReadableId(log.date)}</span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                          Pukul {log.time} WIB
                        </span>
                        <div className="mt-1.5 inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-semibold text-[11px]">
                          <span>{log.driverName}</span>
                          <span className="text-slate-400">•</span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {log.driverNik}
                          </span>
                        </div>
                      </td>

                      {/* Vehicle */}
                      <td className="p-3.5">
                        <span className="font-mono font-black text-[#0B2545] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md inline-block">
                          {log.plateNumber}
                        </span>
                        <span className="font-semibold text-slate-800 block mt-1">
                          {log.vehicleName}
                        </span>
                        {log.tripTicketNumber && (
                          <span className="text-[10px] font-mono text-blue-700 bg-blue-50/70 px-1.5 py-0.5 rounded mt-1 inline-block">
                            Tiket: {log.tripTicketNumber}
                          </span>
                        )}
                      </td>

                      {/* Odometer at Refueling */}
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-mono font-black text-xs">
                          <Gauge className="w-3.5 h-3.5 text-amber-700" />
                          <span>{formatOdometerKm(log.odometerKm)}</span>
                        </div>
                        {log.fuelLevelAfter && (
                          <span className="block text-[11px] text-slate-500 mt-1">
                            Level BBM: <strong>{log.fuelLevelAfter}</strong>
                          </span>
                        )}
                      </td>

                      {/* Fuel Type, Liters, Cost & Station */}
                      <td className="p-3.5">
                        <div className="font-mono font-black text-sm text-emerald-700">
                          {formatCurrencyId(log.totalCost)}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                          {log.fuelType}
                          {log.liters ? ` • ${log.liters} Liter` : ''}
                        </div>
                        {log.stationName && (
                          <span className="text-[11px] text-slate-500 block mt-0.5 max-w-[200px] truncate">
                            📍 {log.stationName}
                          </span>
                        )}
                        {log.notes && (
                          <p className="text-[11px] text-slate-500 italic mt-1 max-w-[220px]">
                            &ldquo;{log.notes}&rdquo;
                          </p>
                        )}
                      </td>

                      {/* Receipt Thumbnail & Lightbox Trigger */}
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => setPreviewLog(log)}
                          className="group flex items-center space-x-2.5 p-1.5 pr-3 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-all cursor-pointer text-left"
                        >
                          {isPdf ? (
                            <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                          ) : (
                            <img
                              src={log.receiptPhotoUrl}
                              alt={`Struk ${log.plateNumber}`}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-300 bg-white shrink-0"
                            />
                          )}
                          <div>
                            <span className="text-[11px] font-extrabold text-[#0B2545] group-hover:text-blue-700 flex items-center space-x-1">
                              <Eye className="w-3.5 h-3.5 text-blue-600" />
                              <span>Lihat Struk</span>
                            </span>
                            <span className="text-[10px] text-emerald-700 font-semibold block">
                              Struk Terlampir
                            </span>
                          </div>
                        </button>
                      </td>

                      {/* Verification Status (Directly Clickable for Admin HRGA) */}
                      <td className="p-3.5 whitespace-nowrap">
                        {isAdmin ? (
                          log.verifiedByAdmin ? (
                            <div>
                              <button
                                type="button"
                                disabled={isVerifyingThis}
                                onClick={() => handleToggleVerify(log)}
                                className="group inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-50 hover:bg-slate-100 text-emerald-800 hover:text-slate-700 border border-emerald-200 hover:border-slate-300 transition-all cursor-pointer disabled:opacity-60"
                                title="Klik untuk membatalkan status verifikasi"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 group-hover:text-slate-500 shrink-0" />
                                <span>
                                  {isVerifyingThis ? 'Memproses...' : 'Terverifikasi'}
                                </span>
                              </button>
                              {log.verifiedBy && (
                                <span className="block text-[10px] text-slate-400 mt-1">
                                  Oleh: {log.verifiedBy}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div>
                              <button
                                type="button"
                                disabled={isVerifyingThis}
                                onClick={() => handleToggleVerify(log)}
                                className="group inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 hover:bg-emerald-600 text-amber-900 hover:text-white border border-amber-300 hover:border-emerald-600 shadow-2xs transition-all cursor-pointer disabled:opacity-60"
                                title="Klik untuk memverifikasi bukti struk BBM ini"
                              >
                                <Check className="w-3.5 h-3.5 text-amber-700 group-hover:text-white shrink-0" />
                                <span>
                                  {isVerifyingThis
                                    ? 'Memverifikasi...'
                                    : 'Menunggu Cek HRGA'}
                                </span>
                              </button>
                              <span className="block text-[10px] font-semibold text-emerald-700 mt-1">
                                Klik tombol di atas untuk verifikasi
                              </span>
                            </div>
                          )
                        ) : log.verifiedByAdmin ? (
                          <div>
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Terverifikasi</span>
                            </span>
                            {log.verifiedBy && (
                              <span className="block text-[10px] text-slate-400 mt-1">
                                Oleh: {log.verifiedBy}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                              title="Menunggu verifikasi oleh akun Admin HRGA"
                            >
                              <span>Menunggu Cek HRGA</span>
                            </span>
                            <span className="block text-[10px] text-slate-400 mt-1">
                              Diverifikasi oleh Admin HRGA
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Actions (Admin Only) */}
                      {isAdmin && (
                        <td className="p-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              type="button"
                              disabled={isVerifyingThis}
                              onClick={() => handleToggleVerify(log)}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center space-x-1 disabled:opacity-60 ${
                                log.verifiedByAdmin
                                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                              }`}
                              title={
                                log.verifiedByAdmin
                                  ? 'Batalkan Status Verifikasi'
                                  : 'Verifikasi Bukti Struk BBM Ini'
                              }
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {log.verifiedByAdmin ? 'Batal Cek' : 'Verifikasi'}
                              </span>
                            </button>

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(log)}
                                className="p-2 rounded-xl bg-slate-100 hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
                                title="Hapus Catatan BBM (Wajib Konfirmasi Password)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Control (10 per page) */}
        {filteredLogs.length > 0 && (
          <div className="p-3 bg-slate-50 border-t border-slate-200">
            <PaginationControl
              currentPage={currentPage}
              totalItems={filteredLogs.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              itemName="catatan BBM"
            />
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* MODAL PREVIEW BUKTI STRUK PEMBELIAN BBM                               */}
      {/* ===================================================================== */}
      {previewLog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewLog(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 my-6 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-xl bg-white/10 text-amber-300">
                  <Fuel className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black">
                    Bukti Struk Pembelian BBM — {previewLog.plateNumber}
                  </h3>
                  <p className="text-[11px] text-sky-200">
                    {previewLog.vehicleName} • Driver: {previewLog.driverName} (
                    {previewLog.driverNik})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLog(null)}
                className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Metadata Summary Strip */}
            <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Waktu Isi
                </span>
                <strong className="text-slate-800">
                  {formatDateReadableId(previewLog.date)} • {previewLog.time} WIB
                </strong>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Kilometer Saat Isi
                </span>
                <strong className="font-mono text-[#0B2545] bg-amber-100 px-2 py-0.5 rounded inline-block mt-0.5">
                  {formatOdometerKm(previewLog.odometerKm)}
                </strong>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Jenis &amp; Volume
                </span>
                <strong className="text-slate-800">
                  {previewLog.fuelType}
                  {previewLog.liters ? ` (${previewLog.liters} L)` : ''}
                </strong>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Struk
                </span>
                <strong className="font-mono text-emerald-700 text-sm">
                  {formatCurrencyId(previewLog.totalCost)}
                </strong>
              </div>
            </div>

            {/* Receipt Image / PDF Viewer */}
            <div className="p-6 bg-slate-100/80 flex items-center justify-center max-h-[62vh] overflow-y-auto">
              {isPreviewPdf ? (
                <iframe
                  src={previewLog.receiptPhotoUrl}
                  title="Preview PDF Struk BBM"
                  className="w-full h-96 rounded-xl border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={previewLog.receiptPhotoUrl}
                  alt={`Bukti Struk ${previewLog.plateNumber}`}
                  className="max-h-[55vh] w-auto rounded-xl border border-slate-300 shadow-md bg-white object-contain"
                />
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 flex flex-col gap-1">
                {previewLog.stationName ? (
                  <span className="font-semibold text-slate-700">
                    📍 {previewLog.stationName}
                  </span>
                ) : (
                  <span>Dokumen bukti pengisian bahan bakar resmi PT Seikou Seat Cover</span>
                )}
                {previewLog.verifiedByAdmin ? (
                  <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Terverifikasi HRGA{previewLog.verifiedBy ? ` oleh ${previewLog.verifiedBy}` : ''}
                    </span>
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-700">
                    Status: Menunggu Cek HRGA
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    disabled={verifyingLogId === previewLog.id}
                    onClick={() => handleToggleVerify(previewLog)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                      previewLog.verifiedByAdmin
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {verifyingLogId === previewLog.id
                        ? 'Memproses...'
                        : previewLog.verifiedByAdmin
                        ? 'Batalkan Verifikasi'
                        : 'Verifikasi Struk BBM'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadReceipt(previewLog)}
                  className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B2545] border border-blue-200 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-blue-700" />
                  <span>Unduh Bukti Struk</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLog(null)}
                  className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133E6E] text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Password-Confirmed Delete Modal */}
      <PasswordConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        currentUser={currentUser}
        entityCategory="Catatan Pengisian Bahan Bakar (BBM)"
        itemTitle={
          deleteTarget
            ? `${deleteTarget.plateNumber} (${formatOdometerKm(
                deleteTarget.odometerKm
              )}) — ${formatCurrencyId(deleteTarget.totalCost)} oleh ${
                deleteTarget.driverName
              }`
            : ''
        }
        warningDetails="Menghapus catatan pengisian BBM juga akan menghapus arsip bukti struk pembelian tersebut dari Google Sheets & Google Drive."
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteFuelLog(deleteTarget.id);
          if (onSaveAuditLog) {
            await onSaveAuditLog({
              id: `log-delfuel-${Date.now()}`,
              vehicleId: deleteTarget.vehicleId,
              plateNumber: deleteTarget.plateNumber,
              actionType: 'hapus_data',
              title: `Penghapusan Catatan BBM (${deleteTarget.plateNumber})`,
              description: `${currentUser.name} (${currentUser.nik}) menghapus catatan pengisian BBM ${deleteTarget.fuelType} senilai ${formatCurrencyId(
                deleteTarget.totalCost
              )} pada ${formatOdometerKm(deleteTarget.odometerKm)} setelah verifikasi kata sandi.`,
              userName: currentUser.name,
              userNik: currentUser.nik,
              userRole: currentUser.role,
              timestamp: new Date().toISOString(),
            });
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
