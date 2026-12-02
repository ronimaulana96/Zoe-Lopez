import type {
  User,
  RequestItem,
  Vehicle,
  VehicleDailyInspection,
  VehicleAuditLog,
  DriverAttendance,
  VehicleFuelLog,
  DriverSchedule,
  VehicleRepairRecord,
} from '../types';

export const INITIAL_USERS: User[] = [
  {
    id: 'user-admin-001',
    nik: 'ADM001',
    name: 'Roni Maulana',
    role: 'admin',
    password: 'admin123',
    department: 'Departemen HRGA',
    position: 'Staff HRGA & GA',
    shift: 'Non-Shift (Office)',
    leaveQuota: 12,
    leaveUsed: 0,
    joinDate: '2024-01-01',
    phone: '081200000001',
    isActive: true,
    isSupervisor: true,
    isPic5S: true,
  },
];

export const INITIAL_VEHICLES: Vehicle[] = [
  {
    id: 'vhc-1',
    name: 'Toyota Avanza Veloz',
    plateNumber: 'D 1167 YCM',
    type: 'MPV Operasional',
    capacity: '7 Penumpang',
    status: 'Tersedia',
    fuelLevel: 'Full (100%)',
    lastOdometer: '45.200 km',
    brand: 'Toyota',
    model: 'Avanza Veloz',
    year: 2023,
    vehicleCategory: 'Mobil Penumpang',
    currentOdometerKm: 45200,
    isKirRequired: false,
    documents: [],
    maintenanceSchedules: [],
  },
  {
    id: 'vhc-2',
    name: 'Daihatsu Gran Max Blind Van',
    plateNumber: 'D 8421 XA',
    type: 'Niaga / Logistik',
    capacity: '2 Orang + Kargo',
    status: 'Tersedia',
    fuelLevel: '3/4 Tangki',
    lastOdometer: '62.850 km',
    brand: 'Daihatsu',
    model: 'Gran Max',
    year: 2022,
    vehicleCategory: 'Mobil Niaga / Pick Up',
    currentOdometerKm: 62850,
    isKirRequired: true,
    documents: [],
    maintenanceSchedules: [],
  },
];

export const INITIAL_REQUESTS: RequestItem[] = [];
export const INITIAL_INSPECTIONS: VehicleDailyInspection[] = [];
export const INITIAL_AUDIT_LOGS: VehicleAuditLog[] = [];
export const INITIAL_DRIVER_ATTENDANCES: DriverAttendance[] = [];
export const INITIAL_FUEL_LOGS: VehicleFuelLog[] = [];
export const INITIAL_DRIVER_SCHEDULES: DriverSchedule[] = [];
export const INITIAL_VEHICLE_REPAIRS: VehicleRepairRecord[] = [];
