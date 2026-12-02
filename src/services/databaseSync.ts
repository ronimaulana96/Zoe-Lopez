import {
  User,
  RequestItem,
  Vehicle,
  WorkShift,
  ServiceDefinition,
  VehicleDailyInspection,
  VehicleAuditLog,
  VehicleReminderNotification,
  DriverAttendance,
  VehicleFuelLog,
  DriverSchedule,
  VehicleRepairRecord,
} from '../types';
import {
  INITIAL_USERS,
  INITIAL_REQUESTS,
  INITIAL_VEHICLES,
  INITIAL_INSPECTIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DRIVER_ATTENDANCES,
  INITIAL_FUEL_LOGS,
  INITIAL_DRIVER_SCHEDULES,
  INITIAL_VEHICLE_REPAIRS,
} from '../constants/initialData';
import {
  getStoredUsers,
  saveStoredUsers,
  getStoredRequests,
  saveStoredRequests,
  getStoredVehicles,
  saveStoredVehicles,
  getStoredDepartments,
  saveStoredDepartments,
  getStoredShifts,
  saveStoredShifts,
  getStoredServices,
  saveStoredServices,
  getStoredMilkOptions,
  saveStoredMilkOptions,
  getStoredInspections,
  saveStoredInspections,
  getStoredAuditLogs,
  saveStoredAuditLogs,
  getStoredVehicleNotifications,
  saveStoredVehicleNotifications,
  getStoredDriverAttendances,
  saveStoredDriverAttendances,
  getStoredFuelLogs,
  saveStoredFuelLogs,
  getStoredDriverSchedules,
  saveStoredDriverSchedules,
  getStoredVehicleRepairs,
  saveStoredVehicleRepairs,
} from '../utils/storage';
import { ensureUserPasswordHashed, isHashedPassword } from '../utils/security';
import {
  subscribeCollection,
  subscribeSetting,
  upsertRecord,
  deleteRecord,
  replaceCollection,
  saveSetting,
} from './googleSheetsClient';

const USERS_COL = 'users';
const REQUESTS_COL = 'requests';
const VEHICLES_COL = 'vehicles';
const INSPECTIONS_COL = 'vehicle_inspections';
const AUDIT_LOGS_COL = 'vehicle_audit_logs';
const NOTIFICATIONS_COL = 'vehicle_notifications';
const DRIVER_ATTENDANCES_COL = 'driver_attendances';
const FUEL_LOGS_COL = 'vehicle_fuel_logs';
const DRIVER_SCHEDULES_COL = 'driver_schedules';
const VEHICLE_REPAIRS_COL = 'vehicle_repairs';

export function removeUndefinedFields<T>(obj: T): T {
  if (obj === null || obj === undefined) {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(removeUndefinedFields) as unknown as T;
  }
  if (typeof obj === 'object' && obj.constructor === Object) {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        cleaned[key] = removeUndefinedFields(value);
      }
    }
    return cleaned as T;
  }
  return obj;
}

const LOCAL_USERS_MIGRATED_KEY = 'seikou_local_users_migrated_v1';

// 1. Subscribe to Users
export function subscribeUsers(
  onUpdate: (users: User[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<User>(
    USERS_COL,
    (rawList) => {
      const localUsers = getStoredUsers();
      let source = rawList.length > 0 ? [...rawList] : [...localUsers];

      if (rawList.length > 0 && typeof window !== 'undefined') {
        try {
          if (!localStorage.getItem(LOCAL_USERS_MIGRATED_KEY)) {
            const serverIds = new Set(rawList.map((u) => u?.id).filter(Boolean));
            const serverNiks = new Set(
              rawList.map((u) => (u?.nik || '').trim().toUpperCase()).filter(Boolean)
            );
            const missingLocal = localUsers.filter((lu) => {
              const normNik = (lu?.nik || '').trim().toUpperCase();
              const isRahmawati =
                lu?.name &&
                (lu.name.toLowerCase().includes('siti rahmawati') ||
                  lu.name.toLowerCase().includes('rahmawati'));
              return !isRahmawati && lu?.id && !serverIds.has(lu.id) && (!normNik || !serverNiks.has(normNik));
            });

            if (missingLocal.length > 0) {
              missingLocal.forEach((lu) => {
                const hashed = removeUndefinedFields(ensureUserPasswordHashed(lu));
                source.push(hashed);
                upsertRecord(USERS_COL, hashed.id, hashed).catch(console.error);
              });
            }
            localStorage.setItem(LOCAL_USERS_MIGRATED_KEY, '1');
          }
        } catch {
          // Ignore localStorage access issues
        }
      }

      if (source.length === 0) {
        const seeded = INITIAL_USERS.map((u) => ensureUserPasswordHashed(u));
        saveStoredUsers(seeded);
        onUpdate(seeded);
        return;
      }

      const users: User[] = [];
      source.forEach((raw) => {
        if (!raw) return;
        const u: User = {
          ...raw,
          id: raw.id || `user-${raw.nik}`,
        };
        if (
          u.name &&
          (u.name.toLowerCase().includes('siti rahmawati') ||
            u.name.toLowerCase().includes('rahmawati'))
        ) {
          return;
        }
        const hashedUser = ensureUserPasswordHashed(u);
        if (!isHashedPassword(u.password) && isHashedPassword(hashedUser.password)) {
          syncSaveUser(hashedUser).catch(console.error);
        }
        users.push(hashedUser);
      });

      users.sort((a, b) => (a.nik || '').localeCompare(b.nik || ''));
      saveStoredUsers(users);
      onUpdate(users);
    },
    { fallbackItems: () => getStoredUsers() }
  );
}

// 2. Subscribe to Requests
export function subscribeRequests(
  onUpdate: (requests: RequestItem[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<RequestItem>(
    REQUESTS_COL,
    (rawList) => {
      const source = rawList.length > 0 ? rawList : getStoredRequests();
      const requests: RequestItem[] = source.map((req) => {
        const copy = { ...req };
        if (
          copy.reviewedBy &&
          (copy.reviewedBy.toLowerCase().includes('siti rahmawati') ||
            copy.reviewedBy.toLowerCase().includes('rahmawati'))
        ) {
          copy.reviewedBy = 'Roni Maulana';
        }
        if (
          copy.supervisorName &&
          (copy.supervisorName.toLowerCase().includes('siti rahmawati') ||
            copy.supervisorName.toLowerCase().includes('rahmawati'))
        ) {
          copy.supervisorName = undefined;
          copy.supervisorId = undefined;
        }
        return copy;
      });

      requests.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      saveStoredRequests(requests.length > 0 ? requests : INITIAL_REQUESTS);
      onUpdate(requests.length > 0 ? requests : INITIAL_REQUESTS);
    },
    { fallbackItems: () => getStoredRequests() }
  );
}

// 3. Subscribe to Vehicles
export function subscribeVehicles(
  onUpdate: (vehicles: Vehicle[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<Vehicle>(
    VEHICLES_COL,
    (rawList) => {
      const source = rawList.length > 0 ? rawList : getStoredVehicles();
      const baseList = source.length > 0 ? source : INITIAL_VEHICLES;

      const vehicles: Vehicle[] = baseList.map((v) => {
        const initMatch = INITIAL_VEHICLES.find((iv) => iv.id === v.id);
        return {
          ...initMatch,
          ...v,
          documents:
            v.documents && v.documents.length > 0
              ? v.documents
              : initMatch?.documents || [],
          maintenanceSchedules:
            v.maintenanceSchedules && v.maintenanceSchedules.length > 0
              ? v.maintenanceSchedules
              : initMatch?.maintenanceSchedules || [],
          brand: v.brand || initMatch?.brand,
          model: v.model || initMatch?.model,
          year: v.year || initMatch?.year,
          vehicleCategory: v.vehicleCategory || initMatch?.vehicleCategory,
          chassisNumber: v.chassisNumber || initMatch?.chassisNumber,
          engineNumber: v.engineNumber || initMatch?.engineNumber,
          assignedDriverName: v.assignedDriverName || initMatch?.assignedDriverName,
          assignedDriverId: v.assignedDriverId || initMatch?.assignedDriverId,
          currentOdometerKm:
            v.currentOdometerKm ||
            initMatch?.currentOdometerKm ||
            parseInt((v.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
            0,
          photoUrl: v.photoUrl || initMatch?.photoUrl,
          notes: v.notes || initMatch?.notes,
          isKirRequired:
            v.isKirRequired !== undefined ? v.isKirRequired : initMatch?.isKirRequired,
        };
      });

      saveStoredVehicles(vehicles);
      onUpdate(vehicles);
    },
    { fallbackItems: () => getStoredVehicles() }
  );
}

// 4. Subscribe to Departments
export function subscribeDepartments(onUpdate: (departments: string[]) => void) {
  return subscribeSetting<{ list?: string[] } | string[]>('departments', (data) => {
    const list = Array.isArray(data) ? data : data?.list;
    if (Array.isArray(list) && list.length > 0) {
      saveStoredDepartments(list);
      onUpdate(list);
    } else {
      onUpdate(getStoredDepartments());
    }
  });
}

// 5. Subscribe to Work Shifts
export function subscribeShifts(onUpdate: (shifts: WorkShift[]) => void) {
  return subscribeSetting<{ list?: WorkShift[] } | WorkShift[]>('shifts', (data) => {
    const list = Array.isArray(data) ? data : data?.list;
    if (Array.isArray(list) && list.length > 0) {
      saveStoredShifts(list);
      onUpdate(list);
    } else {
      onUpdate(getStoredShifts());
    }
  });
}

// 6. Subscribe to Services
export function subscribeServices(onUpdate: (services: ServiceDefinition[]) => void) {
  return subscribeSetting<{ list?: ServiceDefinition[] } | ServiceDefinition[]>(
    'services',
    (data) => {
      const list = Array.isArray(data) ? data : data?.list;
      if (Array.isArray(list) && list.length > 0) {
        saveStoredServices(list);
        onUpdate(list);
      } else {
        onUpdate(getStoredServices());
      }
    }
  );
}

// 7. Subscribe to Milk Options
export function subscribeMilkOptions(onUpdate: (milkOptions: string[]) => void) {
  return subscribeSetting<{ list?: string[] } | string[]>('milkOptions', (data) => {
    const list = Array.isArray(data) ? data : data?.list;
    if (Array.isArray(list) && list.length > 0) {
      saveStoredMilkOptions(list);
      onUpdate(list);
    } else {
      onUpdate(getStoredMilkOptions());
    }
  });
}

// Write/Update operations -> Server DB + Google Sheets & Drive (Apps Script)
export async function syncSaveUser(user: User): Promise<void> {
  const hashedUser = removeUndefinedFields(ensureUserPasswordHashed(user));
  const current = getStoredUsers();
  const next = [hashedUser, ...current.filter((u) => u.id !== hashedUser.id)];
  saveStoredUsers(next);
  await upsertRecord(USERS_COL, hashedUser.id, hashedUser);
}

export async function syncSaveUsersList(users: User[]): Promise<void> {
  const sanitized = users.map((u) => removeUndefinedFields(ensureUserPasswordHashed(u)));
  saveStoredUsers(sanitized);
  await replaceCollection(USERS_COL, sanitized);
}

export async function syncDeleteUser(userId: string, userNik?: string): Promise<void> {
  const normNik = userNik?.trim().toUpperCase();
  const filtered = getStoredUsers().filter(
    (u) =>
      u.id !== userId &&
      (!normNik || (u.nik || '').trim().toUpperCase() !== normNik)
  );
  saveStoredUsers(filtered);
  await deleteRecord(USERS_COL, userId);
}

export async function syncSaveRequest(request: RequestItem): Promise<void> {
  const clean = removeUndefinedFields(request);
  const current = getStoredRequests();
  saveStoredRequests([clean, ...current.filter((r) => r.id !== clean.id)]);
  await upsertRecord(REQUESTS_COL, clean.id, clean);
}

export async function syncUpdateRequest(request: RequestItem): Promise<void> {
  await syncSaveRequest(request);
}

export async function syncDeleteRequest(requestId: string): Promise<void> {
  saveStoredRequests(getStoredRequests().filter((r) => r.id !== requestId));
  await deleteRecord(REQUESTS_COL, requestId);
}

export async function syncSaveVehicle(vehicle: Vehicle): Promise<void> {
  const clean = removeUndefinedFields(vehicle);
  const current = getStoredVehicles();
  const exists = current.some((v) => v.id === clean.id);
  const next = exists
    ? current.map((v) => (v.id === clean.id ? clean : v))
    : [clean, ...current];
  saveStoredVehicles(next);
  await upsertRecord(VEHICLES_COL, clean.id, clean);
}

export async function syncDeleteVehicle(vehicleId: string): Promise<void> {
  saveStoredVehicles(getStoredVehicles().filter((v) => v.id !== vehicleId));
  await deleteRecord(VEHICLES_COL, vehicleId);
}

export async function syncSaveDepartments(departments: string[]): Promise<void> {
  saveStoredDepartments(departments);
  await saveSetting('departments', { list: departments });
}

export async function syncSaveShifts(shifts: WorkShift[]): Promise<void> {
  saveStoredShifts(shifts);
  await saveSetting('shifts', { list: shifts });
}

export async function syncSaveServices(services: ServiceDefinition[]): Promise<void> {
  saveStoredServices(services);
  await saveSetting('services', { list: services });
}

export async function syncSaveMilkOptions(milkOptions: string[]): Promise<void> {
  saveStoredMilkOptions(milkOptions);
  await saveSetting('milkOptions', { list: milkOptions });
}

// 8. Subscribe to Vehicle Daily Inspections (P2H)
export function subscribeInspections(
  onUpdate: (inspections: VehicleDailyInspection[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<VehicleDailyInspection>(
    INSPECTIONS_COL,
    (rawList) => {
      const list = [...(rawList.length > 0 ? rawList : getStoredInspections())];
      const finalItems = list.length > 0 ? list : INITIAL_INSPECTIONS;
      finalItems.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      saveStoredInspections(finalItems);
      onUpdate(finalItems);
    },
    { fallbackItems: () => getStoredInspections() }
  );
}

export async function syncSaveInspection(
  inspection: VehicleDailyInspection
): Promise<void> {
  const clean = removeUndefinedFields(inspection);
  saveStoredInspections([
    clean,
    ...getStoredInspections().filter((i) => i.id !== clean.id),
  ]);
  await upsertRecord(INSPECTIONS_COL, clean.id, clean);
}

export async function syncDeleteInspection(inspectionId: string): Promise<void> {
  saveStoredInspections(getStoredInspections().filter((i) => i.id !== inspectionId));
  await deleteRecord(INSPECTIONS_COL, inspectionId);
}

// 9. Subscribe to Vehicle Audit Logs
export function subscribeAuditLogs(
  onUpdate: (logs: VehicleAuditLog[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<VehicleAuditLog>(
    AUDIT_LOGS_COL,
    (rawList) => {
      const list = [...(rawList.length > 0 ? rawList : getStoredAuditLogs())];
      const finalItems = list.length > 0 ? list : INITIAL_AUDIT_LOGS;
      finalItems.sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      saveStoredAuditLogs(finalItems);
      onUpdate(finalItems);
    },
    { fallbackItems: () => getStoredAuditLogs() }
  );
}

export async function syncSaveAuditLog(log: VehicleAuditLog): Promise<void> {
  const clean = removeUndefinedFields(log);
  saveStoredAuditLogs([clean, ...getStoredAuditLogs().filter((l) => l.id !== clean.id)]);
  await upsertRecord(AUDIT_LOGS_COL, clean.id, clean);
}

// 10. Subscribe to Vehicle Notifications
export function subscribeVehicleNotifications(
  onUpdate: (notifications: VehicleReminderNotification[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<VehicleReminderNotification>(
    NOTIFICATIONS_COL,
    (rawList) => {
      const notifs = [...rawList];
      notifs.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      saveStoredVehicleNotifications(notifs);
      onUpdate(notifs);
    },
    { fallbackItems: () => getStoredVehicleNotifications() }
  );
}

export async function syncSaveVehicleNotification(
  notif: VehicleReminderNotification
): Promise<void> {
  const clean = removeUndefinedFields(notif);
  saveStoredVehicleNotifications([
    clean,
    ...getStoredVehicleNotifications().filter((n) => n.id !== clean.id),
  ]);
  await upsertRecord(NOTIFICATIONS_COL, clean.id, clean);
}

export async function syncResolveNotification(
  notifId: string,
  resolvedBy: string
): Promise<void> {
  const existing = getStoredVehicleNotifications().find((n) => n.id === notifId);
  const resolvedAt = new Date().toISOString();
  const updated = existing
    ? { ...existing, isResolved: true, resolvedAt, resolvedBy }
    : { id: notifId, isResolved: true, resolvedAt, resolvedBy };
  saveStoredVehicleNotifications(
    getStoredVehicleNotifications().map((n) =>
      n.id === notifId ? { ...n, isResolved: true, resolvedAt, resolvedBy } : n
    )
  );
  await upsertRecord(NOTIFICATIONS_COL, notifId, updated);
}

// 11. Subscribe to Driver Daily Attendances
export function subscribeDriverAttendances(
  onUpdate: (attendances: DriverAttendance[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<DriverAttendance>(
    DRIVER_ATTENDANCES_COL,
    (rawList) => {
      const list = [...(rawList.length > 0 ? rawList : getStoredDriverAttendances())];
      const finalItems = list.length > 0 ? list : INITIAL_DRIVER_ATTENDANCES;
      finalItems.sort((a, b) => {
        const cmpDate = b.date.localeCompare(a.date);
        if (cmpDate !== 0) return cmpDate;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      saveStoredDriverAttendances(finalItems);
      onUpdate(finalItems);
    },
    { fallbackItems: () => getStoredDriverAttendances() }
  );
}

export async function syncSaveDriverAttendance(
  attendance: DriverAttendance
): Promise<void> {
  const clean = removeUndefinedFields(attendance);
  saveStoredDriverAttendances([
    clean,
    ...getStoredDriverAttendances().filter((a) => a.id !== clean.id),
  ]);
  await upsertRecord(DRIVER_ATTENDANCES_COL, clean.id, clean);
}

export async function syncDeleteDriverAttendance(attendanceId: string): Promise<void> {
  saveStoredDriverAttendances(
    getStoredDriverAttendances().filter((a) => a.id !== attendanceId)
  );
  await deleteRecord(DRIVER_ATTENDANCES_COL, attendanceId);
}

// 12. Subscribe to Vehicle Fuel Logs
export function subscribeFuelLogs(
  onUpdate: (logs: VehicleFuelLog[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<VehicleFuelLog>(
    FUEL_LOGS_COL,
    (rawList) => {
      const list = [...(rawList.length > 0 ? rawList : getStoredFuelLogs())];
      const finalItems = list.length > 0 ? list : INITIAL_FUEL_LOGS;
      finalItems.sort((a, b) => {
        const cmpDate = (b.date || '').localeCompare(a.date || '');
        if (cmpDate !== 0) return cmpDate;
        const cmpTime = (b.time || '').localeCompare(a.time || '');
        if (cmpTime !== 0) return cmpTime;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      saveStoredFuelLogs(finalItems);
      onUpdate(finalItems);
    },
    { fallbackItems: () => getStoredFuelLogs() }
  );
}

export async function syncSaveFuelLog(fuelLog: VehicleFuelLog): Promise<void> {
  const clean = removeUndefinedFields(fuelLog);
  saveStoredFuelLogs([clean, ...getStoredFuelLogs().filter((f) => f.id !== clean.id)]);
  await upsertRecord(FUEL_LOGS_COL, clean.id, clean);
}

export async function syncDeleteFuelLog(fuelLogId: string): Promise<void> {
  saveStoredFuelLogs(getStoredFuelLogs().filter((f) => f.id !== fuelLogId));
  await deleteRecord(FUEL_LOGS_COL, fuelLogId);
}

// 13. Subscribe to Driver Daily Schedules
export function subscribeDriverSchedules(
  onUpdate: (schedules: DriverSchedule[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<DriverSchedule>(
    DRIVER_SCHEDULES_COL,
    (rawList) => {
      const list = [...(rawList.length > 0 ? rawList : getStoredDriverSchedules())];
      const finalItems = list.length > 0 ? list : INITIAL_DRIVER_SCHEDULES;
      finalItems.sort((a, b) => {
        const cmpDate = (a.date || '').localeCompare(b.date || '');
        if (cmpDate !== 0) return cmpDate;
        const cmpTime = (a.plannedTime || '99:99').localeCompare(b.plannedTime || '99:99');
        if (cmpTime !== 0) return cmpTime;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      saveStoredDriverSchedules(finalItems);
      onUpdate(finalItems);
    },
    { fallbackItems: () => getStoredDriverSchedules() }
  );
}

export async function syncSaveDriverSchedule(schedule: DriverSchedule): Promise<void> {
  const clean = removeUndefinedFields(schedule);
  saveStoredDriverSchedules([
    clean,
    ...getStoredDriverSchedules().filter((s) => s.id !== clean.id),
  ]);
  await upsertRecord(DRIVER_SCHEDULES_COL, clean.id, clean);
}

export async function syncDeleteDriverSchedule(scheduleId: string): Promise<void> {
  saveStoredDriverSchedules(
    getStoredDriverSchedules().filter((s) => s.id !== scheduleId)
  );
  await deleteRecord(DRIVER_SCHEDULES_COL, scheduleId);
}

// 14. Subscribe to Vehicle Repair & Part Replacement History
export function subscribeVehicleRepairs(
  onUpdate: (repairs: VehicleRepairRecord[]) => void,
  _onError?: (err: Error) => void
) {
  return subscribeCollection<VehicleRepairRecord>(
    VEHICLE_REPAIRS_COL,
    (rawList) => {
      const list = [...(rawList.length > 0 ? rawList : getStoredVehicleRepairs())];
      const finalItems = list.length > 0 ? list : INITIAL_VEHICLE_REPAIRS;
      finalItems.sort((a, b) => {
        const cmpDate = (b.repairDate || '').localeCompare(a.repairDate || '');
        if (cmpDate !== 0) return cmpDate;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      saveStoredVehicleRepairs(finalItems);
      onUpdate(finalItems);
    },
    { fallbackItems: () => getStoredVehicleRepairs() }
  );
}

export async function syncSaveVehicleRepair(
  repair: VehicleRepairRecord
): Promise<void> {
  const clean = removeUndefinedFields(repair);
  saveStoredVehicleRepairs([
    clean,
    ...getStoredVehicleRepairs().filter((r) => r.id !== clean.id),
  ]);
  await upsertRecord(VEHICLE_REPAIRS_COL, clean.id, clean);
}

export async function syncDeleteVehicleRepair(repairId: string): Promise<void> {
  saveStoredVehicleRepairs(getStoredVehicleRepairs().filter((r) => r.id !== repairId));
  await deleteRecord(VEHICLE_REPAIRS_COL, repairId);
}
