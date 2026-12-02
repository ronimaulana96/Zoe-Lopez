import React, { useState, useMemo, useEffect } from 'react';
import {
  User,
  Vehicle,
  RequestItem,
  DriverSchedule,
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
import { PasswordConfirmDeleteModal } from './PasswordConfirmDeleteModal';
import { PaginationControl } from './PaginationControl';
import {
  Calendar,
  Clock,
  MapPin,
  Car,
  Users,
  Plus,
  Play,
  Flag,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  Search,
  Gauge,
  FileText,
  X,
  CalendarClock,
  CalendarOff,
  UserCheck,
  Navigation,
  Lock,
} from 'lucide-react';

const NO_SCHEDULE_DESTINATION = 'Belum Ada Jadwal Antar / Jemput';
const NO_SCHEDULE_PURPOSE =
  'Belum ada jadwal antar maupun jemput (Standby menunggu arahan HRGA)';

const ONGOING_DUTY_DEFAULT_DESTINATION = 'Masih Dalam Penugasan Operasional';
const ONGOING_DUTY_DEFAULT_PURPOSE =
  'Masih bertugas — Lanjutan tugas operasional sebelumnya (Belum kembali / Tidak standby)';

const ONGOING_DUTY_PRESETS = [
  'Masih bertugas — Lanjutan tugas operasional sebelumnya (Belum kembali ke kantor)',
  'Masih bertugas dinas luar kota / menginap',
  'Masih dalam penugasan operasional penuh (Tidak standby di kantor)',
  'Menunggu kepulangan dari tugas hari sebelumnya',
];

interface DriverScheduleViewProps {
  currentUser: User;
  allUsers: User[];
  allVehicles: Vehicle[];
  allRequests: RequestItem[];
  driverSchedules: DriverSchedule[];
  onSaveSchedule: (schedule: DriverSchedule) => Promise<void>;
  onDeleteSchedule: (scheduleId: string) => void;
  onStartDirectDriverTrip: (params: DirectDriverTripParams) => Promise<RequestItem>;
  onUpdateTripTracking: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void>;
  onOpenRequestDetail?: (req: RequestItem) => void;
}

function getWibDateString(offsetDays = 0): string {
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

function formatWibDateShort(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

function formatSystemTimeWib(isoStr?: string): string {
  if (!isoStr) return '-';
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(isoStr)) + ' WIB'
    );
  } catch {
    return isoStr;
  }
}

export const DriverScheduleView: React.FC<DriverScheduleViewProps> = ({
  currentUser,
  allUsers,
  allVehicles,
  allRequests,
  driverSchedules,
  onSaveSchedule,
  onDeleteSchedule,
  onStartDirectDriverTrip,
  onUpdateTripTracking,
  onOpenRequestDetail,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);

  const todayWib = useMemo(() => getWibDateString(0), []);
  const tomorrowWib = useMemo(() => getWibDateString(1), []);

  // Live system clock for automatic departure/return time transparency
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

  // Filter states for Shared Admin Daily Table
  const [dayTab, setDayTab] = useState<'today' | 'tomorrow' | 'upcoming' | 'all'>('today');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'has_task' | 'ongoing_duty' | 'no_schedule'
  >('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isQuickSavingNoSchedule, setIsQuickSavingNoSchedule] = useState<string | null>(null);
  const [adminBoardNotice, setAdminBoardNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modal state (Admin manages shared daily schedule; Driver creates/edits ONLY their own self-schedule)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formRoleTarget, setFormRoleTarget] = useState<'admin' | 'driver'>('admin');
  const [editingSchedule, setEditingSchedule] = useState<DriverSchedule | null>(null);
  const [formDriverId, setFormDriverId] = useState('');
  const [formDate, setFormDate] = useState(todayWib);
  const [formPlannedTime, setFormPlannedTime] = useState('08:00');
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formTripType, setFormTripType] = useState<'Dalam Kota' | 'Luar Kota'>('Dalam Kota');
  const [formDestination, setFormDestination] = useState('');
  const [formPurpose, setFormPurpose] = useState('');
  const [formPassengersInfo, setFormPassengersInfo] = useState('');
  const [formPassengersCount, setFormPassengersCount] = useState<number>(1);
  const [formNotes, setFormNotes] = useState('');
  const [formStatus, setFormStatus] = useState<DriverSchedule['status']>('scheduled');
  const [formStartKmNow, setFormStartKmNow] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);

  // Admin Delete Confirmation state (NEVER available to Driver)
  const [scheduleToDelete, setScheduleToDelete] = useState<DriverSchedule | null>(null);

  // Driver 1-Click Start / Finish states for Self-Schedules
  const [startKmInputs, setStartKmInputs] = useState<Record<string, string>>({});
  const [endKmInputs, setEndKmInputs] = useState<Record<string, string>>({});
  const [driverNoteInputs, setDriverNoteInputs] = useState<Record<string, string>>({});
  const [selectedVehicleOverrides, setSelectedVehicleOverrides] = useState<Record<string, string>>({});
  const [busyScheduleId, setBusyScheduleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ id: string; type: 'error' | 'success'; text: string } | null>(null);

  const driverUsers = useMemo(
    () => allUsers.filter((u) => u.isActive && isDriverUser(u)),
    [allUsers]
  );

  // 1) Shared Admin Daily Schedule Board (Visible to ALL Drivers as Read-Only Table, Managed by Admin)
  const adminBoardSchedules = useMemo(() => {
    return driverSchedules
      .filter((s) => (s.createdByRole ?? 'admin') === 'admin')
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

  const boardCounts = useMemo(() => {
    const todayAll = adminBoardSchedules.filter(
      (s) => s.date === todayWib && s.status !== 'cancelled'
    );
    const tomorrowAll = adminBoardSchedules.filter(
      (s) => s.date === tomorrowWib && s.status !== 'cancelled'
    );
    const todayTasks = todayAll.filter((s) => s.status !== 'no_schedule').length;
    const todayNoSchedule = todayAll.filter((s) => s.status === 'no_schedule').length;
    const tomorrowTasks = tomorrowAll.filter((s) => s.status !== 'no_schedule').length;
    const tomorrowNoSchedule = tomorrowAll.filter((s) => s.status === 'no_schedule').length;
    const inProgress = adminBoardSchedules.filter((s) => s.status === 'in_progress').length;
    const completed = adminBoardSchedules.filter((s) => s.status === 'completed').length;
    return {
      today: todayAll.length,
      todayTasks,
      todayNoSchedule,
      tomorrow: tomorrowAll.length,
      tomorrowTasks,
      tomorrowNoSchedule,
      inProgress,
      completed,
      total: adminBoardSchedules.length,
    };
  }, [adminBoardSchedules, todayWib, tomorrowWib]);

  // Drivers who have NOT yet been given a schedule or "Belum Ada Jadwal" on the selected day (Hari Ini / Besok)
  const activeTargetDate = dayTab === 'tomorrow' ? tomorrowWib : todayWib;
  const unscheduledDriversForSelectedDay = useMemo(() => {
    if (dayTab !== 'today' && dayTab !== 'tomorrow') return [];
    const targetDate = dayTab === 'tomorrow' ? tomorrowWib : todayWib;
    const existingOnDate = adminBoardSchedules.filter(
      (s) => s.date === targetDate && s.status !== 'cancelled'
    );
    const scheduledIds = new Set(existingOnDate.map((s) => s.driverId));
    const scheduledNiks = new Set(existingOnDate.map((s) => s.driverNik));
    return driverUsers.filter(
      (drv) => !scheduledIds.has(drv.id) && !scheduledNiks.has(drv.nik)
    );
  }, [dayTab, todayWib, tomorrowWib, adminBoardSchedules, driverUsers]);

  const filteredAdminBoard = useMemo(() => {
    return adminBoardSchedules.filter((s) => {
      if (!isAdmin && s.status === 'cancelled') return false;
      if (dayTab === 'today' && s.date !== todayWib) return false;
      if (dayTab === 'tomorrow' && s.date !== tomorrowWib) return false;
      if (dayTab === 'upcoming' && s.date < todayWib) return false;

      if (driverFilter !== 'all' && s.driverId !== driverFilter) {
        return false;
      }

      if (statusFilter === 'has_task' && s.status === 'no_schedule') {
        return false;
      }
      if (statusFilter === 'ongoing_duty' && s.status !== 'ongoing_duty') {
        return false;
      }
      if (statusFilter === 'no_schedule' && s.status !== 'no_schedule') {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          s.destination.toLowerCase().includes(q) ||
          s.purpose.toLowerCase().includes(q) ||
          s.driverName.toLowerCase().includes(q) ||
          s.plateNumber.toLowerCase().includes(q) ||
          s.vehicleName.toLowerCase().includes(q) ||
          (s.status === 'no_schedule' && 'belum ada jadwal standby'.includes(q)) ||
          (s.status === 'ongoing_duty' && 'masih bertugas tugas lanjutan sedang bertugas'.includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [
    adminBoardSchedules,
    isAdmin,
    dayTab,
    todayWib,
    tomorrowWib,
    driverFilter,
    statusFilter,
    searchQuery,
  ]);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  // Reset page when schedule filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [dayTab, driverFilter, statusFilter, searchQuery]);

  const paginatedAdminBoard = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAdminBoard.slice(start, start + pageSize);
  }, [filteredAdminBoard, currentPage, pageSize]);

  // 2) Driver Self-Schedules (Created by Drivers themselves — with 1-Click Start Trip)
  const selfSchedules = useMemo(() => {
    const list = driverSchedules.filter((s) => s.createdByRole === 'driver');
    if (isAdmin) {
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return list
      .filter((s) => s.driverId === currentUser.id || s.driverNik === currentUser.nik)
      .sort((a, b) => {
        if (a.status === 'scheduled' && b.status !== 'scheduled') return -1;
        if (a.status !== 'scheduled' && b.status === 'scheduled') return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [driverSchedules, isAdmin, currentUser.id, currentUser.nik]);

  // Check if current driver already has an active trip running
  const myActiveTrip = useMemo(() => {
    if (!isDriver) return null;
    return findActiveDriverTrip(allRequests, currentUser);
  }, [allRequests, isDriver, currentUser]);

  // Check if the driver selected in the modal already has an active trip running
  const modalTargetDriver = useMemo(() => {
    if (formRoleTarget === 'driver' && !isAdmin) return currentUser;
    return (
      driverUsers.find((u) => u.id === formDriverId) ||
      allUsers.find((u) => u.id === formDriverId) ||
      null
    );
  }, [formRoleTarget, isAdmin, currentUser, driverUsers, allUsers, formDriverId]);

  const modalDriverActiveTrip = useMemo(() => {
    if (!modalTargetDriver) return null;
    return findActiveDriverTrip(
      allRequests,
      modalTargetDriver,
      editingSchedule?.linkedRequestId
    );
  }, [allRequests, modalTargetDriver, editingSchedule?.linkedRequestId]);

  // Open modal for Admin (shared daily schedule) or Driver (personal self-schedule)
  const openCreateModal = (
    mode: 'admin' | 'driver',
    preset?: {
      driverId?: string;
      date?: string;
      initialStatus?: 'scheduled' | 'no_schedule' | 'ongoing_duty';
    }
  ) => {
    if (mode === 'admin' && !isAdmin) return;
    const targetInitialStatus =
      mode === 'admin' && preset?.initialStatus ? preset.initialStatus : 'scheduled';
    const defaultDriver =
      mode === 'driver'
        ? currentUser
        : (preset?.driverId
            ? driverUsers.find((u) => u.id === preset.driverId)
            : unscheduledDriversForSelectedDay[0]) || driverUsers[0];
    const defaultVehicle = allVehicles.find((v) => v.status === 'Tersedia') || allVehicles[0];
    const drvActive =
      defaultDriver ? findActiveDriverTrip(allRequests, defaultDriver) : null;
    const activeVehId =
      drvActive?.details.type === 'kendaraan' ? drvActive.details.data.vehicleId : undefined;
    const activeDest =
      drvActive?.details.type === 'kendaraan' ? drvActive.details.data.destination : undefined;

    setEditingSchedule(null);
    setFormRoleTarget(mode);
    setFormDriverId(defaultDriver?.id || '');
    setFormDate(preset?.date || (dayTab === 'tomorrow' ? tomorrowWib : todayWib));
    setFormPlannedTime(
      targetInitialStatus === 'no_schedule' || targetInitialStatus === 'ongoing_duty'
        ? ''
        : '08:00'
    );
    setFormVehicleId(
      targetInitialStatus === 'no_schedule'
        ? ''
        : targetInitialStatus === 'ongoing_duty'
        ? activeVehId || ''
        : defaultVehicle?.id || ''
    );
    setFormTripType(
      drvActive?.details.type === 'kendaraan' &&
        drvActive.details.data.tripType === 'Luar Kota' &&
        targetInitialStatus === 'ongoing_duty'
        ? 'Luar Kota'
        : 'Dalam Kota'
    );
    setFormDestination(
      targetInitialStatus === 'ongoing_duty' && activeDest
        ? `Lanjutan Tugas: ${activeDest}`
        : ''
    );
    setFormPurpose(
      targetInitialStatus === 'ongoing_duty' ? ONGOING_DUTY_DEFAULT_PURPOSE : ''
    );
    setFormPassengersInfo('');
    setFormPassengersCount(1);
    setFormNotes('');
    setFormStatus(targetInitialStatus);
    setFormStartKmNow('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (
    sch: DriverSchedule,
    overrideStatus?: 'scheduled' | 'no_schedule' | 'ongoing_duty'
  ) => {
    const isSelf = sch.createdByRole === 'driver';
    // Drivers can NEVER edit Admin schedules!
    if (
      !isAdmin &&
      (!isSelf || (sch.driverId !== currentUser.id && sch.driverNik !== currentUser.nik))
    ) {
      return;
    }
    const nextStatus = overrideStatus || sch.status;
    const defaultVehicle = allVehicles.find((v) => v.status === 'Tersedia') || allVehicles[0];
    const wasNoSchedule = sch.status === 'no_schedule';
    const wasOngoingDuty = sch.status === 'ongoing_duty';

    setEditingSchedule(sch);
    setFormRoleTarget(isSelf ? 'driver' : 'admin');
    setFormDriverId(sch.driverId);
    setFormDate(sch.date);
    setFormPlannedTime(
      nextStatus === 'no_schedule' || nextStatus === 'ongoing_duty'
        ? sch.plannedTime || ''
        : sch.plannedTime || '08:00'
    );
    setFormVehicleId(
      nextStatus === 'no_schedule' || nextStatus === 'ongoing_duty'
        ? sch.vehicleId || ''
        : sch.vehicleId || defaultVehicle?.id || ''
    );
    setFormTripType(sch.tripType === 'Luar Kota' ? 'Luar Kota' : 'Dalam Kota');
    setFormDestination(
      nextStatus === 'scheduled' &&
        ((wasNoSchedule && sch.destination === NO_SCHEDULE_DESTINATION) ||
          (wasOngoingDuty && sch.destination === ONGOING_DUTY_DEFAULT_DESTINATION))
        ? ''
        : wasNoSchedule && sch.destination === NO_SCHEDULE_DESTINATION
        ? ''
        : sch.destination
    );
    setFormPurpose(
      nextStatus === 'scheduled' &&
        ((wasNoSchedule && sch.purpose === NO_SCHEDULE_PURPOSE) ||
          (wasOngoingDuty && sch.purpose === ONGOING_DUTY_DEFAULT_PURPOSE))
        ? ''
        : wasNoSchedule && sch.purpose === NO_SCHEDULE_PURPOSE
        ? ''
        : sch.purpose
    );
    setFormPassengersInfo(sch.passengersInfo || '');
    setFormPassengersCount(sch.passengersCount || 1);
    setFormNotes(sch.notes || '');
    setFormStatus(nextStatus);
    setFormStartKmNow('');
    setFormError(null);
    setIsFormOpen(true);
  };

  // Quick 1-click Admin action: Set single unscheduled driver to "Masih Bertugas" (auto-copies active trip if any)
  const handleQuickSetDriverOngoingDuty = async (drv: User, targetDate: string) => {
    if (!isAdmin) return;
    setAdminBoardNotice(null);
    setIsQuickSavingNoSchedule(`ongoing-${drv.id}`);
    try {
      const nowIso = new Date().toISOString();
      const drvActive = findActiveDriverTrip(allRequests, drv);
      const activeDetails =
        drvActive?.details.type === 'kendaraan' ? drvActive.details.data : undefined;
      const activeVeh = activeDetails?.vehicleId
        ? allVehicles.find((v) => v.id === activeDetails.vehicleId)
        : undefined;
      const activeDest = activeDetails?.destination || '';
      const activePlate = activeDetails?.plateNumber || '';
      const activeVehName = activeDetails?.vehicleName || '';

      const payload: DriverSchedule = {
        id: `drv-sch-ongoing-${drv.id}-${targetDate}-${Date.now()}`,
        driverId: drv.id,
        driverNik: drv.nik,
        driverName: drv.name,
        driverDepartment: drv.department,
        date: targetDate,
        destination: activeDest
          ? `Lanjutan Tugas: ${activeDest}`
          : ONGOING_DUTY_DEFAULT_DESTINATION,
        purpose: ONGOING_DUTY_DEFAULT_PURPOSE,
        tripType: activeDetails?.tripType || '-',
        vehicleId: activeVeh?.id || '',
        vehicleName: activeVeh?.name || activeVehName || 'Sesuai Tugas Aktif',
        plateNumber: activeVeh?.plateNumber || activePlate || '-',
        status: 'ongoing_duty',
        createdBy: currentUser.name,
        createdByRole: 'admin',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await onSaveSchedule(payload);
      setAdminBoardNotice({
        type: 'success',
        text: `Driver ${drv.name} pada ${formatWibDateShort(targetDate)} diatur ke status "Masih Bertugas (Tugas Lanjutan)".`,
      });
    } catch (err) {
      console.error(err);
      setAdminBoardNotice({
        type: 'error',
        text: 'Gagal menyimpan pengaturan Masih Bertugas.',
      });
    } finally {
      setIsQuickSavingNoSchedule(null);
    }
  };

  // Quick 1-click Admin action: Set single unscheduled driver to "Belum Ada Jadwal"
  const handleQuickSetDriverNoSchedule = async (drv: User, targetDate: string) => {
    if (!isAdmin) return;
    setAdminBoardNotice(null);
    setIsQuickSavingNoSchedule(drv.id);
    try {
      const nowIso = new Date().toISOString();
      const payload: DriverSchedule = {
        id: `drv-sch-nosch-${drv.id}-${targetDate}-${Date.now()}`,
        driverId: drv.id,
        driverNik: drv.nik,
        driverName: drv.name,
        driverDepartment: drv.department,
        date: targetDate,
        destination: NO_SCHEDULE_DESTINATION,
        purpose: NO_SCHEDULE_PURPOSE,
        tripType: '-',
        vehicleId: '',
        vehicleName: 'Menyesuaikan / Standby',
        plateNumber: '-',
        status: 'no_schedule',
        createdBy: currentUser.name,
        createdByRole: 'admin',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await onSaveSchedule(payload);
      setAdminBoardNotice({
        type: 'success',
        text: `Driver ${drv.name} pada ${formatWibDateShort(targetDate)} berhasil diatur ke status "Belum Ada Jadwal".`,
      });
    } catch (err) {
      console.error(err);
      setAdminBoardNotice({
        type: 'error',
        text: 'Gagal menyimpan pengaturan Belum Ada Jadwal.',
      });
    } finally {
      setIsQuickSavingNoSchedule(null);
    }
  };

  // Quick 1-click Bulk Admin action: Set ALL remaining unscheduled drivers on Today/Tomorrow to "Belum Ada Jadwal"
  const handleBulkSetRemainingNoSchedule = async () => {
    if (!isAdmin || unscheduledDriversForSelectedDay.length === 0) return;
    const targetDate = activeTargetDate;
    const listToSet = [...unscheduledDriversForSelectedDay];
    setAdminBoardNotice(null);
    setIsQuickSavingNoSchedule('bulk');
    try {
      const baseTs = Date.now();
      const nowIso = new Date().toISOString();
      for (let i = 0; i < listToSet.length; i++) {
        const drv = listToSet[i];
        const payload: DriverSchedule = {
          id: `drv-sch-nosch-${drv.id}-${targetDate}-${baseTs + i}`,
          driverId: drv.id,
          driverNik: drv.nik,
          driverName: drv.name,
          driverDepartment: drv.department,
          date: targetDate,
          destination: NO_SCHEDULE_DESTINATION,
          purpose: NO_SCHEDULE_PURPOSE,
          tripType: '-',
          vehicleId: '',
          vehicleName: 'Menyesuaikan / Standby',
          plateNumber: '-',
          status: 'no_schedule',
          createdBy: currentUser.name,
          createdByRole: 'admin',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await onSaveSchedule(payload);
      }
      setAdminBoardNotice({
        type: 'success',
        text: `${listToSet.length} driver yang belum memiliki jadwal antar/jemput pada ${formatWibDateShort(targetDate)} berhasil diatur ke "Belum Ada Jadwal".`,
      });
    } catch (err) {
      console.error(err);
      setAdminBoardNotice({
        type: 'error',
        text: 'Gagal mengatur status Belum Ada Jadwal secara massal.',
      });
    } finally {
      setIsQuickSavingNoSchedule(null);
    }
  };

  // Quick Admin action: Convert an existing 'scheduled' row into 'no_schedule'
  const handleConvertRowToNoSchedule = async (sch: DriverSchedule) => {
    if (!isAdmin || sch.status !== 'scheduled') return;
    setAdminBoardNotice(null);
    setIsQuickSavingNoSchedule(sch.id);
    try {
      const nowIso = new Date().toISOString();
      const updated: DriverSchedule = {
        ...sch,
        plannedTime: undefined,
        destination: NO_SCHEDULE_DESTINATION,
        purpose: NO_SCHEDULE_PURPOSE,
        passengersInfo: undefined,
        passengersCount: undefined,
        tripType: '-',
        vehicleId: '',
        vehicleName: 'Menyesuaikan / Standby',
        plateNumber: '-',
        status: 'no_schedule',
        updatedAt: nowIso,
      };
      await onSaveSchedule(updated);
      setAdminBoardNotice({
        type: 'success',
        text: `Status jadwal ${sch.driverName} (${formatWibDateShort(sch.date)}) diubah menjadi "Belum Ada Jadwal".`,
      });
    } catch (err) {
      console.error(err);
      setAdminBoardNotice({
        type: 'error',
        text: 'Gagal mengubah jadwal menjadi Belum Ada Jadwal.',
      });
    } finally {
      setIsQuickSavingNoSchedule(null);
    }
  };

  const handleSaveModal = async (startImmediately: boolean) => {
    setFormError(null);

    const drv =
      formRoleTarget === 'driver' && !isAdmin
        ? currentUser
        : driverUsers.find((u) => u.id === formDriverId) ||
          allUsers.find((u) => u.id === formDriverId);

    if (!drv) {
      setFormError('Pilih driver yang bertugas terlebih dahulu.');
      return;
    }
    if (!formDate) {
      setFormError('Tanggal jadwal wajib diisi.');
      return;
    }

    const isNoScheduleMode =
      formRoleTarget === 'admin' && !startImmediately && formStatus === 'no_schedule';
    const isOngoingDutyMode =
      formRoleTarget === 'admin' && !startImmediately && formStatus === 'ongoing_duty';
    const isFlexibleAdminMode = isNoScheduleMode || isOngoingDutyMode;

    const vhc = formVehicleId ? allVehicles.find((v) => v.id === formVehicleId) : undefined;
    if (!isFlexibleAdminMode && !vhc) {
      setFormError('Pilih unit kendaraan yang digunakan.');
      return;
    }
    if (!isFlexibleAdminMode && !formDestination.trim()) {
      setFormError(
        'Tujuan / rute perjalanan wajib diisi (atau pilih "Masih Bertugas" / "Belum Ada Jadwal").'
      );
      return;
    }

    const targetActiveTrip = findActiveDriverTrip(
      allRequests,
      drv,
      editingSchedule?.linkedRequestId
    );

    if (
      !startImmediately &&
      isAdmin &&
      editingSchedule &&
      formStatus === 'in_progress' &&
      targetActiveTrip
    ) {
      setFormError(formatActiveTripLockMessage(targetActiveTrip, `Driver ${drv.name}`));
      return;
    }

    let validatedStartKm = 0;
    if (startImmediately) {
      const blockingForModal = targetActiveTrip || (!isAdmin ? myActiveTrip : null);
      if (blockingForModal) {
        const label =
          drv.id === currentUser.id ? 'Anda' : `Driver ${drv.name}`;
        setFormError(formatActiveTripLockMessage(blockingForModal, label));
        return;
      }
      const kmCheck = validateStartOdometer(formStartKmNow);
      if (!kmCheck.valid) {
        setFormError(kmCheck.error);
        return;
      }
      validatedStartKm = kmCheck.km;
    }

    setIsSavingForm(true);
    try {
      const nowIso = new Date().toISOString();
      const scheduleId =
        editingSchedule?.id ||
        (formRoleTarget === 'driver' ? `drv-self-${Date.now()}` : `drv-sch-${Date.now()}`);

      const purposeClean = isNoScheduleMode
        ? formPurpose.trim() || NO_SCHEDULE_PURPOSE
        : isOngoingDutyMode
        ? formPurpose.trim() || ONGOING_DUTY_DEFAULT_PURPOSE
        : formPurpose.trim() || 'Tugas Operasional Driver PT Seikou Seat Cover';

      const destinationClean = isNoScheduleMode
        ? formDestination.trim() || NO_SCHEDULE_DESTINATION
        : isOngoingDutyMode
        ? formDestination.trim() || ONGOING_DUTY_DEFAULT_DESTINATION
        : formDestination.trim();

      const schedulePayload: DriverSchedule = {
        id: scheduleId,
        driverId: drv.id,
        driverNik: drv.nik,
        driverName: drv.name,
        driverDepartment: drv.department,
        date: formDate,
        plannedTime: formPlannedTime.trim() || undefined,
        destination: destinationClean,
        purpose: purposeClean,
        passengersInfo: isFlexibleAdminMode
          ? undefined
          : formPassengersInfo.trim() || undefined,
        passengersCount: isFlexibleAdminMode
          ? undefined
          : Math.max(1, Number(formPassengersCount) || 1),
        tripType: isNoScheduleMode
          ? '-'
          : isOngoingDutyMode
          ? formTripType || '-'
          : formTripType,
        vehicleId: vhc ? vhc.id : '',
        vehicleName: vhc
          ? vhc.name
          : isOngoingDutyMode
          ? 'Sesuai Tugas Aktif'
          : 'Menyesuaikan / Standby',
        plateNumber: vhc ? vhc.plateNumber : '-',
        notes: formNotes.trim() || undefined,
        status: startImmediately
          ? 'in_progress'
          : isNoScheduleMode
          ? 'no_schedule'
          : isOngoingDutyMode
          ? 'ongoing_duty'
          : editingSchedule
          ? formStatus
          : 'scheduled',
        linkedRequestId: isFlexibleAdminMode ? undefined : editingSchedule?.linkedRequestId,
        linkedTicketNumber: isFlexibleAdminMode ? undefined : editingSchedule?.linkedTicketNumber,
        startedAt: startImmediately ? nowIso : editingSchedule?.startedAt,
        completedAt: editingSchedule?.completedAt,
        startOdometerKm: startImmediately ? validatedStartKm : editingSchedule?.startOdometerKm,
        endOdometerKm: editingSchedule?.endOdometerKm,
        createdBy: editingSchedule?.createdBy || currentUser.name,
        createdByRole: formRoleTarget,
        createdAt: editingSchedule?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await onSaveSchedule(schedulePayload);

      if (startImmediately && vhc) {
        await onStartDirectDriverTrip({
          driver: drv,
          vehicleId: vhc.id,
          destination: destinationClean,
          purpose: purposeClean,
          passengersInfo: formPassengersInfo.trim() || undefined,
          passengersCount: Math.max(1, Number(formPassengersCount) || 1),
          tripType: formTripType,
          startOdometerKm: validatedStartKm,
          driverNotes: formNotes.trim() || undefined,
          scheduleId,
        });
      }

      setIsFormOpen(false);
    } catch (err) {
      console.error(err);
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan jadwal atau memulai perjalanan.'
      );
    } finally {
      setIsSavingForm(false);
    }
  };

  // =========================================================================
  // 1-KLIK MULAI PERJALANAN DARI JADWAL MANDIRI DRIVER
  // =========================================================================
  const handleStartFromSelfSchedule = async (sch: DriverSchedule) => {
    setFeedback(null);

    const scheduleOwnerActive =
      findActiveDriverTrip(
        allRequests,
        { id: sch.driverId, nik: sch.driverNik, name: sch.driverName },
        sch.linkedRequestId
      ) || (!isAdmin ? myActiveTrip : null);

    if (scheduleOwnerActive && scheduleOwnerActive.id !== sch.linkedRequestId) {
      const subjectLabel =
        sch.driverId === currentUser.id || !isAdmin ? 'Anda' : `Driver ${sch.driverName}`;
      setFeedback({
        id: sch.id,
        type: 'error',
        text: formatActiveTripLockMessage(scheduleOwnerActive, subjectLabel),
      });
      return;
    }

    const kmValidation = validateStartOdometer(startKmInputs[sch.id] ?? '');
    if (!kmValidation.valid) {
      setFeedback({
        id: sch.id,
        type: 'error',
        text: kmValidation.error,
      });
      return;
    }

    const chosenVehicleId = selectedVehicleOverrides[sch.id] || sch.vehicleId;
    const chosenVehicle = allVehicles.find((v) => v.id === chosenVehicleId);
    if (!chosenVehicle) {
      setFeedback({
        id: sch.id,
        type: 'error',
        text: 'Unit kendaraan tidak ditemukan.',
      });
      return;
    }

    const driverObj =
      allUsers.find((u) => u.id === sch.driverId || u.nik === sch.driverNik) || currentUser;

    setBusyScheduleId(sch.id);
    try {
      const createdReq = await onStartDirectDriverTrip({
        driver: driverObj,
        vehicleId: chosenVehicle.id,
        destination: sch.destination,
        purpose: sch.purpose,
        passengersInfo: sch.passengersInfo || undefined,
        passengersCount: sch.passengersCount || 1,
        tripType: sch.tripType === 'Luar Kota' ? 'Luar Kota' : 'Dalam Kota',
        startOdometerKm: kmValidation.km,
        driverNotes: driverNoteInputs[sch.id]?.trim() || sch.notes,
        scheduleId: sch.id,
      });

      setStartKmInputs((prev) => ({ ...prev, [sch.id]: '' }));
      setDriverNoteInputs((prev) => ({ ...prev, [sch.id]: '' }));
      setFeedback({
        id: sch.id,
        type: 'success',
        text: `Perjalanan dimulai dalam 1 klik (${createdReq.ticketNumber})! Jam berangkat tercatat otomatis mengikuti sistem & KM Awal ${kmValidation.formatted}.`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({
        id: sch.id,
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memulai perjalanan. Silakan coba kembali.',
      });
    } finally {
      setBusyScheduleId(null);
    }
  };

  // =========================================================================
  // SELESAIKAN PERJALANAN DARI KARTU JADWAL MANDIRI (JAM KEMBALI OTOMATIS SISTEM)
  // =========================================================================
  const handleCompleteFromSelfSchedule = async (sch: DriverSchedule) => {
    setFeedback(null);
    const linkedReq = allRequests.find(
      (r) =>
        r.id === sch.linkedRequestId ||
        (r.details.type === 'kendaraan' && r.details.data.scheduleId === sch.id)
    );

    if (!linkedReq || linkedReq.details.type !== 'kendaraan') {
      setFeedback({
        id: sch.id,
        type: 'error',
        text: 'Data perjalanan aktif tidak ditemukan.',
      });
      return;
    }

    const prevTracking = linkedReq.details.data.tripTracking;
    const startKm = getStartOdometerKm(prevTracking) ?? sch.startOdometerKm ?? null;
    const endValidation = validateEndOdometer(endKmInputs[sch.id] ?? '', startKm);

    if (!endValidation.valid) {
      setFeedback({
        id: sch.id,
        type: 'error',
        text: endValidation.error,
      });
      return;
    }

    setBusyScheduleId(sch.id);
    try {
      const note = driverNoteInputs[sch.id]?.trim() || undefined;
      const completeLoc = await captureCurrentGpsPosition(
        { name: currentUser.name, nik: currentUser.nik },
        { odometerKm: endValidation.formatted, note, isDestination: true }
      );
      const completedAtIso = new Date().toISOString();

      const updatedTracking: DriverTripTracking = {
        ...prevTracking,
        status: 'completed',
        completedAt: completedAtIso,
        endOdometerKm: endValidation.km,
        totalDistanceKm: endValidation.distanceKm,
        completeLocation: completeLoc,
        driverNotes: note || prevTracking?.driverNotes,
      };

      await onUpdateTripTracking(
        linkedReq.id,
        updatedTracking,
        linkedReq.details.data.vehicleId,
        'Tersedia'
      );

      setEndKmInputs((prev) => ({ ...prev, [sch.id]: '' }));
      setDriverNoteInputs((prev) => ({ ...prev, [sch.id]: '' }));
      setFeedback({
        id: sch.id,
        type: 'success',
        text: `Perjalanan selesai! Jam kembali dicatat otomatis oleh sistem & KM Akhir ${endValidation.formatted}.`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({
        id: sch.id,
        type: 'error',
        text: 'Gagal menyelesaikan perjalanan. Silakan coba lagi.',
      });
    } finally {
      setBusyScheduleId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Driver Active Trip Alert Banner: Remind driver to complete current active trip */}
      {isDriver && myActiveTrip && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-400 text-slate-950 border-2 border-amber-500 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-slate-950 text-amber-300 flex items-center justify-center shrink-0 shadow-sm">
              <Car className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-slate-950" />
                <span>PERJALANAN SEDANG AKTIF (BELUM DISELESAIKAN)</span>
              </div>
              <div className="text-base sm:text-lg font-black text-slate-950 mt-0.5">
                {myActiveTrip.details.type === 'kendaraan' ? myActiveTrip.details.data.destination : 'Tugas Dinas'}
              </div>
              <div className="text-xs text-slate-900 font-semibold mt-0.5">
                Unit: <strong>{myActiveTrip.details.type === 'kendaraan' ? `${myActiveTrip.details.data.vehicleName} (${myActiveTrip.details.data.plateNumber})` : '-'}</strong>
                {' · '}
                KM Awal:{' '}
                <strong>
                  {myActiveTrip.details.type === 'kendaraan' && myActiveTrip.details.data.tripTracking?.startOdometerKm
                    ? `${myActiveTrip.details.data.tripTracking.startOdometerKm} KM`
                    : '-'}
                </strong>
              </div>
            </div>
          </div>
          {onOpenRequestDetail && (
            <button
              type="button"
              onClick={() => onOpenRequestDetail(myActiveTrip)}
              className="px-5 py-3 rounded-xl bg-slate-950 hover:bg-slate-900 text-white font-black text-xs sm:text-sm shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95 flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Selesaikan Perjalanan (Input KM Akhir)</span>
            </button>
          )}
        </div>
      )}

      {/* Header Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0B2545] text-white flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                {isAdmin
                  ? 'Pengaturan Tabel Jadwal Harian Seluruh Driver'
                  : 'Jadwal Tugas Harian Driver (Dikelola Admin HRGA)'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                {isAdmin
                  ? 'Atur jadwal harian masing-masing driver (misal Driver A ke Bandung, Driver B ke Jakarta) untuk ditampilkan dalam bentuk tabel di Dashboard semua driver.'
                  : 'Lihat daftar tugas yang telah diatur oleh Admin HRGA. Jalankan tugas yang dijadwalkan dan pastikan selalu menyelesaikan perjalanan setelah tiba di tujuan.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Waktu Sistem:</span>
              <span className="font-mono font-semibold text-slate-900">{liveClockStr}</span>
            </div>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => openCreateModal('admin', { initialStatus: 'no_schedule' })}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <CalendarOff className="w-4 h-4 text-slate-600" />
                  <span>Atur Belum Ada Jadwal</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('admin', { initialStatus: 'scheduled' })}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B2545] hover:bg-[#071930] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Jadwal Harian Driver</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs font-medium text-slate-500">Jadwal Hari Ini (Semua Driver)</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono text-slate-900">{boardCounts.today}</span>
              <span className="text-[11px] font-mono text-slate-500">{todayWib}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Tugas: <span className="font-mono font-semibold text-slate-800">{boardCounts.todayTasks}</span>
              {' · '}
              Belum Ada Jadwal:{' '}
              <span className="font-mono font-semibold text-slate-700">{boardCounts.todayNoSchedule}</span>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs font-medium text-slate-500">Jadwal Besok (Semua Driver)</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono text-blue-700">{boardCounts.tomorrow}</span>
              <span className="text-[11px] font-mono text-slate-500">{tomorrowWib}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Tugas: <span className="font-mono font-semibold text-blue-700">{boardCounts.tomorrowTasks}</span>
              {' · '}
              Belum Ada Jadwal:{' '}
              <span className="font-mono font-semibold text-slate-700">{boardCounts.tomorrowNoSchedule}</span>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs font-medium text-slate-500">Sedang di Jalan</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono text-amber-600">{boardCounts.inProgress}</span>
              <span className="text-[11px] text-amber-700 font-medium">Aktif</span>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-xs font-medium text-slate-500">
              {isAdmin ? 'Jadwal Mandiri Driver' : 'Tugas Saya Hari Ini'}
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono text-emerald-700">
                {isAdmin
                  ? selfSchedules.length
                  : driverSchedules.filter(
                      (s) =>
                        s.date === todayWib &&
                        (s.driverId === currentUser.id || s.driverNik === currentUser.nik) &&
                        s.status !== 'no_schedule'
                    ).length}
              </span>
              <span className="text-[11px] text-emerald-700 font-medium">
                {isAdmin ? 'Khusus Admin' : 'Ditugaskan'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          BAGIAN 1: TABEL JADWAL HARIAN SELURUH DRIVER (OLEH ADMIN HRGA)
          Read-only murni untuk Driver; dapat ditambah/diedit/dihapus oleh Admin.
         ===================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Tabel Jadwal Harian Seluruh Driver (Oleh Admin HRGA)
              </h3>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <span>·</span>
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Hanya Lihat — Tidak Dapat Diubah Driver</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh driver dapat melihat tujuan tugas maupun status standby (Belum Ada Jadwal) rekan driver lainnya pada tabel ini.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {[
                { id: 'today', label: `Hari Ini (${boardCounts.today})` },
                { id: 'tomorrow', label: `Besok (${boardCounts.tomorrow})` },
                { id: 'upcoming', label: 'Mendatang' },
                { id: 'all', label: `Semua (${boardCounts.total})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDayTab(tab.id as typeof dayTab)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    dayTab === tab.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">Semua Driver ({driverUsers.length})</option>
              {driverUsers.map((drv) => (
                <option key={drv.id} value={drv.id}>
                  {drv.name} ({drv.nik})
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | 'has_task' | 'ongoing_duty' | 'no_schedule'
                )
              }
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">Semua Status</option>
              <option value="has_task">Ada Tugas / Masih Bertugas</option>
              <option value="ongoing_duty">Masih Bertugas (Tugas Lanjutan)</option>
              <option value="no_schedule">Belum Ada Jadwal (Standby)</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tujuan, driver, nopol..."
                className="w-48 pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Admin Notice Banner */}
        {isAdmin && adminBoardNotice && (
          <div
            className={`px-4 sm:px-5 py-3 border-b text-xs flex items-center justify-between gap-3 ${
              adminBoardNotice.type === 'success'
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {adminBoardNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{adminBoardNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setAdminBoardNotice(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Quick Unscheduled Drivers Bar (Admin Only on Hari Ini / Besok) */}
        {isAdmin &&
          (dayTab === 'today' || dayTab === 'tomorrow') &&
          unscheduledDriversForSelectedDay.length > 0 && (
            <div className="p-4 sm:px-5 bg-slate-50/90 border-b border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>
                      {unscheduledDriversForSelectedDay.length} dari {driverUsers.length} Driver Belum Diatur Status Jadwalnya untuk{' '}
                      {dayTab === 'tomorrow' ? 'Besok' : 'Hari Ini'} (
                      {formatWibDateShort(activeTargetDate)})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Pilih <strong>Belum Ada Jadwal</strong> jika kosong/standby, <strong>Masih Bertugas</strong> jika masih sibuk dengan tugas lanjutan/menginap, atau <strong>+ Isi Tugas</strong> jika sudah ada tujuan baru.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isQuickSavingNoSchedule !== null}
                  onClick={handleBulkSetRemainingNoSchedule}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  <CalendarOff className="w-3.5 h-3.5 text-slate-300" />
                  <span>
                    {isQuickSavingNoSchedule === 'bulk'
                      ? 'Menyimpan...'
                      : `Set Semua "Belum Ada Jadwal" (${unscheduledDriversForSelectedDay.length} Driver)`}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {unscheduledDriversForSelectedDay.map((drv) => {
                  const drvActiveNow = findActiveDriverTrip(allRequests, drv);
                  const activeNowDest =
                    drvActiveNow?.details.type === 'kendaraan'
                      ? drvActiveNow.details.data.destination
                      : null;
                  return (
                    <div
                      key={drv.id}
                      className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                    >
                      <span className="font-bold text-slate-800">{drv.name}</span>
                      {activeNowDest && (
                        <span className="text-[11px] text-amber-700 font-medium">
                          (Aktif: {activeNowDest})
                        </span>
                      )}
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        disabled={isQuickSavingNoSchedule !== null}
                        onClick={() => handleQuickSetDriverOngoingDuty(drv, activeTargetDate)}
                        className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        {isQuickSavingNoSchedule === `ongoing-${drv.id}`
                          ? 'Menyimpan...'
                          : 'Masih Bertugas'}
                      </button>
                      <span className="text-slate-300">/</span>
                      <button
                        type="button"
                        disabled={isQuickSavingNoSchedule !== null}
                        onClick={() => handleQuickSetDriverNoSchedule(drv, activeTargetDate)}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        {isQuickSavingNoSchedule === drv.id ? 'Menyimpan...' : 'Belum Ada Jadwal'}
                      </button>
                      <span className="text-slate-300">/</span>
                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal('admin', {
                            driverId: drv.id,
                            date: activeTargetDate,
                            initialStatus: 'scheduled',
                          })
                        }
                        className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
                      >
                        + Isi Tugas
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        <div className="overflow-x-auto">
          {filteredAdminBoard.length === 0 ? (
            <div className="p-10 text-center">
              <Calendar className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-800">
                Belum Ada Jadwal Harian pada Filter Ini
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {isAdmin
                  ? 'Klik "Tambah Jadwal Harian Driver" atau "Atur Belum Ada Jadwal" di atas untuk mengatur status harian seluruh driver.'
                  : 'Belum ada jadwal harian dari Admin HRGA untuk tanggal yang dipilih.'}
              </p>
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
                    Tujuan / Rute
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
                  {isAdmin && (
                    <th scope="col" className="px-4 py-3 text-right font-bold uppercase tracking-wider whitespace-nowrap">
                      Aksi Admin
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedAdminBoard.map((sch, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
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
                        {globalIdx}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="font-semibold text-slate-900">
                          {formatWibDateShort(sch.date)}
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
                              <span>{sch.destination || NO_SCHEDULE_DESTINATION}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 pl-5">
                              Belum ada penugasan antar / jemput
                            </div>
                          </div>
                        ) : isOngoingDuty ? (
                          <div>
                            <div className="font-bold text-indigo-950 flex items-start gap-1.5">
                              <Navigation className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                              <span>{sch.destination || ONGOING_DUTY_DEFAULT_DESTINATION}</span>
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
                        ) : sch.status === 'cancelled' ? (
                          <span className="text-slate-400 font-semibold">Dibatalkan</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
                            <span className="w-2 h-2 rounded-full bg-blue-600" />
                            Terjadwal
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3.5 whitespace-nowrap text-right align-top">
                          <div className="inline-flex items-center gap-1">
                            {isNoSchedule || isOngoingDuty ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(sch, 'scheduled')}
                                title="Isi Jadwal Antar / Jemput Baru untuk Driver Ini"
                                className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 border border-blue-200 rounded-md transition-colors cursor-pointer mr-1"
                              >
                                + Isi Jadwal
                              </button>
                            ) : sch.status === 'scheduled' ? (
                              <button
                                type="button"
                                disabled={isQuickSavingNoSchedule === sch.id}
                                onClick={() => handleConvertRowToNoSchedule(sch)}
                                title="Ubah menjadi Belum Ada Jadwal (Standby)"
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <CalendarOff className="w-4 h-4" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => openEditModal(sch)}
                              title="Edit Pengaturan Jadwal"
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setScheduleToDelete(sch)}
                              title="Hapus Jadwal (Khusus Admin)"
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {filteredAdminBoard.length > 0 && (
            <div className="p-3 bg-slate-50 border-t border-slate-200">
              <PaginationControl
                currentPage={currentPage}
                totalItems={filteredAdminBoard.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                itemName="jadwal driver"
              />
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          BAGIAN 2: JADWAL MANDIRI DRIVER (HANYA DITAMPILKAN KE ADMIN SEBAGAI ARSIP)
          Driver dilarang membuat jadwal mandiri sesuai kebijakan HRGA!
         ===================================================================== */}
      {isAdmin && (
        <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isAdmin
                ? `Daftar Jadwal Mandiri yang Dibuat Driver (${selfSchedules.length})`
                : `Jadwal Mandiri Saya — Siap Mulai Perjalanan 1-Klik (${selfSchedules.length})`}
            </h3>
            <p className="text-xs text-slate-500">
              {isAdmin
                ? 'Rencana perjalanan mandiri yang diatur langsung oleh masing-masing driver.'
                : 'Setiap jadwal yang Anda atur sendiri di sini langsung terhubung dengan tombol Mulai Perjalanan (1-Klik) & waktu otomatis sistem.'}
            </p>
          </div>

          {isDriver && (
            <button
              type="button"
              onClick={() => openCreateModal('driver')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Jadwal Sendiri</span>
            </button>
          )}
        </div>

        {selfSchedules.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
            <Navigation className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-bold text-slate-800">
              Belum Ada Jadwal Mandiri Driver
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {isDriver
                ? 'Klik tombol "Atur Jadwal Sendiri (1-Klik)" untuk membuat rencana perjalanan Anda dan menjalankannya dalam 1 klik.'
                : 'Belum ada jadwal mandiri yang dibuat oleh para driver.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {selfSchedules.map((sch) => {
              const linkedReq = allRequests.find(
                (r) =>
                  r.id === sch.linkedRequestId ||
                  (r.details.type === 'kendaraan' && r.details.data.scheduleId === sch.id)
              );
              const tracking =
                linkedReq?.details.type === 'kendaraan'
                  ? linkedReq.details.data.tripTracking
                  : undefined;

              const chosenVehicleId = selectedVehicleOverrides[sch.id] || sch.vehicleId;
              const assignedVehicle =
                allVehicles.find((v) => v.id === chosenVehicleId) ||
                allVehicles.find((v) => v.id === sch.vehicleId);
              const suggestedKm = assignedVehicle?.currentOdometerKm;

              const canDriverAct =
                (isDriver &&
                  (sch.driverId === currentUser.id || sch.driverNik === currentUser.nik)) ||
                isAdmin;

              const msgForThis = feedback?.id === sch.id ? feedback : null;
              const scheduleDriverActiveTrip =
                sch.status === 'scheduled'
                  ? findActiveDriverTrip(
                      allRequests,
                      { id: sch.driverId, nik: sch.driverNik, name: sch.driverName },
                      sch.linkedRequestId
                    ) || (!isAdmin ? myActiveTrip : null)
                  : null;

              return (
                <div
                  key={sch.id}
                  className={`bg-white rounded-xl border transition-all overflow-hidden ${
                    sch.status === 'in_progress'
                      ? 'border-amber-400 ring-1 ring-amber-200'
                      : sch.status === 'completed'
                      ? 'border-emerald-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900">
                        {formatWibDateShort(sch.date)}
                      </span>
                      {sch.plannedTime && (
                        <span className="text-slate-600 font-mono">
                          · Rencana {sch.plannedTime} WIB
                        </span>
                      )}
                      <span className="text-slate-400">·</span>
                      <span className="font-medium text-slate-700">{sch.tripType}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          sch.status === 'in_progress'
                            ? 'text-amber-700'
                            : sch.status === 'completed'
                            ? 'text-emerald-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {sch.status === 'in_progress'
                          ? 'Sedang Dalam Perjalanan'
                          : sch.status === 'completed'
                          ? 'Perjalanan Selesai'
                          : 'Jadwal Mandiri — Siap 1-Klik'}
                      </span>

                      {sch.status === 'scheduled' && canDriverAct && (
                        <button
                          type="button"
                          onClick={() => openEditModal(sch)}
                          title="Ubah Jadwal Mandiri"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}

                      {/* Delete button STRICTLY ADMIN ONLY — never shown to Drivers */}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setScheduleToDelete(sch)}
                          title="Hapus Jadwal (Khusus Admin)"
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 space-y-2.5">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-sm sm:text-base font-bold text-slate-900">
                            {sch.destination}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-2">
                            <span className="font-semibold text-slate-800">{sch.driverName}</span>
                            <span>·</span>
                            <Car className="w-3.5 h-3.5 text-slate-500" />
                            <span>{sch.vehicleName}</span>
                            <span className="font-mono font-bold text-slate-700">
                              ({sch.plateNumber})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-slate-700 space-y-1 pl-6">
                        <div className="flex items-start gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                          <span>
                            <strong>Keperluan:</strong> {sch.purpose}
                          </span>
                        </div>
                        {(sch.passengersInfo || sch.passengersCount) && (
                          <div className="flex items-start gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                            <span>
                              <strong>Penumpang:</strong>{' '}
                              {sch.passengersInfo
                                ? `${sch.passengersInfo} (${sch.passengersCount || 1} orang)`
                                : `${sch.passengersCount || 1} orang`}
                            </span>
                          </div>
                        )}
                        {sch.notes && (
                          <div className="text-amber-800">
                            <strong>Catatan:</strong> {sch.notes}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-5">
                      {msgForThis && (
                        <div
                          className={`mb-3 p-3 rounded-lg border text-xs flex items-start gap-2 ${
                            msgForThis.type === 'error'
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}
                        >
                          {msgForThis.type === 'error' ? (
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <span>{msgForThis.text}</span>
                        </div>
                      )}

                      {sch.status === 'scheduled' && canDriverAct && (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                              <Navigation className="w-3.5 h-3.5 text-emerald-600" />
                              Mulai Perjalanan (1-Klik)
                            </span>
                            <span className="text-[11px] font-mono text-emerald-700">
                              Jam Otomatis Sistem
                            </span>
                          </div>

                          {scheduleDriverActiveTrip &&
                            scheduleDriverActiveTrip.details.type === 'kendaraan' && (
                              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
                                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                  <span>Terkunci — Perjalanan Sebelumnya Belum Selesai</span>
                                </div>
                                <p className="text-[11px] text-amber-900/90 leading-relaxed">
                                  {sch.driverId === currentUser.id || !isAdmin
                                    ? 'Anda'
                                    : `Driver ${sch.driverName}`}{' '}
                                  masih memiliki perjalanan aktif{' '}
                                  <strong className="font-mono">
                                    {scheduleDriverActiveTrip.ticketNumber}
                                  </strong>{' '}
                                  (
                                  <span className="font-mono">
                                    {scheduleDriverActiveTrip.details.data.plateNumber}
                                  </span>{' '}
                                  ke{' '}
                                  <strong>
                                    {scheduleDriverActiveTrip.details.data.destination}
                                  </strong>
                                  ).
                                </p>
                                {onOpenRequestDetail && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenRequestDetail(scheduleDriverActiveTrip)}
                                    className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                                  >
                                    Buka &amp; Selesaikan Perjalanan Aktif →
                                  </button>
                                )}
                              </div>
                            )}

                          <div>
                            <select
                              value={chosenVehicleId}
                              disabled={Boolean(scheduleDriverActiveTrip)}
                              onChange={(e) =>
                                setSelectedVehicleOverrides((prev) => ({
                                  ...prev,
                                  [sch.id]: e.target.value,
                                }))
                              }
                              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 disabled:bg-slate-100 disabled:opacity-70"
                            >
                              {allVehicles.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.plateNumber} — {v.name} ({v.status})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-semibold text-slate-700">
                                Kilometer Awal Speedometer <span className="text-red-600">*</span>
                              </label>
                              {suggestedKm && !scheduleDriverActiveTrip ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStartKmInputs((prev) => ({
                                      ...prev,
                                      [sch.id]: formatOdometerInput(String(suggestedKm)),
                                    }))
                                  }
                                  className="text-[11px] font-mono text-blue-600 hover:underline cursor-pointer"
                                >
                                  Isi {suggestedKm.toLocaleString('id-ID')} KM
                                </button>
                              ) : null}
                            </div>
                            <div className="relative">
                              <Gauge className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                inputMode="numeric"
                                disabled={Boolean(scheduleDriverActiveTrip)}
                                value={startKmInputs[sch.id] || ''}
                                onChange={(e) =>
                                  setStartKmInputs((prev) => ({
                                    ...prev,
                                    [sch.id]: formatOdometerInput(e.target.value),
                                  }))
                                }
                                placeholder="Contoh: 45.210"
                                className="w-full pl-9 pr-12 py-2 text-sm font-mono font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:opacity-70"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                                KM
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={
                              busyScheduleId === sch.id || Boolean(scheduleDriverActiveTrip)
                            }
                            onClick={() => handleStartFromSelfSchedule(sch)}
                            className={`w-full py-2.5 px-4 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 ${
                              scheduleDriverActiveTrip
                                ? 'bg-slate-400 cursor-not-allowed opacity-80'
                                : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer'
                            }`}
                          >
                            {scheduleDriverActiveTrip ? (
                              <>
                                <Lock className="w-4 h-4" />
                                <span>Selesaikan Perjalanan Aktif Dulu</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-4 h-4 fill-current" />
                                <span>
                                  {busyScheduleId === sch.id
                                    ? 'Memulai Perjalanan...'
                                    : 'Mulai Perjalanan Sekarang (1-Klik)'}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {sch.status === 'in_progress' && (
                        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-amber-900">
                              Perjalanan Sedang Aktif
                            </span>
                            {linkedReq && onOpenRequestDetail && (
                              <button
                                type="button"
                                onClick={() => onOpenRequestDetail(linkedReq)}
                                className="text-xs font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                              >
                                {linkedReq.ticketNumber}
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs bg-white p-2.5 rounded-lg border border-amber-200/80">
                            <div>
                              <div className="text-[10px] text-slate-500">Berangkat (Sistem)</div>
                              <div className="font-mono font-semibold text-slate-900 mt-0.5">
                                {formatSystemTimeWib(tracking?.startedAt || sch.startedAt)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">KM Awal</div>
                              <div className="font-mono font-semibold text-slate-900 mt-0.5">
                                {formatOdometerKm(
                                  getStartOdometerKm(tracking) ?? sch.startOdometerKm
                                )}
                              </div>
                            </div>
                          </div>

                          {canDriverAct && (
                            <>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Kilometer Akhir Saat Tiba <span className="text-red-600">*</span>
                                </label>
                                <div className="relative">
                                  <Gauge className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={endKmInputs[sch.id] || ''}
                                    onChange={(e) =>
                                      setEndKmInputs((prev) => ({
                                        ...prev,
                                        [sch.id]: formatOdometerInput(e.target.value),
                                      }))
                                    }
                                    placeholder="Masukkan KM Akhir..."
                                    className="w-full pl-9 pr-12 py-2 text-sm font-mono font-semibold bg-white border border-amber-300 rounded-lg text-slate-900"
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                                    KM
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={busyScheduleId === sch.id}
                                onClick={() => handleCompleteFromSelfSchedule(sch)}
                                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <Flag className="w-4 h-4" />
                                <span>
                                  {busyScheduleId === sch.id
                                    ? 'Menyimpan...'
                                    : 'Selesaikan Perjalanan (Jam Otomatis)'}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      )}

                      {sch.status === 'completed' && (
                        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2 text-xs">
                          <div className="flex items-center justify-between font-bold text-emerald-900">
                            <span>Rekap Waktu Sistem &amp; KM</span>
                            {linkedReq && onOpenRequestDetail && (
                              <button
                                type="button"
                                onClick={() => onOpenRequestDetail(linkedReq)}
                                className="font-mono text-blue-700 hover:underline cursor-pointer"
                              >
                                {linkedReq.ticketNumber}
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2 bg-white p-2.5 rounded-lg border border-emerald-200/70">
                            <div>
                              <div className="text-[10px] text-slate-500">Berangkat (Sistem)</div>
                              <div className="font-mono font-semibold text-slate-800">
                                {formatSystemTimeWib(tracking?.startedAt || sch.startedAt)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Kembali (Sistem)</div>
                              <div className="font-mono font-semibold text-slate-800">
                                {formatSystemTimeWib(tracking?.completedAt || sch.completedAt)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">KM Awal</div>
                              <div className="font-mono font-semibold text-slate-800">
                                {formatOdometerKm(
                                  getStartOdometerKm(tracking) ?? sch.startOdometerKm
                                )}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">KM Akhir</div>
                              <div className="font-mono font-semibold text-emerald-700">
                                {formatOdometerKm(tracking?.endOdometerKm ?? sch.endOdometerKm)}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* MODAL: ADMIN ATUR JADWAL HARIAN SEMUA DRIVER / DRIVER ATUR JADWAL MANDIRI */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  {formRoleTarget === 'admin'
                    ? editingSchedule
                      ? 'Edit Jadwal Harian Driver (Tabel Semua Driver)'
                      : 'Tambah Jadwal Harian Driver (Tabel Semua Driver)'
                    : editingSchedule
                    ? 'Ubah Jadwal Mandiri Saya'
                    : 'Atur Jadwal Mandiri & Mulai Perjalanan (1-Klik)'}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {formRoleTarget === 'admin'
                    ? 'Jadwal ini tampil dalam bentuk tabel hanya-lihat di Dashboard seluruh driver.'
                    : 'Jadwal mandiri Anda memiliki fungsi yang sama dengan Mulai Perjalanan (1-Klik).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Driver Bertugas <span className="text-red-500">*</span>
                  </label>
                  {formRoleTarget === 'driver' && !isAdmin ? (
                    <input
                      type="text"
                      readOnly
                      value={`${currentUser.name} (${currentUser.nik})`}
                      className="w-full px-3 py-2 text-sm font-semibold bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                    />
                  ) : (
                    <select
                      value={formDriverId}
                      onChange={(e) => setFormDriverId(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="">-- Pilih Driver --</option>
                      {driverUsers.map((drv) => (
                        <option key={drv.id} value={drv.id}>
                          {drv.name} ({drv.nik})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Tanggal Tugas <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFormDate(todayWib)}
                        className="text-blue-600 hover:underline font-semibold cursor-pointer"
                      >
                        Hari Ini
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setFormDate(tomorrowWib)}
                        className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                      >
                        Besok
                      </button>
                    </div>
                  </div>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Info otomatis bila driver yang dipilih saat ini masih sedang dalam perjalanan aktif */}
              {formRoleTarget === 'admin' &&
                modalDriverActiveTrip &&
                modalDriverActiveTrip.details.type === 'kendaraan' && (
                  <div className="p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-950 space-y-2">
                    <div className="font-bold text-indigo-950 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Driver Saat Ini Sedang Aktif Bertugas di Jalan</span>
                      </span>
                      <span className="font-mono text-[11px] text-indigo-700">
                        {modalDriverActiveTrip.ticketNumber}
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-900/90 leading-relaxed">
                      Saat ini sedang membawa{' '}
                      <strong className="font-mono">
                        {modalDriverActiveTrip.details.data.plateNumber}
                      </strong>{' '}
                      tujuan <strong>{modalDriverActiveTrip.details.data.destination}</strong>. Jika tugas ini berlanjut sampai besok (belum kembali / menginap), pilih mode{' '}
                      <strong>Masih Bertugas</strong>. Jika besok ada tugas baru berbeda, Anda tetap bisa menyimpannya di mode{' '}
                      <strong>Ada Jadwal</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFormStatus('ongoing_duty');
                        setFormPlannedTime('');
                        if (modalDriverActiveTrip.details.type === 'kendaraan') {
                          setFormVehicleId(modalDriverActiveTrip.details.data.vehicleId || '');
                          setFormDestination(
                            `Lanjutan Tugas: ${modalDriverActiveTrip.details.data.destination}`
                          );
                          setFormPurpose(ONGOING_DUTY_DEFAULT_PURPOSE);
                        }
                      }}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-950 hover:underline cursor-pointer"
                    >
                      Gunakan sebagai "Masih Bertugas (Tugas Lanjutan)" →
                    </button>
                  </div>
                )}

              {/* Pengaturan Jenis Jadwal Harian (Khusus Admin: 3 Pilihan Jelas) */}
              {formRoleTarget === 'admin' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Pengaturan Status Jadwal Driver
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        const defaultVeh =
                          allVehicles.find((v) => v.status === 'Tersedia') || allVehicles[0];
                        setFormStatus(
                          editingSchedule &&
                            editingSchedule.status !== 'no_schedule' &&
                            editingSchedule.status !== 'ongoing_duty' &&
                            editingSchedule.status !== 'cancelled'
                            ? editingSchedule.status
                            : 'scheduled'
                        );
                        if (!formPlannedTime) setFormPlannedTime('08:00');
                        if (!formVehicleId && defaultVeh) setFormVehicleId(defaultVeh.id);
                      }}
                      className={`px-2.5 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        formStatus !== 'no_schedule' && formStatus !== 'ongoing_duty'
                          ? 'bg-white text-[#0B2545] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>Ada Jadwal Tugas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormStatus('ongoing_duty');
                        setFormPlannedTime('');
                        if (
                          modalDriverActiveTrip &&
                          modalDriverActiveTrip.details.type === 'kendaraan'
                        ) {
                          if (!formVehicleId) {
                            setFormVehicleId(modalDriverActiveTrip.details.data.vehicleId || '');
                          }
                          if (!formDestination.trim()) {
                            setFormDestination(
                              `Lanjutan Tugas: ${modalDriverActiveTrip.details.data.destination}`
                            );
                          }
                        }
                        if (!formPurpose.trim()) {
                          setFormPurpose(ONGOING_DUTY_DEFAULT_PURPOSE);
                        }
                      }}
                      className={`px-2.5 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        formStatus === 'ongoing_duty'
                          ? 'bg-white text-indigo-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Navigation className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Masih Bertugas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormStatus('no_schedule');
                        setFormPlannedTime('');
                      }}
                      className={`px-2.5 py-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        formStatus === 'no_schedule'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <CalendarOff className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span>Belum Ada Jadwal</span>
                    </button>
                  </div>
                </div>
              )}

              {formRoleTarget === 'admin' && formStatus === 'no_schedule' ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <CalendarOff className="w-4 h-4 text-slate-600 shrink-0" />
                      <span>Mode Belum Ada Jadwal Antar / Jemput (Standby)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Driver akan ditampilkan pada Tabel Jadwal Harian seluruh driver dengan status{' '}
                      <strong>Belum Ada Jadwal</strong>. Tujuan perjalanan &amp; kendaraan tidak wajib diisi. Bila sewaktu-waktu muncul jadwal antar/jemput baru, klik tombol{' '}
                      <strong>+ Isi Jadwal</strong> pada baris driver tersebut.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Unit Kendaraan Standby (Opsional)
                      </label>
                      <select
                        value={formVehicleId}
                        onChange={(e) => setFormVehicleId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        <option value="">-- Belum Ditentukan / Standby Pool --</option>
                        {allVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plateNumber} — {v.name} ({v.status})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Jam Siaga / Standby (Opsional)
                      </label>
                      <input
                        type="time"
                        value={formPlannedTime}
                        onChange={(e) => setFormPlannedTime(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Keterangan Status (Opsional)
                    </label>
                    <input
                      type="text"
                      value={formPurpose}
                      onChange={(e) => setFormPurpose(e.target.value)}
                      placeholder="Default: Belum ada jadwal antar maupun jemput (Standby menunggu arahan HRGA)"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Catatan Tambahan (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Contoh: Siaga di kantor untuk kebutuhan pengantaran mendadak."
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              ) : formRoleTarget === 'admin' && formStatus === 'ongoing_duty' ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950 space-y-1">
                    <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <Navigation className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>Mode Masih Bertugas (Tugas Lanjutan / Belum Selesai)</span>
                    </div>
                    <p className="text-[11px] text-indigo-900/90 leading-relaxed">
                      Gunakan ini bila driver <strong>masih sibuk menjalankan tugas sebelumnya</strong> (misal dinas luar kota menginap, pengiriman belum kembali, atau penugasan penuh seharian) sehingga rekan driver lain tahu driver tersebut <strong>tidak sedang standby</strong> di kantor.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Lokasi / Tugas yang Sedang Dijalankan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={formDestination}
                      onChange={(e) => setFormDestination(e.target.value)}
                      placeholder="Contoh: Lanjutan Tugas Jakarta / Cikarang (atau kosongkan untuk otomatis)"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kalimat Keterangan (Klik salah satu rekomendasi atau ketik sendiri)
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {ONGOING_DUTY_PRESETS.map((presetText) => (
                        <button
                          key={presetText}
                          type="button"
                          onClick={() => setFormPurpose(presetText)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors text-left cursor-pointer ${
                            formPurpose === presetText
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:text-indigo-800'
                          }`}
                        >
                          {presetText}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={formPurpose}
                      onChange={(e) => setFormPurpose(e.target.value)}
                      placeholder="Default: Masih bertugas — Lanjutan tugas operasional sebelumnya"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Unit Kendaraan yang Dibawa (Opsional)
                      </label>
                      <select
                        value={formVehicleId}
                        onChange={(e) => setFormVehicleId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        <option value="">-- Sesuai Tugas Aktif / Belum Ditentukan --</option>
                        {allVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plateNumber} — {v.name} ({v.status})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Catatan Tambahan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={formNotes}
                        onChange={(e) => setFormNotes(e.target.value)}
                        placeholder="Contoh: Estimasi kembali ke pabrik sore hari"
                        className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Estimasi Jam Rencana
                      </label>
                      <input
                        type="time"
                        value={formPlannedTime}
                        onChange={(e) => setFormPlannedTime(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Wilayah Perjalanan
                      </label>
                      <select
                        value={formTripType}
                        onChange={(e) =>
                          setFormTripType(e.target.value as 'Dalam Kota' | 'Luar Kota')
                        }
                        className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      >
                        <option value="Dalam Kota">Dalam Kota</option>
                        <option value="Luar Kota">Luar Kota</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Jumlah Penumpang
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={formPassengersCount}
                        onChange={(e) => setFormPassengersCount(Number(e.target.value) || 1)}
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Unit Kendaraan <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formVehicleId}
                      onChange={(e) => setFormVehicleId(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="">-- Pilih Unit Mobil --</option>
                      {allVehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.plateNumber} — {v.name} ({v.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tujuan / Kota Rute <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formDestination}
                      onChange={(e) => setFormDestination(e.target.value)}
                      required
                      placeholder="Contoh: Bandung / Jakarta Utara / KIIC Karawang"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Keperluan Tugas
                    </label>
                    <input
                      type="text"
                      value={formPurpose}
                      onChange={(e) => setFormPurpose(e.target.value)}
                      placeholder="Contoh: Pengiriman sampel cover jok & penjemputan dokumen QA"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Info Penumpang (Opsional)
                      </label>
                      <input
                        type="text"
                        value={formPassengersInfo}
                        onChange={(e) => setFormPassengersInfo(e.target.value)}
                        placeholder="Contoh: Tim QA (Bpk. Hendra)"
                        className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>

                    {isAdmin && editingSchedule && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Status Jadwal
                        </label>
                        <select
                          value={formStatus}
                          onChange={(e) =>
                            setFormStatus(e.target.value as DriverSchedule['status'])
                          }
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        >
                          <option value="scheduled">Terjadwal</option>
                          <option value="ongoing_duty">Masih Bertugas (Tugas Lanjutan)</option>
                          <option value="no_schedule">Belum Ada Jadwal (Standby)</option>
                          <option value="in_progress">Sedang Jalan</option>
                          <option value="completed">Selesai</option>
                          <option value="cancelled">Dibatalkan</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Catatan Tambahan (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Contoh: Pastikan surat jalan sudah ditandatangani Kepala Gudang."
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              {/* Khusus Driver saat mengatur jadwal sendiri: bisa langsung 1-Klik Mulai Perjalanan */}
              {formRoleTarget === 'driver' && !editingSchedule && (
                modalDriverActiveTrip && modalDriverActiveTrip.details.type === 'kendaraan' ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-amber-900">
                        Langsung Mulai Perjalanan (1-Klik) Terkunci Sementara
                      </div>
                      <p className="text-[11px] text-amber-900/90 leading-relaxed">
                        {modalTargetDriver?.id === currentUser.id
                          ? 'Anda'
                          : `Driver ${modalTargetDriver?.name || ''}`}{' '}
                        masih memiliki perjalanan aktif{' '}
                        <strong className="font-mono">
                          {modalDriverActiveTrip.ticketNumber}
                        </strong>{' '}
                        (
                        <span className="font-mono">
                          {modalDriverActiveTrip.details.data.plateNumber}
                        </span>{' '}
                        ke <strong>{modalDriverActiveTrip.details.data.destination}</strong>).
                        Selesaikan perjalanan tersebut terlebih dahulu, atau klik{' '}
                        <strong>Simpan ke Jadwal Sendiri</strong> untuk jadwal berikutnya.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">
                        KM Awal Speedometer (Isi jika ingin langsung berangkat sekarang)
                      </label>
                      {(() => {
                        const selV = allVehicles.find((v) => v.id === formVehicleId);
                        if (!selV?.currentOdometerKm) return null;
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setFormStartKmNow(
                                formatOdometerInput(String(selV.currentOdometerKm))
                              )
                            }
                            className="text-[11px] font-mono text-blue-700 hover:underline cursor-pointer"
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
                        value={formStartKmNow}
                        onChange={(e) => setFormStartKmNow(formatOdometerInput(e.target.value))}
                        placeholder="Contoh: 45.210 (wajib jika klik Mulai Perjalanan 1-Klik)"
                        className="w-full pl-9 pr-12 py-2 text-sm font-mono font-bold bg-white border border-emerald-300 rounded-lg"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                        KM
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Jam keberangkatan &amp; kembali aktual otomatis dicatat sistem ({liveClockStr}).
                    </p>
                  </div>
                )
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>

                <button
                  type="button"
                  disabled={isSavingForm}
                  onClick={() => handleSaveModal(false)}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {isSavingForm
                    ? 'Menyimpan...'
                    : editingSchedule
                    ? 'Simpan Perubahan Jadwal'
                    : formRoleTarget === 'driver'
                    ? 'Simpan ke Jadwal Sendiri'
                    : formStatus === 'no_schedule'
                    ? 'Simpan sebagai Belum Ada Jadwal'
                    : formStatus === 'ongoing_duty'
                    ? 'Simpan sebagai Masih Bertugas'
                    : 'Simpan Jadwal Harian'}
                </button>

                {formRoleTarget === 'driver' && !editingSchedule && (
                  <button
                    type="button"
                    disabled={isSavingForm || Boolean(modalDriverActiveTrip)}
                    onClick={() => handleSaveModal(true)}
                    className={`px-4 py-2 text-xs font-bold text-white rounded-lg inline-flex items-center gap-1.5 ${
                      modalDriverActiveTrip
                        ? 'bg-slate-400 cursor-not-allowed opacity-80'
                        : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer'
                    }`}
                  >
                    {modalDriverActiveTrip ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Selesaikan Perjalanan Aktif Dulu</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Simpan &amp; Mulai Perjalanan (1-Klik)</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN-ONLY PASSWORD CONFIRM DELETE MODAL */}
      {isAdmin && scheduleToDelete && (
        <PasswordConfirmDeleteModal
          isOpen={!!scheduleToDelete}
          currentUser={currentUser}
          entityCategory="Jadwal Harian Driver"
          itemTitle={`${scheduleToDelete.driverName} — ${scheduleToDelete.destination} (${scheduleToDelete.date})`}
          warningDetails="Jadwal harian ini akan dihapus secara permanen dari daftar jadwal driver."
          onClose={() => setScheduleToDelete(null)}
          onConfirm={() => {
            onDeleteSchedule(scheduleToDelete.id);
            setScheduleToDelete(null);
          }}
        />
      )}
    </div>
  );
};
