import { 
  User, 
  RequestItem, 
  Vehicle, 
  RequestCategory, 
  WorkShift, 
  ServiceDefinition, 
  VehicleDailyInspection,
  VehicleAuditLog,
  VehicleReminderNotification,
  DriverAttendance,
  VehicleFuelLog,
  DriverSchedule,
  VehicleRepairRecord,
  INITIAL_DEPARTMENTS, 
  INITIAL_SHIFTS, 
  INITIAL_SERVICES, 
  INITIAL_MILK_OPTIONS 
} from '../types';
import { INITIAL_USERS, INITIAL_REQUESTS, INITIAL_VEHICLES, INITIAL_INSPECTIONS, INITIAL_AUDIT_LOGS, INITIAL_DRIVER_ATTENDANCES, INITIAL_FUEL_LOGS, INITIAL_DRIVER_SCHEDULES, INITIAL_VEHICLE_REPAIRS } from '../constants/initialData';
import {
  ensureUserPasswordHashed,
  createSignedSessionEnvelope,
  verifySignedSessionEnvelope,
  SignedSessionEnvelope,
} from './security';

const USERS_STORAGE_KEY = 'seikou_hrga_users_v2';
const REQUESTS_STORAGE_KEY = 'seikou_hrga_requests_v2';
const VEHICLES_STORAGE_KEY = 'seikou_hrga_vehicles_v2';
const CURRENT_USER_KEY = 'seikou_hrga_current_user_v2';
const DEPARTMENTS_STORAGE_KEY = 'seikou_hrga_departments_v2';
const SHIFTS_STORAGE_KEY = 'seikou_hrga_shifts_v2';
const SERVICES_STORAGE_KEY = 'seikou_hrga_services_v2';
const MILK_OPTIONS_STORAGE_KEY = 'seikou_hrga_milk_options_v2';
const INSPECTIONS_STORAGE_KEY = 'seikou_hrga_inspections_v2';
const AUDIT_LOGS_STORAGE_KEY = 'seikou_hrga_audit_logs_v2';
const NOTIFICATIONS_STORAGE_KEY = 'seikou_hrga_vehicle_notifs_v2';
const DRIVER_ATTENDANCES_STORAGE_KEY = 'seikou_hrga_driver_attendances_v2';
const FUEL_LOGS_STORAGE_KEY = 'seikou_hrga_fuel_logs_v2';
const DRIVER_SCHEDULES_STORAGE_KEY = 'seikou_hrga_driver_schedules_v2';
const VEHICLE_REPAIRS_STORAGE_KEY = 'seikou_hrga_vehicle_repairs_v2';

export function getStoredDepartments(): string[] {
  try {
    const data = localStorage.getItem(DEPARTMENTS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(DEPARTMENTS_STORAGE_KEY, JSON.stringify(INITIAL_DEPARTMENTS));
      return INITIAL_DEPARTMENTS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DEPARTMENTS;
  } catch {
    return INITIAL_DEPARTMENTS;
  }
}

export function saveStoredDepartments(departments: string[]): void {
  try {
    localStorage.setItem(DEPARTMENTS_STORAGE_KEY, JSON.stringify(departments));
  } catch (e) {
    console.error('Failed to save departments', e);
  }
}

export function getStoredShifts(): WorkShift[] {
  try {
    const data = localStorage.getItem(SHIFTS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(SHIFTS_STORAGE_KEY, JSON.stringify(INITIAL_SHIFTS));
      return INITIAL_SHIFTS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SHIFTS;
  } catch {
    return INITIAL_SHIFTS;
  }
}

export function saveStoredShifts(shifts: WorkShift[]): void {
  try {
    localStorage.setItem(SHIFTS_STORAGE_KEY, JSON.stringify(shifts));
  } catch (e) {
    console.error('Failed to save shifts', e);
  }
}

export function getStoredServices(): ServiceDefinition[] {
  try {
    const data = localStorage.getItem(SERVICES_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(SERVICES_STORAGE_KEY, JSON.stringify(INITIAL_SERVICES));
      return INITIAL_SERVICES;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SERVICES;
  } catch {
    return INITIAL_SERVICES;
  }
}

export function saveStoredServices(services: ServiceDefinition[]): void {
  try {
    localStorage.setItem(SERVICES_STORAGE_KEY, JSON.stringify(services));
  } catch (e) {
    console.error('Failed to save services', e);
  }
}

export function getStoredMilkOptions(): string[] {
  try {
    const data = localStorage.getItem(MILK_OPTIONS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(MILK_OPTIONS_STORAGE_KEY, JSON.stringify(INITIAL_MILK_OPTIONS));
      return INITIAL_MILK_OPTIONS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_MILK_OPTIONS;
  } catch {
    return INITIAL_MILK_OPTIONS;
  }
}

export function saveStoredMilkOptions(options: string[]): void {
  try {
    localStorage.setItem(MILK_OPTIONS_STORAGE_KEY, JSON.stringify(options));
  } catch (e) {
    console.error('Failed to save milk options', e);
  }
}

// Department mapper to migrate any legacy demo labels
function migrateDepartment(dept: string): string {
  if (!dept) return 'Departemen HRGA';
  if (dept.includes('Sewing')) return 'Departemen Automotive';
  if (dept.includes('Cutting')) return 'Departemen Non Automotive';
  if (dept.includes('Assembly') || dept.includes('Trimming')) return 'Departemen Automotive';
  if (dept.includes('Quality') || dept.includes('QC') || dept.includes('Maintenance')) return 'Departemen QA/MTC';
  if (dept.includes('Warehouse') || dept.includes('Logistik') || dept.includes('PPIC')) return 'Departemen PPIC/WH';
  if (dept.includes('HR')) return 'Departemen HRGA';
  if (dept.includes('Finance')) return 'Departemen Finance & Accounting';
  return dept;
}

export function getStoredUsers(): User[] {
  const hashedInitial = INITIAL_USERS.map((u) => ensureUserPasswordHashed(u));
  try {
    const data = localStorage.getItem(USERS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(hashedInitial));
      return hashedInitial;
    }
    const parsed: User[] = JSON.parse(data);
    return parsed
      .filter((u) => !u.name?.toLowerCase().includes('siti rahmawati') && !u.name?.toLowerCase().includes('rahmawati'))
      .map((u) => {
        const initial = hashedInitial.find((init) => init.id === u.id);
        const isDriver = u.isDriver !== undefined 
          ? u.isDriver 
          : (initial?.isDriver ?? ((u.position || '').toLowerCase().includes('driver') || (u.position || '').toLowerCase().includes('supir')));
        
        // Non-driver employees should not have vehicle access unless designated as driver or admin
        const defaultServices: string[] = isDriver || u.role === 'admin'
          ? ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur']
          : ['cuti', 'susu', 'atk', 'obat', 'lembur'];

        const rawServices = u.allowedServices || initial?.allowedServices || defaultServices;
        const finalServices = (isDriver || u.role === 'admin')
          ? rawServices
          : rawServices.filter((s: string) => s !== 'kendaraan');

        const userObj: User = ensureUserPasswordHashed({
          ...u,
          department: migrateDepartment(u.department || initial?.department || 'Departemen HRGA'),
          allowedServices: finalServices,
          isSupervisor: u.isSupervisor !== undefined ? u.isSupervisor : (initial?.isSupervisor ?? false),
          isDriver,
        });
        const supervisorId = u.supervisorId;
        const supervisorName = u.supervisorName;
        if (supervisorId) userObj.supervisorId = supervisorId;
        if (supervisorName && !supervisorName.toLowerCase().includes('siti rahmawati') && !supervisorName.toLowerCase().includes('rahmawati')) {
          userObj.supervisorName = supervisorName;
        }
        return userObj;
      });
  } catch {
    return hashedInitial;
  }
}

export function saveStoredUsers(users: User[]): void {
  try {
    const sanitized = users.map((u) => ensureUserPasswordHashed(u));
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch (e) {
    console.error('Failed to save users', e);
  }
}

export function getStoredRequests(): RequestItem[] {
  try {
    const data = localStorage.getItem(REQUESTS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(REQUESTS_STORAGE_KEY, JSON.stringify(INITIAL_REQUESTS));
      return INITIAL_REQUESTS;
    }
    const parsed: RequestItem[] = JSON.parse(data);
    return parsed.map(r => ({
      ...r,
      userDepartment: migrateDepartment(r.userDepartment),
      reviewedBy: (r.reviewedBy && (r.reviewedBy.toLowerCase().includes('siti rahmawati') || r.reviewedBy.toLowerCase().includes('rahmawati'))) ? 'Roni Maulana' : r.reviewedBy,
      supervisorName: (r.supervisorName && (r.supervisorName.toLowerCase().includes('siti rahmawati') || r.supervisorName.toLowerCase().includes('rahmawati'))) ? undefined : r.supervisorName,
    }));
  } catch {
    return INITIAL_REQUESTS;
  }
}

export function saveStoredRequests(requests: RequestItem[]): void {
  try {
    localStorage.setItem(REQUESTS_STORAGE_KEY, JSON.stringify(requests));
  } catch (e) {
    console.error('Failed to save requests', e);
  }
}

export function getStoredVehicles(): Vehicle[] {
  try {
    const data = localStorage.getItem(VEHICLES_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(VEHICLES_STORAGE_KEY, JSON.stringify(INITIAL_VEHICLES));
      return INITIAL_VEHICLES;
    }
    const parsed: Vehicle[] = JSON.parse(data);
    // Auto-migrate: ensure vehicles have documents & maintenanceSchedules if missing from previous version
    const migrated = parsed.map((v) => {
      const initMatch = INITIAL_VEHICLES.find((iv) => iv.id === v.id);
      return {
        ...initMatch,
        ...v,
        documents: v.documents && v.documents.length > 0 ? v.documents : initMatch?.documents || [],
        maintenanceSchedules: v.maintenanceSchedules && v.maintenanceSchedules.length > 0 ? v.maintenanceSchedules : initMatch?.maintenanceSchedules || [],
        brand: v.brand || initMatch?.brand,
        model: v.model || initMatch?.model,
        year: v.year || initMatch?.year,
        vehicleCategory: v.vehicleCategory || initMatch?.vehicleCategory,
        chassisNumber: v.chassisNumber || initMatch?.chassisNumber,
        engineNumber: v.engineNumber || initMatch?.engineNumber,
        assignedDriverName: v.assignedDriverName || initMatch?.assignedDriverName,
        assignedDriverId: v.assignedDriverId || initMatch?.assignedDriverId,
        currentOdometerKm: v.currentOdometerKm || initMatch?.currentOdometerKm || parseInt(v.lastOdometer.replace(/[^0-9]/g, '')) || 0,
        photoUrl: v.photoUrl || initMatch?.photoUrl,
        notes: v.notes || initMatch?.notes,
        isKirRequired: v.isKirRequired !== undefined ? v.isKirRequired : initMatch?.isKirRequired,
      };
    });
    return migrated;
  } catch {
    return INITIAL_VEHICLES;
  }
}

export function saveStoredVehicles(vehicles: Vehicle[]): void {
  try {
    localStorage.setItem(VEHICLES_STORAGE_KEY, JSON.stringify(vehicles));
  } catch (e) {
    console.error('Failed to save vehicles', e);
  }
}

export function getStoredInspections(): VehicleDailyInspection[] {
  try {
    const data = localStorage.getItem(INSPECTIONS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(INSPECTIONS_STORAGE_KEY, JSON.stringify(INITIAL_INSPECTIONS));
      return INITIAL_INSPECTIONS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_INSPECTIONS;
  } catch {
    return INITIAL_INSPECTIONS;
  }
}

export function saveStoredInspections(inspections: VehicleDailyInspection[]): void {
  try {
    localStorage.setItem(INSPECTIONS_STORAGE_KEY, JSON.stringify(inspections));
  } catch (e) {
    console.error('Failed to save inspections', e);
  }
}

export function getStoredAuditLogs(): VehicleAuditLog[] {
  try {
    const data = localStorage.getItem(AUDIT_LOGS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(AUDIT_LOGS_STORAGE_KEY, JSON.stringify(INITIAL_AUDIT_LOGS));
      return INITIAL_AUDIT_LOGS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_AUDIT_LOGS;
  } catch {
    return INITIAL_AUDIT_LOGS;
  }
}

export function saveStoredAuditLogs(logs: VehicleAuditLog[]): void {
  try {
    localStorage.setItem(AUDIT_LOGS_STORAGE_KEY, JSON.stringify(logs));
  } catch (e) {
    console.error('Failed to save audit logs', e);
  }
}

export function getStoredVehicleNotifications(): VehicleReminderNotification[] {
  try {
    const data = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!data) return [];
    return JSON.parse(data);
  } catch {
    return [];
  }
}

export function saveStoredVehicleNotifications(notifs: VehicleReminderNotification[]): void {
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifs));
  } catch (e) {
    console.error('Failed to save vehicle notifications', e);
  }
}

export function getStoredDriverAttendances(): DriverAttendance[] {
  try {
    const data = localStorage.getItem(DRIVER_ATTENDANCES_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(DRIVER_ATTENDANCES_STORAGE_KEY, JSON.stringify(INITIAL_DRIVER_ATTENDANCES));
      return INITIAL_DRIVER_ATTENDANCES;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DRIVER_ATTENDANCES;
  } catch {
    return INITIAL_DRIVER_ATTENDANCES;
  }
}

export function saveStoredDriverAttendances(attendances: DriverAttendance[]): void {
  try {
    localStorage.setItem(DRIVER_ATTENDANCES_STORAGE_KEY, JSON.stringify(attendances));
  } catch (e) {
    console.error('Failed to save driver attendances', e);
  }
}

export function getStoredFuelLogs(): VehicleFuelLog[] {
  try {
    const data = localStorage.getItem(FUEL_LOGS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(FUEL_LOGS_STORAGE_KEY, JSON.stringify(INITIAL_FUEL_LOGS));
      return INITIAL_FUEL_LOGS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_FUEL_LOGS;
  } catch {
    return INITIAL_FUEL_LOGS;
  }
}

export function saveStoredFuelLogs(logs: VehicleFuelLog[]): void {
  try {
    localStorage.setItem(FUEL_LOGS_STORAGE_KEY, JSON.stringify(logs));
  } catch (e) {
    console.error('Failed to save fuel logs', e);
  }
}

export function getStoredDriverSchedules(): DriverSchedule[] {
  try {
    const data = localStorage.getItem(DRIVER_SCHEDULES_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(DRIVER_SCHEDULES_STORAGE_KEY, JSON.stringify(INITIAL_DRIVER_SCHEDULES));
      return INITIAL_DRIVER_SCHEDULES;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_DRIVER_SCHEDULES;
  } catch {
    return INITIAL_DRIVER_SCHEDULES;
  }
}

export function saveStoredDriverSchedules(schedules: DriverSchedule[]): void {
  try {
    localStorage.setItem(DRIVER_SCHEDULES_STORAGE_KEY, JSON.stringify(schedules));
  } catch (e) {
    console.error('Failed to save driver schedules', e);
  }
}

export function getStoredVehicleRepairs(): VehicleRepairRecord[] {
  try {
    const data = localStorage.getItem(VEHICLE_REPAIRS_STORAGE_KEY);
    if (!data) {
      localStorage.setItem(VEHICLE_REPAIRS_STORAGE_KEY, JSON.stringify(INITIAL_VEHICLE_REPAIRS));
      return INITIAL_VEHICLE_REPAIRS;
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_VEHICLE_REPAIRS;
  } catch {
    return INITIAL_VEHICLE_REPAIRS;
  }
}

export function saveStoredVehicleRepairs(repairs: VehicleRepairRecord[]): void {
  try {
    localStorage.setItem(VEHICLE_REPAIRS_STORAGE_KEY, JSON.stringify(repairs));
  } catch (e) {
    console.error('Failed to save vehicle repairs', e);
  }
}

export function getCurrentUser(): User | null {
  try {
    const data = localStorage.getItem(CURRENT_USER_KEY);
    if (!data) return null;
    const parsed = JSON.parse(data);
    const verified = verifySignedSessionEnvelope(parsed);
    if (!verified) {
      localStorage.removeItem(CURRENT_USER_KEY);
      return null;
    }
    return {
      ...verified,
      department: migrateDepartment(verified.department),
    };
  } catch {
    localStorage.removeItem(CURRENT_USER_KEY);
    return null;
  }
}

export function setCurrentUser(user: User | null, serverToken?: string): void {
  try {
    if (user) {
      let prevIssuedAt: number | undefined;
      let prevToken = serverToken;
      try {
        const existingRaw = localStorage.getItem(CURRENT_USER_KEY);
        if (existingRaw) {
          const existingEnv = JSON.parse(existingRaw) as Partial<SignedSessionEnvelope>;
          if (existingEnv.v === 2 && existingEnv.user?.id === user.id) {
            prevIssuedAt = existingEnv.issuedAt;
            if (!prevToken && existingEnv.serverToken) {
              prevToken = existingEnv.serverToken;
            }
          }
        }
      } catch {
        // Ignore parse error
      }
      const envelope = createSignedSessionEnvelope(user, prevToken, prevIssuedAt);
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(envelope));
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
    }
  } catch (e) {
    console.error('Failed to set current user', e);
  }
}

export function generateTicketNumber(category: RequestCategory): string {
  const prefix = (category.length > 3 ? category.slice(0, 3) : category).toUpperCase();
  const dateStr = new Date().toISOString().slice(0, 7).replace('-', '');
  const randomSuffix = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${dateStr}-${randomSuffix}`;
}

export function formatDateIndo(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function formatDateTimeIndo(dateTimeStr: string): string {
  if (!dateTimeStr) return '-';
  try {
    const d = new Date(dateTimeStr);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return dateTimeStr;
  }
}

export function formatRupiah(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}
