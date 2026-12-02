import { RequestItem, User } from '../types';

export interface DriverIdentityRef {
  id?: string;
  nik?: string;
  name?: string;
}

/**
 * Checks if a user has driver privileges / status
 */
export function isDriverUser(user?: User | null): boolean {
  if (!user) return false;
  if (user.isDriver === true) return true;
  const pos = (user.position || '').toLowerCase();
  return pos.includes('driver') || pos.includes('supir') || pos.includes('pengemudi');
}

/**
 * Checks if a user is permitted to use / drive cars
 */
export function hasVehicleUsageAccess(user?: User | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return isDriverUser(user);
}

/**
 * Checks if a user is explicitly designated as PIC 5S by Admin HRGA
 */
export function isPic5SUser(user?: User | null): boolean {
  if (!user) return false;
  return user.isPic5S === true;
}

/**
 * Checks if a user is permitted to access the Cross Audit PIC 5S module
 */
export function hasCrossAudit5SAccess(user?: User | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return isPic5SUser(user);
}

/**
 * Checks if a user is explicitly designated as PIC APAR & Hydrant by Admin HRGA
 */
export function isPicAparHydrantUser(user?: User | null): boolean {
  if (!user) return false;
  return user.isPicAparHydrant === true;
}

/**
 * Checks if a user is permitted to access & fill APAR & Hydrant Check Sheets
 */
export function hasAparHydrantAccess(user?: User | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return isPicAparHydrantUser(user);
}

/**
 * Checks whether a driverName string is empty or a generic office-driver placeholder
 */
export function isGenericOfficeDriverLabel(driverName?: string | null): boolean {
  if (!driverName || !driverName.trim()) return true;
  return driverName.trim().toLowerCase().includes('driver kantor');
}

/**
 * Determines whether a vehicle request trip is actually driven by the given driver.
 * Prevents passengers/requesters from being misidentified as the driver when an office driver is assigned.
 */
export function isTripDrivenByUser(
  req: RequestItem,
  driver?: DriverIdentityRef | null
): boolean {
  if (!driver) return false;
  if (req.category !== 'kendaraan' || req.details.type !== 'kendaraan') return false;
  if (req.status === 'rejected' || req.details.data.vehicleApprovalStatus === 'rejected') {
    return false;
  }

  const d = req.details.data;
  const tracking = d.tripTracking;
  const targetNik = (driver.nik || '').trim().toLowerCase();
  const targetName = (driver.name || '').trim().toLowerCase();
  const assignedName = (d.driverName || '').trim().toLowerCase();

  if (!isGenericOfficeDriverLabel(d.driverName)) {
    return Boolean(targetName && assignedName === targetName);
  }

  const capturedNik = (tracking?.startLocation?.capturedByNik || '').trim().toLowerCase();
  const capturedName = (tracking?.startLocation?.capturedBy || '').trim().toLowerCase();
  if (capturedNik || capturedName) {
    if (targetNik && capturedNik === targetNik) return true;
    if (targetName && capturedName === targetName) return true;
    return false;
  }

  if (driver.id && req.userId === driver.id) return true;
  if (targetNik && req.userNik.trim().toLowerCase() === targetNik) return true;
  if (targetName && req.userName.trim().toLowerCase() === targetName) return true;
  return false;
}

/**
 * Finds an unfinished ('in_progress') vehicle trip currently driven by the specified driver, if any.
 */
export function findActiveDriverTrip(
  allRequests: RequestItem[],
  driver?: DriverIdentityRef | null,
  excludeRequestId?: string
): RequestItem | null {
  if (!driver || !Array.isArray(allRequests)) return null;
  return (
    allRequests.find(
      (req) =>
        req.id !== excludeRequestId &&
        req.category === 'kendaraan' &&
        req.details.type === 'kendaraan' &&
        req.details.data.tripTracking?.status === 'in_progress' &&
        isTripDrivenByUser(req, driver)
    ) || null
  );
}

/**
 * Builds a clear Bahasa Indonesia message explaining why starting a new trip is blocked.
 */
export function formatActiveTripLockMessage(
  activeTrip: RequestItem,
  subjectLabel = 'Anda'
): string {
  if (activeTrip.details.type === 'kendaraan') {
    const { plateNumber, destination } = activeTrip.details.data;
    return `${subjectLabel} tidak dapat memulai perjalanan baru sebelum perjalanan sebelumnya (${activeTrip.ticketNumber} · ${plateNumber} tujuan ${destination}) selesai.`;
  }
  return `${subjectLabel} tidak dapat memulai perjalanan baru sebelum perjalanan sebelumnya (${activeTrip.ticketNumber}) selesai.`;
}

/**
 * Checks whether Uang SPJ on a vehicle trip has been explicitly configured or decided by Admin HRGA.
 * Unapproved 1-click driver trips (including legacy auto-defaulted 200rb trips) return false until Admin HRGA sets/decides it.
 */
export function isSpjConfiguredByAdmin(data?: {
  spjSetByAdmin?: boolean;
  spjApprovalStatus?: 'pending' | 'approved' | 'rejected';
} | null): boolean {
  if (!data) return false;
  return Boolean(
    data.spjSetByAdmin === true ||
      data.spjApprovalStatus === 'approved' ||
      data.spjApprovalStatus === 'rejected'
  );
}


