import React, { useState, useEffect, useMemo } from 'react';
import {
  Vehicle,
  VehicleDailyInspection,
  VehicleAuditLog,
  VehicleReminderNotification,
  VehicleFuelLog,
  VehicleRepairRecord,
  RequestItem,
  User,
} from '../../types';
import {
  generateAllVehicleNotifications,
  canUserAccessVehicle,
} from '../../utils/vehicleReminderEngine';
import {
  subscribeVehicleNotifications,
  syncSaveVehicleNotification,
  syncResolveNotification,
} from '../../services/databaseSync';
import { VehicleDashboardView } from './VehicleDashboardView';
import { VehicleIdentityView } from './VehicleIdentityView';
import { VehicleDocumentsView } from './VehicleDocumentsView';
import { VehicleMaintenanceView } from './VehicleMaintenanceView';
import { VehicleRepairHistoryView } from './VehicleRepairHistoryView';
import { VehicleDailyInspectionView } from './VehicleDailyInspectionView';
import { VehicleNotificationCenterView } from './VehicleNotificationCenterView';
import { VehicleReportsView } from './VehicleReportsView';
import { VehicleTotalCostView } from './VehicleTotalCostView';
import { DriverFuelView } from '../DriverFuelView';
import {
  LayoutDashboard,
  Car,
  FileCheck2,
  Wrench,
  ClipboardCheck,
  Bell,
  FileText,
  ShieldAlert,
  Lock,
  X,
  Fuel,
  DollarSign,
} from 'lucide-react';

interface VehicleManagementModuleProps {
  currentUser: User;
  vehicles: Vehicle[];
  allUsers: User[];
  allRequests?: RequestItem[];
  inspections: VehicleDailyInspection[];
  auditLogs: VehicleAuditLog[];
  fuelLogs?: VehicleFuelLog[];
  vehicleRepairs?: VehicleRepairRecord[];
  onSaveVehicle: (vehicle: Vehicle) => void;
  onDeleteVehicle: (vehicleId: string) => void;
  onSaveInspection: (inspection: VehicleDailyInspection) => void;
  onDeleteInspection?: (inspectionId: string) => void;
  onSaveAuditLog: (log: VehicleAuditLog) => void;
  onSaveFuelLog?: (
    fuelLog: VehicleFuelLog,
    vehicleUpdate?: { odometerKm: number; fuelLevelAfter?: string }
  ) => Promise<void> | void;
  onDeleteFuelLog?: (fuelLogId: string) => Promise<void> | void;
  onSaveVehicleRepair?: (
    repair: VehicleRepairRecord,
    vehicleUpdate?: { odometerKm?: number; status?: Vehicle['status'] }
  ) => Promise<void> | void;
  onDeleteVehicleRepair?: (repairId: string) => Promise<void> | void;
  initialSubTab?: string;
}

export const VehicleManagementModule: React.FC<VehicleManagementModuleProps> = ({
  currentUser,
  vehicles,
  allUsers,
  allRequests = [],
  inspections,
  auditLogs,
  fuelLogs = [],
  vehicleRepairs = [],
  onSaveVehicle,
  onDeleteVehicle,
  onSaveInspection,
  onDeleteInspection,
  onSaveAuditLog,
  onSaveFuelLog,
  onDeleteFuelLog,
  onSaveVehicleRepair,
  onDeleteVehicleRepair,
  initialSubTab = 'dashboard',
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [activeSubTab, setActiveSubTab] = useState<string>(initialSubTab);

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // RBAC Violation Alert Banner (Scenario 7: Driver attempts Admin function)
  const [rbacDeniedMessage, setRbacDeniedMessage] = useState<string | null>(null);

  // Cloud Firestore Notification Subscriptions
  const [firestoreNotifs, setFirestoreNotifs] = useState<VehicleReminderNotification[]>([]);

  useEffect(() => {
    const unsub = subscribeVehicleNotifications((notifs) => {
      setFirestoreNotifs(notifs);
    });
    // Trigger immediate backend scheduler scan on module mount
    fetch('/api/scheduler/run', { method: 'POST' }).catch(() => {});
    return () => {
      unsub();
    };
  }, []);

  // Strict RBAC Vehicle Scoping:
  // Admin HRGA sees all vehicles.
  // Driver / Employee sees ONLY vehicles assigned to them OR where they have an approved active booking.
  const accessibleVehicles = useMemo(() => {
    if (isAdmin) return vehicles;

    const bookedVehicleIds = new Set<string>();
    const userNorm = (currentUser.name || '').trim().toLowerCase();

    allRequests.forEach((req) => {
      if (
        req.category === 'kendaraan' &&
        req.details.type === 'kendaraan' &&
        req.status === 'approved'
      ) {
        const dName = (req.details.data.driverName || '').trim().toLowerCase();
        if (
          req.userId === currentUser.id ||
          (dName && userNorm && dName.includes(userNorm))
        ) {
          bookedVehicleIds.add(req.details.data.vehicleId);
        }
      }
    });

    return vehicles.filter(
      (v) => canUserAccessVehicle(currentUser, v) || bookedVehicleIds.has(v.id)
    );
  }, [isAdmin, vehicles, currentUser, allRequests]);

  const accessibleVehicleIds = useMemo(
    () => new Set(accessibleVehicles.map((v) => v.id)),
    [accessibleVehicles]
  );

  const accessibleInspections = useMemo(() => {
    if (isAdmin) return inspections;
    return inspections.filter(
      (insp) =>
        accessibleVehicleIds.has(insp.vehicleId) || insp.driverId === currentUser.id
    );
  }, [isAdmin, inspections, accessibleVehicleIds, currentUser.id]);

  const accessibleAuditLogs = useMemo(() => {
    if (isAdmin) return auditLogs;
    return auditLogs.filter(
      (log) =>
        accessibleVehicleIds.has(log.vehicleId) || log.userNik === currentUser.nik
    );
  }, [isAdmin, auditLogs, accessibleVehicleIds, currentUser.nik]);

  // Merge live computed reminders with Firestore persisted resolution status
  const allComputedNotifications = useMemo(() => {
    const raw = generateAllVehicleNotifications(accessibleVehicles, accessibleInspections);
    const persistedMap = new Map<string, VehicleReminderNotification>();
    firestoreNotifs.forEach((fn) => persistedMap.set(fn.id, fn));

    return raw.map((n) => {
      const saved = persistedMap.get(n.id);
      return {
        ...n,
        isResolved: Boolean(saved?.isResolved),
        resolvedAt: saved?.resolvedAt,
        resolvedBy: saved?.resolvedBy,
      };
    });
  }, [accessibleVehicles, accessibleInspections, firestoreNotifs]);

  const handleResolveNotification = async (notifId: string) => {
    if (!isAdmin) {
      await handleAttemptRestrictedAction(
        'manage_vehicle',
        'Menutup / Menandai Pengingat Selesai',
        'system',
        'PUSAT-NOTIFIKASI'
      );
      return;
    }

    const target = allComputedNotifications.find((n) => n.id === notifId);
    if (target) {
      await syncSaveVehicleNotification({
        ...target,
        isResolved: true,
        resolvedAt: new Date().toISOString(),
        resolvedBy: currentUser.name,
      }).catch(console.error);
    } else {
      await syncResolveNotification(notifId, currentUser.name).catch(console.error);
    }

    onSaveAuditLog({
      id: `log-notif-${Date.now()}`,
      vehicleId: target?.vehicleId || 'system',
      plateNumber: target?.plateNumber || '-',
      actionType: 'status_berubah',
      title: `Penutupan Pengingat: ${target?.title || notifId}`,
      description: `Admin HRGA (${currentUser.name}) menandai pengingat "${target?.reminderType || notifId}" telah ditindaklanjuti.`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
    });
  };

  // Server-backed RBAC Guard for Scenario 7
  const handleAttemptRestrictedAction = async (
    action: string,
    actionLabel: string,
    vehicleId: string = 'system',
    plateNumber: string = 'SISTEM-RBAC'
  ): Promise<boolean> => {
    if (isAdmin) return true;

    try {
      const resp = await fetch('/api/rbac/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          action,
          actionLabel,
          vehicleId,
          plateNumber,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.allowed) {
        setRbacDeniedMessage(
          data.message ||
            `AKSES DITOLAK (403): Akun ${currentUser.name} tidak memiliki hak akses Admin HRGA untuk "${actionLabel}".`
        );
        return false;
      }
      return true;
    } catch {
      const fallbackMsg = `AKSES DITOLAK (403): Akun ${currentUser.name} (${currentUser.position}) berstatus Driver/Karyawan dan dilarang melakukan "${actionLabel}". Percobaan dicatat ke Audit Trail.`;
      setRbacDeniedMessage(fallbackMsg);
      onSaveAuditLog({
        id: `log-sec-${Date.now()}`,
        vehicleId,
        plateNumber,
        actionType: 'status_berubah',
        title: `Percobaan Akses Ditolak (RBAC): ${actionLabel}`,
        description: `Pengguna ${currentUser.name} (${currentUser.nik}) mencoba mengakses fungsi khusus Admin HRGA ("${actionLabel}"). Akses diblokir otomatis.`,
        userName: currentUser.name,
        userNik: currentUser.nik,
        userRole: currentUser.role,
        timestamp: new Date().toISOString(),
      });
      return false;
    }
  };

  const overdueCount = allComputedNotifications.filter(
    (n) => !n.isResolved && n.colorCode === 'merah'
  ).length;
  const criticalHazards = accessibleInspections.filter(
    (i) => (i.isSafetyHazard || i.status === 'dilarang_digunakan') && !i.resolvedAt
  ).length;
  const activeNotifCount = allComputedNotifications.filter((n) => !n.isResolved).length;

  const subTabs = [
    {
      id: 'dashboard',
      label: 'Dashboard Kendaraan',
      icon: LayoutDashboard,
      countText: overdueCount > 0 ? `${overdueCount} Overdue` : null,
      countTone: 'text-rose-400',
    },
    {
      id: 'armada',
      label: 'Identitas Armada',
      icon: Car,
      countText: `${accessibleVehicles.length} Unit`,
      countTone: 'text-sky-300',
    },
    {
      id: 'dokumen',
      label: 'Masa Berlaku Dokumen',
      icon: FileCheck2,
      countText: null,
      countTone: '',
    },
    {
      id: 'servis',
      label: 'Perawatan Berkala (KM/Tgl)',
      icon: Wrench,
      countText: null,
      countTone: '',
    },
    ...(onSaveVehicleRepair && onDeleteVehicleRepair
      ? [
          {
            id: 'perbaikan',
            label: 'Perbaikan & Ganti Part',
            icon: Wrench,
            countText:
              vehicleRepairs.filter((r) => r.status === 'diajukan_driver')
                .length > 0
                ? `${vehicleRepairs.filter((r) => r.status === 'diajukan_driver').length} Cek!`
                : vehicleRepairs.length > 0
                ? `${vehicleRepairs.length}`
                : null,
            countTone: 'text-amber-300',
          },
        ]
      : []),
    {
      id: 'inspeksi',
      label: 'Pemeriksaan Harian (P2H)',
      icon: ClipboardCheck,
      countText: criticalHazards > 0 ? `${criticalHazards} Stop!` : null,
      countTone: 'text-rose-400',
    },
    ...(onSaveFuelLog && onDeleteFuelLog
      ? [
          {
            id: 'bbm',
            label: 'Pengisian BBM & Struk',
            icon: Fuel,
            countText: fuelLogs.length > 0 ? `${fuelLogs.length}` : null,
            countTone: 'text-amber-300',
          },
        ]
      : []),
    {
      id: 'notifikasi',
      label: 'Pusat Notifikasi',
      icon: Bell,
      countText: activeNotifCount > 0 ? `${activeNotifCount}` : null,
      countTone: 'text-amber-300',
    },
    {
      id: 'laporan',
      label: 'Laporan & Audit Trail',
      icon: FileText,
      countText: null,
      countTone: '',
    },
    ...(isAdmin
      ? [
          {
            id: 'biaya-operasional',
            label: 'Total Biaya Operasional (Pajak, Servis & BBM)',
            icon: DollarSign,
            countText: 'Khusus Admin',
            countTone: 'text-amber-300',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Module Title Bar */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <span className="p-2.5 bg-[#0B2545] rounded-xl text-white shadow-sm shrink-0">
            <Car className="w-5 h-5 text-sky-400" />
          </span>
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">
              Manajemen Kendaraan & Pengingat Otomatis
            </h2>
            <p className="text-xs text-slate-500">
              PT Seikou Seat Cover &middot; Departemen HRGA &middot;{' '}
              {isAdmin
                ? `Memantau Seluruh ${vehicles.length} Unit Armada Pabrik`
                : `Menampilkan ${accessibleVehicles.length} Unit Tanggung Jawab Anda`}
            </p>
          </div>
        </div>

        {/* User Role Context */}
        <div className="flex items-center space-x-2">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center space-x-2 ${
              isAdmin
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-blue-50 border-blue-200 text-[#0B2545]'
            }`}
          >
            {isAdmin ? (
              <>
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Wewenang Penuh: Admin HRGA ({currentUser.name})</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 text-blue-900 shrink-0" />
                <span>Hak Akses Terbatas: Driver ({currentUser.name})</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* RBAC Security Rejection Banner (Scenario 7) */}
      {rbacDeniedMessage && (
        <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-4 shadow-sm flex items-start justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2 bg-rose-600 rounded-xl text-white shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-black text-rose-950 uppercase tracking-wider">
                Pelanggaran Otorisasi Diblokir Sistem (HTTP 403 Forbidden)
              </h4>
              <p className="text-xs text-rose-800 font-semibold mt-1 leading-relaxed">
                {rbacDeniedMessage}
              </p>
              <p className="text-[11px] text-rose-700 mt-1">
                Sesuai kebijakan keamanan PT Seikou Seat Cover, pengemudi tidak diizinkan mengubah tanggal STNK/pajak, menghapus riwayat servis, atau mengelola kendaraan di luar tanggung jawabnya.
              </p>
            </div>
          </div>
          <button
            onClick={() => setRbacDeniedMessage(null)}
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer shrink-0"
            title="Tutup Peringatan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Driver Empty State Notice if Employee has 0 assigned vehicles */}
      {!isAdmin && accessibleVehicles.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-xs text-amber-900">
          <div className="font-bold text-sm">Belum Ada Kendaraan yang Ditugaskan kepada Akun Anda</div>
          <p className="mt-1 text-amber-800 leading-relaxed">
            Akun <strong>{currentUser.name} ({currentUser.nik})</strong> saat ini tidak tercatat sebagai PIC Driver pada unit armada mana pun dan belum memiliki jadwal peminjaman mobil aktif yang disetujui Admin HRGA.
          </p>
        </div>
      )}

      {/* Interactive Sub-Navigation Control */}
      <div className="flex items-center gap-1.5 overflow-x-auto p-1.5 bg-slate-200/70 rounded-2xl border border-slate-200/90 scrollbar-none">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0B2545] text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-sky-300' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              {tab.countText && (
                <span
                  className={`text-[11px] font-extrabold ${
                    isActive ? tab.countTone : 'text-rose-700'
                  }`}
                >
                  &middot; {tab.countText}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Sub-Tab View */}
      {activeSubTab === 'dashboard' && (
        <VehicleDashboardView
          currentUser={currentUser}
          vehicles={accessibleVehicles}
          inspections={accessibleInspections}
          notifications={allComputedNotifications}
          onNavigateTab={(tabId) => setActiveSubTab(tabId)}
          onResolveNotification={handleResolveNotification}
        />
      )}

      {activeSubTab === 'armada' && (
        <VehicleIdentityView
          currentUser={currentUser}
          vehicles={accessibleVehicles}
          allUsers={allUsers}
          onSaveVehicle={onSaveVehicle}
          onDeleteVehicle={onDeleteVehicle}
          onSaveAuditLog={onSaveAuditLog}
          onAttemptRestrictedAction={handleAttemptRestrictedAction}
        />
      )}

      {activeSubTab === 'dokumen' && (
        <VehicleDocumentsView
          currentUser={currentUser}
          vehicles={accessibleVehicles}
          onSaveVehicle={onSaveVehicle}
          onSaveAuditLog={onSaveAuditLog}
          onAttemptRestrictedAction={handleAttemptRestrictedAction}
        />
      )}

      {activeSubTab === 'servis' && (
        <VehicleMaintenanceView
          currentUser={currentUser}
          vehicles={accessibleVehicles}
          onSaveVehicle={onSaveVehicle}
          onSaveAuditLog={onSaveAuditLog}
          onAttemptRestrictedAction={handleAttemptRestrictedAction}
        />
      )}

      {activeSubTab === 'perbaikan' && onSaveVehicleRepair && onDeleteVehicleRepair && (
        <VehicleRepairHistoryView
          currentUser={currentUser}
          allUsers={allUsers}
          allVehicles={accessibleVehicles.length > 0 ? accessibleVehicles : vehicles}
          repairs={vehicleRepairs}
          onSaveRepair={onSaveVehicleRepair}
          onDeleteRepair={onDeleteVehicleRepair}
          onSaveAuditLog={onSaveAuditLog}
          embedded
        />
      )}

      {activeSubTab === 'inspeksi' && (
        <VehicleDailyInspectionView
          currentUser={currentUser}
          vehicles={vehicles}
          inspections={inspections}
          onSaveInspection={onSaveInspection}
          onDeleteInspection={isAdmin ? onDeleteInspection : undefined}
          onUpdateVehicle={onSaveVehicle}
          onSaveAuditLog={onSaveAuditLog}
          onAttemptRestrictedAction={handleAttemptRestrictedAction}
        />
      )}

      {activeSubTab === 'bbm' && onSaveFuelLog && onDeleteFuelLog && (
        <DriverFuelView
          currentUser={currentUser}
          allUsers={allUsers}
          allVehicles={accessibleVehicles.length > 0 ? accessibleVehicles : vehicles}
          allRequests={allRequests}
          fuelLogs={fuelLogs}
          onSaveFuelLog={onSaveFuelLog}
          onDeleteFuelLog={onDeleteFuelLog}
          onSaveAuditLog={onSaveAuditLog}
          embedded
        />
      )}

      {activeSubTab === 'notifikasi' && (
        <VehicleNotificationCenterView
          currentUser={currentUser}
          vehicles={accessibleVehicles}
          notifications={allComputedNotifications}
          onResolveNotification={handleResolveNotification}
          onNavigateTab={(tabId) => setActiveSubTab(tabId)}
        />
      )}

      {activeSubTab === 'laporan' && (
        <VehicleReportsView
          currentUser={currentUser}
          vehicles={accessibleVehicles}
          auditLogs={accessibleAuditLogs}
        />
      )}

      {activeSubTab === 'biaya-operasional' && isAdmin && (
        <VehicleTotalCostView
          currentUser={currentUser}
          vehicles={accessibleVehicles.length > 0 ? accessibleVehicles : vehicles}
          vehicleRepairs={vehicleRepairs}
          fuelLogs={fuelLogs}
          auditLogs={auditLogs}
          allRequests={allRequests}
          onSaveAuditLog={onSaveAuditLog}
        />
      )}
    </div>
  );
};
