import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  User,
  Vehicle,
  WorkShift,
  DriverAttendance,
  VehicleAuditLog,
  INITIAL_SHIFTS,
} from '../types';
import { isDriverUser } from '../utils/userUtils';
import { PasswordConfirmDeleteModal } from './PasswordConfirmDeleteModal';
import { SeikouLogo } from './SeikouLogo';
import { SignatureParafPad, generateQuickInitialParaf } from './SignatureParafPad';
import { PaginationControl } from './PaginationControl';
import {
  Clock,
  LogIn,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Search,
  Edit3,
  Trash2,
  Calendar,
  UserCheck,
  Timer,
  AlertCircle,
  Printer,
  FileSpreadsheet,
  RotateCcw,
} from 'lucide-react';

interface DriverAttendanceViewProps {
  currentUser: User;
  allUsers: User[];
  allVehicles: Vehicle[];
  shifts?: WorkShift[];
  attendances: DriverAttendance[];
  onSaveAttendance: (attendance: DriverAttendance) => Promise<void> | void;
  onDeleteAttendance: (attendanceId: string) => Promise<void> | void;
  onSaveAuditLog?: (log: VehicleAuditLog) => Promise<void> | void;
}

const STANDARD_WORK_MINUTES = 480; // 8 Jam = 480 Menit

function getNowWibParts(): { dateStr: string; timeStr: string; readableWib: string } {
  const now = new Date();
  const wibDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const wibTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const readable = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  return {
    dateStr: wibDate,
    timeStr: wibTime,
    readableWib: `${readable} WIB`,
  };
}

function calculateWorkMinutes(
  checkInTime: string,
  checkOutTime?: string,
  crossesMidnight?: boolean
): {
  totalMinutes: number;
  overtimeMinutes: number;
  isOvertime: boolean;
} {
  if (!checkInTime || !checkOutTime) {
    return { totalMinutes: 0, overtimeMinutes: 0, isOvertime: false };
  }
  const [inH, inM] = checkInTime.split(':').map((n) => parseInt(n, 10));
  const [outH, outM] = checkOutTime.split(':').map((n) => parseInt(n, 10));
  if (isNaN(inH) || isNaN(inM) || isNaN(outH) || isNaN(outM)) {
    return { totalMinutes: 0, overtimeMinutes: 0, isOvertime: false };
  }

  const startMins = inH * 60 + inM;
  let endMins = outH * 60 + outM;

  if (crossesMidnight || endMins < startMins) {
    endMins += 24 * 60;
  }

  const totalMinutes = Math.max(0, endMins - startMins);
  const overtimeMinutes = Math.max(0, totalMinutes - STANDARD_WORK_MINUTES);
  const isOvertime = totalMinutes > STANDARD_WORK_MINUTES;

  return { totalMinutes, overtimeMinutes, isOvertime };
}

function formatDurationHm(minutes?: number): string {
  if (minutes === undefined || minutes === null || minutes <= 0) return '0 Jam 0 Menit';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs} Jam ${mins} Menit`;
  if (hrs > 0) return `${hrs} Jam`;
  return `${mins} Menit`;
}

function formatDateDdMmYyyy(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMonthLabelId(yyyyMm: string): string {
  if (!yyyyMm || yyyyMm === 'all') return 'Semua Periode';
  const [y, m] = yyyyMm.split('-').map(Number);
  if (!y || !m) return yyyyMm;
  const dt = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

function getCheckInKeterangan(att: DriverAttendance): string {
  if (att.checkInNotes !== undefined && att.checkInNotes.trim() !== '') {
    return att.checkInNotes.trim();
  }
  if (att.workNotes && att.workNotes.trim() !== '') {
    return att.workNotes.trim();
  }
  return '';
}

function getCheckOutKeterangan(att: DriverAttendance): string {
  if (att.checkOutNotes !== undefined && att.checkOutNotes.trim() !== '') {
    return att.checkOutNotes.trim();
  }
  if (att.overtimeReason && att.overtimeReason.trim() !== '') {
    return att.overtimeReason.trim();
  }
  return '';
}

export const DriverAttendanceView: React.FC<DriverAttendanceViewProps> = ({
  currentUser,
  allUsers,
  allVehicles,
  shifts,
  attendances,
  onSaveAttendance,
  onDeleteAttendance,
  onSaveAuditLog,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const formRef = useRef<HTMLDivElement | null>(null);

  const [wibNow, setWibNow] = useState(() => getNowWibParts());
  useEffect(() => {
    const interval = setInterval(() => {
      setWibNow(getNowWibParts());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 4000);
  };

  const driverUsers = useMemo(() => {
    const list = allUsers.filter((u) => isDriverUser(u));
    return list.length > 0 ? list : allUsers;
  }, [allUsers]);

  const shiftOptions = useMemo(() => {
    const source = shifts && shifts.length > 0 ? shifts : INITIAL_SHIFTS;
    return source.map((s) => `${s.name} (${s.timeRange})`);
  }, [shifts]);

  const findAssignedVehicle = (user: User) =>
    allVehicles.find(
      (v) =>
        v.assignedDriverId === user.nik ||
        v.assignedDriverId === user.id ||
        (v.assignedDriverName || '').toLowerCase() === user.name.toLowerCase()
    ) || allVehicles[0];

  // =========================================================================
  // SINGLE UNIFIED FORM STATE
  // =========================================================================
  const defaultDriver = isAdmin ? driverUsers[0] || currentUser : currentUser;
  const [editingRecord, setEditingRecord] = useState<DriverAttendance | null>(null);
  const [formDriverId, setFormDriverId] = useState<string>(defaultDriver.id);
  const [formDate, setFormDate] = useState<string>(() => getNowWibParts().dateStr);
  const [formShift, setFormShift] = useState<string>(
    defaultDriver.shift || shiftOptions[0] || 'Shift 1 (07:00 - 15:00)'
  );
  const [formVehicleId, setFormVehicleId] = useState<string>(
    findAssignedVehicle(defaultDriver)?.id || ''
  );
  const [formStatus, setFormStatus] = useState<'working' | 'completed'>('working');
  const [formCheckInTime, setFormCheckInTime] = useState<string>(() => getNowWibParts().timeStr);
  const [formCheckOutTime, setFormCheckOutTime] = useState<string>(() => getNowWibParts().timeStr);
  const [formCrossMidnight, setFormCrossMidnight] = useState<boolean>(false);
  const [formCheckInNotes, setFormCheckInNotes] = useState<string>('');
  const [formCheckInParaf, setFormCheckInParaf] = useState<string>(
    () => generateQuickInitialParaf(defaultDriver.name) || ''
  );
  const [formCheckOutNotes, setFormCheckOutNotes] = useState<string>('');
  const [formCheckOutParaf, setFormCheckOutParaf] = useState<string>(
    () => generateQuickInitialParaf(defaultDriver.name) || ''
  );
  const [formOvertimeReason, setFormOvertimeReason] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Active working shift for current user
  const myActiveAttendance = useMemo(() => {
    return attendances.find(
      (a) =>
        (a.driverId === currentUser.id || a.driverNik === currentUser.nik) &&
        a.status === 'working'
    );
  }, [attendances, currentUser]);

  // Helper: Reset Form to fresh check-in
  const resetFormToNew = (targetDriverObj?: User) => {
    const freshWib = getNowWibParts();
    const drv = targetDriverObj || (isAdmin ? driverUsers[0] || currentUser : currentUser);
    const veh = findAssignedVehicle(drv);
    setEditingRecord(null);
    setFormDriverId(drv.id);
    setFormDate(freshWib.dateStr);
    setFormShift(drv.shift || shiftOptions[0] || 'Shift 1 (07:00 - 15:00)');
    setFormVehicleId(veh?.id || '');
    setFormStatus('working');
    setFormCheckInTime(freshWib.timeStr);
    setFormCheckOutTime(freshWib.timeStr);
    setFormCrossMidnight(false);
    setFormCheckInNotes('');
    setFormCheckInParaf(generateQuickInitialParaf(drv.name) || '');
    setFormCheckOutNotes('');
    setFormCheckOutParaf(generateQuickInitialParaf(drv.name) || '');
    setFormOvertimeReason('');
    setFormError(null);
  };

  // Helper: Load any attendance row into the single form (for Check-Out or Edit or Paraf)
  const loadRecordIntoForm = (att: DriverAttendance, targetStatus?: 'working' | 'completed') => {
    const freshWib = getNowWibParts();
    const matchedUser =
      allUsers.find((u) => u.id === att.driverId || u.nik === att.driverNik) || currentUser;
    const matchedVeh = allVehicles.find((v) => v.plateNumber === att.vehiclePlateNumber);

    const nextStatus = targetStatus ?? att.status;
    const resolvedOutTime = att.checkOutTime || freshWib.timeStr;
    const [inH] = (att.checkInTime || '07:00').split(':').map(Number);
    const [outH] = resolvedOutTime.split(':').map(Number);

    setEditingRecord(att);
    setFormDriverId(matchedUser.id);
    setFormDate(att.date);
    setFormShift(att.shift);
    setFormVehicleId(matchedVeh?.id || '');
    setFormStatus(nextStatus);
    setFormCheckInTime(att.checkInTime);
    setFormCheckOutTime(resolvedOutTime);
    setFormCrossMidnight(
      att.crossesMidnight !== undefined ? att.crossesMidnight : outH < inH
    );
    setFormCheckInNotes(getCheckInKeterangan(att));
    setFormCheckInParaf(att.checkInParaf || generateQuickInitialParaf(att.driverName) || '');
    setFormCheckOutNotes(getCheckOutKeterangan(att));
    setFormCheckOutParaf(att.checkOutParaf || generateQuickInitialParaf(att.driverName) || '');
    setFormOvertimeReason(att.overtimeReason || '');
    setFormError(null);

    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Handle driver change inside form (for Admin)
  const handleFormDriverChange = (newDriverId: string) => {
    setFormDriverId(newDriverId);
    const matched = allUsers.find((u) => u.id === newDriverId);
    if (matched) {
      setFormShift(matched.shift || shiftOptions[0] || 'Shift 1 (07:00 - 15:00)');
      const veh = findAssignedVehicle(matched);
      if (veh) setFormVehicleId(veh.id);
      if (!editingRecord) {
        setFormCheckInParaf(generateQuickInitialParaf(matched.name) || '');
        setFormCheckOutParaf(generateQuickInitialParaf(matched.name) || '');
      }
    }
  };

  // Live duration calculation
  const formCalc = useMemo(() => {
    if (formStatus === 'working') {
      return { totalMinutes: 0, overtimeMinutes: 0, isOvertime: false };
    }
    return calculateWorkMinutes(formCheckInTime, formCheckOutTime, formCrossMidnight);
  }, [formStatus, formCheckInTime, formCheckOutTime, formCrossMidnight]);

  const selectedFormDriver = useMemo(
    () => allUsers.find((u) => u.id === formDriverId) || currentUser,
    [allUsers, formDriverId, currentUser]
  );

  // Submit unified form
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formDate || !formCheckInTime) {
      setFormError('Tanggal kerja dan jam masuk wajib diisi.');
      return;
    }

    if (formStatus === 'completed') {
      if (!formCheckOutTime) {
        setFormError('Jam pulang kerja wajib diisi untuk menyelesaikan absensi.');
        return;
      }
      if (formCalc.totalMinutes <= 0) {
        setFormError(
          'Jam pulang harus lebih besar dari jam masuk (atau centang Lewat Tengah Malam untuk shift malam).'
        );
        return;
      }
      if (formCalc.isOvertime && formOvertimeReason.trim().length < 5) {
        setFormError(
          isAdmin
            ? `Durasi kerja ${formatDurationHm(
                formCalc.totalMinutes
              )} (lembur +${formatDurationHm(
                formCalc.overtimeMinutes
              )}). Harap isi keterangan lembur minimal 5 karakter.`
            : 'Harap lengkapi keterangan rute & tugas kepulangan hari ini terlebih dahulu sebelum menyimpan.'
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const selVeh = allVehicles.find((v) => v.id === formVehicleId);
      const trimmedInNote = formCheckInNotes.trim();
      const trimmedOutNote = formCheckOutNotes.trim();
      const trimmedOvertime = formOvertimeReason.trim();

      const recordToSave: DriverAttendance = {
        id: editingRecord ? editingRecord.id : `att-${Date.now()}`,
        driverId: selectedFormDriver.id,
        driverNik: selectedFormDriver.nik,
        driverName: selectedFormDriver.name,
        department: selectedFormDriver.department,
        position: selectedFormDriver.position,
        date: formDate,
        shift: formShift,
        vehiclePlateNumber: selVeh?.plateNumber || editingRecord?.vehiclePlateNumber,
        vehicleName: selVeh?.name || editingRecord?.vehicleName,
        checkInTime: formCheckInTime,
        checkInTimestamp: editingRecord?.checkInTimestamp || new Date().toISOString(),
        checkOutTime: formStatus === 'completed' ? formCheckOutTime : undefined,
        checkOutTimestamp:
          formStatus === 'completed'
            ? editingRecord?.checkOutTimestamp || new Date().toISOString()
            : undefined,
        crossesMidnight: formStatus === 'completed' ? formCrossMidnight : undefined,
        totalWorkMinutes: formStatus === 'completed' ? formCalc.totalMinutes : undefined,
        overtimeMinutes: formStatus === 'completed' ? formCalc.overtimeMinutes : undefined,
        isOvertime: formStatus === 'completed' ? formCalc.isOvertime : false,
        overtimeReason:
          formStatus === 'completed' && (formCalc.isOvertime || trimmedOvertime)
            ? trimmedOvertime || trimmedOutNote || undefined
            : undefined,
        workNotes: trimmedInNote || trimmedOutNote || undefined,
        checkInNotes: trimmedInNote || undefined,
        checkInParaf: formCheckInParaf || undefined,
        checkOutNotes:
          formStatus === 'completed'
            ? trimmedOutNote || trimmedOvertime || undefined
            : undefined,
        checkOutParaf: formStatus === 'completed' ? formCheckOutParaf || undefined : undefined,
        status: formStatus,
        createdAt: editingRecord?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await onSaveAttendance(recordToSave);
      showNotice(
        editingRecord
          ? `Laporan kehadiran ${recordToSave.driverName} (${formatDateDdMmYyyy(
              recordToSave.date
            )}) berhasil diperbarui.`
          : formStatus === 'working'
          ? `Absen Masuk ${recordToSave.driverName} pukul ${recordToSave.checkInTime} WIB berhasil disimpan.`
          : `Laporan kehadiran ${recordToSave.driverName} (${formatDateDdMmYyyy(
              recordToSave.date
            )}) berhasil disimpan.`
      );
      resetFormToNew(selectedFormDriver);
    } finally {
      setIsSubmitting(false);
    }
  };

  // =========================================================================
  // UNIFIED TABLE FILTERS, STATS & EXPORT
  // =========================================================================
  const [searchQuery, setSearchQuery] = useState('');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'overtime' | 'working' | 'completed'
  >('all');
  const [blankParafForPrint, setBlankParafForPrint] = useState<boolean>(false);
  const [deleteTarget, setDeleteTarget] = useState<DriverAttendance | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  const visibleAttendances = useMemo(() => {
    const base = isAdmin
      ? attendances
      : attendances.filter(
          (a) =>
            a.driverId === currentUser.id ||
            a.driverNik === currentUser.nik ||
            a.driverName.toLowerCase() === currentUser.name.toLowerCase()
        );
    return [...base].sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return (b.checkInTime || '').localeCompare(a.checkInTime || '');
    });
  }, [attendances, isAdmin, currentUser]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    set.add(wibNow.dateStr.slice(0, 7));
    visibleAttendances.forEach((a) => {
      if (a.date && a.date.length >= 7) set.add(a.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [visibleAttendances, wibNow.dateStr]);

  const filteredAttendances = useMemo(() => {
    return visibleAttendances.filter((a) => {
      if (isAdmin && driverFilter !== 'all') {
        if (a.driverId !== driverFilter && a.driverNik !== driverFilter) return false;
      }
      if (monthFilter !== 'all' && !a.date.startsWith(monthFilter)) return false;
      if (dateFilter && a.date !== dateFilter) return false;
      if (categoryFilter === 'overtime' && !a.isOvertime) return false;
      if (categoryFilter === 'working' && a.status !== 'working') return false;
      if (categoryFilter === 'completed' && a.status !== 'completed') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const haystack = [
          a.driverName,
          a.driverNik,
          a.vehiclePlateNumber || '',
          a.checkInNotes || '',
          a.checkOutNotes || '',
          a.overtimeReason || '',
          a.workNotes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    visibleAttendances,
    isAdmin,
    driverFilter,
    monthFilter,
    dateFilter,
    categoryFilter,
    searchQuery,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [driverFilter, monthFilter, dateFilter, categoryFilter, searchQuery]);

  const paginatedAttendances = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAttendances.slice(start, start + pageSize);
  }, [filteredAttendances, currentPage]);

  const kpiStats = useMemo(() => {
    let workingCount = 0;
    let overtimeDaysCount = 0;
    let totalOvertimeMinutes = 0;

    visibleAttendances.forEach((a) => {
      if (a.status === 'working') workingCount++;
      if (a.isOvertime) {
        overtimeDaysCount++;
        totalOvertimeMinutes += a.overtimeMinutes || 0;
      }
    });

    return {
      totalRecords: visibleAttendances.length,
      workingCount,
      overtimeDaysCount,
      totalOvertimeMinutes,
    };
  }, [visibleAttendances]);

  // Export Excel (.xlsx) in official 7+ column format
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const headerRow = isAdmin
      ? [
          'Tanggal',
          'Nama Driver',
          'NIK',
          'Plat Armada',
          'Jam Masuk',
          'Keterangan Masuk',
          'Paraf Masuk',
          'Jam Pulang',
          'Keterangan Pulang / Lembur',
          'Paraf Pulang',
          'Durasi Kerja',
          'Status Lembur',
        ]
      : [
          'Tanggal',
          'Nama Driver',
          'Plat Armada',
          'Jam Masuk',
          'Keterangan Masuk',
          'Paraf Masuk',
          'Jam Pulang',
          'Keterangan Pulang',
          'Paraf Pulang',
        ];

    const aoa: (string | number)[][] = [
      ['LAPORAN KEHADIRAN HARIAN DRIVER — PT SEIKOU SEAT COVER'],
      [`Periode: ${formatMonthLabelId(monthFilter)}`, '', `Dicetak: ${wibNow.readableWib}`],
      [],
      headerRow,
    ];

    filteredAttendances.forEach((att) => {
      const parafIn = blankParafForPrint ? '' : att.checkInParaf ? '✓ Paraf' : '';
      const parafOut = blankParafForPrint ? '' : att.checkOutParaf ? '✓ Paraf' : '';
      const ketIn = getCheckInKeterangan(att);
      const ketOut = getCheckOutKeterangan(att);

      if (isAdmin) {
        aoa.push([
          formatDateDdMmYyyy(att.date),
          att.driverName,
          att.driverNik,
          att.vehiclePlateNumber || '-',
          att.checkInTime || '',
          ketIn,
          parafIn,
          att.checkOutTime || 'Bertugas',
          ketOut,
          parafOut,
          att.status === 'completed' ? formatDurationHm(att.totalWorkMinutes) : 'Berjalan',
          att.isOvertime ? `Lembur +${formatDurationHm(att.overtimeMinutes)}` : 'Normal',
        ]);
      } else {
        aoa.push([
          formatDateDdMmYyyy(att.date),
          att.driverName,
          att.vehiclePlateNumber || '-',
          att.checkInTime || '',
          ketIn,
          parafIn,
          att.checkOutTime || 'Bertugas',
          ketOut,
          parafOut,
        ]);
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = isAdmin
      ? [
          { wch: 13 },
          { wch: 22 },
          { wch: 12 },
          { wch: 14 },
          { wch: 12 },
          { wch: 28 },
          { wch: 12 },
          { wch: 12 },
          { wch: 30 },
          { wch: 12 },
          { wch: 16 },
          { wch: 20 },
        ]
      : [
          { wch: 13 },
          { wch: 22 },
          { wch: 14 },
          { wch: 12 },
          { wch: 28 },
          { wch: 12 },
          { wch: 12 },
          { wch: 28 },
          { wch: 12 },
        ];

    XLSX.utils.book_append_sheet(wb, ws, 'Laporan Kehadiran');
    const slug = monthFilter === 'all' ? 'Semua_Periode' : monthFilter;
    XLSX.writeFile(wb, `Laporan_Kehadiran_Driver_Seikou_${slug}.xlsx`);
    showNotice('File Excel Laporan Kehadiran Driver berhasil diunduh.');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-sky-600" />
            <span>Laporan Kehadiran Driver</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Satu form terpadu untuk absensi masuk, absensi pulang, keterangan rute, dan paraf kehadiran driver.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4 text-sky-300" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {noticeMsg && (
        <div className="no-print p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Active Shift Reminder Banner (1-Click Load into Single Form) */}
      {myActiveAttendance && editingRecord?.id !== myActiveAttendance.id && (
        <div className="no-print p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-800 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black text-amber-950">
                Anda sedang aktif bertugas sejak pukul {myActiveAttendance.checkInTime} WIB (
                {formatDateDdMmYyyy(myActiveAttendance.date)})
              </div>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Klik tombol di sebelah kanan untuk mengisi jam pulang &amp; paraf pada form di bawah ini.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadRecordIntoForm(myActiveAttendance, 'completed')}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs"
          >
            <LogOut className="w-4 h-4" />
            <span>Isi Absen Pulang Sekarang</span>
          </button>
        </div>
      )}

      {/* Compact KPI Summary */}
      <div
        className={`no-print grid grid-cols-2 ${
          isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-2'
        } gap-3`}
      >
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Total Catatan Hadir
          </div>
          <div className="text-2xl font-extrabold text-[#0B2545] mt-0.5 font-mono tabular-nums">
            {kpiStats.totalRecords}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Sedang Bertugas
          </div>
          <div className="text-2xl font-extrabold text-sky-700 mt-0.5 font-mono tabular-nums">
            {kpiStats.workingCount}
          </div>
        </div>

        {isAdmin && (
          <>
            <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Kejadian Lembur (&gt; 8 Jam)
              </div>
              <div className="text-2xl font-extrabold text-amber-600 mt-0.5 font-mono tabular-nums">
                {kpiStats.overtimeDaysCount}
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Total Durasi Lembur
              </div>
              <div className="text-xl font-extrabold text-rose-700 mt-0.5 font-mono tabular-nums">
                {formatDurationHm(kpiStats.totalOvertimeMinutes)}
              </div>
            </div>
          </>
        )}
      </div>

      {/* =================================================================== */}
      {/* 1 FORM KEHADIRAN HARIAN DRIVER TERPADU                              */}
      {/* =================================================================== */}
      <div
        ref={formRef}
        className="no-print bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-[#002060] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-300" />
              <h2 className="text-sm font-bold">
                {editingRecord
                  ? `Edit / Lengkapi Kehadiran: ${editingRecord.driverName} (${formatDateDdMmYyyy(
                      editingRecord.date
                    )})`
                  : 'Form Kehadiran Harian Driver (1 Form Terpadu)'}
              </h2>
            </div>
            <p className="text-[11px] text-sky-200 mt-0.5">
              Waktu sistem: {wibNow.readableWib}
              {isAdmin && ' · Batas kerja reguler 8 Jam/Hari'}
            </p>
          </div>

          {editingRecord && (
            <button
              type="button"
              onClick={() => resetFormToNew()}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Input Baru</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitForm} className="p-5 space-y-5 text-xs">
          {formError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Baris 1: Identitas, Tanggal, Shift, Armada, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block font-bold text-[#0B2545] mb-1">Nama Driver*</label>
              {isAdmin ? (
                <select
                  value={formDriverId}
                  onChange={(e) => handleFormDriverChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
                >
                  {driverUsers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.nik})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={`${currentUser.name} (${currentUser.nik})`}
                  disabled
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-semibold text-slate-700"
                />
              )}
            </div>

            <div>
              <label className="block font-bold text-[#0B2545] mb-1">Tanggal Kerja*</label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#0B2545] mb-1">Shift Kerja</label>
              <select
                value={formShift}
                onChange={(e) => setFormShift(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
              >
                {shiftOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#0B2545] mb-1">Unit Armada</label>
              <select
                value={formVehicleId}
                onChange={(e) => setFormVehicleId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
              >
                <option value="">-- Standby Pool --</option>
                {allVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plateNumber} — {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#0B2545] mb-1">Mode Kehadiran</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormStatus('working')}
                  className={`py-2 px-2 rounded-xl font-bold border text-[11px] cursor-pointer transition-colors ${
                    formStatus === 'working'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Masuk Saja
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormStatus('completed');
                    if (!formCheckOutTime) setFormCheckOutTime(getNowWibParts().timeStr);
                  }}
                  className={`py-2 px-2 rounded-xl font-bold border text-[11px] cursor-pointer transition-colors ${
                    formStatus === 'completed'
                      ? 'bg-[#002060] text-white border-[#002060]'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Masuk &amp; Pulang
                </button>
              </div>
            </div>
          </div>

          {/* Baris 2: Detail Masuk & Pulang Side-by-Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
            {/* Panel Masuk */}
            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#002060] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                  <span>1. Data Kehadiran Masuk</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFormCheckInTime(getNowWibParts().timeStr)}
                  className="text-[11px] font-bold text-[#0277D4] hover:underline cursor-pointer"
                >
                  Set Jam Sekarang
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jam Masuk (WIB)*</label>
                  <input
                    type="time"
                    value={formCheckInTime}
                    onChange={(e) => setFormCheckInTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 outline-none focus:border-[#0B2545]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Keterangan Masuk</label>
                  <input
                    type="text"
                    value={formCheckInNotes}
                    onChange={(e) => setFormCheckInNotes(e.target.value)}
                    placeholder="Contoh: Pengiriman ke Karawang / Standby pabrik..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 outline-none focus:border-[#0B2545]"
                  />
                </div>
              </div>

              <SignatureParafPad
                label="Paraf Masuk Driver"
                value={formCheckInParaf}
                onChange={setFormCheckInParaf}
                signerName={selectedFormDriver.name}
                height={80}
              />
            </div>

            {/* Panel Pulang */}
            <div
              className={`p-4 rounded-2xl border space-y-3 transition-opacity ${
                formStatus === 'completed'
                  ? 'bg-slate-50/80 border-slate-200'
                  : 'bg-slate-50/40 border-dashed border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#002060] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <LogOut className="w-3.5 h-3.5 text-rose-600" />
                  <span>2. Data Kehadiran Pulang</span>
                </span>
                {formStatus === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => setFormCheckOutTime(getNowWibParts().timeStr)}
                    className="text-[11px] font-bold text-[#0277D4] hover:underline cursor-pointer"
                  >
                    Set Jam Sekarang
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setFormStatus('completed');
                      setFormCheckOutTime(getNowWibParts().timeStr);
                    }}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    + Lengkapi Jam Pulang
                  </button>
                )}
              </div>

              {formStatus === 'working' ? (
                <div className="py-10 text-center text-slate-500 space-y-2">
                  <p className="text-xs">
                    Mode <strong>Masuk Saja</strong> aktif — driver tercatat{' '}
                    <strong>Sedang Bertugas</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFormStatus('completed');
                      setFormCheckOutTime(getNowWibParts().timeStr);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-[#002060] hover:bg-slate-100 cursor-pointer"
                  >
                    Isi Jam Pulang Sekaligus
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Jam Pulang (WIB)*
                      </label>
                      <input
                        type="time"
                        value={formCheckOutTime}
                        onChange={(e) => setFormCheckOutTime(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold text-slate-900 outline-none focus:border-[#0B2545]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        Keterangan Pulang
                      </label>
                      <input
                        type="text"
                        value={formCheckOutNotes}
                        onChange={(e) => setFormCheckOutNotes(e.target.value)}
                        placeholder="Contoh: Selesai pengiriman, unit parkir pabrik..."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 outline-none focus:border-[#0B2545]"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formCrossMidnight}
                      onChange={(e) => setFormCrossMidnight(e.target.checked)}
                      className="rounded border-slate-300 text-[#0B2545]"
                    />
                    <span>Pulang melewati tengah malam (+1 hari)</span>
                  </label>

                  {/* Admin-only Duration & Overtime Alert */}
                  {isAdmin && (
                    <div
                      className={`p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                        formCalc.isOvertime
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <span className="font-bold flex items-center gap-1.5">
                        <Timer className="w-3.5 h-3.5" />
                        <span>Total Kerja: {formatDurationHm(formCalc.totalMinutes)}</span>
                      </span>
                      {formCalc.isOvertime ? (
                        <span className="font-extrabold text-amber-800">
                          Lembur +{formatDurationHm(formCalc.overtimeMinutes)}
                        </span>
                      ) : (
                        <span className="font-semibold">Normal (&le; 8 Jam)</span>
                      )}
                    </div>
                  )}

                  {/* Mandatory Overtime / End-of-Shift Details when > 8h */}
                  {formCalc.isOvertime && (
                    <div>
                      <label className="block font-extrabold text-slate-800 mb-1">
                        {isAdmin
                          ? 'Keterangan Lembur (> 8 Jam) — WAJIB DIISI*'
                          : 'Keterangan Rute & Tugas Kepulangan Hari Ini (Wajib Diisi)*'}
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={formOvertimeReason}
                        onChange={(e) => {
                          setFormOvertimeReason(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder={
                          isAdmin
                            ? 'Jelaskan alasan lembur secara jelas...'
                            : 'Contoh: Pengiriman customer Karawang, bongkar muat, dan kembali ke pabrik...'
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-[#0B2545]"
                      />
                    </div>
                  )}

                  <SignatureParafPad
                    label="Paraf Pulang Driver"
                    value={formCheckOutParaf}
                    onChange={setFormCheckOutParaf}
                    signerName={selectedFormDriver.name}
                    height={80}
                  />
                </>
              )}
            </div>
          </div>

          {/* Form Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500">
              {editingRecord
                ? 'Menyimpan akan langsung memperbarui baris laporan kehadiran di bawah.'
                : 'Data kehadiran dan paraf otomatis tercatat ke Google Sheets & tampil di tabel laporan.'}
            </div>
            <div className="flex items-center gap-2">
              {editingRecord && (
                <button
                  type="button"
                  onClick={() => resetFormToNew()}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-[#002060] hover:bg-[#0B2545] disabled:opacity-50 text-white font-bold shadow-sm cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : editingRecord
                    ? 'Perbarui Laporan Kehadiran'
                    : formStatus === 'working'
                    ? `Simpan Absen Masuk (${formCheckInTime})`
                    : 'Simpan Kehadiran Lengkap'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* =================================================================== */}
      {/* 1 TABEL LAPORAN KEHADIRAN TERPADU                                   */}
      {/* =================================================================== */}
      <div className="bg-white border border-slate-300 rounded-2xl p-4 sm:p-6 shadow-xs print:shadow-none print:border-0 print:p-0 space-y-4">
        {/* Toolbar Filter (Hidden when printing) */}
        <div className="no-print space-y-3 pb-4 border-b border-slate-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama driver, plat, keterangan masuk/pulang..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
              />
            </div>

            {isAdmin ? (
              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-[#0B2545]"
              >
                <option value="all">Semua Driver ({driverUsers.length})</option>
                {driverUsers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.nik})
                  </option>
                ))}
              </select>
            ) : (
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-[#0B2545] truncate">
                Driver: {currentUser.name}
              </div>
            )}

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-[#0B2545]"
            >
              <option value="all">Semua Periode</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabelId(m)}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              title="Filter Tanggal Spesifik"
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B2545]"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'working', label: 'Sedang Bertugas' },
                { id: 'completed', label: 'Selesai' },
                ...(isAdmin ? [{ id: 'overtime', label: 'Lembur >8j' }] : []),
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setCategoryFilter(pill.id as typeof categoryFilter)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    categoryFilter === pill.id
                      ? 'bg-[#002060] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer"
                >
                  Reset Tanggal ×
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700">
              <input
                type="checkbox"
                checked={blankParafForPrint}
                onChange={(e) => setBlankParafForPrint(e.target.checked)}
                className="rounded border-slate-300 text-[#0B2545]"
              />
              <span>Kosongkan kolom Paraf untuk tanda tangan basah (cetak)</span>
            </label>
          </div>
        </div>

        {/* Kop Resmi Laporan Kehadiran */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b-2 border-[#002060]">
          <div className="flex items-center gap-3">
            <SeikouLogo size="md" variant="light" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#002060] uppercase tracking-wide">
                Laporan Kehadiran Harian Driver
              </h2>
              <p className="text-xs text-slate-600">
                PT Seikou Seat Cover &middot; HR &amp; General Affairs
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-700 sm:text-right">
            <div>
              Periode: <strong>{formatMonthLabelId(monthFilter)}</strong>
            </div>
            <div>
              Total Tampil: <strong className="tabular-nums">{filteredAttendances.length}</strong>{' '}
              catatan
            </div>
          </div>
        </div>

        {/* Official Attendance Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-900 text-xs text-slate-900">
            <thead>
              <tr className="bg-[#002060] text-white font-semibold text-center select-none">
                <th className="border border-slate-900 px-2.5 py-2.5 whitespace-nowrap">Tanggal</th>
                <th className="border border-slate-900 px-2.5 py-2.5 text-left">
                  Driver &amp; Armada
                </th>
                <th className="border border-slate-900 px-2.5 py-2.5 whitespace-nowrap">
                  Jam Masuk
                </th>
                <th className="border border-slate-900 px-2.5 py-2.5 text-left">Keterangan</th>
                <th className="border border-slate-900 px-2 py-2.5 whitespace-nowrap">Paraf</th>
                <th className="border border-slate-900 px-2.5 py-2.5 whitespace-nowrap">
                  Jam Pulang
                </th>
                <th className="border border-slate-900 px-2.5 py-2.5 text-left">Keterangan</th>
                <th className="border border-slate-900 px-2 py-2.5 whitespace-nowrap">Paraf</th>
                {isAdmin && (
                  <th className="border border-slate-900 px-2.5 py-2.5 whitespace-nowrap">
                    Durasi / Lembur
                  </th>
                )}
                <th className="no-print border border-slate-900 px-2.5 py-2.5 text-right whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedAttendances.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 10 : 9}
                    className="border border-slate-900 py-10 text-center text-slate-400"
                  >
                    Belum ada catatan kehadiran driver yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                paginatedAttendances.map((att) => {
                  const ketMasuk = getCheckInKeterangan(att);
                  const ketPulang = getCheckOutKeterangan(att);
                  const isBeingEdited = editingRecord?.id === att.id;
                  const canEdit =
                    isAdmin ||
                    att.driverId === currentUser.id ||
                    att.driverNik === currentUser.nik;

                  return (
                    <tr
                      key={att.id}
                      className={`transition-colors ${
                        isBeingEdited
                          ? 'bg-sky-50'
                          : 'bg-white hover:bg-blue-50/35 print:hover:bg-white'
                      }`}
                    >
                      {/* Tanggal */}
                      <td className="border border-slate-900 px-2.5 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold">{formatDateDdMmYyyy(att.date)}</div>
                        <div className="text-[10px] font-sans text-slate-500">
                          {att.shift.split('(')[0].trim()}
                        </div>
                      </td>

                      {/* Driver & Armada */}
                      <td className="border border-slate-900 px-2.5 py-2">
                        <div className="font-bold text-slate-900">{att.driverName}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {att.driverNik}
                          {att.vehiclePlateNumber ? ` · ${att.vehiclePlateNumber}` : ' · Standby'}
                        </div>
                      </td>

                      {/* Jam Masuk */}
                      <td className="border border-slate-900 px-2.5 py-2 text-center font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                        {att.checkInTime}
                      </td>

                      {/* Keterangan Masuk */}
                      <td className="border border-slate-900 px-2.5 py-2 max-w-[200px]">
                        {ketMasuk || <span className="text-slate-300">-</span>}
                      </td>

                      {/* Paraf Masuk */}
                      <td className="border border-slate-900 px-1.5 py-1 text-center">
                        {!blankParafForPrint && att.checkInParaf ? (
                          att.checkInParaf.startsWith('data:image/') ? (
                            <img
                              src={att.checkInParaf}
                              alt="Paraf Masuk"
                              className="h-8 mx-auto object-contain"
                            />
                          ) : (
                            <span className="font-serif italic font-bold text-[#0B2545]">
                              {att.checkInParaf}
                            </span>
                          )
                        ) : null}
                      </td>

                      {/* Jam Pulang */}
                      <td className="border border-slate-900 px-2.5 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                        {att.status === 'completed' && att.checkOutTime ? (
                          <span className="font-bold text-slate-900">
                            {att.checkOutTime}
                            {att.crossesMidnight ? ' (+1)' : ''}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-sans text-[10px] font-bold">
                            Bertugas
                          </span>
                        )}
                      </td>

                      {/* Keterangan Pulang */}
                      <td className="border border-slate-900 px-2.5 py-2 max-w-[200px]">
                        {ketPulang || <span className="text-slate-300">-</span>}
                      </td>

                      {/* Paraf Pulang */}
                      <td className="border border-slate-900 px-1.5 py-1 text-center">
                        {!blankParafForPrint && att.checkOutParaf ? (
                          att.checkOutParaf.startsWith('data:image/') ? (
                            <img
                              src={att.checkOutParaf}
                              alt="Paraf Pulang"
                              className="h-8 mx-auto object-contain"
                            />
                          ) : (
                            <span className="font-serif italic font-bold text-[#0B2545]">
                              {att.checkOutParaf}
                            </span>
                          )
                        ) : null}
                      </td>

                      {/* Admin Only: Durasi & Lembur */}
                      {isAdmin && (
                        <td className="border border-slate-900 px-2.5 py-2 text-center whitespace-nowrap">
                          {att.status === 'working' ? (
                            <span className="text-[11px] font-semibold text-sky-700">
                              Berjalan
                            </span>
                          ) : (
                            <div>
                              <div className="font-mono font-bold text-slate-900 tabular-nums">
                                {formatDurationHm(att.totalWorkMinutes)}
                              </div>
                              {att.isOvertime ? (
                                <div className="text-[10px] font-bold text-amber-700">
                                  Lembur +{formatDurationHm(att.overtimeMinutes)}
                                </div>
                              ) : (
                                <div className="text-[10px] text-emerald-700">Normal</div>
                              )}
                            </div>
                          )}
                        </td>
                      )}

                      {/* Aksi (Loads into the 1 Form above!) */}
                      <td className="no-print border border-slate-900 px-2 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {att.status === 'working' && canEdit && (
                            <button
                              type="button"
                              onClick={() => loadRecordIntoForm(att, 'completed')}
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                              title="Isi jam pulang pada form di atas"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Pulang</span>
                            </button>
                          )}

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => loadRecordIntoForm(att)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#002060] hover:text-white text-slate-700 transition-colors cursor-pointer"
                              title="Edit / Isi Keterangan & Paraf pada form di atas"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(att)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
                              title="Hapus Data Absensi (Konfirmasi Password Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredAttendances.length > 0 && (
          <div className="no-print">
            <PaginationControl
              currentPage={currentPage}
              totalItems={filteredAttendances.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              itemName="catatan absensi"
            />
          </div>
        )}

        {/* Print Signature Footer */}
        <div className="hidden print:flex justify-between items-start text-xs text-slate-800 px-4 pt-6">
          <div className="text-center">
            <div>Dibuat Oleh,</div>
            <div className="h-14" />
            <div className="font-bold underline">{currentUser.name}</div>
            <div className="text-[11px] text-slate-500">
              {isAdmin ? 'Admin HRGA' : 'Driver Operasional'}
            </div>
          </div>
          <div className="text-center">
            <div>Diperiksa &amp; Disetujui Oleh,</div>
            <div className="h-14" />
            <div className="font-bold underline">Admin HRGA</div>
            <div className="text-[11px] text-slate-500">PT Seikou Seat Cover</div>
          </div>
        </div>
      </div>

      {/* Password-Protected Delete Confirmation Modal (Security Gate Only) */}
      <PasswordConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        currentUser={currentUser}
        entityCategory="Data Absensi Harian Driver"
        itemTitle={
          deleteTarget
            ? `${deleteTarget.driverName} (${deleteTarget.driverNik}) — Tanggal ${formatDateDdMmYyyy(
                deleteTarget.date
              )} (${deleteTarget.checkInTime} - ${deleteTarget.checkOutTime || 'Aktif'})`
            : ''
        }
        warningDetails="Catatan jam masuk kerja, pulang kerja, dan keterangan lembur driver pada tanggal tersebut akan dihapus permanen."
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteAttendance(deleteTarget.id);
          if (editingRecord?.id === deleteTarget.id) {
            resetFormToNew();
          }
          if (onSaveAuditLog) {
            await onSaveAuditLog({
              id: `log-delatt-${Date.now()}`,
              vehicleId: 'attendance',
              plateNumber: deleteTarget.vehiclePlateNumber || 'ABSENSI-DRIVER',
              actionType: 'hapus_data',
              title: `Penghapusan Absensi Driver: ${deleteTarget.driverName} (${deleteTarget.date})`,
              description: `Data absensi harian ${deleteTarget.driverName} tanggal ${deleteTarget.date} dihapus dengan konfirmasi password oleh ${currentUser.name}.`,
              userName: currentUser.name,
              userNik: currentUser.nik,
              userRole: currentUser.role,
              timestamp: new Date().toISOString(),
            });
          }
          showNotice(
            `Data absensi ${deleteTarget.driverName} (${formatDateDdMmYyyy(
              deleteTarget.date
            )}) telah dihapus.`
          );
        }}
      />
    </div>
  );
};
