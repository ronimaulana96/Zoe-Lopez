export type UserRole = 'admin' | 'karyawan';

export const INITIAL_DEPARTMENTS: string[] = [
  'Departemen Automotive',
  'Departemen Non Automotive',
  'Departemen QA/MTC',
  'Departemen PPIC/WH',
  'Departemen Sales & Marketing',
  'Departemen Finance & Accounting',
  'Departemen Purchasing',
  'Departemen HRGA',
  'Departemen MSDC',
];

export type Department = string;

export interface WorkShift {
  id: string;
  name: string; // e.g. "Shift 1"
  timeRange: string; // e.g. "07:00 - 15:00"
  description?: string;
}

export const INITIAL_SHIFTS: WorkShift[] = [
  { id: 'shift-1', name: 'Shift 1', timeRange: '07:00 - 15:00', description: 'Shift Pagi Operasional' },
  { id: 'shift-2', name: 'Shift 2', timeRange: '15:00 - 23:00', description: 'Shift Siang / Sore' },
  { id: 'shift-3', name: 'Shift 3', timeRange: '23:00 - 07:00', description: 'Shift Malam' },
  { id: 'shift-office', name: 'Non-Shift (Office)', timeRange: '08:00 - 17:00', description: 'Jam Kerja Staff & Manajemen' },
];

export const INITIAL_MILK_OPTIONS: string[] = [
  'Bear Brand Steril',
  'Ultra Milk Full Cream 250ml',
  'Ultra Milk Cokelat 250ml',
  'Indomilk Steril Plain',
  'Dancow Fortigro Sachet Box',
];

export interface ServiceDefinition {
  id: string; // e.g. 'cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur', or custom 'svc_xxx'
  label: string;
  subtitle: string;
  iconName: string; // e.g. 'Palmtree', 'Milk', 'Paperclip', 'Car', 'Pill', 'Clock', 'Shirt', 'FileText', 'HelpCircle', etc.
  color: string;
  isBuiltin: boolean;
  requiresSupervisorApproval?: boolean;
}

export const INITIAL_SERVICES: ServiceDefinition[] = [
  {
    id: 'cuti',
    label: 'Pengajuan Cuti',
    subtitle: 'Tahunan, Sakit, Khusus & Melahirkan',
    iconName: 'Palmtree',
    color: 'amber',
    isBuiltin: true,
    requiresSupervisorApproval: true,
  },
  {
    id: 'susu',
    label: 'Permintaan Susu K3',
    subtitle: 'Nutrisi Area Jahit, Debu, & Lem Busa',
    iconName: 'Milk',
    color: 'sky',
    isBuiltin: true,
  },
  {
    id: 'atk',
    label: 'Pengajuan ATK & Tool',
    subtitle: 'Spidol Kain, Gunting, Kertas, Logsheet',
    iconName: 'Paperclip',
    color: 'emerald',
    isBuiltin: true,
  },
  {
    id: 'kendaraan',
    label: 'Booking Kendaraan',
    subtitle: 'Armada Mobil Operasional & Dinas',
    iconName: 'Car',
    color: 'indigo',
    isBuiltin: true,
  },
  {
    id: 'obat',
    label: 'Permintaan Obat P3K',
    subtitle: 'Paracetamol, Koyo Otot, Maag, P3K',
    iconName: 'Pill',
    color: 'rose',
    isBuiltin: true,
  },
  {
    id: 'lembur',
    label: 'Surat Lembur (SPL)',
    subtitle: 'Kejar Target Order & Perintah Lembur',
    iconName: 'Clock',
    color: 'purple',
    isBuiltin: true,
  },
];

export type RequestCategory = 'cuti' | 'susu' | 'atk' | 'kendaraan' | 'obat' | 'lembur' | string;

export type RequestStatus = 'pending' | 'pending_supervisor' | 'pending_hrga' | 'approved' | 'rejected';

export interface User {
  id: string;
  nik: string;
  name: string;
  role: UserRole;
  password: string;
  department: Department;
  position: string;
  shift: string;
  leaveQuota: number;
  leaveUsed: number;
  joinDate: string;
  phone: string;
  avatarUrl?: string;
  isActive: boolean;
  allowedServices?: RequestCategory[]; // Hak akses ke layanan tertentu
  supervisorId?: string; // Atasan langsung untuk persetujuan berjenjang
  supervisorName?: string;
  isSupervisor?: boolean; // Apakah karyawan ini bertindak sebagai atasan/foreman
  isDriver?: boolean; // Hak akses resmi pengemudi / driver operasional mobil dinas
  isPic5S?: boolean; // Hak akses resmi PIC 5S untuk mengakses modul Cross Audit PIC 5S
  isPicAparHydrant?: boolean; // Hak akses resmi PIC APAR & Hydrant untuk mengisi & mengelola Check Sheet APAR & Hydrant
  adminVaultCipher?: string; // Sandi terenkripsi khusus brankas Admin HRGA (bukan teks biasa)
  passwordResetEpoch?: number; // Penanda waktu reset/buka kunci oleh Admin untuk mereset kunci sementara di HP driver
}

export interface BaseRequest {
  id: string;
  ticketNumber: string;
  userId: string;
  userName: string;
  userNik: string;
  userDepartment: Department;
  userPosition: string;
  category: RequestCategory;
  categoryLabel?: string;
  status: RequestStatus;
  createdAt: string;
  // Persetujuan Berjenjang: Atasan Langsung (Tier 1)
  supervisorId?: string;
  supervisorName?: string;
  supervisorStatus?: 'pending' | 'approved' | 'rejected';
  supervisorReviewedAt?: string;
  supervisorReviewNotes?: string;
  // Persetujuan Akhir: HRGA Admin (Tier 2)
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNotes?: string;
  notes?: string;
}

export interface CutiRequestDetails {
  leaveType: 'Tahunan' | 'Sakit (Surat Dokter)' | 'Melahirkan' | 'Menikah' | 'Kemalangan/Duka' | 'Khusus/Ibadah' | string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  emergencyContact: string;
  attachmentName?: string;
}

export interface SusuRequestDetails {
  milkType: string; // Ditulis manual atau dipilih
  quantity: number;
  shift: string;
  distributionDate: string;
  hazardReason: string;
}

export interface AtkItem {
  name: string;
  quantity: number;
  unit: string;
}

export interface AtkRequestDetails {
  items: AtkItem[];
  purpose: string;
  targetLineOrProject: string;
  urgency: 'Biasa' | 'Penting' | 'Mendesak' | string;
}

export interface KendaraanRequestDetails {
  vehicleId: string;
  vehicleName: string;
  plateNumber: string;
  destination: string;
  departureDateTime: string;
  returnDateTime: string;
  purpose: string;
  passengersInfo?: string;
  passengersCount: number;
  driverType: 'Driver Kantor' | 'Bawa Sendiri (Self-Drive)' | string;
  driverName?: string;
  estimatedMileageKm?: number;
  // Fasilitas Uang SPJ (Surat Perintah Jalan / Dinas Luar Kota)
  tripType?: 'Dalam Kota' | 'Luar Kota' | string;
  isOutOfTown?: boolean;
  requiresSpj?: boolean;
  spjAmount?: number; // Nominal Uang SPJ dalam Rupiah (hanya boleh diatur oleh Admin HRGA)
  spjDays?: number;
  spjNotes?: string;
  spjSetByAdmin?: boolean; // Menandakan nominal SPJ benar-benar diatur oleh Admin HRGA
  // 2 Persetujuan Admin Terpisah (Booking Kendaraan vs Pencairan Uang SPJ)
  vehicleApprovalStatus?: 'pending' | 'approved' | 'rejected';
  vehicleApprovalNotes?: string;
  spjApprovalStatus?: 'pending' | 'approved' | 'rejected';
  spjApprovalNotes?: string;
  // Fitur Pelacakan GPS Driver (Mulai / Selesai Perjalanan - Data Khusus Admin)
  tripTracking?: DriverTripTracking;
  // Tautan ke Jadwal Harian Driver (jika perjalanan dimulai dari jadwal harian)
  scheduleId?: string;
}

export interface TripLocationLog {
  latitude: number;
  longitude: number;
  accuracy?: number; // Akurasi dalam meter
  timestamp: string; // ISO string
  capturedBy: string; // Nama Driver / User
  capturedByNik?: string;
  mapsUrl: string; // Google Maps URL (https://www.google.com/maps?q=lat,lng)
  addressHint?: string; // Keterangan lokasi / alamat
  odometerKm?: string; // Catatan KM speedometer wajib saat mulai & selesai
  note?: string; // Catatan driver opsional
}

export interface LiveTelemetryPing {
  latitude: number;
  longitude: number;
  speedKmh?: number; // Kecepatan real-time dalam km/jam
  headingDeg?: number; // Arah hadap kompas (derajat 0-360)
  accuracy?: number; // Akurasi sinyal satelit GPS (meter)
  altitude?: number;
  timestamp: string; // Waktu rekaman ping
  batteryLevel?: number; // Persentase baterai perangkat driver
  movementStatus?: 'moving' | 'idle' | 'stopped' | 'arrived';
  addressHint?: string;
  odometerKm?: string;
  trafficStatus?: 'Lancar' | 'Padat Merayap' | 'Macet' | string;
}

export interface DriverTripTracking {
  status: 'not_started' | 'in_progress' | 'completed';
  startedAt?: string;
  startOdometerKm?: number; // Wajib diisi saat memulai perjalanan
  startLocation?: TripLocationLog;
  completedAt?: string;
  endOdometerKm?: number; // Wajib diisi saat mengakhiri perjalanan
  totalDistanceKm?: number; // Selisih KM Akhir - KM Awal
  completeLocation?: TripLocationLog;
  driverNotes?: string;
  // Real-time Live Telemetry Data
  currentLocation?: LiveTelemetryPing;
  lastPingAt?: string;
  routeHistory?: LiveTelemetryPing[];
}

export interface ObatItem {
  medicineName: string;
  quantity: number;
  unit: string;
}

export interface ObatRequestDetails {
  medicines: ObatItem[];
  symptoms: string;
  severity: 'Ringan' | 'Sedang (Perlu Istirahat P3K)' | 'Penanganan Cepat' | string;
  administeredAtShift: string;
}

export interface LemburRequestDetails {
  overtimeDate: string;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  totalHours: number;
  jobDescription: string;
  targetOutput: string;
  supervisorName: string;
  compensationType: 'Uang Lembur (Sesuai PP/Kemenaker)' | 'Pengganti Hari Kerja (Off)' | string;
}

export interface CustomServiceRequestDetails {
  serviceName: string;
  requestSubject: string;
  description: string;
  quantity?: number;
  neededDate?: string;
  lineOrLocation?: string;
  urgency?: string;
}

export type RequestItem = BaseRequest & {
  details: 
    | { type: 'cuti'; data: CutiRequestDetails }
    | { type: 'susu'; data: SusuRequestDetails }
    | { type: 'atk'; data: AtkRequestDetails }
    | { type: 'kendaraan'; data: KendaraanRequestDetails }
    | { type: 'obat'; data: ObatRequestDetails }
    | { type: 'lembur'; data: LemburRequestDetails }
    | { type: 'custom'; data: CustomServiceRequestDetails };
};

export type VehicleStatus = 'Tersedia' | 'Sedang Digunakan' | 'Servis Berkala' | 'Perbaikan' | 'Tidak Aktif';

export interface VehicleDocumentRecord {
  id: string;
  docType: 'stnk_annual' | 'stnk_5year' | 'tax_vehicle' | 'kir' | 'insurance' | 'other';
  title: string;
  expiryDate: string; // YYYY-MM-DD
  reminderDays: number[]; // [30, 14, 7, 3, 0]
  status: 'safe' | 'due_soon_30' | 'due_soon_7' | 'overdue' | 'renewed' | 'unverified';
  lastRenewedDate?: string;
  documentNumber?: string;
  documentFileUrl?: string;
  notes?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface MaintenanceScheduleItem {
  id: string;
  serviceType: 'oli_mesin' | 'servis_berkala' | 'rem' | 'ban_rotasi' | 'aki' | 'radiator_cairan' | 'lampu_keselamatan' | 'ac' | 'perbaikan_lainnya';
  title: string;
  lastServiceDate: string; // YYYY-MM-DD
  lastServiceKm: number;
  intervalDays: number;
  intervalKm: number;
  nextDueDate: string; // YYYY-MM-DD
  nextDueKm: number;
  vendorName: string;
  estimatedCost: number;
  actualCost?: number;
  status: 'terjadwal' | 'segera_servis' | 'terlambat' | 'sedang_dikerjakan' | 'selesai';
  workNotes?: string;
  invoiceFileUrl?: string;
  completedAt?: string;
  completedBy?: string;
}

export interface VehicleDailyInspection {
  id: string;
  vehicleId: string;
  plateNumber: string;
  vehicleName: string;
  driverId: string;
  driverName: string;
  driverNik?: string;
  inspectionDate: string;
  inspectionTime?: string;
  shift: string;
  startKm: number;
  endKm?: number;
  tiresCondition: 'baik' | 'perlu_perhatian' | 'rusak' | 'kritis';
  brakesCondition: 'baik' | 'perlu_perhatian' | 'rusak' | 'kritis';
  lightsAndSignals: 'baik' | 'perlu_perhatian' | 'rusak' | 'kritis';
  horn: 'baik' | 'perlu_perhatian' | 'rusak' | 'kritis';
  oilAndFluids: 'baik' | 'perlu_perhatian' | 'rusak' | 'kritis';
  batteryCondition?: 'baik' | 'perlu_perhatian' | 'rusak' | 'kritis';
  acCondition?: 'baik' | 'perlu_perhatian' | 'rusak';
  fuelLevel: string;
  cleanliness: 'baik' | 'kotor' | 'sangat_kotor';
  bodyCondition: 'baik' | 'ada_goresan' | 'penyok' | 'rusak_parah';
  safetyAndP3k: 'lengkap' | 'kurang' | 'tidak_ada';
  damageNotes?: string;
  isSafetyHazard: boolean;
  photoUrl?: string;
  status: 'laik_jalan' | 'perlu_perbaikan' | 'dilarang_digunakan';
  reviewedByAdmin?: boolean;
  adminNotes?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface VehicleReminderNotification {
  id: string;
  vehicleId: string;
  plateNumber: string;
  vehicleName: string;
  reminderCategory: 'document' | 'maintenance' | 'inspection_damage';
  reminderType: string;
  title: string;
  description: string;
  dueDate?: string;
  targetKm?: number;
  daysRemainingOrOverdue: number; // >0: sisa hari; <0: hari keterlambatan
  kmRemainingOrOverdue?: number;
  priority: 'kritis' | 'segera' | 'peringatan' | 'info';
  colorCode: 'hijau' | 'kuning' | 'oranye' | 'merah' | 'abu';
  isResolved: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
  createdAt: string;
}

export interface VehicleAuditLog {
  id: string;
  vehicleId: string;
  plateNumber: string;
  actionType: 'update_identitas' | 'perpanjang_dokumen' | 'jadwal_servis' | 'selesai_servis' | 'inspeksi_harian' | 'lapor_kerusakan' | 'perbaikan_kendaraan' | 'status_berubah' | 'hapus_data' | 'isi_bbm' | 'jadwal_driver' | 'mulai_perjalanan_1klik';
  title: string;
  description: string;
  userName: string;
  userNik?: string;
  userRole: string;
  timestamp: string;
  cost?: number;
  attachmentUrl?: string;
}

export type RepairPartCategory =
  | 'ban'
  | 'kampas_rem'
  | 'aki'
  | 'kopling_transmisi'
  | 'kaki_shockbreaker'
  | 'oli_servis'
  | 'ac_pendingin'
  | 'lampu_kelistrikan'
  | 'radiator_mesin'
  | 'wiper_kaca'
  | 'body_interior'
  | 'lainnya';

export type VehicleRepairStatus =
  | 'diajukan_driver'
  | 'disetujui_proses'
  | 'selesai'
  | 'ditolak';

export interface VehicleRepairRecord {
  id: string;
  ticketNumber: string;
  vehicleId: string;
  plateNumber: string;
  vehicleName: string;
  partCategory: RepairPartCategory;
  partCategoryLabel: string;
  partPositionOrSpec: string;
  repairDate: string; // YYYY-MM-DD (WIB)
  reportedDate?: string; // YYYY-MM-DD (WIB)
  odometerKm: number;
  issueDescription: string;
  actionTaken?: string;
  workshopName?: string;
  cost: number;
  warrantyMonths?: number;
  estimatedLifespanKm?: number;
  driverId?: string;
  driverNik?: string;
  driverName?: string;
  status: VehicleRepairStatus;
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  photoOrInvoiceUrl?: string;
  photoFileName?: string;
  createdBy: string;
  createdByRole: 'admin' | 'driver';
  createdAt: string;
  updatedAt?: string;
}

export interface Vehicle {
  id: string;
  name: string;
  plateNumber: string;
  type: string;
  capacity: string;
  status: VehicleStatus;
  fuelLevel: string;
  lastOdometer: string;
  // Metadata tambahan Manajemen Kendaraan
  brand?: string;
  model?: string;
  year?: number;
  vehicleCategory?: string;
  chassisNumber?: string;
  engineNumber?: string;
  assignedDriverName?: string;
  assignedDriverId?: string;
  currentOdometerKm?: number;
  photoUrl?: string;
  notes?: string;
  isKirRequired?: boolean;
  documents?: VehicleDocumentRecord[];
  maintenanceSchedules?: MaintenanceScheduleItem[];
  hasSafetyIssue?: boolean;
  safetyIssueNotes?: string;
}

export interface DriverAttendance {
  id: string;
  driverId: string;
  driverNik: string;
  driverName: string;
  department: string;
  position?: string;
  date: string; // YYYY-MM-DD (WIB)
  shift: string;
  vehiclePlateNumber?: string;
  vehicleName?: string;
  checkInTime: string; // HH:mm (WIB)
  checkInTimestamp?: string; // ISO
  checkOutTime?: string; // HH:mm (WIB)
  checkOutTimestamp?: string; // ISO
  crossesMidnight?: boolean; // Jika pulang melewati tengah malam (hari berikutnya)
  totalWorkMinutes?: number; // Total durasi kerja dalam menit
  overtimeMinutes?: number; // Menit lembur di atas 480 menit (8 jam)
  isOvertime: boolean; // true jika totalWorkMinutes > 480 (> 8 jam)
  overtimeReason?: string; // WAJIB diisi jika isOvertime === true
  workNotes?: string; // Catatan rute / aktivitas kerja opsional
  checkInNotes?: string; // Keterangan pada kolom Jam Masuk
  checkInParaf?: string; // Paraf digital pada kolom Masuk (Data URL PNG / teks inisial)
  checkOutNotes?: string; // Keterangan pada kolom Jam Pulang
  checkOutParaf?: string; // Paraf digital pada kolom Pulang (Data URL PNG / teks inisial)
  status: 'working' | 'completed';
  createdAt: string;
  updatedAt?: string;
}

export interface VehicleFuelLog {
  id: string;
  vehicleId: string;
  plateNumber: string;
  vehicleName: string;
  driverId: string;
  driverNik: string;
  driverName: string;
  department: string;
  date: string; // YYYY-MM-DD (WIB)
  time: string; // HH:mm (WIB)
  odometerKm: number; // WAJIB diisi: Kilometer pada saat pengisian bahan bakar
  fuelType: 'Pertalite' | 'Pertamax' | 'Pertamax Turbo' | 'Bio Solar' | 'Dexlite' | 'Pertamina Dex' | string;
  liters?: number;
  totalCost: number; // Nominal sesuai struk pembelian (Rp)
  stationName?: string;
  fuelLevelAfter?: string;
  receiptPhotoUrl: string; // WAJIB diupload: Foto / bukti struk pembelian BBM
  receiptFileName?: string;
  tripRequestId?: string;
  tripTicketNumber?: string;
  notes?: string;
  verifiedByAdmin?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DriverSchedule {
  id: string;
  driverId: string;
  driverNik: string;
  driverName: string;
  driverDepartment?: string;
  date: string; // YYYY-MM-DD (WIB)
  plannedTime?: string; // HH:mm rencana penugasan dari Admin (jam aktual tetap otomatis mengikuti sistem)
  destination: string;
  purpose: string;
  passengersInfo?: string;
  passengersCount?: number;
  tripType: 'Dalam Kota' | 'Luar Kota' | string;
  vehicleId: string;
  vehicleName: string;
  plateNumber: string;
  notes?: string;
  status: 'scheduled' | 'no_schedule' | 'ongoing_duty' | 'in_progress' | 'completed' | 'cancelled';
  linkedRequestId?: string;
  linkedTicketNumber?: string;
  startedAt?: string;
  completedAt?: string;
  startOdometerKm?: number;
  endOdometerKm?: number;
  spjAmount?: number;
  spjDays?: number;
  spjNotes?: string;
  createdBy: string;
  createdByRole?: 'admin' | 'driver';
  createdAt: string;
  updatedAt?: string;
}

export interface DirectDriverTripParams {
  driver: User;
  vehicleId: string;
  destination: string;
  purpose: string;
  passengersInfo?: string;
  passengersCount?: number;
  tripType: 'Dalam Kota' | 'Luar Kota';
  startOdometerKm: number;
  addressHint?: string;
  driverNotes?: string;
  scheduleId?: string;
  requiresSpj?: boolean;
  spjAmount?: number;
  spjDays?: number;
  spjNotes?: string;
}

export type InventoryCategory = 
  | 'Bahan Baku & Kulit (Raw Material)'
  | 'Busa & Komponen Kursi'
  | 'Aksesoris & Jahit'
  | 'Kimia, Lem & Busa'
  | 'Nutrisi & APD K3'
  | 'ATK & Kantor'
  | 'Sparepart & Logistik Armada'
  | 'Lainnya';

export interface InventoryItem {
  id: string;
  sku: string; // Kode Unik / Barcode Barang (misal: MAT-LTH-001)
  name: string;
  category: InventoryCategory | string;
  unit: string; // Roll, Meter, Pcs, Kaleng, Box, Liter, dll.
  currentStock: number;
  minStock: number; // Reorder threshold
  rackLocation: string; // Lokasi Rak / Bin Gudang
  unitPrice?: number;
  barcode?: string;
  description?: string;
  lastRestockedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type InventoryTxType = 'in' | 'out' | 'adjustment';

export interface InventoryTransaction {
  id: string;
  txNumber: string; // e.g. IN-202611-0001 or OUT-202611-0001
  type: InventoryTxType;
  date: string; // ISO string
  itemId: string;
  itemSku: string;
  itemName: string;
  itemCategory?: string;
  quantity: number;
  unit: string;
  previousStock: number;
  newStock: number;
  reason: string; // Keperluan / Jenis Transaksi
  referenceDoc?: string; // No Surat Jalan / PO / No Form
  recipientOrSource?: string; // Penerima (jika OUT) atau Vendor/Pengirim (jika IN)
  department?: string; // Departemen Pemohon / Tujuan
  operatorName: string; // User yang mencatat / scan
  operatorNik?: string;
  paraf?: string; // Paraf / tanda tangan digital bukti serah terima
  scanMode?: 'camera_scan' | 'laser_scanner' | 'manual';
  notes?: string;
  createdAt: string;
}

// ============================================================================
// 5S / 5R CROSS AUDIT PIC & MANAGEMENT TYPES (PT SEIKOU SEAT COVER)
// ============================================================================

export type Pillar5S = 'seiri' | 'seiton' | 'seiso' | 'seiketsu' | 'shitsuke';

export interface Pillar5SMeta {
  id: Pillar5S;
  japanese: string;
  indonesian: string;
  motto: string;
  color: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  description: string;
}

export const SEIKOU_5S_PILLARS: Pillar5SMeta[] = [
  {
    id: 'seiri',
    japanese: 'Seiri',
    indonesian: 'Ringkas',
    motto: 'Pilah & Singkirkan',
    color: '#E11D48',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700',
    borderColor: 'border-rose-200',
    description: 'Memisahkan barang yang diperlukan dengan yang tidak diperlukan. Singkirkan barang tidak terpakai menggunakan sistem Red Tag.',
  },
  {
    id: 'seiton',
    japanese: 'Seiton',
    indonesian: 'Rapi',
    motto: 'Tata & Beri Identitas',
    color: '#2563EB',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-700',
    borderColor: 'border-blue-200',
    description: 'Menata barang pada tempat yang ditentukan, memberi label nama, batas demarkasi, dan menerapkan bay shadow board sehingga mudah diambil & dikembalikan.',
  },
  {
    id: 'seiso',
    japanese: 'Seiso',
    indonesian: 'Resik',
    motto: 'Bersihkan & Periksa',
    color: '#059669',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    borderColor: 'border-emerald-200',
    description: 'Membersihkan tempat kerja, mesin, peralatan, dan lantai. Pembersihan sekaligus sebagai sarana inspeksi dini terhadap kebocoran oli, debu, atau kerusakan.',
  },
  {
    id: 'seiketsu',
    japanese: 'Seiketsu',
    indonesian: 'Rawat',
    motto: 'Standarisasi Visual',
    color: '#D97706',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    borderColor: 'border-amber-200',
    description: 'Mempertahankan standar 3S (Ringkas, Rapi, Resik) secara konsisten melalui visual control, checklist piket harian, dan kepatuhan K3.',
  },
  {
    id: 'shitsuke',
    japanese: 'Shitsuke',
    indonesian: 'Rajin',
    motto: 'Disiplin & Pembiasaan',
    color: '#7C3AED',
    badgeBg: 'bg-purple-50',
    badgeText: 'text-purple-700',
    borderColor: 'border-purple-200',
    description: 'Membangun kebiasaan disiplin diri, kepatuhan penggunaan APD, briefing 5S sebelum shift, serta pelaksanaan cross-audit rutin antar departemen.',
  },
];

export interface Audit5SChecklistItem {
  id: string;
  pillar: Pillar5S;
  code: string; // e.g. "S1.1", "S2.1"
  title: string;
  question: string;
  standardCriteria: string; // Kriteria panduan skor 5
}

export const DEFAULT_5S_CHECKLIST: Audit5SChecklistItem[] = [
  // 1. SEIRI (RINGKAS)
  {
    id: 'chk-s1-1',
    pillar: 'seiri',
    code: 'S1.1',
    title: 'Pemilahan Barang & Afval',
    question: 'Apakah area kerja bebas dari barang yang tidak terpakai, peralatan rusak, material afval, atau barang mati tanpa identitas?',
    standardCriteria: 'Hanya barang/alat kerja aktif yang ada di meja/lini. Barang sisa/rusak segera dipindahkan ke area karantina atau diberi Red Tag berizin.',
  },
  {
    id: 'chk-s1-2',
    pillar: 'seiri',
    code: 'S1.2',
    title: 'Manajemen Red Tag & Karantina',
    question: 'Apakah sistem Red Tag (Label Merah) berjalan untuk barang meragukan dan tidak menumpuk lebih dari 7 hari?',
    standardCriteria: 'Barang yang diberi Red Tag terisi lengkap (alasan, tanggal, PIC) dan segera diputuskan status disposisinya (scrap/repair/return).',
  },
  {
    id: 'chk-s1-3',
    pillar: 'seiri',
    code: 'S1.3',
    title: 'Kerapian Dokumen & Arsip Kerja',
    question: 'Apakah dokumen SPK, kertas pola, dan formulir usang yang sudah selesai tidak menumpuk di meja kerja?',
    standardCriteria: 'Dokumen kerja aktif tersimpan di binder/rak map resmi. Dokumen usang sudah diarsip atau dimusnahkan sesuai prosedur.',
  },

  // 2. SEITON (RAPI)
  {
    id: 'chk-s2-1',
    pillar: 'seiton',
    code: 'S2.1',
    title: 'Garis Demarkasi & Jalur Lintasan',
    question: 'Apakah garis batas area kerja (border line), jalur evakuasi, dan area peletakan pallet/trolley terlihat jelas dan tidak terhalang?',
    standardCriteria: 'Cat demarkasi kuning/putih utuh dan bersih. Jalur evakuasi dan akses panel listrik/APAR bebas hambatan 100%.',
  },
  {
    id: 'chk-s2-2',
    pillar: 'seiton',
    code: 'S2.2',
    title: 'Shadow Board & Identitas Alat',
    question: 'Apakah alat kerja (gunting, cutter, meteran, tang, jig jahit) memiliki tempat khusus (shadow board/label) dan selalu dikembalikan setelah dipakai?',
    standardCriteria: 'Setiap perkakas memiliki siluet/label kode posisi. Tidak ada alat tercecer di atas mesin atau bangku saat audit berlangsung.',
  },
  {
    id: 'chk-s2-3',
    pillar: 'seiton',
    code: 'S2.3',
    title: 'Penataan Material & Kaidah FIFO',
    question: 'Apakah material kulit/kain, busa, benang, dan aksesoris tertata rapi dengan identitas jelas (SKU/Lot) serta menerapkan kaidah FIFO?',
    standardCriteria: 'Material masuk duluan dipakai duluan (FIFO). Penataan tidak melebihi batas ketinggian aman (stack limit) dan diberi label alamat bin/rak.',
  },

  // 3. SEISO (RESIK)
  {
    id: 'chk-s3-1',
    pillar: 'seiso',
    code: 'S3.1',
    title: 'Kebersihan Lantai & Meja Kerja',
    question: 'Apakah lantai, kolong meja kerja, dan area sekitar lini bebas dari serpihan busa, sisa perca kain, benang, debu, dan tumpahan cairan?',
    standardCriteria: 'Lantai kering, bersih mengkilap, tidak ada noda oli/lem menempel, dan tidak ada sampah berserakan di kolong meja/mesin.',
  },
  {
    id: 'chk-s3-2',
    pillar: 'seiso',
    code: 'S3.2',
    title: 'Kebersihan Mesin & Peralatan Jahit/Potong',
    question: 'Apakah mesin sewing, mesin cutting, dan conveyor dibersihkan secara rutin dari serat benang dan kotoran?',
    standardCriteria: 'Bodi mesin bebas debu tebal, tidak ada penumpukan benang di sekitar needle bar/rotary hook, oli mesin terawat dan tidak bocor.',
  },
  {
    id: 'chk-s3-3',
    pillar: 'seiso',
    code: 'S3.3',
    title: 'Ketersediaan & Kerapian Alat Kebersihan',
    question: 'Apakah sapu, kain lap, pel, dan tempat sampah tersedia di area, dalam kondisi baik, dan tersimpan rapi pada tempatnya?',
    standardCriteria: 'Alat kebersihan digantung rapi di 5S cleaning station, tempat sampah terpilah (organik, anorganik, B3) dan tidak dalam kondisi luber.',
  },

  // 4. SEIKETSU (RAWAT)
  {
    id: 'chk-s4-1',
    pillar: 'seiketsu',
    code: 'S4.1',
    title: 'Papan Visual Control & Standar 5S',
    question: 'Apakah papan informasi 5S area, denah PIC penanggung jawab zona, dan instruksi visual terpasang jelas dan up to date?',
    standardCriteria: 'Papan 5S terpasang rapi, foto Before-After terpajang, grafik skor audit silang sebelumnya diperbarui, struktur PIC zona aktif.',
  },
  {
    id: 'chk-s4-2',
    pillar: 'seiketsu',
    code: 'S4.2',
    title: 'Pelaksanaan Checklist Piket Harian',
    question: 'Apakah checklist piket 5S harian terpasang di lini dan rutin diisi serta diparaf oleh PIC shift?',
    standardCriteria: 'Checklist terisi lengkap setiap pergantian shift kerja tanpa ada tanggal yang terlewat atau ditandatangani sekaligus di akhir.',
  },
  {
    id: 'chk-s4-3',
    pillar: 'seiketsu',
    code: 'S4.3',
    title: 'Manajemen Kabel & Keselamatan K3',
    question: 'Apakah kabel listrik, steker, pipa angin kompresor tertata rapi dalam ducting/pelindung dan tidak membahayakan pekerja?',
    standardCriteria: 'Tidak ada kabel melintang di lantai, sambungan kabel terisolasi standar industri, selang pneumatic tidak terjepit atau bocor mendesis.',
  },

  // 5. SHITSUKE (RAJIN)
  {
    id: 'chk-s5-1',
    pillar: 'shitsuke',
    code: 'S5.1',
    title: 'Kepatuhan Alat Pelindung Diri (APD K3)',
    question: 'Apakah seluruh pekerja dan PIC di area menggunakan APD yang diwajibkan (masker, sepatu keselamatan, sarung tangan jahit, dll)?',
    standardCriteria: '100% personil memakai APD standar pabrik dengan benar selama jam operasional kerja.',
  },
  {
    id: 'chk-s5-2',
    pillar: 'shitsuke',
    code: 'S5.2',
    title: 'Disiplin Briefing & Budaya 5S 5 Menit',
    question: 'Apakah karyawan konsisten melakukan pembersihan 5S selama 5-10 menit sebelum mulai dan setelah selesai jam kerja?',
    standardCriteria: 'Tercermin budaya kerja tertib, pekerja ramah saat diaudit, memahami prinsip 5S di areanya, dan aktif menjaga kebersihan mandiri.',
  },
  {
    id: 'chk-s5-3',
    pillar: 'shitsuke',
    code: 'S5.3',
    title: 'Tindak Lanjut Perbaikan Audit Sebelumnya (CAPA)',
    question: 'Apakah temuan ketidaksesuaian dari cross audit periode sebelumnya telah diselesaikan (Closed) oleh PIC area sesuai batas waktu?',
    standardCriteria: 'Semua temuan audit sebelumnya telah diberi bukti perbaikan (foto After) dan diverifikasi tuntas oleh auditor silang.',
  },
];

export interface Audit5SItemScore {
  itemId: string;
  pillar: Pillar5S;
  score: number; // 1 = Sangat Kurang, 2 = Kurang, 3 = Cukup, 4 = Baik, 5 = Sempurna
  notes?: string;
  hasFinding: boolean;
  findingDescription?: string;
  findingSeverity?: 'minor' | 'mayor' | 'kritis';
  findingPhotoUrl?: string; // Foto Before
  correctiveAction?: string; // Tindakan perbaikan yang disepakati
  actionTargetDate?: string; // Target selesai (YYYY-MM-DD)
  afterPhotoUrl?: string; // Foto After setelah perbaikan
  status: 'open' | 'in_progress' | 'closed';
  closedAt?: string;
  closedBy?: string;
}

export interface Audit5SSchedule {
  id: string;
  period: string; // e.g. "Minggu 2 - November 2026"
  auditDate: string; // YYYY-MM-DD
  auditorId: string;
  auditorName: string;
  auditorDept: string;
  auditedDept: string;
  auditedArea: string; // e.g. "Lini Sewing Automotive Line A"
  auditeePicId?: string;
  auditeePicName: string;
  auditeePicNik?: string;
  auditeePicPhone?: string;
  status: 'scheduled' | 'completed' | 'overdue';
  completedAuditId?: string;
  scoreResult?: number;
  gradeResult?: 'A' | 'B' | 'C' | 'D';
  createdAt: string;
}

export interface Audit5SFindingPhoto {
  id: string;
  photoUrl: string;
  caption: string;
  pillar?: Pillar5S;
  createdAt?: string;
}

export interface Audit5SRecord {
  id: string;
  auditNumber: string; // e.g. "5S-202611-001"
  scheduleId?: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm WIB
  auditorId: string;
  auditorName: string;
  auditorNik?: string;
  auditorDept: string;
  auditedDept: string;
  auditedArea: string;
  auditeePicId?: string;
  auditeePicName: string;
  auditeePicNik?: string;
  auditeePicPhone?: string;
  scores: Audit5SItemScore[];
  pillarScores: {
    seiri: number; // 0 - 100%
    seiton: number;
    seiso: number;
    seiketsu: number;
    shitsuke: number;
  };
  totalScore: number; // Rata-rata 0 - 100%
  grade: 'A' | 'B' | 'C' | 'D'; // A: >=90 (Emas), B: 80-89 (Perak), C: 70-79 (Perunggu), D: <70 (Tindakan Korektif)
  totalFindingsCount: number;
  openFindingsCount: number;
  findingPhotos?: Audit5SFindingPhoto[]; // Dokumentasi foto temuan di akhir form audit (banyak foto + keterangan)
  checklistSnapshot?: Audit5SChecklistItem[]; // Snapshot poin checklist saat audit dilakukan
  auditorSignatureUrl?: string;
  auditeeSignatureUrl?: string;
  overallNotes?: string;
  createdAt: string;
}

export interface Audit5SNotification {
  id: string;
  auditId: string;
  auditNumber: string;
  recipientUserId?: string;
  recipientNik?: string;
  recipientName: string;
  recipientPhone?: string;
  auditorName: string;
  auditedDept: string;
  auditedArea: string;
  type: 'action_required' | 'scheduled' | 'verified';
  title: string;
  message: string;
  findingsCount: number;
  earliestDueDate?: string;
  isRead: boolean;
  createdAt: string;
}

// ============================================================================
// APAR & HYDRANT DIGITAL E-FORM TYPES (P2K3 - HRGA DEPT)
// ============================================================================

export type HydrantCellStatus = '' | 'ok' | 'issue' | 'na';

export interface HydrantActivityItem {
  id: string;
  no: number;
  name: string;
  period: 'Mingguan' | '1 bulan 1 x' | 'Harian' | string;
}

export const DEFAULT_HYDRANT_ACTIVITIES: HydrantActivityItem[] = [
  { id: 'hyd-act-1', no: 1, name: 'Pengecekan accu', period: 'Mingguan' },
  { id: 'hyd-act-2', no: 2, name: 'Pengecekan air radiator', period: 'Mingguan' },
  { id: 'hyd-act-3', no: 3, name: 'Pengecekan bahan bakar solar', period: 'Mingguan' },
  { id: 'hyd-act-4', no: 4, name: 'Pengecekan tekanan pressure', period: 'Mingguan' },
  { id: 'hyd-act-5', no: 5, name: 'Pengecekan kondisi air penampungan', period: 'Mingguan' },
  { id: 'hyd-act-6', no: 6, name: 'Bersihkan area mesin Hydrant', period: 'Mingguan' },
  { id: 'hyd-act-7', no: 7, name: 'Nyalakan mesin Hydrant Diesel Pump', period: 'Mingguan' },
  { id: 'hyd-act-8', no: 8, name: 'Nyalakan mesin Hydrant Electrik Pump', period: '1 bulan 1 x' },
];

export interface HydrantCheckSheet {
  id: string; // e.g. "hydrant-2026-11"
  month: string; // YYYY-MM
  petugasName: string; // Petugas kebersihan / Pelaksana
  pemeriksaName: string; // Pemeriksa
  departmentLabel?: string; // e.g. "P2K3 - HRGA DEPT"
  activities: HydrantActivityItem[];
  // entries[activityId][dayOfMonthStr] = 'ok' | 'issue' | 'na' | ''
  entries: Record<string, Record<string, HydrantCellStatus>>;
  notes?: string; // catatan keluhan, masukan atau lainnya jika ada
  photoUrl?: string;
  mediaUrls?: string[];
  pelaksanaSignatureUrl?: string;
  pemeriksaSignatureUrl?: string;
  pemeriksaVerifiedAt?: string;
  pemeriksaVerifiedBy?: string;
  updatedBy?: string;
  updatedAt: string;
  createdAt: string;
}

export interface AparUnit {
  id: string;
  code: string; // e.g. "APAR-01"
  location: string; // e.g. "Lini Sewing Automotive Line 1"
  areaDept: string;
  mediaType: 'Powder (ABC)' | 'CO2' | 'Foam' | 'Clean Agent' | string;
  capacityKg: number;
  expiredDate: string; // YYYY-MM-DD
  lastRefillDate?: string; // YYYY-MM-DD
  notes?: string;
  isActive: boolean;
}

export interface AparInspectionChecks {
  pressureGauge: boolean;
  pinAndSeal: boolean;
  hoseAndNozzle: boolean;
  cylinderAndLabel: boolean;
  accessAndSign: boolean;
  powderShaken: boolean;
}

export interface AparInspectionRecord {
  id: string; // e.g. "apar-chk-2026-11-apar-01"
  month: string; // YYYY-MM
  inspectionDate: string; // YYYY-MM-DD
  unitId: string;
  unitCode: string;
  unitLocation: string;
  areaDept: string;
  mediaType: string;
  capacityKg: number;
  checks: AparInspectionChecks;
  overallResult: 'layak' | 'perlu_tindakan';
  notes?: string;
  photoUrl?: string;
  inspectorName: string;
  inspectorNik?: string;
  verifierName?: string;
  inspectorSignatureUrl?: string;
  verifierSignatureUrl?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}
