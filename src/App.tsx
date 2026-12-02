import React, { useState, useEffect } from 'react';
import { 
  User, 
  RequestItem, 
  Vehicle, 
  RequestCategory, 
  RequestStatus, 
  WorkShift, 
  ServiceDefinition,
  KendaraanRequestDetails,
  DriverTripTracking,
  VehicleDailyInspection,
  VehicleAuditLog,
  DriverAttendance,
  VehicleFuelLog,
  DriverSchedule,
  VehicleRepairRecord,
  DirectDriverTripParams,
  LiveTelemetryPing,
} from './types';
import { 
  getStoredUsers, 
  saveStoredUsers, 
  getStoredRequests, 
  saveStoredRequests, 
  getStoredVehicles, 
  saveStoredVehicles, 
  getCurrentUser, 
  setCurrentUser,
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
  getStoredDriverAttendances,
  saveStoredDriverAttendances,
  getStoredFuelLogs,
  saveStoredFuelLogs,
  getStoredDriverSchedules,
  saveStoredDriverSchedules,
  getStoredVehicleRepairs,
  saveStoredVehicleRepairs,
  generateTicketNumber,
} from './utils/storage';
import {
  subscribeUsers,
  subscribeRequests,
  subscribeVehicles,
  subscribeDepartments,
  subscribeShifts,
  subscribeServices,
  subscribeMilkOptions,
  subscribeInspections,
  subscribeAuditLogs,
  subscribeDriverAttendances,
  subscribeFuelLogs,
  subscribeDriverSchedules,
  subscribeVehicleRepairs,
  syncSaveRequest,
  syncUpdateRequest,
  syncDeleteRequest,
  syncSaveUser,
  syncSaveUsersList,
  syncDeleteUser,
  syncSaveVehicle,
  syncDeleteVehicle,
  syncSaveDepartments,
  syncSaveShifts,
  syncSaveServices,
  syncSaveMilkOptions,
  syncSaveInspection,
  syncDeleteInspection,
  syncSaveAuditLog,
  syncSaveDriverAttendance,
  syncDeleteDriverAttendance,
  syncSaveFuelLog,
  syncDeleteFuelLog,
  syncSaveDriverSchedule,
  syncDeleteDriverSchedule,
  syncSaveVehicleRepair,
  syncDeleteVehicleRepair,
} from './services/databaseSync';
import {
  hashPassword,
  ensureUserPasswordHashed,
  isWeakDefaultPassword,
  encryptForAdminVault,
} from './utils/security';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { RequestList } from './components/RequestList';
import { EmployeeManagement } from './components/EmployeeManagement';
import { MasterManagement } from './components/MasterManagement';
import { VehicleSchedule } from './components/VehicleSchedule';
import { VehicleManagementModule } from './components/vehicle/VehicleManagementModule';
import { VehicleDailyInspectionView } from './components/vehicle/VehicleDailyInspectionView';
import { VehicleRepairHistoryView } from './components/vehicle/VehicleRepairHistoryView';
import { RequestModal } from './components/RequestModal';
import { RequestDetailModal } from './components/RequestDetailModal';
import { PrintSlipModal } from './components/PrintSlipModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { LoginView } from './components/LoginView';
import { DriverTripView } from './components/DriverTripView';
import { DriverMonitoringView } from './components/DriverMonitoringView';
import { DriverAttendanceView } from './components/DriverAttendanceView';
import { DriverFuelView } from './components/DriverFuelView';
import { DriverScheduleView } from './components/DriverScheduleView';
import { AndroidApkCenterView } from './components/AndroidApkCenterView';
import { InventoryStockView } from './components/InventoryStockView';
import { CrossAudit5SModule } from './components/audit5s/CrossAudit5SModule';
import { AparHydrantModule } from './components/apar/AparHydrantModule';
import { HydrantAuditorScanView } from './components/apar/HydrantAuditorScanView';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  isDriverUser,
  hasCrossAudit5SAccess,
  hasAparHydrantAccess,
  findActiveDriverTrip,
  formatActiveTripLockMessage,
  isGenericOfficeDriverLabel,
} from './utils/userUtils';
import { captureCurrentGpsPosition } from './utils/geolocation';
import { formatOdometerKm, getEndOdometerKm, getStartOdometerKm } from './utils/odometer';
import { useActiveTripGpsTracker } from './hooks/useActiveTripGpsTracker';
import confetti from 'canvas-confetti';
import { PanelLeftOpen, ChevronDown, ShieldAlert, X } from 'lucide-react';

export default function App() {
  const [currentUserState, setCurrentUserState] = useState<User | null>(() => getCurrentUser());
  const [allUsers, setAllUsers] = useState<User[]>(() => getStoredUsers());
  const [allRequests, setAllRequests] = useState<RequestItem[]>(() => getStoredRequests());
  const [allVehicles, setAllVehicles] = useState<Vehicle[]>(() => getStoredVehicles());
  const [allInspections, setAllInspections] = useState<VehicleDailyInspection[]>(() => getStoredInspections());
  const [allAuditLogs, setAllAuditLogs] = useState<VehicleAuditLog[]>(() => getStoredAuditLogs());
  const [driverAttendances, setDriverAttendances] = useState<DriverAttendance[]>(() => getStoredDriverAttendances());
  const [fuelLogs, setFuelLogs] = useState<VehicleFuelLog[]>(() => getStoredFuelLogs());
  const [driverSchedules, setDriverSchedules] = useState<DriverSchedule[]>(() => getStoredDriverSchedules());
  const [vehicleRepairs, setVehicleRepairs] = useState<VehicleRepairRecord[]>(() => getStoredVehicleRepairs());

  // Master Data & Customizations (Google Sheets & Drive synced)
  const [departments, setDepartments] = useState<string[]>(() => getStoredDepartments());
  const [shifts, setShifts] = useState<WorkShift[]>(() => getStoredShifts());
  const [services, setServices] = useState<ServiceDefinition[]>(() => getStoredServices());
  const [milkOptions, setMilkOptions] = useState<string[]>(() => getStoredMilkOptions());

  // Active view tab
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [initial5SSubTab, setInitial5SSubTab] = useState<
    'dashboard' | 'schedules' | 'new-audit' | 'capa' | 'records'
  >('dashboard');
  const [preselectedFuelVehicleId, setPreselectedFuelVehicleId] = useState<string | null>(null);
  const [preselectedFuelTripId, setPreselectedFuelTripId] = useState<string | null>(null);

  // Public Auditor QR Scan Mode (?scan=hydrant)
  const [hydrantScanContext, setHydrantScanContext] = useState<{
    active: boolean;
    month?: string;
    loc?: string;
  }>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('scan') === 'hydrant') {
        return {
          active: true,
          month: params.get('month') || undefined,
          loc: params.get('loc') || undefined,
        };
      }
    } catch {
      // ignore
    }
    return { active: false };
  });

  const handleNavigateTo5S = (
    tab: 'dashboard' | 'schedules' | 'new-audit' | 'capa' | 'records' = 'dashboard'
  ) => {
    setInitial5SSubTab(tab);
    setCurrentTab('cross-audit-5s');
  };


  // Modals state
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<RequestCategory>('cuti');
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [detailRequest, setDetailRequest] = useState<RequestItem | null>(null);
  const [printRequest, setPrintRequest] = useState<RequestItem | null>(null);

  // Collapsible sidebar state persisted in localStorage
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('seikou_sidebar_open');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const handleToggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      localStorage.setItem('seikou_sidebar_open', String(next));
      return next;
    });
  };

  const [isMobileFleetMenuOpen, setIsMobileFleetMenuOpen] = useState<boolean>(false);
  const [dismissedWeakPassNotice, setDismissedWeakPassNotice] = useState<boolean>(false);

  // Real-time Google Sheets & Server DB Subscriptions
  useEffect(() => {
    const unsubUsers = subscribeUsers((users) => {
      setAllUsers(users);
    });

    const unsubRequests = subscribeRequests((requests) => {
      setAllRequests(requests);
    });

    const unsubVehicles = subscribeVehicles((vehicles) => {
      setAllVehicles(vehicles);
    });

    const unsubDepts = subscribeDepartments((deptList) => {
      setDepartments(deptList);
    });

    const unsubShifts = subscribeShifts((shiftList) => {
      setShifts(shiftList);
    });

    const unsubServices = subscribeServices((serviceList) => {
      setServices(serviceList);
    });

    const unsubMilk = subscribeMilkOptions((milkList) => {
      setMilkOptions(milkList);
    });

    const unsubInspections = subscribeInspections((insps) => {
      setAllInspections(insps);
    });

    const unsubAuditLogs = subscribeAuditLogs((logs) => {
      setAllAuditLogs(logs);
    });

    const unsubAttendances = subscribeDriverAttendances((atts) => {
      setDriverAttendances(atts);
    });

    const unsubFuelLogs = subscribeFuelLogs((fLogs) => {
      setFuelLogs(fLogs);
    });

    const unsubDriverSchedules = subscribeDriverSchedules((schedules) => {
      setDriverSchedules(schedules);
    });

    const unsubVehicleRepairs = subscribeVehicleRepairs((repairsList) => {
      setVehicleRepairs(repairsList);
    });

    return () => {
      unsubUsers();
      unsubRequests();
      unsubVehicles();
      unsubDepts();
      unsubShifts();
      unsubServices();
      unsubMilk();
      unsubInspections();
      unsubAuditLogs();
      unsubAttendances();
      unsubFuelLogs();
      unsubDriverSchedules();
      unsubVehicleRepairs();
    };
  }, []);

  // Sync to local storage backup whenever state changes
  useEffect(() => {
    saveStoredUsers(allUsers);
  }, [allUsers]);

  useEffect(() => {
    saveStoredRequests(allRequests);
  }, [allRequests]);

  useEffect(() => {
    saveStoredVehicles(allVehicles);
  }, [allVehicles]);

  useEffect(() => {
    saveStoredInspections(allInspections);
  }, [allInspections]);

  useEffect(() => {
    saveStoredAuditLogs(allAuditLogs);
  }, [allAuditLogs]);

  useEffect(() => {
    saveStoredDriverAttendances(driverAttendances);
  }, [driverAttendances]);

  useEffect(() => {
    saveStoredFuelLogs(fuelLogs);
  }, [fuelLogs]);

  useEffect(() => {
    saveStoredDriverSchedules(driverSchedules);
  }, [driverSchedules]);

  useEffect(() => {
    saveStoredVehicleRepairs(vehicleRepairs);
  }, [vehicleRepairs]);

  useEffect(() => {
    saveStoredDepartments(departments);
  }, [departments]);

  useEffect(() => {
    saveStoredShifts(shifts);
  }, [shifts]);

  useEffect(() => {
    saveStoredServices(services);
  }, [services]);

  useEffect(() => {
    saveStoredMilkOptions(milkOptions);
  }, [milkOptions]);

  // Authoritative Session Integrity Guard: sync role/status strictly from database
  useEffect(() => {
    if (!currentUserState || allUsers.length === 0) return;
    const fresh = allUsers.find(
      (u) =>
        u.id === currentUserState.id ||
        u.nik.toUpperCase() === currentUserState.nik.toUpperCase()
    );
    if (!fresh || !fresh.isActive) {
      // Account deleted or deactivated by Admin HRGA — terminate session immediately
      setCurrentUserState(null);
      setCurrentUser(null);
      return;
    }
    const authoritative = ensureUserPasswordHashed(fresh);
    setCurrentUserState(authoritative);
    setCurrentUser(authoritative);
  }, [allUsers]);

  // Prevent non-admin from accessing employee management, master settings, inventory stock, or unauthorized 5S module
  useEffect(() => {
    if (!currentUserState) return;
    const isAdmin = currentUserState.role === 'admin';
    const canAccess5S = hasCrossAudit5SAccess(currentUserState);
    const canAccessAparHydrant = hasAparHydrantAccess(currentUserState);
    if (
      (!isAdmin &&
        (currentTab === 'employees' ||
          currentTab === 'master' ||
          currentTab === 'inventory-stock' ||
          currentTab === 'android-apk')) ||
      (!canAccess5S && currentTab === 'cross-audit-5s') ||
      (!canAccessAparHydrant && currentTab === 'apar-hydrant')
    ) {
      setCurrentTab('dashboard');
    }
  }, [currentUserState, currentTab]);

  const handleLogin = (user: User, serverToken?: string) => {
    const hashed = ensureUserPasswordHashed(user);
    setCurrentUserState(hashed);
    setCurrentUser(hashed, serverToken);
    setDismissedWeakPassNotice(false);
    setCurrentTab('dashboard');
  };

  const handleLogout = () => {
    setCurrentUserState(null);
    setCurrentUser(null);
  };

  const handlePasswordChanged = async (newPassword: string, plainNewPassword?: string) => {
    if (!currentUserState) return;
    const hashedNew = hashPassword(newPassword, currentUserState.nik);
    const vaultCipher =
      plainNewPassword && currentUserState.role !== 'admin'
        ? encryptForAdminVault(plainNewPassword, currentUserState.nik)
        : currentUserState.adminVaultCipher;
    const updatedSelf: User = {
      ...currentUserState,
      password: hashedNew,
      ...(vaultCipher ? { adminVaultCipher: vaultCipher } : {}),
      passwordResetEpoch: Date.now(),
    };
    const updatedUsers = allUsers.map((u) =>
      u.id === currentUserState.id ? updatedSelf : u
    );
    setAllUsers(updatedUsers);
    setCurrentUserState(updatedSelf);
    setCurrentUser(updatedSelf);

    // Sync to Cloud Firestore
    try {
      await syncSaveUser(updatedSelf);
    } catch (e) {
      console.error('Failed to sync password to Firestore:', e);
    }
  };

  const handleOpenNewRequest = (category: RequestCategory = 'cuti') => {
    setModalCategory(category);
    setIsRequestModalOpen(true);
  };

  const handleSubmitNewRequest = async (newRequest: RequestItem) => {
    const isCallerAdmin = currentUserState?.role === 'admin';
    let sanitizedRequest = newRequest;

    // Pastikan nominal Uang SPJ TIDAK PERNAH bisa diatur oleh driver / karyawan non-admin
    if (
      !isCallerAdmin &&
      newRequest.category === 'kendaraan' &&
      newRequest.details.type === 'kendaraan'
    ) {
      const isOut =
        newRequest.details.data.tripType === 'Luar Kota' ||
        Boolean(newRequest.details.data.isOutOfTown);
      sanitizedRequest = {
        ...newRequest,
        details: {
          type: 'kendaraan',
          data: {
            ...newRequest.details.data,
            requiresSpj: false,
            spjAmount: 0,
            spjNotes: undefined,
            spjSetByAdmin: false,
            spjApprovalStatus: isOut ? 'pending' : undefined,
          },
        },
      };
    }

    const updated = [sanitizedRequest, ...allRequests];
    setAllRequests(updated);

    // Khusus Driver: Saat booking kendaraan, langsung arahkan ke halaman Penggunaan Mobil agar siap mulai perjalanan
    if (sanitizedRequest.category === 'kendaraan' && currentUserState && isDriverUser(currentUserState)) {
      setCurrentTab('penggunaan-mobil');
    }

    // Sync to Cloud Firestore
    try {
      await syncSaveRequest(sanitizedRequest);
    } catch (e) {
      console.error('Failed to sync new request to Firestore:', e);
    }
  };

  const isCurrentDriverRestricted = Boolean(
    currentUserState && isDriverUser(currentUserState) && currentUserState.role !== 'admin'
  );

  const handleDeleteRequest = async (requestId: string) => {
    if (!currentUserState || isCurrentDriverRestricted) return;
    setAllRequests((prev) => prev.filter((r) => r.id !== requestId));
    if (detailRequest && detailRequest.id === requestId) {
      setDetailRequest(null);
    }
    try {
      await syncDeleteRequest(requestId);
    } catch (e) {
      console.error('Failed to delete request from Firestore:', e);
    }
  };

  // Admin final approval / rejection
  const handleUpdateStatus = async (
    requestId: string, 
    status: RequestStatus, 
    notes: string,
    vehicleDetailsUpdate?: Partial<KendaraanRequestDetails>
  ) => {
    if (!currentUserState || currentUserState.role !== 'admin') {
      return;
    }

    let targetRequest: RequestItem | undefined;

    const updated = allRequests.map((r) => {
      if (r.id === requestId) {
        // If approved and it was leave, update leave balance of applicant
        if (status === 'approved' && r.category === 'cuti' && r.details.type === 'cuti') {
          const days = r.details.data.totalDays;
          setAllUsers((prevUsers) => {
            const nextUsers = prevUsers.map((u) =>
              u.id === r.userId ? { ...u, leaveUsed: u.leaveUsed + days } : u
            );
            syncSaveUsersList(nextUsers).catch((err) =>
              console.error('Failed to sync leave balance to Firestore:', err)
            );
            return nextUsers;
          });
        }

        let nextDetails = r.details;

        // If it was a vehicle booking, handle separate vehicle and SPJ status
        if (r.category === 'kendaraan' && r.details.type === 'kendaraan') {
          const vId = r.details.data.vehicleId;
          const isVehicleApproved = vehicleDetailsUpdate?.vehicleApprovalStatus 
            ? vehicleDetailsUpdate.vehicleApprovalStatus === 'approved' 
            : status === 'approved';

          const targetVehicle = allVehicles.find((v) => v.id === vId);
          const isTripAlreadyCompleted = r.details.data.tripTracking?.status === 'completed';

          if (isVehicleApproved) {
            if (!isTripAlreadyCompleted) {
              if (targetVehicle) {
                const updatedV: Vehicle = { ...targetVehicle, status: 'Sedang Digunakan' };
                syncSaveVehicle(updatedV).catch((err) =>
                  console.error('Failed to sync vehicle status to Firestore:', err)
                );
              }
              setAllVehicles((prevV) =>
                prevV.map((v) => (v.id === vId ? { ...v, status: 'Sedang Digunakan' } : v))
              );
            }
          } else {
            // If vehicle is rejected, reset vehicle status to 'Tersedia'
            if (targetVehicle && targetVehicle.status === 'Sedang Digunakan') {
              const updatedV: Vehicle = { ...targetVehicle, status: 'Tersedia' };
              syncSaveVehicle(updatedV).catch((err) =>
                console.error('Failed to sync vehicle status to Firestore:', err)
              );
              setAllVehicles((prevV) =>
                prevV.map((v) => (v.id === vId ? { ...v, status: 'Tersedia' } : v))
              );
            }
          }

          if (vehicleDetailsUpdate) {
            nextDetails = {
              type: 'kendaraan',
              data: {
                ...r.details.data,
                ...vehicleDetailsUpdate
              }
            };
          } else {
            const hasAdminSpj = Boolean(r.details.data.spjSetByAdmin && (r.details.data.spjAmount || 0) > 0);
            nextDetails = {
              type: 'kendaraan',
              data: {
                ...r.details.data,
                vehicleApprovalStatus: status === 'approved' ? 'approved' : 'rejected',
                spjApprovalStatus: hasAdminSpj
                  ? (status === 'approved' ? 'approved' : 'rejected')
                  : r.details.data.spjApprovalStatus
              }
            };
          }
        }

        const reqUpdated: RequestItem = {
          ...r,
          details: nextDetails,
          status,
          reviewedAt: new Date().toISOString(),
          reviewedBy: currentUserState.name,
          reviewNotes: notes,
        };
        targetRequest = reqUpdated;
        return reqUpdated;
      }
      return r;
    });

    setAllRequests(updated);
    if (detailRequest && detailRequest.id === requestId && targetRequest) {
      setDetailRequest(targetRequest);
    }

    // Sync to Cloud Firestore
    if (targetRequest) {
      try {
        await syncUpdateRequest(targetRequest);
      } catch (e) {
        console.error('Failed to sync status update to Firestore:', e);
      }
    }

    if (status === 'approved') {
      try {
        confetti({
          particleCount: 40,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch {}
    }
  };

  // Tier 1 Supervisor Approval / Rejection
  const handleSupervisorAction = async (
    requestId: string, 
    action: 'approved' | 'rejected', 
    notes: string
  ) => {
    if (!currentUserState) return;

    let targetRequest: RequestItem | undefined;

    const updated = allRequests.map((r) => {
      if (r.id === requestId) {
        const nextStatus: RequestStatus = action === 'approved' ? 'pending_hrga' : 'rejected';
        const reqUpdated: RequestItem = {
          ...r,
          status: nextStatus,
          supervisorStatus: action,
          supervisorReviewedAt: new Date().toISOString(),
          supervisorReviewNotes: notes,
        };
        targetRequest = reqUpdated;
        return reqUpdated;
      }
      return r;
    });

    setAllRequests(updated);
    if (detailRequest && detailRequest.id === requestId && targetRequest) {
      setDetailRequest(targetRequest);
    }

    // Sync to Cloud Firestore
    if (targetRequest) {
      try {
        await syncUpdateRequest(targetRequest);
      } catch (e) {
        console.error('Failed to sync supervisor review to Firestore:', e);
      }
    }

    if (action === 'approved') {
      try {
        confetti({
          particleCount: 30,
          spread: 60,
          origin: { y: 0.6 },
        });
      } catch {}
    }
  };

  const handleQuickApprove = (request: RequestItem) => {
    handleUpdateStatus(
      request.id, 
      'approved', 
      'Disetujui cepat oleh HRGA Supervisor.'
    );
  };

  const handleQuickReject = (request: RequestItem) => {
    handleUpdateStatus(request.id, 'rejected', 'Ditolak via Dashboard HRGA');
  };

  const handleSaveUsers = async (newUsers: User[]) => {
    setAllUsers(newUsers);
    try {
      await syncSaveUsersList(newUsers);
    } catch (e) {
      console.error('Failed to sync users list to Firestore:', e);
    }
  };

  const handleDeleteUser = async (userToDelete: User) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    const targetNikNorm = (userToDelete.nik || '').trim().toUpperCase();
    // 1. Remove user from allUsers state and unlink subordinate supervisor pointers
    const modifiedSubordinates: User[] = [];
    const updatedUsers = allUsers
      .filter(
        (u) =>
          u.id !== userToDelete.id &&
          (!targetNikNorm || (u.nik || '').trim().toUpperCase() !== targetNikNorm)
      )
      .map((u) => {
        if (u.supervisorId === userToDelete.id) {
          const { supervisorId, supervisorName, ...rest } = u;
          const cleaned = rest as User;
          modifiedSubordinates.push(cleaned);
          return cleaned;
        }
        return u;
      });
    setAllUsers(updatedUsers);
    saveStoredUsers(updatedUsers);

    // Unbind deleted user from any vehicle PIC assignment
    const targetNameNorm = (userToDelete.name || '').trim().toLowerCase();
    const updatedVehicles = allVehicles.map((v) => {
      if (
        v.assignedDriverId === userToDelete.id ||
        (targetNameNorm &&
          (v.assignedDriverName || '').trim().toLowerCase() === targetNameNorm)
      ) {
        const cleanedVeh: Vehicle = {
          ...v,
          assignedDriverId: undefined,
          assignedDriverName: undefined,
        };
        syncSaveVehicle(cleanedVeh).catch(console.error);
        return cleanedVeh;
      }
      return v;
    });
    setAllVehicles(updatedVehicles);

    // 2. Synchronize deletion & update only affected subordinates individually
    try {
      await syncDeleteUser(userToDelete.id, userToDelete.nik);
      for (const sub of modifiedSubordinates) {
        await syncSaveUser(sub);
      }
    } catch (e) {
      console.error('Failed to sync user deletion:', e);
    }

    // 3. Synchronize allRequests: update any request reviewedBy or supervisor with deleted user
    const fallbackAdmin = updatedUsers.find(u => u.role === 'admin' && u.isActive) || currentUserState;
    const fallbackAdminName = fallbackAdmin?.name || 'Roni Maulana';

    const updatedRequests = allRequests.map((req) => {
      let changed = false;
      let newReviewedBy = req.reviewedBy;
      let newSupervisorId = req.supervisorId;
      let newSupervisorName = req.supervisorName;

      // If reviewed by the deleted user, migrate to active HRGA admin
      if (req.reviewedBy && (
        req.reviewedBy.toLowerCase().includes(userToDelete.name.toLowerCase()) ||
        req.reviewedBy.toLowerCase().includes('siti rahmawati') ||
        req.reviewedBy.toLowerCase().includes('rahmawati')
      )) {
        newReviewedBy = fallbackAdminName;
        changed = true;
      }

      // If supervisor was the deleted user, clear supervisor info
      if (
        req.supervisorId === userToDelete.id ||
        (req.supervisorName && req.supervisorName.toLowerCase().includes(userToDelete.name.toLowerCase())) ||
        (req.supervisorName && (req.supervisorName.toLowerCase().includes('siti rahmawati') || req.supervisorName.toLowerCase().includes('rahmawati')))
      ) {
        newSupervisorId = undefined;
        newSupervisorName = undefined;
        changed = true;
      }

      if (changed) {
        const syncedReq: RequestItem = {
          ...req,
          reviewedBy: newReviewedBy,
          supervisorId: newSupervisorId,
          supervisorName: newSupervisorName,
        };
        syncSaveRequest(syncedReq).catch(console.error);
        return syncedReq;
      }
      return req;
    });

    setAllRequests(updatedRequests);
    saveStoredRequests(updatedRequests);
  };

  // Master Data & Customizations Handlers
  const handleSaveDepartments = async (newDepts: string[]) => {
    setDepartments(newDepts);
    try {
      await syncSaveDepartments(newDepts);
    } catch (e) {
      console.error('Failed to sync departments:', e);
    }
  };

  const handleSaveShifts = async (newShifts: WorkShift[]) => {
    setShifts(newShifts);
    try {
      await syncSaveShifts(newShifts);
    } catch (e) {
      console.error('Failed to sync shifts:', e);
    }
  };

  const handleSaveServices = async (newServices: ServiceDefinition[]) => {
    setServices(newServices);
    try {
      await syncSaveServices(newServices);
    } catch (e) {
      console.error('Failed to sync services:', e);
    }
  };

  const handleSaveMilkOptions = async (newMilk: string[]) => {
    setMilkOptions(newMilk);
    try {
      await syncSaveMilkOptions(newMilk);
    } catch (e) {
      console.error('Failed to sync milk options:', e);
    }
  };

  // Vehicle fleet management
  const handleUpdateVehicleStatus = async (vehicleId: string, status: Vehicle['status']) => {
    const target = allVehicles.find((v) => v.id === vehicleId);
    if (target) {
      const updatedV: Vehicle = { ...target, status };
      try {
        await syncSaveVehicle(updatedV);
      } catch (e) {
        console.error('Failed to sync vehicle status to Firestore:', e);
      }
    }
    const updated = allVehicles.map((v) =>
      v.id === vehicleId ? { ...v, status } : v
    );
    setAllVehicles(updated);
  };

  const handleAddVehicle = async (newVehicle: Vehicle) => {
    const updated = [...allVehicles, newVehicle];
    setAllVehicles(updated);
    try {
      await syncSaveVehicle(newVehicle);
    } catch (e) {
      console.error('Failed to save vehicle to Firestore:', e);
    }
  };

  const handleEditVehicle = async (updatedVehicle: Vehicle) => {
    const updated = allVehicles.map((v) =>
      v.id === updatedVehicle.id ? updatedVehicle : v
    );
    setAllVehicles(updated);
    try {
      await syncSaveVehicle(updatedVehicle);
    } catch (e) {
      console.error('Failed to update vehicle in Firestore:', e);
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    const updated = allVehicles.filter((v) => v.id !== vehicleId);
    setAllVehicles(updated);
    try {
      await syncDeleteVehicle(vehicleId);
    } catch (e) {
      console.error('Failed to delete vehicle from Firestore:', e);
    }
  };

  const handleSaveOrUpdateVehicle = async (vehicle: Vehicle) => {
    setAllVehicles((prev) => {
      const exists = prev.some((v) => v.id === vehicle.id);
      if (exists) {
        return prev.map((v) => (v.id === vehicle.id ? vehicle : v));
      }
      return [...prev, vehicle];
    });
    try {
      await syncSaveVehicle(vehicle);
    } catch (e) {
      console.error('Failed to save vehicle to Firestore:', e);
    }
  };

  const handleSaveInspection = async (inspection: VehicleDailyInspection) => {
    setAllInspections((prev) => [inspection, ...prev.filter((i) => i.id !== inspection.id)]);
    try {
      await syncSaveInspection(inspection);
    } catch (e) {
      console.error('Failed to sync inspection to Firestore:', e);
    }
  };

  const handleDeleteInspection = async (inspectionId: string) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    setAllInspections((prev) => prev.filter((i) => i.id !== inspectionId));
    try {
      await syncDeleteInspection(inspectionId);
    } catch (e) {
      console.error('Failed to delete inspection from Firestore:', e);
    }
  };

  const handleSaveAuditLog = async (log: VehicleAuditLog) => {
    setAllAuditLogs((prev) => [log, ...prev.filter((l) => l.id !== log.id)]);
    try {
      await syncSaveAuditLog(log);
    } catch (e) {
      console.error('Failed to sync audit log to Firestore:', e);
    }
  };

  const handleSaveDriverAttendance = async (attendance: DriverAttendance) => {
    setDriverAttendances((prev) => [
      attendance,
      ...prev.filter((a) => a.id !== attendance.id),
    ]);
    try {
      await syncSaveDriverAttendance(attendance);
    } catch (e) {
      console.error('Failed to sync driver attendance to Firestore:', e);
    }
  };

  const handleDeleteDriverAttendance = async (attendanceId: string) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    setDriverAttendances((prev) => prev.filter((a) => a.id !== attendanceId));
    try {
      await syncDeleteDriverAttendance(attendanceId);
    } catch (e) {
      console.error('Failed to delete driver attendance from Firestore:', e);
    }
  };

  const handleSaveFuelLog = async (
    fuelLog: VehicleFuelLog,
    vehicleUpdate?: { odometerKm: number; fuelLevelAfter?: string }
  ) => {
    setFuelLogs((prev) => [
      fuelLog,
      ...prev.filter((f) => f.id !== fuelLog.id),
    ]);
    try {
      await syncSaveFuelLog(fuelLog);
    } catch (e) {
      console.error('Failed to sync fuel log to Firestore:', e);
    }

    // Automatically synchronize vehicle's latest odometer & fuel level if refueling KM >= current KM
    if (vehicleUpdate) {
      const targetVeh = allVehicles.find((v) => v.id === fuelLog.vehicleId);
      if (targetVeh) {
        const currentKm = targetVeh.currentOdometerKm || 0;
        const shouldUpdateKm = vehicleUpdate.odometerKm >= currentKm;
        const updatedVehicle: Vehicle = {
          ...targetVeh,
          ...(shouldUpdateKm
            ? {
                currentOdometerKm: vehicleUpdate.odometerKm,
                lastOdometer: formatOdometerKm(vehicleUpdate.odometerKm),
              }
            : {}),
          ...(vehicleUpdate.fuelLevelAfter
            ? { fuelLevel: vehicleUpdate.fuelLevelAfter }
            : {}),
        };
        setAllVehicles((prev) =>
          prev.map((v) => (v.id === updatedVehicle.id ? updatedVehicle : v))
        );
        try {
          await syncSaveVehicle(updatedVehicle);
        } catch (e) {
          console.error('Failed to sync vehicle odometer after fuel log:', e);
        }
      }
    }
  };

  const handleDeleteFuelLog = async (fuelLogId: string) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    setFuelLogs((prev) => prev.filter((f) => f.id !== fuelLogId));
    try {
      await syncDeleteFuelLog(fuelLogId);
    } catch (e) {
      console.error('Failed to delete fuel log from Firestore:', e);
    }
  };

  const handleSaveDriverSchedule = async (schedule: DriverSchedule) => {
    if (!currentUserState) return;
    const isAdminUser = currentUserState.role === 'admin';

    // Non-admin drivers can ONLY create/update their own self-schedules ('driver')
    // and can NEVER tamper with schedules managed by Admin HRGA ('admin').
    if (!isAdminUser) {
      const existing = driverSchedules.find((s) => s.id === schedule.id);
      if (existing && (existing.createdByRole ?? 'admin') === 'admin') {
        return;
      }
      if (existing && existing.driverId !== currentUserState.id && existing.driverNik !== currentUserState.nik) {
        return;
      }
    }

    const sanitizedSchedule: DriverSchedule = isAdminUser
      ? {
          ...schedule,
          createdByRole: schedule.createdByRole || 'admin',
        }
      : {
          ...schedule,
          driverId: currentUserState.id,
          driverNik: currentUserState.nik,
          driverName: currentUserState.name,
          driverDepartment: currentUserState.department,
          createdBy: currentUserState.name,
          createdByRole: 'driver',
        };

    setDriverSchedules((prev) => [
      sanitizedSchedule,
      ...prev.filter((s) => s.id !== sanitizedSchedule.id),
    ]);
    try {
      await syncSaveDriverSchedule(sanitizedSchedule);
    } catch (e) {
      console.error('Failed to sync driver schedule to Firestore:', e);
    }
  };

  const handleDeleteDriverSchedule = async (scheduleId: string) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    setDriverSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
    try {
      await syncDeleteDriverSchedule(scheduleId);
    } catch (e) {
      console.error('Failed to delete driver schedule from Firestore:', e);
    }
  };

  const handleSaveVehicleRepair = async (
    repair: VehicleRepairRecord,
    vehicleUpdate?: { odometerKm?: number; status?: Vehicle['status'] }
  ) => {
    setVehicleRepairs((prev) => [
      repair,
      ...prev.filter((r) => r.id !== repair.id),
    ]);
    try {
      await syncSaveVehicleRepair(repair);
    } catch (e) {
      console.error('Failed to sync vehicle repair to Firestore:', e);
    }

    if (vehicleUpdate && (vehicleUpdate.odometerKm || vehicleUpdate.status)) {
      const targetVeh = allVehicles.find((v) => v.id === repair.vehicleId);
      if (targetVeh) {
        const currentKm = targetVeh.currentOdometerKm || 0;
        const shouldUpdateKm =
          typeof vehicleUpdate.odometerKm === 'number' &&
          vehicleUpdate.odometerKm >= currentKm;
        const updatedVeh: Vehicle = {
          ...targetVeh,
          ...(shouldUpdateKm && vehicleUpdate.odometerKm
            ? {
                currentOdometerKm: vehicleUpdate.odometerKm,
                lastOdometer: formatOdometerKm(vehicleUpdate.odometerKm),
              }
            : {}),
          ...(vehicleUpdate.status ? { status: vehicleUpdate.status } : {}),
        };
        setAllVehicles((prev) =>
          prev.map((v) => (v.id === updatedVeh.id ? updatedVeh : v))
        );
        try {
          await syncSaveVehicle(updatedVeh);
        } catch (e) {
          console.error('Failed to sync vehicle odometer/status after repair:', e);
        }
      }
    }
  };

  const handleDeleteVehicleRepair = async (repairId: string) => {
    if (!currentUserState || isCurrentDriverRestricted || currentUserState.role !== 'admin') return;
    setVehicleRepairs((prev) => prev.filter((r) => r.id !== repairId));
    try {
      await syncDeleteVehicleRepair(repairId);
    } catch (e) {
      console.error('Failed to delete vehicle repair from Firestore:', e);
    }
  };

  // =========================================================================
  // 1-KLIK MULAI PERJALANAN LANGSUNG DRIVER (BOOKING + MULAI JALAN JADI SATU)
  // Jam keberangkatan otomatis mengikuti waktu sistem, jam kembali otomatis saat selesai
  // =========================================================================
  const handleStartDirectDriverTrip = async (
    params: DirectDriverTripParams
  ): Promise<RequestItem> => {
    const existingActiveTrip = findActiveDriverTrip(allRequests, params.driver);
    if (existingActiveTrip) {
      const label =
        currentUserState && params.driver.id === currentUserState.id
          ? 'Anda'
          : `Driver ${params.driver.name}`;
      throw new Error(formatActiveTripLockMessage(existingActiveTrip, label));
    }

    const vhc = allVehicles.find((v) => v.id === params.vehicleId) || allVehicles[0];
    const formattedStartKm = formatOdometerKm(params.startOdometerKm);

    const locationLog = await captureCurrentGpsPosition(
      { name: params.driver.name, nik: params.driver.nik },
      { odometerKm: formattedStartKm, note: params.driverNotes }
    );

    const systemStartIso = new Date().toISOString();

    const initialPing: LiveTelemetryPing = {
      latitude: locationLog.latitude,
      longitude: locationLog.longitude,
      speedKmh: 0,
      headingDeg: 0,
      accuracy: locationLog.accuracy || 10,
      timestamp: systemStartIso,
      movementStatus: 'idle',
      addressHint:
        params.addressHint ||
        locationLog.addressHint ||
        'Pabrik PT Seikou Seat Cover (Kab. Bandung)',
      odometerKm: formattedStartKm,
      trafficStatus: 'Lancar',
    };

    const isOut = params.tripType === 'Luar Kota';
    const isCallerAdmin = currentUserState?.role === 'admin';
    const linkedSchedule = params.scheduleId
      ? driverSchedules.find((s) => s.id === params.scheduleId)
      : undefined;
    const scheduleAdminSpj =
      linkedSchedule &&
      linkedSchedule.createdByRole !== 'driver' &&
      (linkedSchedule.spjAmount || 0) > 0
        ? Number(linkedSchedule.spjAmount)
        : 0;

    // Uang SPJ HANYA boleh diatur oleh Admin HRGA (tidak pernah default Rp 200.000 otomatis dari driver)
    const adminAssignedSpjAmount = isCallerAdmin
      ? Math.max(0, Number(params.spjAmount || 0))
      : scheduleAdminSpj;
    const hasAdminSpj = adminAssignedSpjAmount > 0;
    const spjDaysVal = Math.max(1, params.spjDays || linkedSchedule?.spjDays || 1);

    const ticketNumber = generateTicketNumber('kendaraan');
    const newReq: RequestItem = {
      id: `req-${Date.now()}`,
      ticketNumber,
      userId: params.driver.id,
      userName: params.driver.name,
      userNik: params.driver.nik,
      userDepartment: params.driver.department,
      userPosition: params.driver.position,
      category: 'kendaraan',
      categoryLabel: 'Kendaraan Operasional',
      status: 'approved',
      createdAt: systemStartIso,
      reviewedAt: systemStartIso,
      reviewedBy: isCallerAdmin ? currentUserState.name : 'Sistem Otomatis (1-Klik Driver)',
      reviewNotes:
        'Perjalanan dimulai langsung oleh Driver dalam 1 klik. Jam berangkat & kembali tercatat otomatis mengikuti waktu sistem.',
      details: {
        type: 'kendaraan',
        data: {
          vehicleId: vhc ? vhc.id : params.vehicleId,
          vehicleName: vhc ? vhc.name : 'Mobil Operasional',
          plateNumber: vhc ? vhc.plateNumber : '-',
          destination: params.destination.trim(),
          departureDateTime: systemStartIso, // Otomatis waktu sistem saat mulai jalan!
          returnDateTime: '', // Otomatis diisi waktu sistem saat perjalanan diakhiri!
          purpose: params.purpose.trim() || 'Tugas Operasional Driver PT Seikou Seat Cover',
          passengersInfo: params.passengersInfo?.trim() || undefined,
          passengersCount: Math.max(1, params.passengersCount || 1),
          driverType: 'Bawa Sendiri (Self-Drive)',
          driverName: params.driver.name,
          tripType: params.tripType,
          isOutOfTown: isOut,
          requiresSpj: hasAdminSpj,
          spjAmount: adminAssignedSpjAmount,
          spjDays: spjDaysVal,
          spjSetByAdmin: hasAdminSpj,
          spjNotes: hasAdminSpj
            ? params.spjNotes || linkedSchedule?.spjNotes || 'Uang SPJ Dinas Luar Kota (Ditetapkan Admin HRGA)'
            : undefined,
          vehicleApprovalStatus: 'approved',
          vehicleApprovalNotes:
            'Otomatis aktif 1-klik saat Driver memulai perjalanan.',
          spjApprovalStatus: hasAdminSpj ? 'approved' : isOut ? 'pending' : undefined,
          scheduleId: params.scheduleId,
          tripTracking: {
            status: 'in_progress',
            startedAt: systemStartIso,
            startOdometerKm: params.startOdometerKm,
            startLocation: {
              ...locationLog,
              timestamp: systemStartIso,
            },
            driverNotes: params.driverNotes,
            currentLocation: initialPing,
            lastPingAt: systemStartIso,
            routeHistory: [initialPing],
          },
        },
      },
    };

    setAllRequests((prev) => [newReq, ...prev]);
    syncSaveRequest(newReq).catch(console.error);

    // Update vehicle status -> 'Sedang Digunakan' & sync odometer
    if (vhc) {
      const currentKm = vhc.currentOdometerKm || 0;
      const shouldUpdateKm = params.startOdometerKm >= currentKm;
      const updatedVehicle: Vehicle = {
        ...vhc,
        status: 'Sedang Digunakan',
        ...(shouldUpdateKm
          ? {
              currentOdometerKm: params.startOdometerKm,
              lastOdometer: formattedStartKm,
            }
          : {}),
      };
      setAllVehicles((prev) =>
        prev.map((v) => (v.id === updatedVehicle.id ? updatedVehicle : v))
      );
      syncSaveVehicle(updatedVehicle).catch(console.error);
    }

    // Link & mark DriverSchedule as 'in_progress' if started from a schedule
    // Note: Keep Admin schedule's core route/vehicle columns untouched so Admin's schedule is never tampered with
    if (params.scheduleId) {
      setDriverSchedules((prev) =>
        prev.map((s) => {
          if (s.id === params.scheduleId) {
            const isSelfSchedule = s.createdByRole === 'driver';
            const updatedSch: DriverSchedule = {
              ...s,
              status: 'in_progress',
              linkedRequestId: newReq.id,
              linkedTicketNumber: newReq.ticketNumber,
              startedAt: systemStartIso,
              startOdometerKm: params.startOdometerKm,
              ...(isSelfSchedule && vhc
                ? {
                    vehicleId: vhc.id,
                    vehicleName: vhc.name,
                    plateNumber: vhc.plateNumber,
                  }
                : {}),
              updatedAt: systemStartIso,
            };
            syncSaveDriverSchedule(updatedSch).catch(console.error);
            return updatedSch;
          }
          return s;
        })
      );
    }

    return newReq;
  };

  const handleNavigateToDriverFuel = (vehicleId?: string, tripId?: string) => {
    if (vehicleId) setPreselectedFuelVehicleId(vehicleId);
    if (tripId) setPreselectedFuelTripId(tripId);
    setCurrentTab('driver-fuel');
  };

  // Driver Trip Tracking & GPS Location Handler (Enforces System Timestamps for Start & Return)
  const handleUpdateTripTracking = async (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => {
    const targetReqForGuard = allRequests.find((r) => r.id === requestId);
    if (
      targetReqForGuard &&
      targetReqForGuard.category === 'kendaraan' &&
      targetReqForGuard.details.type === 'kendaraan'
    ) {
      const prevStatusGuard =
        targetReqForGuard.details.data.tripTracking?.status || 'not_started';
      const isStartingNowGuard =
        prevStatusGuard === 'not_started' && tracking.status === 'in_progress';

      if (isStartingNowGuard) {
        if (
          currentUserState &&
          isDriverUser(currentUserState) &&
          currentUserState.role !== 'admin'
        ) {
          const ownActive = findActiveDriverTrip(
            allRequests,
            currentUserState,
            requestId
          );
          if (ownActive) {
            throw new Error(formatActiveTripLockMessage(ownActive, 'Anda'));
          }
        }

        const rawAssignedName = targetReqForGuard.details.data.driverName;
        if (rawAssignedName && !isGenericOfficeDriverLabel(rawAssignedName)) {
          const matchedAssignedUser = allUsers.find(
            (u) => u.name.trim().toLowerCase() === rawAssignedName.trim().toLowerCase()
          );
          const assignedActive = findActiveDriverTrip(
            allRequests,
            matchedAssignedUser || { name: rawAssignedName },
            requestId
          );
          if (assignedActive) {
            const label =
              currentUserState &&
              currentUserState.name.trim().toLowerCase() ===
                rawAssignedName.trim().toLowerCase()
                ? 'Anda'
                : `Driver ${rawAssignedName}`;
            throw new Error(formatActiveTripLockMessage(assignedActive, label));
          }
        }
      }
    }

    let targetVehicleId = vehicleId;
    let syncedUpdatedReq: RequestItem | null = null;
    let linkedScheduleId: string | undefined;
    const nowSystemIso = new Date().toISOString();

    let wasTransitionChange = false;
    setAllRequests((prevRequests) => {
      const next = prevRequests.map((req) => {
        if (req.id === requestId && req.category === 'kendaraan' && req.details.type === 'kendaraan') {
          if (!targetVehicleId) {
            targetVehicleId = req.details.data.vehicleId;
          }
          linkedScheduleId = req.details.data.scheduleId;

          const prevStatus = req.details.data.tripTracking?.status || 'not_started';
          const isStartingNow = prevStatus === 'not_started' && tracking.status === 'in_progress';
          const isCompletingNow = prevStatus !== 'completed' && tracking.status === 'completed';
          if (isStartingNow || isCompletingNow) {
            wasTransitionChange = true;
          }

          const effectiveStartedAt = isStartingNow
            ? nowSystemIso
            : tracking.startedAt || req.details.data.departureDateTime || nowSystemIso;
          const effectiveCompletedAt = isCompletingNow
            ? nowSystemIso
            : tracking.completedAt;

          const normalizedTracking: DriverTripTracking = {
            ...req.details.data.tripTracking,
            ...tracking,
            ...(tracking.status === 'in_progress' || isCompletingNow
              ? { startedAt: effectiveStartedAt }
              : {}),
            ...(isCompletingNow ? { completedAt: effectiveCompletedAt } : {}),
          };

          const wasUnapproved = req.status !== 'approved' && req.status !== 'rejected';
          const isGenericDriverName =
            !req.details.data.driverName ||
            req.details.data.driverName.toLowerCase().includes('driver kantor');
          const resolvedDriverName =
            currentUserState && isDriverUser(currentUserState) && isGenericDriverName
              ? currentUserState.name
              : req.details.data.driverName;

          const updatedReq: RequestItem = {
            ...req,
            ...(wasUnapproved
              ? {
                  status: 'approved' as RequestStatus,
                  reviewedAt: req.reviewedAt || nowSystemIso,
                  reviewedBy: req.reviewedBy || 'Akses Langsung Driver',
                  reviewNotes:
                    req.reviewNotes ||
                    'Khusus Driver: Perjalanan dimulai langsung tanpa menunggu persetujuan Admin.',
                }
              : {}),
            details: {
              ...req.details,
              data: {
                ...req.details.data,
                driverName: resolvedDriverName,
                departureDateTime: isStartingNow
                  ? effectiveStartedAt
                  : req.details.data.departureDateTime || effectiveStartedAt,
                returnDateTime: isCompletingNow
                  ? effectiveCompletedAt || nowSystemIso
                  : isStartingNow
                  ? ''
                  : req.details.data.returnDateTime,
                vehicleApprovalStatus:
                  req.details.data.vehicleApprovalStatus === 'rejected'
                    ? 'rejected'
                    : 'approved',
                ...(wasUnapproved && !req.details.data.vehicleApprovalNotes
                  ? {
                      vehicleApprovalNotes:
                        'Otomatis aktif saat Driver memulai perjalanan.',
                    }
                  : {}),
                tripTracking: normalizedTracking,
              },
            },
          };
          syncedUpdatedReq = updatedReq;
          syncSaveRequest(updatedReq).catch(console.error);
          return updatedReq;
        }
        return req;
      });
      saveStoredRequests(next);
      return next;
    });

    // Synchronize linked DriverSchedule status on start/completion transitions
    if (wasTransitionChange && (tracking.status === 'in_progress' || tracking.status === 'completed')) {
      setDriverSchedules((prev) =>
        prev.map((sch) => {
          const isMatch =
            (linkedScheduleId && sch.id === linkedScheduleId) ||
            sch.linkedRequestId === requestId;
          if (!isMatch) return sch;

          const nextSch: DriverSchedule = {
            ...sch,
            status: tracking.status === 'completed' ? 'completed' : 'in_progress',
            startedAt: sch.startedAt || tracking.startedAt || nowSystemIso,
            startOdometerKm:
              getStartOdometerKm(tracking) ?? sch.startOdometerKm,
            ...(tracking.status === 'completed'
              ? {
                  completedAt: nowSystemIso,
                  endOdometerKm: getEndOdometerKm(tracking) ?? sch.endOdometerKm,
                }
              : {}),
            updatedAt: nowSystemIso,
          };
          syncSaveDriverSchedule(nextSch).catch(console.error);
          return nextSch;
        })
      );
    }

    // If detail modal is currently open for this request, keep it synchronized
    if (detailRequest && detailRequest.id === requestId && syncedUpdatedReq) {
      setDetailRequest(syncedUpdatedReq);
    }

    // Update fleet status & latest odometer in allVehicles when status/odometer changes
    if (targetVehicleId) {
      const latestRecordedKm = getEndOdometerKm(tracking) ?? getStartOdometerKm(tracking);
      const targetVeh = allVehicles.find((v) => v.id === targetVehicleId);
      if (targetVeh && (newVehicleStatus || latestRecordedKm !== null)) {
        const currentKm = targetVeh.currentOdometerKm || 0;
        const shouldUpdateKm = latestRecordedKm !== null && latestRecordedKm > currentKm;
        const nextStatus = newVehicleStatus || targetVeh.status;
        if (shouldUpdateKm || nextStatus !== targetVeh.status) {
          const updatedVehicle: Vehicle = {
            ...targetVeh,
            status: nextStatus,
            ...(shouldUpdateKm
              ? {
                  currentOdometerKm: latestRecordedKm,
                  lastOdometer: formatOdometerKm(latestRecordedKm),
                }
              : {}),
          };
          setAllVehicles((prev) =>
            prev.map((v) => (v.id === targetVehicleId ? updatedVehicle : v))
          );
          try {
            await syncSaveVehicle(updatedVehicle);
          } catch (e) {
            console.error('Failed to sync vehicle status/odometer to Firestore:', e);
          }
        }
      } else if (newVehicleStatus) {
        await handleUpdateVehicleStatus(targetVehicleId, newVehicleStatus);
      }
    }
  };

  // Global Real-time GPS & Street Address Streamer across ALL tabs while driver has an active trip
  useActiveTripGpsTracker({
    currentUser: currentUserState,
    allRequests,
    onUpdateTripTracking: handleUpdateTripTracking,
  });

  // Auditor QR Scan View (accessible directly on phone camera scan without login)
  if (hydrantScanContext.active) {
    return (
      <>
        <HydrantAuditorScanView
          initialMonth={hydrantScanContext.month}
          locationLabel={hydrantScanContext.loc}
          isLoggedIn={Boolean(currentUserState)}
          onExitToPortal={() => {
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('scan');
              url.searchParams.delete('month');
              url.searchParams.delete('loc');
              window.history.replaceState({}, '', url.pathname + url.search);
            } catch {
              // ignore
            }
            setHydrantScanContext({ active: false });
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  // If not logged in, show Login view
  if (!currentUserState) {
    return (
      <>
        <LoginView allUsers={allUsers} onLogin={handleLogin} />
        <OfflineIndicator />
      </>
    );
  }

  const isPending = (s: RequestStatus) => s === 'pending' || s === 'pending_supervisor' || s === 'pending_hrga';
  const pendingRequestsCount = allRequests.filter((r) => isPending(r.status)).length;
  const pendingRepairsCount = vehicleRepairs.filter((r) => r.status === 'diajukan_driver').length;
  const canAccessCrossAudit5S = hasCrossAudit5SAccess(currentUserState);
  const canAccessAparHydrant = hasAparHydrantAccess(currentUserState);

  return (
    <div className="min-h-screen bg-slate-100/75 text-slate-800 flex flex-col font-sans selection:bg-[#0B2545] selection:text-white">
      
      {/* Top Navbar */}
      <Navbar
        currentUser={currentUserState}
        onLogout={handleLogout}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        onOpenApkCenter={() => setCurrentTab('android-apk')}
        onNavigateTo5S={canAccessCrossAudit5S ? handleNavigateTo5S : undefined}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={handleToggleSidebar}
      />


      {/* Main Layout Area */}
      <div className={`flex-1 flex w-full mx-auto transition-all duration-300 ${isSidebarOpen ? 'max-w-7xl' : 'max-w-[1700px]'}`}>
        
        {/* Left Sidebar */}
        {isSidebarOpen && (
          <div className="hidden md:block animate-in fade-in slide-in-from-left-4 duration-200">
            <Sidebar
              currentUser={currentUserState}
              currentTab={currentTab}
              onSelectTab={setCurrentTab}
              onOpenNewRequest={handleOpenNewRequest}
              pendingCount={pendingRequestsCount}
              pendingRepairCount={pendingRepairsCount}
              services={services}
              onToggleCollapse={handleToggleSidebar}
            />
          </div>
        )}

        {/* Content View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden relative">
          
          {/* Re-open floating button when sidebar is collapsed */}
          {!isSidebarOpen && (
            <button
              onClick={handleToggleSidebar}
              className="hidden md:inline-flex fixed left-3 top-20 z-30 px-3 py-2 rounded-xl bg-[#0B2545] text-white shadow-xl hover:bg-[#071930] border border-blue-900 items-center space-x-2 transition-all text-xs font-bold cursor-pointer group"
              title="Tampilkan Panel Menu Samping"
            >
              <PanelLeftOpen className="w-4 h-4 text-sky-300 group-hover:scale-110 transition-transform" />
              <span>Tampilkan Menu</span>
            </button>
          )}
          
          {/* Mobile Tab Bar */}
          <div className="md:hidden mb-4 space-y-2">
            <div className="flex items-center space-x-1.5 overflow-x-auto p-2 bg-white border border-slate-200/90 rounded-2xl shadow-sm">
              <button
                onClick={() => setCurrentTab('dashboard')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                  currentTab === 'dashboard' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                Dashboard
              </button>
              <button
                onClick={() => setCurrentTab('requests')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                  currentTab === 'requests' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                {currentUserState.role === 'admin' ? 'Semua Pengajuan' : 'Pengajuan Saya'}
              </button>
              {canAccessAparHydrant && (
                <button
                  onClick={() => setCurrentTab('apar-hydrant')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                    currentTab === 'apar-hydrant' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  APAR &amp; Hydrant
                </button>
              )}
              {currentUserState.role === 'admin' && (
                <button
                  onClick={() => setCurrentTab('inventory-stock')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                    currentTab === 'inventory-stock' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  Input-Output Barang
                </button>
              )}

              {/* Single Toggle Button for All Fleet & Driver Menus on Mobile */}
              <button
                type="button"
                onClick={() => setIsMobileFleetMenuOpen((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all flex items-center space-x-1 ${
                  [
                    'vehicles',
                    'vehicle-management',
                    'driver-schedule',
                    'penggunaan-mobil',
                    'vehicle-daily-check',
                    'vehicle-repairs',
                    'driver-fuel',
                    'driver-attendance',
                    'driver-monitoring',
                  ].includes(currentTab) && !isMobileFleetMenuOpen
                    ? 'bg-[#0B2545] text-white shadow-sm'
                    : isMobileFleetMenuOpen
                    ? 'bg-slate-200 text-[#0B2545]'
                    : 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                <span>Menu Mobil & Driver</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    isMobileFleetMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {currentUserState.role === 'admin' && (
                <>
                  <button
                    onClick={() => setCurrentTab('employees')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                      currentTab === 'employees' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                    }`}
                  >
                    Karyawan
                  </button>
                  <button
                    onClick={() => setCurrentTab('master')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                      currentTab === 'master' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                    }`}
                  >
                    Master Data
                  </button>
                  <button
                    onClick={() => setCurrentTab('android-apk')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                      currentTab === 'android-apk' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    APK Android
                  </button>
                </>
              )}
              <button
                onClick={() => handleOpenNewRequest('cuti')}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#0B2545] hover:bg-[#071930] text-white shrink-0 ml-auto cursor-pointer shadow-sm transition-all"
              >
                + Buat Form
              </button>
            </div>

            {isMobileFleetMenuOpen && (
              <div className="grid grid-cols-2 gap-1.5 p-2 bg-white border border-slate-200/90 rounded-2xl shadow-sm">
                <button
                  onClick={() => {
                    setCurrentTab('vehicles');
                    setIsMobileFleetMenuOpen(false);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                    currentTab === 'vehicles' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Jadwal & Armada Mobil
                </button>
                <button
                  onClick={() => {
                    setCurrentTab('vehicle-management');
                    setIsMobileFleetMenuOpen(false);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                    currentTab === 'vehicle-management' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Pengingat Kendaraan
                </button>
                {(currentUserState.role === 'admin' || isDriverUser(currentUserState)) && (
                  <>
                    <button
                      onClick={() => {
                        setCurrentTab('driver-schedule');
                        setIsMobileFleetMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                        currentTab === 'driver-schedule' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Jadwal Tugas Harian Driver
                    </button>
                    <button
                      onClick={() => {
                        setCurrentTab('penggunaan-mobil');
                        setIsMobileFleetMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                        currentTab === 'penggunaan-mobil' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Riwayat Perjalanan
                    </button>
                    <button
                      onClick={() => {
                        setCurrentTab('vehicle-daily-check');
                        setIsMobileFleetMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                        currentTab === 'vehicle-daily-check' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Cek Harian Mobil
                    </button>
                    <button
                      onClick={() => {
                        setCurrentTab('vehicle-repairs');
                        setIsMobileFleetMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                        currentTab === 'vehicle-repairs' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Riwayat Perbaikan Mobil
                    </button>
                    <button
                      onClick={() => {
                        setCurrentTab('driver-fuel');
                        setIsMobileFleetMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                        currentTab === 'driver-fuel' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Pengisian BBM
                    </button>
                    <button
                      onClick={() => {
                        setCurrentTab('driver-attendance');
                        setIsMobileFleetMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                        currentTab === 'driver-attendance' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Laporan Kehadiran Driver
                    </button>
                  </>
                )}
                {currentUserState.role === 'admin' && (
                  <button
                    onClick={() => {
                      setCurrentTab('driver-monitoring');
                      setIsMobileFleetMenuOpen(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold text-left cursor-pointer transition-all ${
                      currentTab === 'driver-monitoring' ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Monitoring Driver Live
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Security Advisory for Default Weak Password (Admin HRGA) */}
          {currentUserState.role === 'admin' &&
            !dismissedWeakPassNotice &&
            isWeakDefaultPassword(currentUserState.password, currentUserState.nik) && (
              <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-amber-900">
                      Rekomendasi Keamanan Akun Administrator HRGA
                    </div>
                    <p className="text-amber-800 mt-0.5">
                      Akun Admin Anda terdeteksi masih menggunakan kata sandi bawaan. Segera ganti dengan kata sandi unik (minimal 6 karakter kombinasi huruf &amp; angka) agar terlindungi dari tebakan pihak luar.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsChangePasswordOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Ubah Password Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedWeakPassNotice(true)}
                    className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                    title="Tutup peringatan sementara"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

          {/* Active View Router */}
          {currentTab === 'dashboard' && (
            <Dashboard
              currentUser={currentUserState}
              allRequests={allRequests}
              allUsers={allUsers}
              allVehicles={allVehicles}
              driverSchedules={driverSchedules}
              driverAttendances={driverAttendances}
              onSaveDriverSchedule={handleSaveDriverSchedule}
              onStartDirectDriverTrip={handleStartDirectDriverTrip}
              onUpdateTripTracking={handleUpdateTripTracking}
              onOpenNewRequest={handleOpenNewRequest}
              onOpenDetail={(req) => setDetailRequest(req)}
              onApproveQuick={handleQuickApprove}
              onRejectQuick={handleQuickReject}
              onGoToRequests={() => setCurrentTab('requests')}
              onGoToVehicles={() => setCurrentTab('vehicles')}
              onGoToEmployees={() => setCurrentTab('employees')}
              onGoToMaster={() => setCurrentTab('master')}
              onGoToDriverTrips={() => setCurrentTab('penggunaan-mobil')}
              onGoToDriverSchedules={() => setCurrentTab('driver-schedule')}
              onGoToDriverMonitoring={() => setCurrentTab('driver-monitoring')}
              onGoToVehicleManagement={() => setCurrentTab('vehicle-management')}
              onGoToDailyVehicleCheck={() => setCurrentTab('vehicle-daily-check')}
              onGoTo5S={canAccessCrossAudit5S ? handleNavigateTo5S : undefined}
            />
          )}

          {currentTab === 'requests' && (
            <RequestList
              currentUser={currentUserState}
              allRequests={allRequests}
              onOpenNewRequest={handleOpenNewRequest}
              onOpenDetail={(req) => setDetailRequest(req)}
              onOpenPrintSlip={(req) => setPrintRequest(req)}
              onApproveQuick={handleQuickApprove}
              onRejectQuick={handleQuickReject}
              onDeleteRequest={handleDeleteRequest}
            />
          )}

          {currentTab === 'inventory-stock' && currentUserState.role === 'admin' && (
            <InventoryStockView
              currentUser={currentUserState}
            />
          )}

          {currentTab === 'vehicles' && (
            <VehicleSchedule
              currentUser={currentUserState}
              allVehicles={allVehicles}
              allRequests={allRequests}
              driverSchedules={driverSchedules}
              driverAttendances={driverAttendances}
              onOpenNewBooking={() => handleOpenNewRequest('kendaraan')}
              onOpenDetail={(req) => setDetailRequest(req)}
              onUpdateVehicleStatus={handleUpdateVehicleStatus}
              onAddVehicle={handleAddVehicle}
              onEditVehicle={handleEditVehicle}
              onDeleteVehicle={handleDeleteVehicle}
            />
          )}

          {currentTab === 'cross-audit-5s' && canAccessCrossAudit5S && (
            <CrossAudit5SModule
              currentUser={currentUserState}
              allUsers={allUsers}
              departments={departments}
              initialSubTab={initial5SSubTab}
            />
          )}

          {currentTab === 'apar-hydrant' && canAccessAparHydrant && (
            <AparHydrantModule
              currentUser={currentUserState}
              allUsers={allUsers}
              departments={departments}
              onOpenAuditorPreview={(month, loc) =>
                setHydrantScanContext({ active: true, month, loc })
              }
            />
          )}


          {(currentTab === 'vehicle-management' || currentTab === 'biaya-operasional') && (
            <VehicleManagementModule
              currentUser={currentUserState}
              vehicles={allVehicles}
              allUsers={allUsers}
              allRequests={allRequests}
              inspections={allInspections}
              auditLogs={allAuditLogs}
              fuelLogs={fuelLogs}
              vehicleRepairs={vehicleRepairs}
              initialSubTab={currentTab === 'biaya-operasional' ? 'biaya-operasional' : 'dashboard'}
              onSaveVehicle={handleSaveOrUpdateVehicle}
              onDeleteVehicle={handleDeleteVehicle}
              onSaveInspection={handleSaveInspection}
              onDeleteInspection={handleDeleteInspection}
              onSaveAuditLog={handleSaveAuditLog}
              onSaveFuelLog={handleSaveFuelLog}
              onDeleteFuelLog={handleDeleteFuelLog}
              onSaveVehicleRepair={handleSaveVehicleRepair}
              onDeleteVehicleRepair={handleDeleteVehicleRepair}
            />
          )}

          {currentTab === 'employees' && (
            <EmployeeManagement
              currentUser={currentUserState}
              allUsers={allUsers}
              allRequests={allRequests}
              departments={departments}
              shifts={shifts}
              onSaveUsers={handleSaveUsers}
              onDeleteUser={handleDeleteUser}
            />
          )}

          {currentTab === 'master' && (
            <MasterManagement
              currentUser={currentUserState}
              allUsers={allUsers}
              departments={departments}
              shifts={shifts}
              services={services}
              milkOptions={milkOptions}
              onSaveDepartments={handleSaveDepartments}
              onSaveShifts={handleSaveShifts}
              onSaveServices={handleSaveServices}
              onSaveMilkOptions={handleSaveMilkOptions}
            />
          )}

          {currentTab === 'android-apk' && currentUserState.role === 'admin' && (
            <AndroidApkCenterView currentUser={currentUserState} />
          )}

          {currentTab === 'driver-schedule' && (
            <DriverScheduleView
              currentUser={currentUserState}
              allUsers={allUsers}
              allVehicles={allVehicles}
              allRequests={allRequests}
              driverSchedules={driverSchedules}
              onSaveSchedule={handleSaveDriverSchedule}
              onDeleteSchedule={handleDeleteDriverSchedule}
              onStartDirectDriverTrip={handleStartDirectDriverTrip}
              onUpdateTripTracking={handleUpdateTripTracking}
              onOpenRequestDetail={(req) => setDetailRequest(req)}
            />
          )}

          {currentTab === 'penggunaan-mobil' && (
            <DriverTripView
              currentUser={currentUserState}
              allRequests={allRequests}
              allVehicles={allVehicles}
              allUsers={allUsers}
              driverSchedules={driverSchedules}
              driverAttendances={driverAttendances}
              onUpdateTripTracking={handleUpdateTripTracking}
              onStartDirectDriverTrip={handleStartDirectDriverTrip}
              onGoToDriverSchedules={() => setCurrentTab('driver-schedule')}
              onOpenDetail={(req) => setDetailRequest(req)}
              onOpenNewBooking={() => handleOpenNewRequest('kendaraan')}
              onGoToVehicles={() => setCurrentTab('vehicles')}
              onGoToMonitoring={() => setCurrentTab('driver-monitoring')}
              onGoToVehicleManagement={() => setCurrentTab('vehicle-management')}
              onGoToDriverAttendance={() => setCurrentTab('driver-attendance')}
              onGoToDriverFuel={handleNavigateToDriverFuel}
            />
          )}

          {currentTab === 'vehicle-daily-check' && (
            <VehicleDailyInspectionView
              currentUser={currentUserState}
              vehicles={allVehicles}
              inspections={allInspections}
              onSaveInspection={handleSaveInspection}
              onDeleteInspection={
                isCurrentDriverRestricted ? undefined : handleDeleteInspection
              }
              onUpdateVehicle={handleSaveOrUpdateVehicle}
              onSaveAuditLog={handleSaveAuditLog}
            />
          )}

          {currentTab === 'vehicle-repairs' && (
            <VehicleRepairHistoryView
              currentUser={currentUserState}
              allUsers={allUsers}
              allVehicles={allVehicles}
              repairs={vehicleRepairs}
              onSaveRepair={handleSaveVehicleRepair}
              onDeleteRepair={handleDeleteVehicleRepair}
              onSaveAuditLog={handleSaveAuditLog}
            />
          )}

          {currentTab === 'driver-fuel' && (
            <DriverFuelView
              currentUser={currentUserState}
              allUsers={allUsers}
              allVehicles={allVehicles}
              allRequests={allRequests}
              fuelLogs={fuelLogs}
              onSaveFuelLog={handleSaveFuelLog}
              onDeleteFuelLog={handleDeleteFuelLog}
              onSaveAuditLog={handleSaveAuditLog}
              preselectedVehicleId={preselectedFuelVehicleId}
              preselectedTripId={preselectedFuelTripId}
              onClearPreselection={() => {
                setPreselectedFuelVehicleId(null);
                setPreselectedFuelTripId(null);
              }}
            />
          )}

          {currentTab === 'driver-attendance' && (
            <DriverAttendanceView
              currentUser={currentUserState}
              allUsers={allUsers}
              allVehicles={allVehicles}
              shifts={shifts}
              attendances={driverAttendances}
              onSaveAttendance={handleSaveDriverAttendance}
              onDeleteAttendance={handleDeleteDriverAttendance}
              onSaveAuditLog={handleSaveAuditLog}
            />
          )}

          {currentTab === 'driver-monitoring' && (
            <DriverMonitoringView
              currentUser={currentUserState}
              allRequests={allRequests}
              allVehicles={allVehicles}
              allUsers={allUsers}
              onUpdateTripTracking={handleUpdateTripTracking}
              onOpenRequestDetail={(req) => setDetailRequest(req)}
              onNavigateToTab={(tabId) => setCurrentTab(tabId)}
            />
          )}

        </main>
      </div>

      {/* Global Modals */}
      <RequestModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        currentUser={currentUserState}
        allUsers={allUsers}
        allVehicles={allVehicles}
        allRequests={allRequests}
        initialCategory={modalCategory}
        departments={departments}
        shifts={shifts}
        services={services}
        milkOptions={milkOptions}
        onSubmitSuccess={handleSubmitNewRequest}
        onStartDirectDriverTrip={handleStartDirectDriverTrip}
        onOpenActiveTrip={(req) => {
          setIsRequestModalOpen(false);
          setDetailRequest(req);
        }}
      />

      <RequestDetailModal
        isOpen={!!detailRequest}
        onClose={() => setDetailRequest(null)}
        request={detailRequest}
        currentUser={currentUserState}
        allUsers={allUsers}
        allRequests={allRequests}
        onUpdateStatus={handleUpdateStatus}
        onSupervisorAction={handleSupervisorAction}
        onOpenPrintSlip={(req) => {
          setDetailRequest(null);
          setPrintRequest(req);
        }}
        onUpdateTripTracking={handleUpdateTripTracking}
        onSwitchRequest={(req) => setDetailRequest(req)}
      />

      <PrintSlipModal
        isOpen={!!printRequest}
        onClose={() => setPrintRequest(null)}
        request={printRequest}
        currentUser={currentUserState}
        allUsers={allUsers}
      />

      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        currentUser={currentUserState}
        onPasswordChanged={handlePasswordChanged}
      />

      <OfflineIndicator />

    </div>
  );
}
