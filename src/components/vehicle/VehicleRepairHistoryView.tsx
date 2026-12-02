import React, { useState, useMemo, useEffect } from 'react';
import {
  User,
  Vehicle,
  VehicleRepairRecord,
  RepairPartCategory,
  VehicleRepairStatus,
  VehicleAuditLog,
} from '../../types';
import { isDriverUser } from '../../utils/userUtils';
import {
  formatOdometerInput,
  formatOdometerKm,
  parseOdometerKm,
} from '../../utils/odometer';
import { FileUploadField } from './FileUploadField';
import { resolveMediaDisplayUrl, openMediaInNewTab } from '../../utils/mediaUrl';
import { PasswordConfirmDeleteModal } from '../PasswordConfirmDeleteModal';
import { PaginationControl } from '../PaginationControl';
import {
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Search,
  Plus,
  History,
  Car,
  Gauge,
  Calendar,
  Building2,
  Eye,
  X,
  Check,
  XCircle,
  Download,
  Trash2,
  ShieldCheck,
  Lock,
  ChevronDown,
  ChevronUp,
  FileText,
  Clock,
} from 'lucide-react';

interface VehicleRepairHistoryViewProps {
  currentUser: User;
  allUsers: User[];
  allVehicles: Vehicle[];
  repairs: VehicleRepairRecord[];
  onSaveRepair: (
    repair: VehicleRepairRecord,
    vehicleUpdate?: { odometerKm?: number; status?: Vehicle['status'] }
  ) => Promise<void> | void;
  onDeleteRepair: (repairId: string) => Promise<void> | void;
  onSaveAuditLog?: (log: VehicleAuditLog) => Promise<void> | void;
  embedded?: boolean;
}

export interface PartCategoryMeta {
  id: RepairPartCategory;
  label: string;
  shortLabel: string;
  defaultWarrantyMonths: number;
  defaultLifespanKm: number;
  earlyWarningDays: number;
  earlyWarningKm: number;
  exampleSpec: string;
}

export const REPAIR_PART_CATEGORIES: PartCategoryMeta[] = [
  {
    id: 'ban',
    label: 'Ban Kendaraan & Velg',
    shortLabel: 'Ban Mobil',
    defaultWarrantyMonths: 12,
    defaultLifespanKm: 40000,
    earlyWarningDays: 180,
    earlyWarningKm: 18000,
    exampleSpec: 'Contoh: 2 Pcs Ban Depan (Kanan & Kiri) Bridgestone 185/70 R14',
  },
  {
    id: 'kampas_rem',
    label: 'Kampas Rem & Sistem Pengereman',
    shortLabel: 'Kampas Rem',
    defaultWarrantyMonths: 6,
    defaultLifespanKm: 20000,
    earlyWarningDays: 90,
    earlyWarningKm: 8000,
    exampleSpec: 'Contoh: Kampas Rem Depan Satu Set Kiri & Kanan',
  },
  {
    id: 'aki',
    label: 'Aki / Baterai & Pengisian',
    shortLabel: 'Aki / Baterai',
    defaultWarrantyMonths: 12,
    defaultLifespanKm: 25000,
    earlyWarningDays: 180,
    earlyWarningKm: 12000,
    exampleSpec: 'Contoh: Aki Kering GS Astra MF NS40ZL 12V',
  },
  {
    id: 'kopling_transmisi',
    label: 'Kopling, Transmisi & Garda',
    shortLabel: 'Kopling & Transmisi',
    defaultWarrantyMonths: 12,
    defaultLifespanKm: 40000,
    earlyWarningDays: 180,
    earlyWarningKm: 18000,
    exampleSpec: 'Contoh: Kampas Kopling Set + Dekrup + Deklaher',
  },
  {
    id: 'kaki_shockbreaker',
    label: 'Kaki-Kaki, Tie Rod & Shockbreaker',
    shortLabel: 'Kaki-Kaki & Shock',
    defaultWarrantyMonths: 12,
    defaultLifespanKm: 30000,
    earlyWarningDays: 150,
    earlyWarningKm: 15000,
    exampleSpec: 'Contoh: Shockbreaker Depan Sepasang + Tie Rod End',
  },
  {
    id: 'oli_servis',
    label: 'Oli Mesin, Filter & Tune Up',
    shortLabel: 'Oli & Filter',
    defaultWarrantyMonths: 3,
    defaultLifespanKm: 5000,
    earlyWarningDays: 30,
    earlyWarningKm: 2500,
    exampleSpec: 'Contoh: Oli Mesin 4 Liter + Filter Oli + Filter Udara',
  },
  {
    id: 'ac_pendingin',
    label: 'AC Mobil, Kompresor & Freon',
    shortLabel: 'AC Mobil',
    defaultWarrantyMonths: 6,
    defaultLifespanKm: 15000,
    earlyWarningDays: 90,
    earlyWarningKm: 7500,
    exampleSpec: 'Contoh: Isi Freon R134a + Ganti Magnetic Clutch AC',
  },
  {
    id: 'radiator_mesin',
    label: 'Radiator, Waterpump & Mesin',
    shortLabel: 'Radiator & Mesin',
    defaultWarrantyMonths: 6,
    defaultLifespanKm: 20000,
    earlyWarningDays: 90,
    earlyWarningKm: 8000,
    exampleSpec: 'Contoh: Selang Radiator Atas + Kuras Coolant + Thermostat',
  },
  {
    id: 'lampu_kelistrikan',
    label: 'Lampu, Dinamo Starter & Kelistrikan',
    shortLabel: 'Lampu & Kelistrikan',
    defaultWarrantyMonths: 6,
    defaultLifespanKm: 15000,
    earlyWarningDays: 60,
    earlyWarningKm: 6000,
    exampleSpec: 'Contoh: Bohlam Headlamp Utama Kanan-Kiri & Relay Klakson',
  },
  {
    id: 'wiper_kaca',
    label: 'Wiper, Kaca & Spion',
    shortLabel: 'Wiper & Kaca',
    defaultWarrantyMonths: 6,
    defaultLifespanKm: 12000,
    earlyWarningDays: 60,
    earlyWarningKm: 5000,
    exampleSpec: 'Contoh: Karet Wiper Depan Sepasang Frameless',
  },
  {
    id: 'body_interior',
    label: 'Body, Pintu, Kunci & Interior',
    shortLabel: 'Body & Interior',
    defaultWarrantyMonths: 6,
    defaultLifespanKm: 20000,
    earlyWarningDays: 60,
    earlyWarningKm: 5000,
    exampleSpec: 'Contoh: Perbaikan Engsel Pintu Geser Kargo Belakang',
  },
  {
    id: 'lainnya',
    label: 'Perbaikan Lainnya',
    shortLabel: 'Lainnya',
    defaultWarrantyMonths: 3,
    defaultLifespanKm: 10000,
    earlyWarningDays: 45,
    earlyWarningKm: 4000,
    exampleSpec: 'Contoh: Perbaikan Knalpot / Sabuk Pengaman / Dongkrak',
  },
];

function getPartMeta(cat: RepairPartCategory): PartCategoryMeta {
  return (
    REPAIR_PART_CATEGORIES.find((c) => c.id === cat) ||
    REPAIR_PART_CATEGORIES[REPAIR_PART_CATEGORIES.length - 1]
  );
}

function getTodayWibStr(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatDateReadableId(dateStr?: string): string {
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

function daysBetweenDates(earlierDateStr: string, laterDateStr: string): number {
  try {
    const [y1, m1, d1] = earlierDateStr.split('-').map(Number);
    const [y2, m2, d2] = laterDateStr.split('-').map(Number);
    const t1 = Date.UTC(y1, m1 - 1, d1);
    const t2 = Date.UTC(y2, m2 - 1, d2);
    return Math.max(0, Math.round((t2 - t1) / 86400000));
  } catch {
    return 0;
  }
}

function generateRepairTicket(): string {
  const ym = getTodayWibStr().slice(0, 7).replace('-', '');
  const rand = Math.floor(100 + Math.random() * 900);
  return `PRB-${ym}-${rand}`;
}

export interface RepeatRepairCheckResult {
  lastCompleted: VehicleRepairRecord | null;
  allCompletedSamePart: VehicleRepairRecord[];
  daysSinceLast: number;
  kmSinceLast: number;
  isRecentRepeat: boolean;
  isStillUnderWarranty: boolean;
  warningHeadline: string;
  warningDetail: string;
}

function evaluateRepeatRepair(
  allRepairs: VehicleRepairRecord[],
  vehicleId: string,
  partCategory: RepairPartCategory,
  refDateStr: string,
  refKm: number,
  excludeRepairId?: string
): RepeatRepairCheckResult {
  const completedSamePart = allRepairs
    .filter(
      (r) =>
        r.id !== excludeRepairId &&
        r.vehicleId === vehicleId &&
        r.partCategory === partCategory &&
        r.status === 'selesai'
    )
    .sort((a, b) => {
      const cmp = (b.repairDate || '').localeCompare(a.repairDate || '');
      if (cmp !== 0) return cmp;
      return (b.odometerKm || 0) - (a.odometerKm || 0);
    });

  if (completedSamePart.length === 0) {
    return {
      lastCompleted: null,
      allCompletedSamePart: [],
      daysSinceLast: 0,
      kmSinceLast: 0,
      isRecentRepeat: false,
      isStillUnderWarranty: false,
      warningHeadline: 'Belum pernah ada riwayat perbaikan komponen ini',
      warningDetail:
        'Tidak ditemukan catatan penggantian/perbaikan selesai sebelumnya pada sistem untuk kategori komponen ini di kendaraan tersebut.',
    };
  }

  const last = completedSamePart[0];
  const meta = getPartMeta(partCategory);
  const daysSince = daysBetweenDates(last.repairDate, refDateStr);
  const kmSince = refKm > 0 ? Math.max(0, refKm - (last.odometerKm || 0)) : 0;

  const warrantyDays = (last.warrantyMonths ?? meta.defaultWarrantyMonths) * 30;
  const isStillUnderWarranty = warrantyDays > 0 && daysSince <= warrantyDays;

  const warnDaysLimit = meta.earlyWarningDays;
  const warnKmLimit = last.estimatedLifespanKm
    ? Math.round(last.estimatedLifespanKm * 0.45)
    : meta.earlyWarningKm;

  const isRecentByDays = daysSince <= warnDaysLimit;
  const isRecentByKm = refKm > 0 && kmSince <= warnKmLimit;
  const isRecentRepeat = isRecentByDays || isRecentByKm;

  const headline = isRecentRepeat
    ? `PERHATIAN: ${meta.shortLabel} baru diperbaiki ${daysSince} hari lalu (baru jalan ${kmSince.toLocaleString('id-ID')} KM)`
    : `Terakhir diperbaiki ${daysSince} hari lalu (${kmSince.toLocaleString('id-ID')} KM sejak ganti terakhir)`;

  const detail = `Terakhir diganti tanggal ${formatDateReadableId(last.repairDate)} pada odometer ${formatOdometerKm(last.odometerKm)} (${last.partPositionOrSpec})${
    last.workshopName ? ` di ${last.workshopName}` : ''
  } dengan biaya ${formatCurrencyId(last.cost)}.${
    isStillUnderWarranty
      ? ` Komponen ini masih dalam rentang garansi/estimasi pakai (${last.warrantyMonths ?? meta.defaultWarrantyMonths} bulan).`
      : ''
  }`;

  return {
    lastCompleted: last,
    allCompletedSamePart: completedSamePart,
    daysSinceLast: daysSince,
    kmSinceLast: kmSince,
    isRecentRepeat,
    isStillUnderWarranty,
    warningHeadline: headline,
    warningDetail: detail,
  };
}

export const VehicleRepairHistoryView: React.FC<VehicleRepairHistoryViewProps> = ({
  currentUser,
  allUsers,
  allVehicles,
  repairs,
  onSaveRepair,
  onDeleteRepair,
  onSaveAuditLog,
  embedded = false,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);

  const driverUsers = useMemo(() => {
    const list = allUsers.filter((u) => isDriverUser(u));
    return list.length > 0 ? list : allUsers;
  }, [allUsers]);

  // Vehicles accessible in dropdowns (Admin sees all; Driver sees all operational fleet so they can report whichever car they drive, defaulting to assigned vehicle)
  const defaultVehicle = useMemo(() => {
    return (
      allVehicles.find(
        (v) =>
          v.assignedDriverId === currentUser.id ||
          v.assignedDriverId === currentUser.nik ||
          (v.assignedDriverName || '').toLowerCase() ===
            currentUser.name.toLowerCase()
      ) || allVehicles[0]
    );
  }, [allVehicles, currentUser]);

  // =========================================================================
  // 1. QUICK COMPONENT HISTORY CHECKER STATE ("Cek Dulu Sebelum Setujui")
  // =========================================================================
  const [checkerVehicleId, setCheckerVehicleId] = useState<string>(
    defaultVehicle?.id || ''
  );
  const [checkerPartFilter, setCheckerPartFilter] = useState<string>('all');

  const checkerVehicle = useMemo(
    () =>
      allVehicles.find((v) => v.id === checkerVehicleId) ||
      allVehicles[0] ||
      null,
    [allVehicles, checkerVehicleId]
  );

  const checkerVehicleCurrentKm = useMemo(() => {
    if (!checkerVehicle) return 0;
    return (
      checkerVehicle.currentOdometerKm ||
      parseOdometerKm(checkerVehicle.lastOdometer) ||
      0
    );
  }, [checkerVehicle]);

  const checkerCompletedRepairs = useMemo(() => {
    if (!checkerVehicle) return [];
    return repairs
      .filter(
        (r) =>
          r.vehicleId === checkerVehicle.id &&
          r.status === 'selesai' &&
          (checkerPartFilter === 'all' || r.partCategory === checkerPartFilter)
      )
      .sort((a, b) => (b.repairDate || '').localeCompare(a.repairDate || ''));
  }, [repairs, checkerVehicle, checkerPartFilter]);

  // Latest replacement per category on checkerVehicle
  const checkerLatestByPart = useMemo(() => {
    if (!checkerVehicle) return [];
    const todayStr = getTodayWibStr();
    const categoriesToInspect =
      checkerPartFilter === 'all'
        ? REPAIR_PART_CATEGORIES.map((c) => c.id)
        : ([checkerPartFilter] as RepairPartCategory[]);

    const summaries: Array<{
      meta: PartCategoryMeta;
      check: RepeatRepairCheckResult;
    }> = [];

    categoriesToInspect.forEach((catId) => {
      const check = evaluateRepeatRepair(
        repairs,
        checkerVehicle.id,
        catId,
        todayStr,
        checkerVehicleCurrentKm
      );
      if (check.lastCompleted || checkerPartFilter !== 'all') {
        summaries.push({
          meta: getPartMeta(catId),
          check,
        });
      }
    });

    return summaries;
  }, [repairs, checkerVehicle, checkerPartFilter, checkerVehicleCurrentKm]);

  // =========================================================================
  // 2. NEW REPAIR RECORD / DRIVER REQUEST FORM STATE
  // =========================================================================
  const [isFormExpanded, setIsFormExpanded] = useState<boolean>(false);
  const [formVehicleId, setFormVehicleId] = useState<string>(
    defaultVehicle?.id || ''
  );
  const [formDriverId, setFormDriverId] = useState<string>(currentUser.id);
  const [formPartCategory, setFormPartCategory] =
    useState<RepairPartCategory>('ban');
  const [formPartSpec, setFormPartSpec] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(() => getTodayWibStr());
  const [formOdometerInput, setFormOdometerInput] = useState<string>('');
  const [formIssueDesc, setFormIssueDesc] = useState<string>('');
  const [formActionTaken, setFormActionTaken] = useState<string>('');
  const [formWorkshop, setFormWorkshop] = useState<string>('');
  const [formCostInput, setFormCostInput] = useState<string>('');
  const [formWarrantyMonths, setFormWarrantyMonths] = useState<number>(12);
  const [formLifespanKm, setFormLifespanKm] = useState<number>(40000);
  const [formAdminRecordStatus, setFormAdminRecordStatus] = useState<
    'selesai' | 'disetujui_proses'
  >('selesai');
  const [formAdminNotes, setFormAdminNotes] = useState<string>('');
  const [formPhotoUrl, setFormPhotoUrl] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const selectedFormVehicle = useMemo(
    () => allVehicles.find((v) => v.id === formVehicleId) || allVehicles[0] || null,
    [allVehicles, formVehicleId]
  );

  const selectedFormVehicleKm = useMemo(() => {
    if (!selectedFormVehicle) return 0;
    return (
      selectedFormVehicle.currentOdometerKm ||
      parseOdometerKm(selectedFormVehicle.lastOdometer) ||
      0
    );
  }, [selectedFormVehicle]);

  const typedFormKm = useMemo(
    () => parseOdometerKm(formOdometerInput) || selectedFormVehicleKm,
    [formOdometerInput, selectedFormVehicleKm]
  );

  // Live repeat-replacement detection inside the input form!
  const liveFormRepeatCheck = useMemo(() => {
    if (!selectedFormVehicle) return null;
    return evaluateRepeatRepair(
      repairs,
      selectedFormVehicle.id,
      formPartCategory,
      formDate || getTodayWibStr(),
      typedFormKm
    );
  }, [repairs, selectedFormVehicle, formPartCategory, formDate, typedFormKm]);

  const handleSelectPartCategoryInForm = (nextCat: RepairPartCategory) => {
    setFormPartCategory(nextCat);
    const meta = getPartMeta(nextCat);
    setFormWarrantyMonths(meta.defaultWarrantyMonths);
    setFormLifespanKm(meta.defaultLifespanKm);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedFormVehicle) {
      setFormError('Silakan pilih unit kendaraan terlebih dahulu.');
      return;
    }

    const parsedKm = parseOdometerKm(formOdometerInput);
    if (!parsedKm || parsedKm <= 0) {
      setFormError('Angka kilometer (odometer) kendaraan wajib diisi dengan benar.');
      return;
    }

    if (!formPartSpec.trim()) {
      setFormError(
        'Rincian posisi / nama suku cadang wajib diisi (contoh: Ban Depan Kanan & Kiri, atau Kampas Rem Depan).'
      );
      return;
    }

    if (!formIssueDesc.trim()) {
      setFormError('Keluhan / alasan kerusakan wajib diisi.');
      return;
    }

    const meta = getPartMeta(formPartCategory);
    const parsedCost = isAdmin ? parseRupiahNumber(formCostInput) : 0;

    if (isAdmin && formAdminRecordStatus === 'selesai' && !formActionTaken.trim()) {
      setFormError(
        'Tindakan perbaikan / merek suku cadang pengganti wajib diisi untuk pencatatan perbaikan selesai.'
      );
      return;
    }

    const chosenDriver = isAdmin
      ? allUsers.find((u) => u.id === formDriverId)
      : currentUser;

    const statusToSave: VehicleRepairStatus = isAdmin
      ? formAdminRecordStatus
      : 'diajukan_driver';

    const nowIso = new Date().toISOString();
    const newRecord: VehicleRepairRecord = {
      id: `rep-${Date.now()}`,
      ticketNumber: generateRepairTicket(),
      vehicleId: selectedFormVehicle.id,
      plateNumber: selectedFormVehicle.plateNumber,
      vehicleName: selectedFormVehicle.name,
      partCategory: formPartCategory,
      partCategoryLabel: meta.label,
      partPositionOrSpec: formPartSpec.trim(),
      repairDate: formDate || getTodayWibStr(),
      reportedDate: getTodayWibStr(),
      odometerKm: parsedKm,
      issueDescription: formIssueDesc.trim(),
      actionTaken: isAdmin ? formActionTaken.trim() || undefined : undefined,
      workshopName: isAdmin ? formWorkshop.trim() || undefined : undefined,
      cost: isAdmin ? parsedCost : 0,
      warrantyMonths: isAdmin ? formWarrantyMonths : meta.defaultWarrantyMonths,
      estimatedLifespanKm: isAdmin ? formLifespanKm : meta.defaultLifespanKm,
      driverId: chosenDriver?.id,
      driverNik: chosenDriver?.nik,
      driverName: chosenDriver?.name,
      status: statusToSave,
      adminNotes: isAdmin && formAdminNotes.trim() ? formAdminNotes.trim() : undefined,
      reviewedBy: isAdmin ? currentUser.name : undefined,
      reviewedAt: isAdmin ? nowIso : undefined,
      photoOrInvoiceUrl: formPhotoUrl.trim() || undefined,
      createdBy: currentUser.name,
      createdByRole: isAdmin ? 'admin' : 'driver',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setIsSubmitting(true);
    try {
      const nextVehicleStatus =
        isAdmin && statusToSave === 'disetujui_proses'
          ? 'Perbaikan'
          : isAdmin &&
            statusToSave === 'selesai' &&
            selectedFormVehicle.status === 'Perbaikan'
          ? 'Tersedia'
          : undefined;

      await onSaveRepair(newRecord, {
        odometerKm: statusToSave === 'selesai' ? parsedKm : undefined,
        status: nextVehicleStatus,
      });

      if (onSaveAuditLog) {
        await onSaveAuditLog({
          id: `log-rep-${Date.now()}`,
          vehicleId: selectedFormVehicle.id,
          plateNumber: selectedFormVehicle.plateNumber,
          actionType: isAdmin ? 'perbaikan_kendaraan' : 'lapor_kerusakan',
          title: isAdmin
            ? `Pencatatan Perbaikan (${meta.shortLabel}): ${newRecord.partPositionOrSpec}`
            : `Pengajuan Perbaikan oleh Driver (${meta.shortLabel}): ${newRecord.partPositionOrSpec}`,
          description: isAdmin
            ? `Admin HRGA (${currentUser.name}) mencatat perbaikan ${newRecord.partPositionOrSpec} pada ${formatOdometerKm(parsedKm)}${
                newRecord.workshopName ? ` di ${newRecord.workshopName}` : ''
              } senilai ${formatCurrencyId(parsedCost)}.`
            : `Driver ${currentUser.name} mengajukan permintaan perbaikan ${newRecord.partPositionOrSpec} pada ${formatOdometerKm(parsedKm)}: "${newRecord.issueDescription}". Menunggu pengecekan histori oleh HRGA.`,
          userName: currentUser.name,
          userNik: currentUser.nik,
          userRole: currentUser.role,
          timestamp: nowIso,
          cost: isAdmin ? parsedCost : undefined,
          attachmentUrl: newRecord.photoOrInvoiceUrl,
        });
      }

      setCheckerVehicleId(selectedFormVehicle.id);
      setFormPartSpec('');
      setFormIssueDesc('');
      setFormActionTaken('');
      setFormWorkshop('');
      setFormCostInput('');
      setFormAdminNotes('');
      setFormPhotoUrl('');
      setIsFormExpanded(false);
      setNoticeBanner(
        isAdmin
          ? `Riwayat perbaikan ${meta.shortLabel} (${selectedFormVehicle.plateNumber}) berhasil disimpan ke histori kendaraan.`
          : `Permintaan perbaikan ${meta.shortLabel} (${selectedFormVehicle.plateNumber}) berhasil dikirim ke Admin HRGA untuk dicek riwayat sebelumnya.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // =========================================================================
  // 3. REVIEW / COMPLETE / EDIT MODAL FOR ADMIN HRGA
  // =========================================================================
  const [reviewTarget, setReviewTarget] = useState<VehicleRepairRecord | null>(
    null
  );
  const [revDecision, setRevDecision] = useState<
    'selesai' | 'disetujui_proses' | 'ditolak'
  >('selesai');
  const [revRepairDate, setRevRepairDate] = useState<string>('');
  const [revOdometerInput, setRevOdometerInput] = useState<string>('');
  const [revPartSpec, setRevPartSpec] = useState<string>('');
  const [revActionTaken, setRevActionTaken] = useState<string>('');
  const [revWorkshop, setRevWorkshop] = useState<string>('');
  const [revCostInput, setRevCostInput] = useState<string>('');
  const [revWarrantyMonths, setRevWarrantyMonths] = useState<number>(6);
  const [revLifespanKm, setRevLifespanKm] = useState<number>(20000);
  const [revAdminNotes, setRevAdminNotes] = useState<string>('');
  const [revPhotoUrl, setRevPhotoUrl] = useState<string>('');
  const [revError, setRevError] = useState<string | null>(null);

  const openReviewModal = (rec: VehicleRepairRecord) => {
    const meta = getPartMeta(rec.partCategory);
    setReviewTarget(rec);
    setRevDecision(rec.status === 'ditolak' ? 'ditolak' : 'selesai');
    setRevRepairDate(rec.repairDate || getTodayWibStr());
    setRevOdometerInput(formatOdometerInput(String(rec.odometerKm || '')));
    setRevPartSpec(rec.partPositionOrSpec);
    setRevActionTaken(rec.actionTaken || '');
    setRevWorkshop(rec.workshopName || '');
    setRevCostInput(rec.cost > 0 ? formatRupiahInput(String(rec.cost)) : '');
    setRevWarrantyMonths(rec.warrantyMonths ?? meta.defaultWarrantyMonths);
    setRevLifespanKm(rec.estimatedLifespanKm ?? meta.defaultLifespanKm);
    setRevAdminNotes(rec.adminNotes || '');
    setRevPhotoUrl(rec.photoOrInvoiceUrl || '');
    setRevError(null);
  };

  const reviewRepeatCheck = useMemo(() => {
    if (!reviewTarget) return null;
    const km =
      parseOdometerKm(revOdometerInput) || reviewTarget.odometerKm || 0;
    return evaluateRepeatRepair(
      repairs,
      reviewTarget.vehicleId,
      reviewTarget.partCategory,
      revRepairDate || reviewTarget.repairDate || getTodayWibStr(),
      km,
      reviewTarget.id
    );
  }, [repairs, reviewTarget, revOdometerInput, revRepairDate]);

  const handleSaveReviewDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !reviewTarget) return;
    setRevError(null);

    const parsedKm =
      parseOdometerKm(revOdometerInput) || reviewTarget.odometerKm;
    const parsedCost =
      revDecision === 'ditolak' ? 0 : parseRupiahNumber(revCostInput);

    if (revDecision === 'selesai' && !revActionTaken.trim()) {
      setRevError(
        'Harap isi rincian tindakan perbaikan / merek suku cadang yang diganti.'
      );
      return;
    }

    if (revDecision === 'ditolak' && !revAdminNotes.trim()) {
      setRevError(
        'Harap isi alasan penolakan pada Catatan Verifikasi HRGA (misal: komponen baru saja diganti bulan lalu).'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const updated: VehicleRepairRecord = {
      ...reviewTarget,
      partPositionOrSpec: revPartSpec.trim() || reviewTarget.partPositionOrSpec,
      repairDate: revRepairDate || getTodayWibStr(),
      odometerKm: parsedKm,
      actionTaken:
        revDecision === 'ditolak'
          ? undefined
          : revActionTaken.trim() || reviewTarget.actionTaken,
      workshopName:
        revDecision === 'ditolak'
          ? undefined
          : revWorkshop.trim() || reviewTarget.workshopName,
      cost: parsedCost,
      warrantyMonths: revWarrantyMonths,
      estimatedLifespanKm: revLifespanKm,
      status: revDecision,
      adminNotes: revAdminNotes.trim() || undefined,
      reviewedBy: currentUser.name,
      reviewedAt: nowIso,
      photoOrInvoiceUrl: revPhotoUrl.trim() || undefined,
      updatedAt: nowIso,
    };

    const targetVeh = allVehicles.find((v) => v.id === reviewTarget.vehicleId);
    const nextVehStatus =
      revDecision === 'disetujui_proses'
        ? 'Perbaikan'
        : revDecision === 'selesai' && targetVeh?.status === 'Perbaikan'
        ? 'Tersedia'
        : undefined;

    await onSaveRepair(updated, {
      odometerKm: revDecision === 'selesai' ? parsedKm : undefined,
      status: nextVehStatus,
    });

    if (onSaveAuditLog) {
      const meta = getPartMeta(reviewTarget.partCategory);
      await onSaveAuditLog({
        id: `log-reprev-${Date.now()}`,
        vehicleId: reviewTarget.vehicleId,
        plateNumber: reviewTarget.plateNumber,
        actionType: 'perbaikan_kendaraan',
        title:
          revDecision === 'selesai'
            ? `Penyelesaian Perbaikan (${meta.shortLabel}): ${updated.partPositionOrSpec}`
            : revDecision === 'disetujui_proses'
            ? `Persetujuan Bengkel (${meta.shortLabel}): ${updated.partPositionOrSpec}`
            : `Penolakan Pengajuan Perbaikan (${meta.shortLabel}): ${updated.plateNumber}`,
        description:
          revDecision === 'ditolak'
            ? `Admin HRGA (${currentUser.name}) menolak permintaan perbaikan ${updated.partPositionOrSpec} dari ${updated.driverName || 'Driver'}. Catatan: ${updated.adminNotes}`
            : `Admin HRGA (${currentUser.name}) memperbarui status perbaikan ${updated.partPositionOrSpec} menjadi "${revDecision}" pada ${formatOdometerKm(parsedKm)} dengan biaya ${formatCurrencyId(parsedCost)}.`,
        userName: currentUser.name,
        userNik: currentUser.nik,
        userRole: currentUser.role,
        timestamp: nowIso,
        cost: revDecision === 'selesai' ? parsedCost : undefined,
        attachmentUrl: updated.photoOrInvoiceUrl,
      });
    }

    setNoticeBanner(
      revDecision === 'selesai'
        ? `Perbaikan ${updated.partPositionOrSpec} (${updated.plateNumber}) berhasil disimpan sebagai Riwayat Perbaikan Selesai.`
        : revDecision === 'disetujui_proses'
        ? `Pengajuan perbaikan ${updated.plateNumber} disetujui dan berstatus Sedang Dikerjakan di Bengkel.`
        : `Pengajuan perbaikan ${updated.partPositionOrSpec} (${updated.plateNumber}) telah ditolak oleh HRGA.`
    );
    setReviewTarget(null);
  };

  // =========================================================================
  // 4. TABLE FILTERS, LIGHTBOX & DELETE TARGET
  // =========================================================================
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [previewPhotoRecord, setPreviewPhotoRecord] =
    useState<VehicleRepairRecord | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<VehicleRepairRecord | null>(null);

  const pendingDriverRequests = useMemo(
    () =>
      repairs.filter(
        (r) => r.status === 'diajukan_driver' || r.status === 'disetujui_proses'
      ),
    [repairs]
  );

  const filteredRepairs = useMemo(() => {
    return repairs.filter((r) => {
      if (vehicleFilter !== 'all' && r.vehicleId !== vehicleFilter) return false;
      if (categoryFilter !== 'all' && r.partCategory !== categoryFilter)
        return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const mPlate = r.plateNumber.toLowerCase().includes(q);
        const mVeh = r.vehicleName.toLowerCase().includes(q);
        const mPart = r.partPositionOrSpec.toLowerCase().includes(q);
        const mCat = r.partCategoryLabel.toLowerCase().includes(q);
        const mIssue = r.issueDescription.toLowerCase().includes(q);
        const mAction = (r.actionTaken || '').toLowerCase().includes(q);
        const mShop = (r.workshopName || '').toLowerCase().includes(q);
        const mDrv = (r.driverName || '').toLowerCase().includes(q);
        const mTicket = r.ticketNumber.toLowerCase().includes(q);
        return (
          mPlate ||
          mVeh ||
          mPart ||
          mCat ||
          mIssue ||
          mAction ||
          mShop ||
          mDrv ||
          mTicket
        );
      }

      return true;
    });
  }, [repairs, vehicleFilter, categoryFilter, statusFilter, searchQuery]);

  // Pagination per 10 items
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [vehicleFilter, categoryFilter, statusFilter, searchQuery]);

  const paginatedRepairs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRepairs.slice(start, start + pageSize);
  }, [filteredRepairs, currentPage, pageSize]);

  const kpiStats = useMemo(() => {
    const completed = repairs.filter((r) => r.status === 'selesai');
    const totalSpend = completed.reduce((acc, r) => acc + (r.cost || 0), 0);
    const pendingCount = repairs.filter(
      (r) => r.status === 'diajukan_driver'
    ).length;
    const recentRepeatCount = repairs
      .filter((r) => r.status === 'diajukan_driver')
      .filter((r) => {
        const chk = evaluateRepeatRepair(
          repairs,
          r.vehicleId,
          r.partCategory,
          r.repairDate || getTodayWibStr(),
          r.odometerKm,
          r.id
        );
        return chk.isRecentRepeat;
      }).length;

    return {
      completedCount: completed.length,
      totalSpend,
      pendingCount,
      recentRepeatCount,
    };
  }, [repairs]);

  const handleExportCsv = () => {
    const headers = [
      'No Tiket',
      'Tanggal',
      'Nomor Polisi',
      'Nama Kendaraan',
      'Kategori Komponen',
      'Spesifikasi / Posisi Suku Cadang',
      'Kilometer Saat Perbaikan (KM)',
      'Keluhan / Kerusakan',
      'Tindakan Perbaikan & Merek Part',
      'Nama Bengkel / Vendor',
      'Biaya Perbaikan (Rp)',
      'Garansi (Bulan)',
      'Driver Terkait',
      'Status',
      'Catatan Verifikasi HRGA',
    ];
    const rows = filteredRepairs.map((r) => [
      `"${r.ticketNumber}"`,
      `"${r.repairDate}"`,
      `"${r.plateNumber}"`,
      `"${r.vehicleName}"`,
      `"${r.partCategoryLabel}"`,
      `"${r.partPositionOrSpec.replace(/"/g, '""')}"`,
      r.odometerKm,
      `"${r.issueDescription.replace(/"/g, '""')}"`,
      `"${(r.actionTaken || '-').replace(/"/g, '""')}"`,
      `"${(r.workshopName || '-').replace(/"/g, '""')}"`,
      r.cost || 0,
      r.warrantyMonths ?? '-',
      `"${r.driverName || '-'}"`,
      `"${r.status}"`,
      `"${(r.adminNotes || '-').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Riwayat_Perbaikan_Kendaraan_Seikou_${getTodayWibStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!embedded && !isAdmin && !isDriver) {
    return (
      <div className="max-w-4xl mx-auto py-8 px-4">
        <div className="p-8 rounded-3xl bg-white border border-slate-200/90 shadow-sm text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#0B2545]">
              Modul Khusus Admin HRGA &amp; Driver Operasional
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
              Pencatatan riwayat perbaikan kendaraan dan pengecekan histori pergantian suku cadang dikelola oleh Departemen HRGA dan personil Driver PT Seikou Seat Cover.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* =================================================================== */}
      {/* HERO HEADER                                                         */}
      {/* =================================================================== */}
      {!embedded && (
        <div className="p-6 rounded-3xl bg-linear-to-r from-[#0B2545] via-[#133E6E] to-[#1E5799] text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-8 -bottom-10 opacity-10 pointer-events-none">
            <Wrench className="w-60 h-60 text-white" />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-amber-300 tracking-wide">
                Kontrol Riwayat Suku Cadang &middot; Deteksi Permintaan Ganti Berulang
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center space-x-2.5">
                <Wrench className="w-6 h-6 text-amber-300 shrink-0" />
                <span>Riwayat Perbaikan &amp; Penggantian Part Mobil</span>
              </h2>
              <p className="text-xs text-blue-100 max-w-2xl leading-relaxed">
                Catat setiap perbaikan kerusakan seperti ganti ban, kampas rem, aki, kopling, hingga shockbreaker. Saat driver mengajukan perbaikan, sistem otomatis memeriksa kapan terakhir kali komponen tersebut diganti beserta selisih kilometernya.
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
                  {isFormExpanded
                    ? 'Tutup Formulir'
                    : isAdmin
                    ? 'Catat Perbaikan Mobil'
                    : 'Ajukan Perbaikan Mobil'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Action Header when opened inside VehicleManagementModule */}
      {embedded && (
        <div className="bg-[#0B2545] text-white p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold text-amber-300">
              Audit Suku Cadang &middot; Deteksi Otomatis Pergantian Berulang
            </div>
            <h3 className="font-bold text-base mt-0.5">
              Riwayat Perbaikan Kerusakan &amp; Penggantian Part (Ban, Kampas Rem, Aki, dll.)
            </h3>
            <p className="text-xs text-sky-200 mt-1 max-w-2xl leading-relaxed">
              Periksa kapan terakhir kali komponen diganti pada suatu unit mobil sebelum menyetujui permintaan perbaikan baru dari driver.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsFormExpanded((prev) => !prev)}
            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition-all shadow flex items-center space-x-2 cursor-pointer shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>
              {isFormExpanded
                ? 'Tutup Formulir'
                : isAdmin
                ? 'Catat Perbaikan Mobil'
                : 'Ajukan Perbaikan Mobil'}
            </span>
          </button>
        </div>
      )}

      {/* Feedback Notice Banner */}
      {noticeBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-bold text-emerald-900">{noticeBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* KPI SUMMARY CARDS                                                   */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Histori Perbaikan
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0B2545] flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-[#0B2545] mt-2 font-mono tabular-nums">
            {kpiStats.completedCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Perbaikan selesai tercatat di sistem
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Biaya Suku Cadang
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-mono font-black text-xs">
              Rp
            </div>
          </div>
          <div className="text-xl font-black text-emerald-700 mt-2 font-mono tabular-nums">
            {formatCurrencyId(kpiStats.totalSpend)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Akumulasi perbaikan selesai seluruh unit
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Laporan Driver Menunggu Cek
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-700 mt-2 font-mono tabular-nums">
            {kpiStats.pendingCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Permintaan perbaikan perlu dicek HRGA
          </div>
        </div>

        <div
          className={`p-4 rounded-2xl border shadow-2xs ${
            kpiStats.recentRepeatCount > 0
              ? 'bg-rose-50/70 border-rose-300'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-xs font-semibold ${
                kpiStats.recentRepeatCount > 0 ? 'text-rose-800' : 'text-slate-500'
              }`}
            >
              Terdeteksi Baru Diperbaiki
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                kpiStats.recentRepeatCount > 0
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-2xl font-black mt-2 font-mono tabular-nums ${
              kpiStats.recentRepeatCount > 0 ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {kpiStats.recentRepeatCount}
          </div>
          <div
            className={`text-[11px] mt-0.5 ${
              kpiStats.recentRepeatCount > 0
                ? 'text-rose-700 font-semibold'
                : 'text-slate-400'
            }`}
          >
            {kpiStats.recentRepeatCount > 0
              ? 'Komponen baru diganti tetapi diajukan lagi!'
              : 'Tidak ada indikasi permintaan ganti berulang'}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* COLLAPSIBLE FORM: CATAT PERBAIKAN / AJUKAN PERBAIKAN                */}
      {/* =================================================================== */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div
          onClick={() => setIsFormExpanded((prev) => !prev)}
          className="px-5 py-4 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-[#0B2545] text-amber-300">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0B2545]">
                {isAdmin
                  ? 'Formulir Pencatatan Riwayat Perbaikan & Ganti Suku Cadang'
                  : 'Formulir Laporan Kerusakan / Permintaan Perbaikan Kendaraan'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAdmin
                  ? 'Simpan data ganti ban, kampas rem, aki, atau perbaikan bengkel agar tercatat permanen di histori mobil'
                  : 'Laporkan komponen mobil yang perlu diperbaiki untuk diperiksa terlebih dahulu oleh Admin HRGA'}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70"
          >
            {isFormExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        {isFormExpanded && (
          <form onSubmit={handleSubmitForm} className="p-5 space-y-5 text-xs">
            {formError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Row 1: Vehicle, Part Category, Date, Odometer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Pilih Unit Mobil*
                </label>
                <select
                  value={selectedFormVehicle?.id || ''}
                  onChange={(e) => setFormVehicleId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:border-[#0B2545] focus:outline-none"
                >
                  {allVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} — {v.name}
                    </option>
                  ))}
                </select>
                {selectedFormVehicle && (
                  <span className="block text-[11px] text-slate-500 mt-1">
                    Odometer sistem:{' '}
                    <strong className="font-mono text-[#0B2545]">
                      {formatOdometerKm(selectedFormVehicleKm)}
                    </strong>
                  </span>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Kategori Komponen / Kerusakan*
                </label>
                <select
                  value={formPartCategory}
                  onChange={(e) =>
                    handleSelectPartCategoryInForm(
                      e.target.value as RepairPartCategory
                    )
                  }
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:border-[#0B2545] focus:outline-none"
                >
                  {REPAIR_PART_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  {isAdmin ? 'Tanggal Perbaikan*' : 'Tanggal Laporan*'}
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:border-[#0B2545] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Kilometer (KM) Saat Ini*
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formOdometerInput}
                    onChange={(e) =>
                      setFormOdometerInput(formatOdometerInput(e.target.value))
                    }
                    placeholder={
                      selectedFormVehicleKm > 0
                        ? `Contoh: ${selectedFormVehicleKm.toLocaleString('id-ID')}`
                        : 'Contoh: 45.250'
                    }
                    className="w-full pl-3 pr-11 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl font-mono font-bold text-slate-900 outline-none tabular-nums"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 font-mono">
                    KM
                  </span>
                </div>
              </div>
            </div>

            {/* LIVE AUTOMATIC REPEAT-REPLACEMENT CHECK INSIDE FORM */}
            {liveFormRepeatCheck && liveFormRepeatCheck.lastCompleted && (
              <div
                className={`p-4 rounded-2xl border ${
                  liveFormRepeatCheck.isRecentRepeat
                    ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                    : 'bg-blue-50/70 border-blue-200 text-slate-800'
                }`}
              >
                <div className="flex items-start space-x-3">
                  <AlertTriangle
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      liveFormRepeatCheck.isRecentRepeat
                        ? 'text-rose-600'
                        : 'text-blue-700'
                    }`}
                  />
                  <div className="space-y-1">
                    <div className="font-black text-xs">
                      {liveFormRepeatCheck.warningHeadline}
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      {liveFormRepeatCheck.warningDetail}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Row 2: Specific Part Position + Driver + Issue */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6">
                <label className="block font-bold text-slate-700 mb-1.5">
                  Rincian Bagian / Posisi Komponen*
                </label>
                <input
                  type="text"
                  value={formPartSpec}
                  onChange={(e) => setFormPartSpec(e.target.value)}
                  placeholder={getPartMeta(formPartCategory).exampleSpec}
                  className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl font-semibold text-slate-900 outline-none"
                />
              </div>

              <div className="lg:col-span-6">
                <label className="block font-bold text-slate-700 mb-1.5">
                  Driver Pengguna / Pelapor
                </label>
                {isAdmin ? (
                  <select
                    value={formDriverId}
                    onChange={(e) => setFormDriverId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:border-[#0B2545] focus:outline-none"
                  >
                    {driverUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.nik}) — {u.department}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={`${currentUser.name} (${currentUser.nik})`}
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl font-semibold text-slate-700"
                  />
                )}
              </div>

              <div className="lg:col-span-12">
                <label className="block font-bold text-slate-700 mb-1.5">
                  Keluhan / Penyebab Kerusakan*
                </label>
                <textarea
                  rows={2}
                  value={formIssueDesc}
                  onChange={(e) => setFormIssueDesc(e.target.value)}
                  placeholder="Jelaskan kondisi kerusakan secara spesifik (misal: ban depan kiri sobek samping, kampas rem depan habis bunyi besi, dll.)..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl text-slate-900 outline-none"
                />
              </div>
            </div>

            {/* Admin-Only Execution Details (Workshop, Action Taken, Cost, Warranty) */}
            {isAdmin && (
              <div className="pt-4 border-t border-slate-200/80 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Status Pencatatan
                    </label>
                    <select
                      value={formAdminRecordStatus}
                      onChange={(e) =>
                        setFormAdminRecordStatus(
                          e.target.value as 'selesai' | 'disetujui_proses'
                        )
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-[#0B2545] focus:outline-none"
                    >
                      <option value="selesai">
                        Selesai Diperbaiki (Masuk Histori)
                      </option>
                      <option value="disetujui_proses">
                        Sedang Dikerjakan di Bengkel
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Nama Bengkel / Toko Part
                    </label>
                    <input
                      type="text"
                      value={formWorkshop}
                      onChange={(e) => setFormWorkshop(e.target.value)}
                      placeholder="Contoh: Auto2000 / Toko Ban Bridgestone"
                      className="w-full px-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Total Biaya Perbaikan (Rp)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formCostInput}
                        onChange={(e) =>
                          setFormCostInput(formatRupiahInput(e.target.value))
                        }
                        placeholder="Contoh: 850.000"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        Garansi (Bln)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={formWarrantyMonths}
                        onChange={(e) =>
                          setFormWarrantyMonths(Number(e.target.value) || 0)
                        }
                        className="w-full px-2.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1.5">
                        Target Pakai (KM)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={formLifespanKm}
                        onChange={(e) =>
                          setFormLifespanKm(Number(e.target.value) || 10000)
                        }
                        className="w-full px-2.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 outline-none tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Tindakan Perbaikan &amp; Merek Suku Cadang Pengganti
                      {formAdminRecordStatus === 'selesai' ? '*' : ''}
                    </label>
                    <textarea
                      rows={2}
                      value={formActionTaken}
                      onChange={(e) => setFormActionTaken(e.target.value)}
                      placeholder="Contoh: Ganti 2 ban baru Bridgestone Ecopia 185/70 R14 tahun produksi 2026 + balancing..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">
                      Catatan Internal HRGA (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={formAdminNotes}
                      onChange={(e) => setFormAdminNotes(e.target.value)}
                      placeholder="Contoh: Barang bekas sudah dikembalikan ke gudang GA..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Attachment Upload */}
            <FileUploadField
              label={
                isAdmin
                  ? 'Upload Foto Nota Bengkel / Foto Suku Cadang Baru & Bekas (Opsional)'
                  : 'Upload Foto Bagian Mobil yang Rusak (Opsional)'
              }
              value={formPhotoUrl}
              onChange={setFormPhotoUrl}
            />

            <div className="pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500 flex items-center space-x-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Setiap catatan perbaikan tersimpan permanen di histori kendaraan dan tidak dapat dihapus oleh Driver.
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-xs shadow-sm transition-all flex items-center justify-center space-x-2 cursor-pointer shrink-0"
              >
                <Wrench className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : isAdmin
                    ? 'Simpan ke Riwayat Perbaikan Mobil'
                    : 'Kirim Permintaan Perbaikan ke HRGA'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* =================================================================== */}
      {/* CEK CEPAT RIWAYAT KOMPONEN PER MOBIL ("Kapan Terakhir Diganti?")    */}
      {/* =================================================================== */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-[#0B2545] flex items-center space-x-2">
              <Search className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                Cek Cepat Histori Pergantian Komponen per Mobil
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih nomor polisi dan jenis komponen untuk mengecek kapan terakhir kali diganti, pada KM berapa, dan berapa jarak tempuh sejak perbaikan terakhir.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <select
              value={checkerVehicle?.id || ''}
              onChange={(e) => setCheckerVehicleId(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-[#0B2545] focus:outline-none"
            >
              {allVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber} — {v.name}
                </option>
              ))}
            </select>

            <select
              value={checkerPartFilter}
              onChange={(e) => setCheckerPartFilter(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="all">Semua Komponen Tercatat</option>
              {REPAIR_PART_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  Cek Khusus: {cat.shortLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        {checkerVehicle && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-black text-[#0B2545]">
                  {checkerVehicle.plateNumber}
                </span>
                <span>&middot;</span>
                <span className="font-semibold text-slate-800">
                  {checkerVehicle.name}
                </span>
                <span>&middot;</span>
                <span>
                  PIC Driver:{' '}
                  <strong className="text-slate-800">
                    {checkerVehicle.assignedDriverName || 'Pool Operasional HRGA'}
                  </strong>
                </span>
              </div>
              <div className="font-mono text-xs text-slate-700 tabular-nums">
                Odometer Saat Ini:{' '}
                <strong className="text-[#0B2545]">
                  {formatOdometerKm(checkerVehicleCurrentKm)}
                </strong>{' '}
                &middot; {checkerCompletedRepairs.length} riwayat selesai
              </div>
            </div>

            {checkerLatestByPart.length === 0 ? (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center text-xs text-slate-500">
                Belum ada riwayat perbaikan selesai yang tercatat untuk unit{' '}
                <strong className="text-slate-700">
                  {checkerVehicle.plateNumber}
                </strong>
                .
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {checkerLatestByPart.map(({ meta, check }) => {
                  const last = check.lastCompleted;
                  if (!last) {
                    return (
                      <div
                        key={meta.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                      >
                        <div className="font-bold text-slate-800">
                          {meta.label}
                        </div>
                        <p className="text-slate-500">
                          Belum pernah tercatat penggantian/perbaikan komponen{' '}
                          <strong>{meta.shortLabel}</strong> pada mobil{' '}
                          {checkerVehicle.plateNumber}.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={meta.id}
                      className={`p-4 rounded-2xl border text-xs space-y-2 ${
                        check.isRecentRepeat
                          ? 'bg-amber-50/60 border-amber-300'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900">
                            {meta.shortLabel} &middot;{' '}
                            <span className="font-semibold text-slate-700">
                              {last.partPositionOrSpec}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Terakhir diganti:{' '}
                            <strong className="text-slate-800">
                              {formatDateReadableId(last.repairDate)}
                            </strong>{' '}
                            ({check.daysSinceLast} hari lalu) &middot;{' '}
                            {check.allCompletedSamePart.length}x riwayat
                          </div>
                        </div>

                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            check.isRecentRepeat
                              ? 'text-rose-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {check.isRecentRepeat
                            ? 'Baru Diperbaiki!'
                            : 'Pemakaian Wajar'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">
                            KM Saat Ganti
                          </span>
                          <strong className="font-mono text-slate-900 tabular-nums">
                            {formatOdometerKm(last.odometerKm)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">
                            Jarak Terpakai
                          </span>
                          <strong
                            className={`font-mono tabular-nums ${
                              check.isRecentRepeat
                                ? 'text-rose-700'
                                : 'text-[#0B2545]'
                            }`}
                          >
                            +{check.kmSinceLast.toLocaleString('id-ID')} KM
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block">
                            Biaya Terakhir
                          </span>
                          <strong className="font-mono text-emerald-700 tabular-nums">
                            {formatCurrencyId(last.cost)}
                          </strong>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600">
                        {last.workshopName && (
                          <span>Bengkel: {last.workshopName} &middot; </span>
                        )}
                        {check.isStillUnderWarranty ? (
                          <span className="font-semibold text-amber-800">
                            Masih dalam masa garansi/estimasi pakai (
                            {last.warrantyMonths ?? meta.defaultWarrantyMonths}{' '}
                            bulan)
                          </span>
                        ) : (
                          <span>
                            Driver saat itu: {last.driverName || '-'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* ANTREAN PERMINTAAN PERBAIKAN DARI DRIVER (AUTO-CEK HISTORI)         */}
      {/* =================================================================== */}
      {pendingDriverRequests.length > 0 && (
        <div className="bg-white rounded-3xl border border-amber-300 shadow-sm overflow-hidden">
          <div className="px-5 py-4 bg-amber-50/80 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Laporan Permintaan Perbaikan dari Driver ({pendingDriverRequests.length})
                </span>
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Sistem otomatis menyandingkan setiap laporan driver dengan histori perbaikan komponen yang sama pada mobil tersebut.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {pendingDriverRequests.map((req) => {
              const check = evaluateRepeatRepair(
                repairs,
                req.vehicleId,
                req.partCategory,
                req.repairDate || getTodayWibStr(),
                req.odometerKm,
                req.id
              );

              return (
                <div
                  key={req.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-black text-[#0B2545]">
                        {req.plateNumber}
                      </span>
                      <span className="text-slate-400">&middot;</span>
                      <span className="font-semibold text-slate-800">
                        {req.vehicleName}
                      </span>
                      <span className="text-slate-400">&middot;</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        KM Laporan: {formatOdometerKm(req.odometerKm)}
                      </span>
                      <span className="text-slate-400">&middot;</span>
                      <span className="text-slate-600">
                        Pelapor: <strong>{req.driverName || req.createdBy}</strong> (
                        {formatDateReadableId(req.reportedDate || req.repairDate)})
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-900">
                      {getPartMeta(req.partCategory).shortLabel}:{' '}
                      <span>{req.partPositionOrSpec}</span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      Keluhan Driver: &ldquo;{req.issueDescription}&rdquo;
                    </p>

                    {/* AUTOMATIC HISTORY CROSS-CHECK CALLOUT */}
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        check.isRecentRepeat
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : check.lastCompleted
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="font-bold flex items-center space-x-1.5">
                        {check.isRecentRepeat ? (
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        <span>Hasil Cek Histori: {check.warningHeadline}</span>
                      </div>
                      <p className="text-[11px] mt-1 leading-relaxed">
                        {check.warningDetail}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.photoOrInvoiceUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoRecord(req)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat Foto</span>
                      </button>
                    )}

                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => openReviewModal(req)}
                        className="px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#133E6E] text-white text-xs font-bold shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          {req.status === 'disetujui_proses'
                            ? 'Selesaikan Perbaikan'
                            : 'Cek Histori & Tindak Lanjut'}
                        </span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-amber-800">
                        {req.status === 'disetujui_proses'
                          ? 'Disetujui — Sedang Dikerjakan'
                          : 'Menunggu Cek HRGA'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FILTER & EXPORT BAR FOR COMPLETE REPAIR HISTORY TABLE               */}
      {/* =================================================================== */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nopol mobil, ganti ban, kampas rem, nama bengkel, merek part, atau nama driver..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133E6E] text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-sky-300" />
            <span>Ekspor CSV Riwayat Perbaikan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">Semua Unit Kendaraan</option>
            {allVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plateNumber} — {v.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">Semua Kategori Komponen</option>
            {REPAIR_PART_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">Semua Status Riwayat</option>
            <option value="selesai">Selesai Diperbaiki (Histori)</option>
            <option value="diajukan_driver">Menunggu Cek HRGA</option>
            <option value="disetujui_proses">Sedang Dikerjakan di Bengkel</option>
            <option value="ditolak">Ditolak HRGA</option>
          </select>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABEL LENGKAP RIWAYAT HISTORI PERBAIKAN KENDARAAN                   */}
      {/* =================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold text-[11px]">
                <th className="p-3.5">Tanggal &amp; Driver</th>
                <th className="p-3.5">Kendaraan</th>
                <th className="p-3.5">Komponen &amp; Keluhan</th>
                <th className="p-3.5">KM Saat Itu</th>
                <th className="p-3.5">Tindakan Bengkel &amp; Biaya</th>
                <th className="p-3.5">Status</th>
                {isAdmin && <th className="p-3.5 text-right">Aksi HRGA</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRepairs.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="p-10 text-center text-slate-400"
                  >
                    Belum ada catatan riwayat perbaikan kendaraan pada filter ini.
                  </td>
                </tr>
              ) : (
                paginatedRepairs.map((rec) => {
                  const veh = allVehicles.find((v) => v.id === rec.vehicleId);
                  const currentVehKm =
                    veh?.currentOdometerKm ||
                    parseOdometerKm(veh?.lastOdometer) ||
                    0;
                  const kmDelta =
                    rec.status === 'selesai' && currentVehKm > rec.odometerKm
                      ? currentVehKm - rec.odometerKm
                      : 0;
                  const daysAgo = daysBetweenDates(
                    rec.repairDate,
                    getTodayWibStr()
                  );

                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/70 transition-colors align-top"
                    >
                      {/* Date & Driver */}
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          <span>{formatDateReadableId(rec.repairDate)}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          {daysAgo === 0 ? 'Hari ini' : `${daysAgo} hari lalu`} &middot;{' '}
                          <span className="font-mono">{rec.ticketNumber}</span>
                        </span>
                        {rec.driverName && (
                          <span className="text-[11px] text-slate-700 font-semibold block mt-1">
                            Driver: {rec.driverName}
                          </span>
                        )}
                      </td>

                      {/* Vehicle */}
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-mono font-black text-[#0B2545] block">
                          {rec.plateNumber}
                        </span>
                        <span className="text-slate-700 font-semibold block mt-0.5">
                          {rec.vehicleName}
                        </span>
                      </td>

                      {/* Part & Issue */}
                      <td className="p-3.5 max-w-xs">
                        <div className="text-[11px] font-bold text-blue-800">
                          {getPartMeta(rec.partCategory).shortLabel}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {rec.partPositionOrSpec}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                          Keluhan: {rec.issueDescription}
                        </p>
                      </td>

                      {/* Odometer KM */}
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-mono font-black text-slate-900 flex items-center space-x-1 tabular-nums">
                          <Gauge className="w-3.5 h-3.5 text-amber-600" />
                          <span>{formatOdometerKm(rec.odometerKm)}</span>
                        </div>
                        {rec.status === 'selesai' && kmDelta > 0 && (
                          <span className="text-[11px] font-mono text-slate-500 block mt-1 tabular-nums">
                            Sudah jalan +{kmDelta.toLocaleString('id-ID')} KM
                          </span>
                        )}
                        {rec.warrantyMonths ? (
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            Garansi/Est: {rec.warrantyMonths} bln
                          </span>
                        ) : null}
                      </td>

                      {/* Workshop, Action & Cost */}
                      <td className="p-3.5 max-w-xs">
                        {rec.cost > 0 ? (
                          <div className="font-mono font-black text-sm text-emerald-700 tabular-nums">
                            {formatCurrencyId(rec.cost)}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400 font-semibold">
                            Belum ada biaya tercatat
                          </div>
                        )}

                        {rec.workshopName && (
                          <div className="text-[11px] font-semibold text-slate-800 flex items-center space-x-1 mt-0.5">
                            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{rec.workshopName}</span>
                          </div>
                        )}

                        {rec.actionTaken && (
                          <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                            {rec.actionTaken}
                          </p>
                        )}

                        {rec.adminNotes && (
                          <p className="text-[11px] text-slate-500 italic mt-1">
                            Catatan HRGA: {rec.adminNotes}
                          </p>
                        )}

                        {rec.photoOrInvoiceUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoRecord(rec)}
                            className="mt-1.5 text-[11px] font-bold text-blue-700 hover:underline inline-flex items-center space-x-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat Nota / Foto Bukti</span>
                          </button>
                        )}
                      </td>

                      {/* Status */}
                      <td className="p-3.5 whitespace-nowrap">
                        {rec.status === 'selesai' && (
                          <div>
                            <span className="font-bold text-emerald-700 inline-flex items-center space-x-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Selesai Diperbaiki</span>
                            </span>
                            {rec.reviewedBy && (
                              <span className="block text-[10px] text-slate-400 mt-0.5">
                                Dicek: {rec.reviewedBy}
                              </span>
                            )}
                          </div>
                        )}

                        {rec.status === 'diajukan_driver' && (
                          isAdmin ? (
                            <button
                              type="button"
                              onClick={() => openReviewModal(rec)}
                              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-emerald-600 text-amber-900 hover:text-white border border-amber-300 hover:border-emerald-600 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              Menunggu Cek HRGA
                            </button>
                          ) : (
                            <span className="font-bold text-amber-700">
                              Menunggu Cek HRGA
                            </span>
                          )
                        )}

                        {rec.status === 'disetujui_proses' && (
                          <span className="font-bold text-blue-700">
                            Sedang Dikerjakan
                          </span>
                        )}

                        {rec.status === 'ditolak' && (
                          <div>
                            <span className="font-bold text-rose-700 inline-flex items-center space-x-1">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Ditolak HRGA</span>
                            </span>
                            {rec.reviewedBy && (
                              <span className="block text-[10px] text-slate-400 mt-0.5">
                                Oleh: {rec.reviewedBy}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Admin Actions */}
                      {isAdmin && (
                        <td className="p-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => openReviewModal(rec)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-[#0B2545] text-slate-700 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              {rec.status === 'diajukan_driver'
                                ? 'Verifikasi'
                                : 'Edit / Detail'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
                              title="Hapus Riwayat Perbaikan (Wajib Konfirmasi Password Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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

        <PaginationControl
          currentPage={currentPage}
          totalItems={filteredRepairs.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemLabel="riwayat perbaikan"
        />
      </div>

      {/* =================================================================== */}
      {/* MODAL VERIFIKASI HISTORI & PENYELESAIAN PERBAIKAN (ADMIN HRGA)      */}
      {/* =================================================================== */}
      {isAdmin && reviewTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setReviewTarget(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200 my-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-xl bg-white/10 text-amber-300">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black">
                    Cek Histori Komponen &amp; Tindak Lanjut Perbaikan —{' '}
                    {reviewTarget.plateNumber}
                  </h3>
                  <p className="text-[11px] text-sky-200">
                    {reviewTarget.vehicleName} &middot; Tiket{' '}
                    {reviewTarget.ticketNumber} &middot; Driver:{' '}
                    {reviewTarget.driverName || reviewTarget.createdBy}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveReviewDecision}
              className="p-6 space-y-5 text-xs max-h-[80vh] overflow-y-auto"
            >
              {/* Side-by-Side Previous Same-Part History Check */}
              {reviewRepeatCheck && (
                <div
                  className={`p-4 rounded-2xl border space-y-2 ${
                    reviewRepeatCheck.isRecentRepeat
                      ? 'bg-rose-50 border-rose-300 text-rose-950'
                      : reviewRepeatCheck.lastCompleted
                      ? 'bg-amber-50/60 border-amber-200 text-slate-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start space-x-2.5">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          reviewRepeatCheck.isRecentRepeat
                            ? 'text-rose-600'
                            : 'text-emerald-600'
                        }`}
                      />
                      <div>
                        <div className="font-black text-xs">
                          Cek Riwayat {getPartMeta(reviewTarget.partCategory).shortLabel}{' '}
                          pada Mobil {reviewTarget.plateNumber}:{' '}
                          {reviewRepeatCheck.warningHeadline}
                        </div>
                        <p className="text-[11px] mt-1 leading-relaxed">
                          {reviewRepeatCheck.warningDetail}
                        </p>
                      </div>
                    </div>

                    {reviewRepeatCheck.isRecentRepeat && (
                      <button
                        type="button"
                        onClick={() => {
                          setRevDecision('ditolak');
                          if (reviewRepeatCheck.lastCompleted) {
                            setRevAdminNotes(
                              `Pengajuan ditolak karena ${getPartMeta(
                                reviewTarget.partCategory
                              ).shortLabel} (${
                                reviewRepeatCheck.lastCompleted.partPositionOrSpec
                              }) baru saja diganti ${
                                reviewRepeatCheck.daysSinceLast
                              } hari lalu pada ${formatOdometerKm(
                                reviewRepeatCheck.lastCompleted.odometerKm
                              )} (baru menempuh ${reviewRepeatCheck.kmSinceLast.toLocaleString(
                                'id-ID'
                              )} KM). Silakan bawa unit untuk dicek langsung oleh HRGA.`
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Isi Penolakan Otomatis
                      </button>
                    )}
                  </div>

                  {reviewRepeatCheck.allCompletedSamePart.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70">
                      <div className="text-[11px] font-bold mb-1.5">
                        Daftar Riwayat Sebelumnya untuk Komponen Ini (
                        {reviewRepeatCheck.allCompletedSamePart.length}x):
                      </div>
                      <div className="space-y-1">
                        {reviewRepeatCheck.allCompletedSamePart
                          .slice(0, 3)
                          .map((prev) => (
                            <div
                              key={prev.id}
                              className="text-[11px] flex flex-wrap items-center justify-between gap-2 bg-white/80 px-3 py-1.5 rounded-lg border border-slate-200/80"
                            >
                              <span>
                                <strong>{formatDateReadableId(prev.repairDate)}</strong>{' '}
                                &middot; {prev.partPositionOrSpec}
                              </span>
                              <span className="font-mono tabular-nums">
                                {formatOdometerKm(prev.odometerKm)} &middot;{' '}
                                <strong>{formatCurrencyId(prev.cost)}</strong> (
                                {prev.workshopName || 'Bengkel'})
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Driver Complaint Summary */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[11px] text-slate-500">
                  Keluhan / Laporan Awal ({reviewTarget.partCategoryLabel})
                </div>
                <p className="font-semibold text-slate-800">
                  &ldquo;{reviewTarget.issueDescription}&rdquo;
                </p>
              </div>

              {revError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold">
                  {revError}
                </div>
              )}

              {/* Decision Selector */}
              <div>
                <label className="block font-bold text-slate-700 mb-2">
                  Keputusan Tindak Lanjut HRGA*
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRevDecision('selesai')}
                    className={`p-3 rounded-xl border text-left font-bold transition-all cursor-pointer flex items-center space-x-2 ${
                      revDecision === 'selesai'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Selesai Diperbaiki (Simpan Histori)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRevDecision('disetujui_proses')}
                    className={`p-3 rounded-xl border text-left font-bold transition-all cursor-pointer flex items-center space-x-2 ${
                      revDecision === 'disetujui_proses'
                        ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Wrench className="w-4 h-4 shrink-0" />
                    <span>Setujui Masuk Bengkel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRevDecision('ditolak')}
                    className={`p-3 rounded-xl border text-left font-bold transition-all cursor-pointer flex items-center space-x-2 ${
                      revDecision === 'ditolak'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Tolak Pengajuan Driver</span>
                  </button>
                </div>
              </div>

              {revDecision !== 'ditolak' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Tanggal Perbaikan*
                      </label>
                      <input
                        type="date"
                        value={revRepairDate}
                        onChange={(e) => setRevRepairDate(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Kilometer Saat Perbaikan*
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={revOdometerInput}
                        onChange={(e) =>
                          setRevOdometerInput(formatOdometerInput(e.target.value))
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Biaya Perbaikan (Rp)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={revCostInput}
                        onChange={(e) =>
                          setRevCostInput(formatRupiahInput(e.target.value))
                        }
                        placeholder="Contoh: 750.000"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Spesifikasi / Posisi Suku Cadang*
                      </label>
                      <input
                        type="text"
                        value={revPartSpec}
                        onChange={(e) => setRevPartSpec(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Nama Bengkel / Toko
                      </label>
                      <input
                        type="text"
                        value={revWorkshop}
                        onChange={(e) => setRevWorkshop(e.target.value)}
                        placeholder="Contoh: Auto2000 Katapang / Bridgestone"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Tindakan Perbaikan &amp; Merek Suku Cadang Pengganti
                      {revDecision === 'selesai' ? '*' : ''}
                    </label>
                    <textarea
                      rows={2}
                      value={revActionTaken}
                      onChange={(e) => setRevActionTaken(e.target.value)}
                      placeholder="Catat detail pengerjaan dan merek part baru agar mudah diaudit di kemudian hari..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Garansi / Masa Pantau (Bulan)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={revWarrantyMonths}
                        onChange={(e) =>
                          setRevWarrantyMonths(Number(e.target.value) || 0)
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Estimasi Umur Pakai (KM)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={revLifespanKm}
                        onChange={(e) =>
                          setRevLifespanKm(Number(e.target.value) || 10000)
                        }
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <FileUploadField
                    label="Foto Nota Bengkel / Bukti Suku Cadang"
                    value={revPhotoUrl}
                    onChange={setRevPhotoUrl}
                  />
                </>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Catatan Verifikasi HRGA {revDecision === 'ditolak' ? '*' : ''}
                </label>
                <textarea
                  rows={2}
                  value={revAdminNotes}
                  onChange={(e) => setRevAdminNotes(e.target.value)}
                  placeholder={
                    revDecision === 'ditolak'
                      ? 'Wajib isi alasan penolakan (contoh: Kampas rem baru diganti bulan lalu pada KM 42.300)...'
                      : 'Catatan tambahan hasil pengecekan fisik / serah terima part bekas...'
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 rounded-xl text-white font-bold cursor-pointer shadow-xs ${
                    revDecision === 'ditolak'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {revDecision === 'selesai'
                    ? 'Simpan Selesai ke Histori'
                    : revDecision === 'disetujui_proses'
                    ? 'Simpan Status Bengkel'
                    : 'Konfirmasi Tolak Pengajuan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL PREVIEW FOTO / NOTA PERBAIKAN                                 */}
      {/* =================================================================== */}
      {previewPhotoRecord && previewPhotoRecord.photoOrInvoiceUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewPhotoRecord(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black">
                  Lampiran Bukti Perbaikan — {previewPhotoRecord.plateNumber}
                </h3>
                <p className="text-[11px] text-sky-200">
                  {previewPhotoRecord.partPositionOrSpec} &middot;{' '}
                  {formatOdometerKm(previewPhotoRecord.odometerKm)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotoRecord(null)}
                className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 bg-slate-100 flex items-center justify-center max-h-[65vh] overflow-y-auto">
              {previewPhotoRecord.photoOrInvoiceUrl.startsWith(
                'data:application/pdf'
              ) ||
              /\.pdf(\?|$)/i.test(previewPhotoRecord.photoOrInvoiceUrl) ? (
                <iframe
                  src={resolveMediaDisplayUrl(previewPhotoRecord.photoOrInvoiceUrl)}
                  title="Nota Perbaikan PDF"
                  className="w-full h-96 rounded-xl border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={resolveMediaDisplayUrl(previewPhotoRecord.photoOrInvoiceUrl)}
                  alt={`Bukti Perbaikan ${previewPhotoRecord.plateNumber}`}
                  className="max-h-[56vh] w-auto rounded-xl border border-slate-300 bg-white object-contain"
                />
              )}
            </div>

            <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => openMediaInNewTab(previewPhotoRecord.photoOrInvoiceUrl)}
                className="px-4 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold cursor-pointer"
              >
                Buka di Tab Baru
              </button>
              <button
                type="button"
                onClick={() => setPreviewPhotoRecord(null)}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133E6E] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password-Confirmed Delete Modal (Admin Only) */}
      <PasswordConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        currentUser={currentUser}
        entityCategory="Riwayat Perbaikan Kendaraan"
        itemTitle={
          deleteTarget
            ? `${deleteTarget.plateNumber} — ${deleteTarget.partPositionOrSpec} (${formatOdometerKm(
                deleteTarget.odometerKm
              )})`
            : ''
        }
        warningDetails="Menghapus catatan perbaikan ini akan menghilangkannya dari riwayat pengecekan komponen kendaraan."
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteRepair(deleteTarget.id);
          if (onSaveAuditLog) {
            await onSaveAuditLog({
              id: `log-delrep-${Date.now()}`,
              vehicleId: deleteTarget.vehicleId,
              plateNumber: deleteTarget.plateNumber,
              actionType: 'hapus_data',
              title: `Penghapusan Riwayat Perbaikan (${deleteTarget.plateNumber})`,
              description: `${currentUser.name} menghapus catatan perbaikan "${deleteTarget.partPositionOrSpec}" (${deleteTarget.ticketNumber}) setelah konfirmasi kata sandi.`,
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
