import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { User, RequestItem, Department, UserRole, RequestCategory, WorkShift, INITIAL_DEPARTMENTS, INITIAL_SHIFTS } from '../types';
import { 
  UserPlus, 
  Search, 
  ShieldCheck, 
  Key, 
  Edit3, 
  CheckCircle, 
  XCircle, 
  Lock, 
  Unlock,
  Eye, 
  EyeOff, 
  X, 
  CheckSquare, 
  Square, 
  UserCheck,
  AlertCircle,
  Trash2,
  ShieldAlert,
  KeyRound,
  Copy,
  Check,
  FileSpreadsheet,
  Car,
  Award,
  Flame
} from 'lucide-react';
import { isDriverUser, isPic5SUser, isPicAparHydrantUser } from '../utils/userUtils';
import { PaginationControl } from './PaginationControl';
import {
  hashPassword,
  verifyPassword,
  encryptForAdminVault,
  resolveAdminReadablePassword,
} from '../utils/security';

interface LoginMonitorItem {
  nik: string;
  failedAttempts: number;
  locked: boolean;
  remainingSeconds: number;
  lastAttemptAt: number;
}

interface EmployeeManagementProps {
  currentUser: User;
  allUsers: User[];
  allRequests?: RequestItem[];
  departments?: string[];
  shifts?: WorkShift[];
  onSaveUsers: (users: User[]) => void;
  onDeleteUser?: (deletedUser: User) => Promise<void> | void;
}

export const EmployeeManagement: React.FC<EmployeeManagementProps> = ({
  currentUser,
  allUsers,
  departments,
  shifts,
  onSaveUsers,
  onDeleteUser,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [accountScope, setAccountScope] = useState<'all' | 'drivers' | 'pic5s' | 'pic_apar' | 'trouble'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Admin Password Visibility & Quick Reset / Unlock State
  const [revealedUserIds, setRevealedUserIds] = useState<Record<string, boolean>>({});
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [quickResetUser, setQuickResetUser] = useState<User | null>(null);
  const [quickResetPassword, setQuickResetPassword] = useState('');
  const [quickResetSavedCredentials, setQuickResetSavedCredentials] = useState<{
    name: string;
    nik: string;
    password: string;
  } | null>(null);
  const [copiedCredentialsBanner, setCopiedCredentialsBanner] = useState(false);
  const [loginMonitors, setLoginMonitors] = useState<LoginMonitorItem[]>([]);

  // High-Security Employee Deletion with Admin Password Confirmation
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const fetchLoginMonitors = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/login-monitors');
      if (!res.ok) return;
      const data = (await res.json()) as { monitors?: LoginMonitorItem[] };
      if (Array.isArray(data.monitors)) {
        setLoginMonitors(data.monitors);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (currentUser.role !== 'admin') return;
    fetchLoginMonitors();
    const timer = setInterval(fetchLoginMonitors, 6000);
    return () => clearInterval(timer);
  }, [currentUser.role, fetchLoginMonitors]);

  const monitorByNik = useMemo(() => {
    const map = new Map<string, LoginMonitorItem>();
    loginMonitors.forEach((m) => map.set(m.nik.toUpperCase(), m));
    return map;
  }, [loginMonitors]);

  const handleUnlockDriverAccount = async (target: User, silent = false) => {
    try {
      await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nik: target.nik, userId: target.id }),
      });
    } catch {
      // Continue updating passwordResetEpoch in Firestore for remote HP unlock
    }
    const updated = allUsers.map((u) =>
      u.id === target.id ? { ...u, passwordResetEpoch: Date.now() } : u
    );
    onSaveUsers(updated);
    fetchLoginMonitors();
    if (!silent) {
      showToast(`Kunci sementara untuk ${target.name} (${target.nik}) berhasil dibuka! Driver bisa langsung login kembali.`);
    }
  };

  const handleOpenQuickReset = (target: User) => {
    const existingReadable =
      target.role !== 'admin' ? resolveAdminReadablePassword(target) : null;
    setQuickResetUser(target);
    setQuickResetPassword(existingReadable || '');
    setQuickResetSavedCredentials(null);
    setCopiedCredentialsBanner(false);
  };

  const handleSubmitQuickReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickResetUser) return;
    const plain = quickResetPassword.trim();
    if (plain.length < 4) {
      showToast('Kata sandi minimal 4 karakter agar mudah diketik driver namun tetap valid.');
      return;
    }

    try {
      await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nik: quickResetUser.nik, userId: quickResetUser.id }),
      });
    } catch {
      // Ignore if offline
    }

    const nowEpoch = Date.now();
    const updated = allUsers.map((u) => {
      if (u.id !== quickResetUser.id) return u;
      return {
        ...u,
        password: hashPassword(plain, u.nik),
        ...(u.role !== 'admin'
          ? { adminVaultCipher: encryptForAdminVault(plain, u.nik) }
          : {}),
        passwordResetEpoch: nowEpoch,
      };
    });

    onSaveUsers(updated);
    fetchLoginMonitors();
    setQuickResetSavedCredentials({
      name: quickResetUser.name,
      nik: quickResetUser.nik,
      password: plain,
    });
    showToast(`Kata sandi ${quickResetUser.name} (${quickResetUser.nik}) berhasil diperbarui & kunci login dibuka!`);
  };

  const handleCopyText = async (text: string, userIdForBadge?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (userIdForBadge) {
        setCopiedUserId(userIdForBadge);
        setTimeout(() => setCopiedUserId(null), 2000);
      }
      showToast('Berhasil disalin ke clipboard!');
    } catch {
      showToast(`Sandi: ${text}`);
    }
  };

  const departmentsList: string[] = useMemo(() => {
    return departments && departments.length > 0 ? departments : INITIAL_DEPARTMENTS;
  }, [departments]);

  const shiftsList: string[] = useMemo(() => {
    if (shifts && shifts.length > 0) {
      return shifts.map(s => `${s.name} (${s.timeRange})`);
    }
    return INITIAL_SHIFTS.map(s => `${s.name} (${s.timeRange})`);
  }, [shifts]);

  // Available services list
  const availableServicesList: { id: RequestCategory; label: string; desc: string }[] = [
    { id: 'cuti', label: 'Pengajuan Cuti', desc: 'Izin cuti tahunan, sakit, melahirkan, dll.' },
    { id: 'susu', label: 'Permintaan Susu K3', desc: 'Ransum susu steril pekerja area debu & lem' },
    { id: 'atk', label: 'Pengajuan ATK & Tool', desc: 'Spidol kain, gunting jahit, perlengkapan line' },
    { id: 'kendaraan', label: 'Booking Kendaraan', desc: 'Mobil dinas (Khusus personil Driver & Admin)' },
    { id: 'obat', label: 'Permintaan Obat P3K', desc: 'Obat pusing, pereda nyeri otot, klinik pabrik' },
    { id: 'lembur', label: 'Pengajuan Lembur (SPL)', desc: 'Surat perintah kerja lembur kejar target' },
  ];

  // Add Employee Form State
  const nextNikNumber = useMemo(() => {
    const kryUsers = allUsers.filter(u => u.nik.startsWith('KRY'));
    const maxNum = kryUsers.reduce((acc, u) => {
      const num = parseInt(u.nik.replace('KRY', ''), 10);
      return isNaN(num) ? acc : Math.max(acc, num);
    }, 0);
    return `KRY${String(maxNum + 1).padStart(3, '0')}`;
  }, [allUsers]);

  const [newNik, setNewNik] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('karyawan123');
  const [newRole, setNewRole] = useState<UserRole>('karyawan');
  const [newDept, setNewDept] = useState<string>(departmentsList[0] || 'Departemen Automotive');
  const [newPosition, setNewPosition] = useState('Operator Sewing');
  const [newShift, setNewShift] = useState(shiftsList[0] || 'Shift 1 (07:00 - 15:00)');
  const [newLeaveQuota, setNewLeaveQuota] = useState(12);
  const [newPhone, setNewPhone] = useState('0812-');
  const [newAllowedServices, setNewAllowedServices] = useState<RequestCategory[]>([
    'cuti', 'susu', 'atk', 'obat', 'lembur'
  ]);
  const [newSupervisorId, setNewSupervisorId] = useState<string>('');
  const [newIsSupervisor, setNewIsSupervisor] = useState(false);
  const [newIsDriver, setNewIsDriver] = useState(false);
  const [newIsPic5S, setNewIsPic5S] = useState(false);
  const [newIsPicAparHydrant, setNewIsPicAparHydrant] = useState(false);

  // Edit Employee Form State
  const [editPassword, setEditPassword] = useState('');

  // Pagination per 10 items
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const filteredUsers = useMemo(() => {
    return allUsers.filter((u) => {
      if (accountScope === 'drivers' && !isDriverUser(u)) return false;
      if (accountScope === 'pic5s' && !isPic5SUser(u)) return false;
      if (accountScope === 'pic_apar' && !isPicAparHydrantUser(u)) return false;
      if (accountScope === 'trouble' && !monitorByNik.has(u.nik.toUpperCase())) return false;
      if (selectedDept !== 'all' && !u.department.includes(selectedDept)) return false;
      if (searchTerm.trim() !== '') {
        const q = searchTerm.toLowerCase();
        return u.name.toLowerCase().includes(q) || u.nik.toLowerCase().includes(q) || u.position.toLowerCase().includes(q);
      }
      return true;
    });
  }, [allUsers, accountScope, monitorByNik, selectedDept, searchTerm]);

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [accountScope, selectedDept, searchTerm]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  // Supervisors available to be assigned
  const availableSupervisors = useMemo(() => {
    return allUsers.filter(u => u.isSupervisor || u.role === 'admin');
  }, [allUsers]);

  const handleOpenAdd = () => {
    setNewNik(nextNikNumber);
    setNewName('');
    setNewPassword('karyawan123');
    setNewRole('karyawan');
    setNewDept(departmentsList[0] || 'Departemen Automotive');
    setNewPosition('Operator Sewing');
    setNewShift(shiftsList[0] || 'Shift 1 (07:00 - 15:00)');
    setNewLeaveQuota(12);
    setNewPhone('0812-');
    setNewAllowedServices(['cuti', 'susu', 'atk', 'obat', 'lembur']);
    setNewSupervisorId(availableSupervisors[0]?.id || '');
    setNewIsSupervisor(false);
    setNewIsDriver(false);
    setNewIsPic5S(false);
    setNewIsPicAparHydrant(false);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanNik = newNik.trim().toUpperCase();
    if (allUsers.some(u => u.nik.toUpperCase() === cleanNik)) {
      setFormError(`NIK ${cleanNik} sudah digunakan oleh karyawan lain!`);
      return;
    }
    const cleanPass = newPassword.trim();
    if (cleanPass.length < 4) {
      setFormError('Kata sandi awal minimal 4 karakter.');
      return;
    }

    const assignedSpv = allUsers.find(u => u.id === newSupervisorId);

    const created: User = {
      id: `user-${Date.now()}`,
      nik: cleanNik,
      name: newName.trim(),
      password: hashPassword(cleanPass, cleanNik),
      ...(newRole !== 'admin'
        ? { adminVaultCipher: encryptForAdminVault(cleanPass, cleanNik) }
        : {}),
      passwordResetEpoch: Date.now(),
      role: newRole,
      department: newDept,
      position: newPosition.trim(),
      shift: newShift,
      leaveQuota: Number(newLeaveQuota),
      leaveUsed: 0,
      joinDate: new Date().toISOString().slice(0, 10),
      phone: newPhone.trim(),
      isActive: true,
      allowedServices: newAllowedServices,
      ...(newSupervisorId ? { supervisorId: newSupervisorId } : {}),
      ...(assignedSpv ? { supervisorName: `${assignedSpv.name} (${assignedSpv.position})` } : {}),
      isSupervisor: newIsSupervisor,
      isDriver: newIsDriver,
      isPic5S: newIsPic5S,
      isPicAparHydrant: newIsPicAparHydrant,
    };

    const updated = [...allUsers, created];
    onSaveUsers(updated);
    setIsAddModalOpen(false);
    showToast(`Akun ${created.name} (${created.nik}) berhasil dibuat & tersimpan aman di Brankas Admin.`);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const trimmedNewPass = editPassword.trim();
    if (trimmedNewPass && trimmedNewPass.length < 4) {
      showToast('Reset kata sandi dibatalkan: kata sandi baru minimal 4 karakter.');
      return;
    }

    if (trimmedNewPass) {
      try {
        await fetch('/api/auth/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nik: editingUser.nik, userId: editingUser.id }),
        });
      } catch {
        // Ignore if offline
      }
    }

    const assignedSpv = allUsers.find(u => u.id === editingUser.supervisorId);

    const updated = allUsers.map((u) => {
      if (u.id === editingUser.id) {
        const edited: User = {
          ...editingUser,
          password: trimmedNewPass
            ? hashPassword(trimmedNewPass, editingUser.nik)
            : editingUser.password,
          ...(trimmedNewPass && editingUser.role !== 'admin'
            ? { adminVaultCipher: encryptForAdminVault(trimmedNewPass, editingUser.nik) }
            : {}),
          ...(trimmedNewPass ? { passwordResetEpoch: Date.now() } : {}),
        };
        if (editingUser.supervisorId) {
          edited.supervisorId = editingUser.supervisorId;
          if (assignedSpv) {
            edited.supervisorName = `${assignedSpv.name} (${assignedSpv.position})`;
          }
        } else {
          delete edited.supervisorId;
          delete edited.supervisorName;
        }
        return edited;
      }
      return u;
    });

    onSaveUsers(updated);
    fetchLoginMonitors();
    setEditingUser(null);
    setEditPassword('');
    showToast('Perubahan data & kata sandi karyawan berhasil disimpan.');
  };

  const handleToggleActive = (user: User) => {
    if (user.id === currentUser.id) {
      showToast('Anda tidak dapat menonaktifkan akun Anda sendiri!');
      return;
    }
    const updated = allUsers.map((u) => {
      if (u.id === user.id) {
        const nextActive = !u.isActive;
        showToast(`Akun ${u.name} berhasil ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
        return { ...u, isActive: nextActive };
      }
      return u;
    });
    onSaveUsers(updated);
  };

  const handleDeleteUserClick = (targetUser: User) => {
    if (targetUser.id === currentUser.id) {
      showToast('Anda tidak dapat menghapus akun Admin Anda sendiri yang sedang aktif!');
      return;
    }
    if (targetUser.role === 'admin') {
      const adminCount = allUsers.filter(u => u.role === 'admin').length;
      if (adminCount <= 1) {
        showToast('Tidak dapat menghapus akun Administrator tunggal dalam sistem!');
        return;
      }
    }
    setUserToDelete(targetUser);
    setAdminPasswordConfirm('');
    setDeleteError(null);
    setShowAdminPassword(false);
  };

  const handleConfirmDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToDelete) return;

    setDeleteError(null);

    // Strict Admin Password Verification Check (Salted SHA-256 + Server Check)
    const liveAdmin = allUsers.find((u) => u.id === currentUser.id);
    const inputPass = adminPasswordConfirm.trim();
    let isPasswordValid =
      verifyPassword(inputPass, currentUser.password, currentUser.nik) ||
      (Boolean(liveAdmin?.password) &&
        verifyPassword(inputPass, liveAdmin?.password, liveAdmin?.nik || currentUser.nik));

    try {
      const verifyRes = await fetch('/api/auth/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          password: inputPass,
          itemTitle: `[Hapus Akun Karyawan] ${userToDelete.name} (${userToDelete.nik})`,
        }),
      });
      if (verifyRes.status === 429) {
        const payload = await verifyRes.json().catch(() => ({}));
        setDeleteError(
          payload.message || 'Terlalu banyak percobaan kata sandi salah. Silakan tunggu beberapa saat.'
        );
        return;
      }
      if (verifyRes.ok) {
        const payload = await verifyRes.json().catch(() => ({}));
        if (payload.verified === true) isPasswordValid = true;
      }
    } catch {
      // Fallback to local SHA-256 verification when offline
    }

    if (!isPasswordValid) {
      setDeleteError('Kata sandi Admin salah! Konfirmasi otorisasi penghapusan akun karyawan gagal.');
      return;
    }

    setIsDeleting(true);

    try {
      if (onDeleteUser) {
        await onDeleteUser(userToDelete);
      } else {
        // Remove user and safely unbind any subordinate supervisor pointers
        const updated = allUsers
          .filter((u) => u.id !== userToDelete.id)
          .map((u) => {
            if (u.supervisorId === userToDelete.id) {
              const { supervisorId, supervisorName, ...rest } = u;
              return rest as User;
            }
            return u;
          });

        onSaveUsers(updated);
      }

      showToast(`Akun karyawan ${userToDelete.name} (${userToDelete.nik}) telah berhasil dihapus permanen dari sistem.`);
      setUserToDelete(null);
      setAdminPasswordConfirm('');
    } catch (err) {
      console.error(err);
      setDeleteError('Gagal menghapus user: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleNewService = (svc: RequestCategory) => {
    if (newAllowedServices.includes(svc)) {
      setNewAllowedServices(newAllowedServices.filter(s => s !== svc));
      if (svc === 'kendaraan') setNewIsDriver(false);
    } else {
      setNewAllowedServices([...newAllowedServices, svc]);
      if (svc === 'kendaraan') setNewIsDriver(true);
    }
  };

  const toggleEditService = (svc: RequestCategory) => {
    if (!editingUser) return;
    const currentList = editingUser.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur'];
    const isAdding = !currentList.includes(svc);
    const updatedList = isAdding
      ? [...currentList, svc]
      : currentList.filter(s => s !== svc);
    
    setEditingUser({ 
      ...editingUser, 
      allowedServices: updatedList,
      ...(svc === 'kendaraan' ? { isDriver: isAdding } : {})
    });
  };

  const handleExportCSV = () => {
    const dataToExport = filteredUsers.length > 0 ? filteredUsers : allUsers;
    if (dataToExport.length === 0) {
      showToast('Tidak ada data karyawan untuk diekspor!');
      return;
    }

    const headers = [
      'No',
      'NIK',
      'Nama Karyawan',
      'Role Akun',
      'Departemen',
      'Jabatan / Posisi',
      'Shift Kerja',
      'Status Akun',
      'Bertindak Sebagai Atasan (Foreman/SPV)',
      'Nama Atasan Langsung',
      'Kuota Cuti Tahunan (Hari)',
      'Cuti Terpakai (Hari)',
      'Sisa Cuti (Hari)',
      'Tanggal Bergabung',
      'Nomor Telepon / WhatsApp',
      'Layanan yang Diizinkan'
    ];

    const escapeCsvField = (field: string | number | undefined | null): string => {
      if (field === undefined || field === null) return '""';
      const str = String(field).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = dataToExport.map((u, index) => {
      const remainingLeave = Math.max(0, (u.leaveQuota || 12) - (u.leaveUsed || 0));
      const supervisor = allUsers.find(s => s.id === u.supervisorId);
      const supervisorName = supervisor ? supervisor.name : (u.supervisorName || '-');
      const services = (u.allowedServices && u.allowedServices.length > 0)
        ? u.allowedServices.join(', ')
        : 'Semua 6 Layanan';

      return [
        index + 1,
        escapeCsvField(u.nik),
        escapeCsvField(u.name),
        escapeCsvField(u.role === 'admin' ? 'Administrator HRGA' : 'Karyawan'),
        escapeCsvField(u.department),
        escapeCsvField(u.position),
        escapeCsvField(u.shift),
        escapeCsvField(u.isActive ? 'Aktif' : 'Nonaktif'),
        escapeCsvField(u.isSupervisor ? 'Ya (Atasan Langsung)' : 'Tidak'),
        escapeCsvField(supervisorName),
        u.leaveQuota ?? 12,
        u.leaveUsed ?? 0,
        remainingLeave,
        escapeCsvField(u.joinDate || '-'),
        escapeCsvField(u.phone || '-'),
        escapeCsvField(services)
      ].join(',');
    });

    // Add BOM for Microsoft Excel UTF-8 compatibility
    const csvContent = '\uFEFF' + [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `Data_Karyawan_PT_Seikou_${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`✓ Berhasil mengekspor ${dataToExport.length} data karyawan ke file Excel CSV!`);
  };

  // Strict Security Check: If not Admin, show restricted access screen
  if (currentUser.role !== 'admin') {
    return (
      <div className="p-8 text-center bg-slate-900 border border-red-500/30 rounded-2xl">
        <Lock className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-white">Akses Ditolak (Restricted Access)</h2>
        <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
          Karyawan tidak memiliki hak akses untuk melihat maupun mengelola basis data karyawan PT Seikou Seat Cover. Menu ini dikhususkan untuk Administrator HRGA.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight">
              Manajemen Data Karyawan, Akun & Hak Akses
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800 border border-amber-200 uppercase">
              Admin Only
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Pusat pembuatan akun (NIK & Password), pengaturan hak akses layanan per karyawan, dan penetapan atasan langsung (persetujuan berjenjang).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleExportCSV}
            title="Ekspor daftar data karyawan ke file spreadsheet Excel (.CSV)"
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Ekspor ke Excel (CSV)</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-[#0B2545]/20 transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-sky-300" />
            <span>Buat Akun Karyawan Baru</span>
          </button>
        </div>
      </div>

      {/* Action Toast Notice */}
      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live Alert Banner if Any Driver / Employee is Failing Password or Locked Out */}
      {loginMonitors.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-rose-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                Pantauan Gagal Login / Terkunci Sementara ({loginMonitors.length} Akun)
              </span>
            </div>
            <span className="text-[11px] text-rose-700">
              Klik Buka Kunci atau Lihat / Reset Sandi untuk membantu driver masuk seketika
            </span>
          </div>
          <div className="divide-y divide-rose-200/70 bg-white rounded-xl border border-rose-200/80 px-3">
            {loginMonitors.map((mon) => {
              const matched = allUsers.find(
                (u) => u.nik.toUpperCase() === mon.nik.toUpperCase()
              );
              return (
                <div
                  key={mon.nik}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-slate-800">
                    <span className="font-bold text-[#0B2545]">
                      {matched ? matched.name : `NIK ${mon.nik}`}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      NIK: {mon.nik}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-semibold text-rose-700 tabular-nums">
                      {mon.locked
                        ? `Terkunci Sementara (sisa ${mon.remainingSeconds} dtk)`
                        : `Salah Kata Sandi ${mon.failedAttempts}x`}
                    </span>
                  </div>
                  {matched && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUnlockDriverAccount(matched)}
                        className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5 text-amber-700" />
                        <span>Buka Kunci</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenQuickReset(matched)}
                        className="px-3 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-sky-300" />
                        <span>Lihat / Reset Sandi</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter and Search */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          {/* Search Input */}
          <div className="relative w-full sm:w-68">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari Nama, NIK, atau Posisi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B2545]"
            />
          </div>

          {/* Quick Segmented Filter for Drivers */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setAccountScope('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                accountScope === 'all'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({allUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setAccountScope('drivers')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                accountScope === 'drivers'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Khusus Driver ({allUsers.filter((u) => isDriverUser(u)).length})
            </button>
            <button
              type="button"
              onClick={() => setAccountScope('pic5s')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                accountScope === 'pic5s'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              PIC 5S ({allUsers.filter((u) => isPic5SUser(u)).length})
            </button>
            <button
              type="button"
              onClick={() => setAccountScope('pic_apar')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                accountScope === 'pic_apar'
                  ? 'bg-white text-[#0B2545] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              PIC APAR &amp; Hydrant ({allUsers.filter((u) => isPicAparHydrantUser(u)).length})
            </button>
            {loginMonitors.length > 0 && (
              <button
                type="button"
                onClick={() => setAccountScope('trouble')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  accountScope === 'trouble'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-rose-700 hover:text-rose-900'
                }`}
              >
                Gagal Login ({loginMonitors.length})
              </button>
            )}
          </div>
        </div>

        {/* Dept filter */}
        <div className="w-full lg:w-auto">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full lg:w-60 px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B2545]"
          >
            <option value="all">Semua Departemen ({allUsers.length})</option>
            {departmentsList.map(d => (
              <option key={d} value={d.split('/')[0].trim()}>{d}</option>
            ))}
          </select>
        </div>

      </div>

      {/* Employee Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-[#0B2545] font-bold">
              <tr>
                <th className="px-4 py-3">Karyawan & NIK</th>
                <th className="px-4 py-3">Departemen & Jabatan</th>
                <th className="px-4 py-3">Atasan Langsung (Persetujuan Cuti)</th>
                <th className="px-4 py-3">Hak Akses Layanan</th>
                <th className="px-4 py-3">Kuota Cuti</th>
                <th className="px-4 py-3">Kata Sandi (Brankas Admin)</th>
                <th className="px-4 py-3 text-right">Aksi HRGA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedUsers.map((u) => {
                const allowedList = u.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur'];
                const supervisor = allUsers.find(s => s.id === u.supervisorId);
                const readablePass = u.role !== 'admin' ? resolveAdminReadablePassword(u) : null;
                const isRevealed = Boolean(revealedUserIds[u.id]);
                const loginIssue = monitorByNik.get(u.nik.toUpperCase());

                return (
                  <tr key={u.id} className="hover:bg-blue-50/40 transition-colors">
                    
                    {/* User & NIK */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center space-x-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                          u.role === 'admin' 
                            ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                            : 'bg-blue-50 text-[#0B2545] border border-blue-200'
                        }`}>
                          {u.name.charAt(0)}
                        </div>
                        <div>
                          <div className="font-bold text-[#0B2545] flex items-center space-x-1.5">
                            <span>{u.name}</span>
                            {u.isSupervisor && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                Supervisor
                              </span>
                            )}
                            {isDriverUser(u) && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold flex items-center space-x-1">
                                <Car className="w-2.5 h-2.5" />
                                <span>Driver Resmi</span>
                              </span>
                            )}
                            {isPic5SUser(u) && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold flex items-center space-x-1">
                                <Award className="w-2.5 h-2.5" />
                                <span>PIC 5S</span>
                              </span>
                            )}
                            {isPicAparHydrantUser(u) && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold flex items-center space-x-1">
                                <Flame className="w-2.5 h-2.5 text-amber-600" />
                                <span>PIC APAR &amp; Hydrant</span>
                              </span>
                            )}
                            {!u.isActive && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                Non-Aktif
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 flex items-center space-x-2">
                            <span>NIK: <strong className="text-slate-800">{u.nik}</strong></span>
                            <span>•</span>
                            <span>{u.phone}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Dept & Position */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-800">{u.department}</div>
                      <div className="text-[11px] text-slate-500">{u.position} • {u.shift}</div>
                    </td>

                    {/* Supervisor (Tier 1 Approval) */}
                    <td className="px-4 py-3.5">
                      {supervisor ? (
                        <div>
                          <div className="font-bold text-blue-700 flex items-center space-x-1">
                            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                            <span>{supervisor.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-500">{supervisor.position}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Langsung ke HRGA</span>
                      )}
                    </td>

                    {/* Allowed Services Permissions */}
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {allowedList.map((svc) => (
                          <span
                            key={svc}
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 border border-slate-200 text-slate-700 uppercase"
                          >
                            {svc}
                          </span>
                        ))}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {allowedList.length} dari 6 layanan diizinkan
                      </div>
                    </td>

                    {/* Leave Quota */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-bold text-[#0B2545]">{u.leaveQuota - u.leaveUsed}</span>
                        <span className="text-slate-400">/ {u.leaveQuota} Hari</span>
                      </div>
                      <div className="text-[10px] text-slate-400">{u.leaveUsed} hari terpakai</div>
                    </td>

                    {/* Password Admin Vault + Instant Reset & Unlock */}
                    <td className="px-4 py-3.5">
                      {u.role === 'admin' ? (
                        <div className="flex flex-col space-y-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span>Sandi Admin Terlindungi</span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Ubah lewat menu Ubah Password
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col space-y-1.5 min-w-[170px]">
                          {readablePass ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-[#0B2545] bg-slate-100 px-2 py-0.5 rounded border border-slate-200 select-all">
                                {isRevealed ? readablePass : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedUserIds((prev) => ({
                                    ...prev,
                                    [u.id]: !prev[u.id],
                                  }))
                                }
                                className="p-1 rounded-md text-slate-500 hover:text-[#0B2545] hover:bg-slate-100 cursor-pointer"
                                title={isRevealed ? 'Sembunyikan Kata Sandi' : 'Lihat Kata Sandi Driver/Karyawan'}
                              >
                                {isRevealed ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyText(readablePass, u.id)}
                                className="p-1 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                                title="Salin Kata Sandi"
                              >
                                {copiedUserId === u.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              Sandi kustom lama (klik Atur Sandi agar bisa dilihat)
                            </span>
                          )}

                          {loginIssue && (
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-rose-700 tabular-nums">
                              <span>
                                {loginIssue.locked
                                  ? `Terkunci (${loginIssue.remainingSeconds}d)`
                                  : `Gagal ${loginIssue.failedAttempts}x`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => handleUnlockDriverAccount(u)}
                                className="text-amber-800 hover:underline font-bold cursor-pointer"
                              >
                                Buka Kunci
                              </button>
                            </div>
                          )}

                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleOpenQuickReset(u)}
                              className="font-semibold text-blue-700 hover:underline text-left cursor-pointer whitespace-nowrap"
                            >
                              Atur Sandi / Buka Kunci
                            </button>
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => {
                            setEditingUser(u);
                            setEditPassword('');
                          }}
                          className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 hover:text-[#0B2545] transition-colors cursor-pointer border border-slate-200 shadow-xs"
                          title="Edit Hak Akses, Atasan & Reset Kata Sandi"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                        </button>
                        <button
                          onClick={() => handleToggleActive(u)}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            u.isActive 
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' 
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                          }`}
                          title={u.isActive ? 'Nonaktifkan Akun Sementara' : 'Aktifkan Kembali Akun'}
                        >
                          {u.isActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => handleDeleteUserClick(u)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-800 transition-colors cursor-pointer border border-rose-200 shadow-2xs"
                          title="Hapus Akun Karyawan Permanen (Konfirmasi Password Admin)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>

                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <PaginationControl
          currentPage={currentPage}
          totalItems={filteredUsers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemLabel="karyawan"
        />
      </div>

      {/* Modal: Tambah Akun Karyawan Baru */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
            
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center space-x-2">
                  <UserPlus className="w-4 h-4 text-sky-300" />
                  <span>Daftarkan Akun Karyawan Baru & Atur Hak Akses</span>
                </h3>
                <p className="text-xs text-blue-200/80 mt-0.5">
                  Dikelola terpusat oleh HRGA PT Seikou Seat Cover
                </p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Nomor Induk Karyawan (NIK)
                  </label>
                  <input
                    type="text"
                    value={newNik}
                    onChange={(e) => setNewNik(e.target.value)}
                    required
                    placeholder="Contoh: KRY006"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 font-mono uppercase outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Kata Sandi Awal
                  </label>
                  <input
                    type="text"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    placeholder="Contoh: karyawan123"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#0B2545] font-bold mb-1">
                  Nama Lengkap Karyawan
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  placeholder="Contoh: Agus Setiawan"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Departemen
                  </label>
                  <select
                    value={newDept}
                    onChange={(e: any) => setNewDept(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  >
                    {departmentsList.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Hak Akses Portal (Role)
                  </label>
                  <select
                    value={newRole}
                    onChange={(e: any) => setNewRole(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  >
                    <option value="karyawan">Karyawan (Hanya Pengajuan)</option>
                    <option value="admin">Administrator (Full Akses HRGA)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Jabatan / Posisi Kerja
                  </label>
                  <input
                    type="text"
                    value={newPosition}
                    onChange={(e) => setNewPosition(e.target.value)}
                    required
                    placeholder="Contoh: Operator Sewing Line 3"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Shift Kerja
                  </label>
                  <select
                    value={newShift}
                    onChange={(e) => setNewShift(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  >
                    {shiftsList.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Persetujuan Berjenjang: Supervisor Selection */}
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-2">
                <div className="text-[11px] font-bold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1.5">
                  <UserCheck className="w-4 h-4 text-blue-700" />
                  <span>Persetujuan Berjenjang Cuti (Atasan Langsung)</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Ketika karyawan ini mengajukan cuti, atasan langsung di bawah akan memverifikasi terlebih dahulu sebelum Admin HRGA memberikan persetujuan akhir.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Pilih Atasan Langsung (Foreman/SPV)
                    </label>
                    <select
                      value={newSupervisorId}
                      onChange={(e) => setNewSupervisorId(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 outline-none focus:border-[#0B2545]"
                    >
                      <option value="">Tidak Ada (Langsung ke Admin HRGA)</option>
                      {allUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.position}) - {u.department.split('/')[0]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-2.5 pt-2">
                    <label className="flex items-center space-x-2 text-slate-700 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newIsSupervisor}
                        onChange={(e) => setNewIsSupervisor(e.target.checked)}
                        className="rounded border-slate-300 text-[#0B2545] focus:ring-0"
                      />
                      <span>Bertindak sebagai Supervisor / Foreman</span>
                    </label>

                    <label className="flex items-center space-x-2 text-slate-700 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newIsDriver}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setNewIsDriver(val);
                          if (val && !newAllowedServices.includes('kendaraan')) {
                            setNewAllowedServices([...newAllowedServices, 'kendaraan']);
                          } else if (!val) {
                            setNewAllowedServices(newAllowedServices.filter(s => s !== 'kendaraan'));
                          }
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-0"
                      />
                      <span className="flex items-center space-x-1">
                        <Car className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Hak Akses Driver / Pengemudi Mobil Pabrik</span>
                      </span>
                    </label>

                    <label className="flex items-start space-x-2 text-slate-700 font-semibold cursor-pointer p-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80">
                      <input
                        type="checkbox"
                        checked={newIsPic5S}
                        onChange={(e) => setNewIsPic5S(e.target.checked)}
                        className="rounded border-emerald-400 text-emerald-600 focus:ring-0 mt-0.5"
                      />
                      <div>
                        <span className="flex items-center space-x-1 text-emerald-900">
                          <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Hak Akses PIC 5S (Cross Audit PIC 5S)</span>
                        </span>
                        <span className="block text-[10px] font-normal text-emerald-700 mt-0.5">
                          Hanya karyawan yang dicentang yang dapat mengakses menu Cross Audit PIC 5S.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start space-x-2 text-slate-700 font-semibold cursor-pointer p-2 rounded-xl bg-amber-50/80 border border-amber-200/80">
                      <input
                        type="checkbox"
                        checked={newIsPicAparHydrant}
                        onChange={(e) => setNewIsPicAparHydrant(e.target.checked)}
                        className="rounded border-amber-400 text-amber-600 focus:ring-0 mt-0.5"
                      />
                      <div>
                        <span className="flex items-center space-x-1 text-amber-950">
                          <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Hak Akses PIC APAR &amp; Hydrant</span>
                        </span>
                        <span className="block text-[10px] font-normal text-amber-800 mt-0.5">
                          Hanya karyawan yang ditunjuk yang dapat membuka &amp; mengisi Check Sheet APAR &amp; Hydrant.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* Granular Service Access Permissions */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  <span>Atur Hak Akses 6 Layanan untuk Karyawan Ini</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Centang layanan yang diizinkan untuk diakses & diajukan oleh karyawan ini:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {availableServicesList.map((svc) => {
                    const isChecked = newAllowedServices.includes(svc.id);
                    return (
                      <div
                        key={svc.id}
                        onClick={() => toggleNewService(svc.id)}
                        className={`p-2.5 rounded-xl border flex items-start space-x-2.5 cursor-pointer transition-colors ${
                          isChecked 
                            ? 'bg-blue-50 border-blue-200 text-[#0B2545]' 
                            : 'bg-white border-slate-200 text-slate-500'
                        }`}
                      >
                        <div className="mt-0.5">
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-blue-700" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-xs">{svc.label}</div>
                          <div className="text-[10px] text-slate-500">{svc.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Kuota Cuti Tahunan (Hari)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={newLeaveQuota}
                    onChange={(e) => setNewLeaveQuota(Number(e.target.value))}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    No Telepon / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-sm transition-all cursor-pointer"
                >
                  Simpan Akun
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Akun, Hak Akses & Reset Kata Sandi */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
            
            <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B2545] flex items-center space-x-2">
                  <Edit3 className="w-4 h-4 text-sky-600" />
                  <span>Edit Data, Hak Akses & Atasan Langsung</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  NIK: <span className="font-mono text-[#0B2545] font-bold">{editingUser.nik}</span> • {editingUser.name}
                </p>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={editingUser.name}
                  onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Departemen
                  </label>
                  <select
                    value={editingUser.department}
                    onChange={(e: any) => setEditingUser({ ...editingUser, department: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    {departmentsList.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Role / Akses
                  </label>
                  <select
                    value={editingUser.role}
                    onChange={(e: any) => setEditingUser({ ...editingUser, role: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    <option value="karyawan">Karyawan (Pengajuan Saja)</option>
                    <option value="admin">Administrator (Full Akses HRGA)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    value={editingUser.position}
                    onChange={(e) => setEditingUser({ ...editingUser, position: e.target.value })}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Shift Kerja
                  </label>
                  <select
                    value={editingUser.shift}
                    onChange={(e) => setEditingUser({ ...editingUser, shift: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                  >
                    {shiftsList.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Persetujuan Berjenjang: Supervisor Assignment */}
              <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-2">
                <div className="text-[11px] font-bold text-sky-800 uppercase tracking-wider flex items-center space-x-1.5">
                  <UserCheck className="w-4 h-4 text-sky-600" />
                  <span>Atasan Langsung (Penyetuju Tahap 1 Cuti)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      Atasan Langsung Karyawan Ini
                    </label>
                    <select
                      value={editingUser.supervisorId || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, supervisorId: e.target.value || undefined })}
                      className="w-full px-3 py-2 bg-white border border-blue-200 rounded-xl text-slate-800 outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                    >
                      <option value="">Tidak Ada (Langsung Admin HRGA)</option>
                      {allUsers
                        .filter(u => u.id !== editingUser.id)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.position}) - {u.department.split('/')[0]}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-2.5 pt-2">
                    <label className="flex items-center space-x-2 text-slate-700 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!editingUser.isSupervisor}
                        onChange={(e) => setEditingUser({ ...editingUser, isSupervisor: e.target.checked })}
                        className="rounded bg-white border-slate-300 text-[#0B2545] focus:ring-blue-500"
                      />
                      <span>Bertindak sebagai Supervisor / Foreman</span>
                    </label>

                    <label className="flex items-center space-x-2 text-slate-700 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!editingUser.isDriver}
                        onChange={(e) => {
                          const isDrv = e.target.checked;
                          const currentAllowed = editingUser.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur'];
                          const newAllowed = isDrv 
                            ? (currentAllowed.includes('kendaraan') ? currentAllowed : [...currentAllowed, 'kendaraan'])
                            : currentAllowed.filter(s => s !== 'kendaraan');
                          setEditingUser({ 
                            ...editingUser, 
                            isDriver: isDrv,
                            allowedServices: newAllowed
                          });
                        }}
                        className="rounded bg-white border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="flex items-center space-x-1">
                        <Car className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Hak Akses Driver / Pengemudi Mobil Pabrik</span>
                      </span>
                    </label>

                    <label className="flex items-start space-x-2 text-slate-700 font-medium cursor-pointer p-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80">
                      <input
                        type="checkbox"
                        checked={!!editingUser.isPic5S}
                        onChange={(e) => setEditingUser({ ...editingUser, isPic5S: e.target.checked })}
                        className="rounded bg-white border-emerald-400 text-emerald-600 focus:ring-emerald-500 mt-0.5"
                      />
                      <div>
                        <span className="flex items-center space-x-1 text-emerald-900 font-semibold">
                          <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Hak Akses PIC 5S (Cross Audit PIC 5S)</span>
                        </span>
                        <span className="block text-[10px] text-emerald-700 mt-0.5">
                          Hanya karyawan yang ditunjuk sebagai PIC 5S yang dapat membuka modul Cross Audit PIC 5S.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start space-x-2 text-slate-700 font-medium cursor-pointer p-2 rounded-xl bg-amber-50/80 border border-amber-200/80">
                      <input
                        type="checkbox"
                        checked={!!editingUser.isPicAparHydrant}
                        onChange={(e) =>
                          setEditingUser({ ...editingUser, isPicAparHydrant: e.target.checked })
                        }
                        className="rounded bg-white border-amber-400 text-amber-600 focus:ring-amber-500 mt-0.5"
                      />
                      <div>
                        <span className="flex items-center space-x-1 text-amber-950 font-semibold">
                          <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Hak Akses PIC APAR &amp; Hydrant</span>
                        </span>
                        <span className="block text-[10px] text-amber-800 mt-0.5">
                          Hanya karyawan yang ditunjuk sebagai PIC APAR &amp; Hydrant yang dapat membuka &amp; mengisi Check Sheet APAR &amp; Hydrant.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* Granular Service Access Permissions in Edit */}
              <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-2">
                <div className="text-[11px] font-bold text-amber-900 uppercase tracking-wider flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <span>Pengaturan Hak Akses Layanan Karyawan</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Pilih layanan apa saja yang diizinkan untuk diajukan oleh karyawan ini:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {availableServicesList.map((svc) => {
                    const allowedList = editingUser.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur'];
                    const isChecked = allowedList.includes(svc.id);
                    return (
                      <div
                        key={svc.id}
                        onClick={() => toggleEditService(svc.id)}
                        className={`p-2.5 rounded-xl border flex items-start space-x-2.5 cursor-pointer transition-all ${
                          isChecked 
                            ? 'bg-blue-50/90 border-blue-400 text-[#0B2545] shadow-xs' 
                            : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                        }`}
                      >
                        <div className="mt-0.5">
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-blue-600" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-xs">{svc.label}</div>
                          <div className="text-[10px] text-slate-500">{svc.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Total Kuota Cuti (Hari)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingUser.leaveQuota}
                    onChange={(e) => setEditingUser({ ...editingUser, leaveQuota: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Cuti Terpakai (Hari)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingUser.leaveUsed}
                    onChange={(e) => setEditingUser({ ...editingUser, leaveUsed: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                  />
                </div>
              </div>

              {/* Reset Password Field */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <label className="block text-amber-700 font-bold mb-1 flex items-center space-x-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-600" />
                  <span>Reset Kata Sandi Akun (Terenkripsi SHA-256)</span>
                </label>
                <input
                  type="text"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Ketik minimal 6 karakter jika ingin mereset kata sandi..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 font-mono text-xs"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Demi keamanan anti-peretasan, kata sandi aktif dienkripsi satu arah (SHA-256) dan tidak ditampilkan dalam teks biasa. Kosongkan kolom ini jika tidak ingin mengubah kata sandi.
                </span>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* MODAL CEPAT: LIHAT, RESET KATA SANDI & BUKA KUNCI LOGIN DRIVER */}
      {quickResetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-sky-300" />
                  <span>Bantuan Login &amp; Reset Cepat Kata Sandi</span>
                </h3>
                <p className="text-[11px] text-blue-200/90 mt-0.5">
                  {quickResetUser.name} · NIK:{' '}
                  <strong className="font-mono text-white">{quickResetUser.nik}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickResetUser(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitQuickReset} className="p-6 space-y-4 text-xs">
              {/* Current readable password box */}
              {(() => {
                const currentReadable = resolveAdminReadablePassword(quickResetUser);
                const activeMon = monitorByNik.get(quickResetUser.nik.toUpperCase());
                return (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-semibold">Kata Sandi Aktif Saat Ini:</span>
                      {currentReadable ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-[#0B2545] bg-white px-2.5 py-0.5 rounded-lg border border-slate-200 select-all">
                            {currentReadable}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(currentReadable)}
                            className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                          >
                            Salin
                          </button>
                        </div>
                      ) : (
                        <span className="text-amber-700 font-semibold">
                          Belum tercatat (silakan isi sandi baru di bawah)
                        </span>
                      )}
                    </div>

                    {activeMon && (
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-rose-700">
                        <span className="font-semibold tabular-nums">
                          {activeMon.locked
                            ? `Status: Terkunci sementara (${activeMon.remainingSeconds} dtk)`
                            : `Status: Gagal login ${activeMon.failedAttempts}x`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUnlockDriverAccount(quickResetUser)}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer whitespace-nowrap"
                        >
                          Buka Kunci Saja
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Quick preset buttons */}
              <div className="space-y-1.5">
                <label className="block font-bold text-[#0B2545]">
                  Atur Kata Sandi Baru untuk {quickResetUser.name}
                </label>
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {(() => {
                    const nikPreset =
                      quickResetUser.nik.trim().length >= 4
                        ? quickResetUser.nik.trim()
                        : `${quickResetUser.nik.trim()}123`;
                    return [
                      { label: `Samakan NIK (${nikPreset})`, val: nikPreset },
                      { label: 'karyawan123', val: 'karyawan123' },
                      { label: 'seikou123', val: 'seikou123' },
                      { label: '123456', val: '123456' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setQuickResetPassword(preset.val)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ));
                  })()}
                </div>
                <input
                  type="text"
                  value={quickResetPassword}
                  onChange={(e) => setQuickResetPassword(e.target.value)}
                  placeholder="Ketik kata sandi baru (minimal 4 karakter)..."
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900 outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
                />
                <p className="text-[11px] text-slate-500">
                  Sandi tetap disimpan terenkripsi di Database Google Sheets (aman dari peretas), namun tersimpan di Brankas Admin sehingga Anda selalu bisa melihatnya kapan saja.
                </p>
              </div>

              {quickResetSavedCredentials && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Sandi berhasil diperbarui &amp; kunci login telah dibuka!</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const waText = [
                        'Info Login Portal HRGA PT Seikou Seat Cover',
                        `Nama: ${quickResetSavedCredentials.name}`,
                        `NIK: ${quickResetSavedCredentials.nik}`,
                        `Password: ${quickResetSavedCredentials.password}`,
                      ].join('\n');
                      await handleCopyText(waText);
                      setCopiedCredentialsBanner(true);
                      setTimeout(() => setCopiedCredentialsBanner(false), 2500);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedCredentialsBanner ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Tersalin! Tinggal Tempel (Paste) ke WA Driver</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Salin NIK &amp; Password untuk Dikirim ke WA Driver</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickResetUser(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white font-bold shadow-sm cursor-pointer whitespace-nowrap"
                >
                  Simpan Sandi &amp; Buka Kunci
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL HAPUS AKUN KARYAWAN (HIGH-SECURITY ADMIN PASSWORD CONFIRMATION) */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-rose-200 overflow-hidden my-8 animate-in zoom-in-95 duration-200">
            
            {/* Header with High-Severity Warning Banner */}
            <div className="px-6 py-4 bg-gradient-to-r from-rose-600 to-red-700 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-white/15 backdrop-blur-xs text-white">
                  <ShieldAlert className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">
                    Konfirmasi Hapus Akun Karyawan
                  </h3>
                  <p className="text-[11px] text-rose-100">
                    Otorisasi Keamanan Tingkat Tinggi (Admin Password)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleConfirmDeleteUser} className="p-6 space-y-4">
              
              {/* Target Employee Info Card */}
              <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200/90 text-xs">
                <div className="text-[10px] font-bold uppercase text-rose-700 tracking-wider mb-1">
                  Akun Karyawan yang Akan Dihapus:
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-extrabold text-[#0B2545] text-sm">
                      {userToDelete.name}
                    </div>
                    <div className="text-slate-600 text-[11px]">
                      NIK: <strong className="font-mono text-slate-800">{userToDelete.nik}</strong> • {userToDelete.position}
                    </div>
                    <div className="text-slate-500 text-[10px] mt-0.5">
                      {userToDelete.department}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                    {userToDelete.role.toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Warning Notice */}
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold block">Tindakan ini permanen & sangat fatal!</strong>
                  Akun karyawan akan dihapus dari basis data sistem PT Seikou Seat Cover. Tindakan ini tidak dapat dibatalkan jika sudah dikonfirmasi.
                </div>
              </div>

              {/* Error Alert */}
              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs font-semibold flex items-center space-x-2 animate-in shake">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}

              {/* Admin Password Input */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-bold text-[#0B2545]">
                  Konfirmasi Kata Sandi Admin ({currentUser.name}) <span className="text-rose-600">*</span>
                </label>
                <p className="text-[11px] text-slate-500">
                  Untuk memastikan bukan klik tidak sengaja, masukkan password akun admin Anda saat ini:
                </p>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-4 h-4 text-slate-500" />
                  </div>
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    value={adminPasswordConfirm}
                    onChange={(e) => {
                      setAdminPasswordConfirm(e.target.value);
                      if (deleteError) setDeleteError(null);
                    }}
                    placeholder="Masukkan password admin Anda..."
                    required
                    autoFocus
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-medium outline-none focus:bg-white focus:border-rose-600 focus:ring-2 focus:ring-rose-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword(!showAdminPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-end space-x-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setUserToDelete(null);
                    setAdminPasswordConfirm('');
                    setDeleteError(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isDeleting || !adminPasswordConfirm.trim()}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-rose-600/20 transition-all flex items-center space-x-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-200" />
                  <span>{isDeleting ? 'Menghapus Akun...' : 'Ya, Hapus Akun Karyawan'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};
