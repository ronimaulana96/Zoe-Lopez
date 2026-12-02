import React, { useState } from 'react';
import { User, WorkShift, ServiceDefinition } from '../types';
import { 
  Building2, 
  Clock, 
  Sparkles, 
  Plus, 
  Edit3, 
  Trash2, 
  Save, 
  X, 
  CheckCircle2, 
  Milk, 
  ShieldCheck, 
  FolderPlus,
  HelpCircle,
  Image as ImageIcon,
  FileSpreadsheet
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from './PasswordConfirmDeleteModal';
import { CompanyLogoSettingsPanel } from './CompanyLogoSettings';
import { GoogleSheetsDriveSettings } from './GoogleSheetsDriveSettings';

interface MasterManagementProps {
  currentUser: User;
  allUsers: User[];
  departments: string[];
  shifts: WorkShift[];
  services: ServiceDefinition[];
  milkOptions: string[];
  onSaveDepartments: (departments: string[]) => void;
  onSaveShifts: (shifts: WorkShift[]) => void;
  onSaveServices: (services: ServiceDefinition[]) => void;
  onSaveMilkOptions: (milkOptions: string[]) => void;
}

export const MasterManagement: React.FC<MasterManagementProps> = ({
  currentUser,
  allUsers,
  departments,
  shifts,
  services,
  milkOptions,
  onSaveDepartments,
  onSaveShifts,
  onSaveServices,
  onSaveMilkOptions,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'departments' | 'shifts' | 'services' | 'milk' | 'branding' | 'database'>('departments');

  // --- 1. Departments State ---
  const [newDeptName, setNewDeptName] = useState('');
  const [editingDeptIndex, setEditingDeptIndex] = useState<number | null>(null);
  const [editingDeptValue, setEditingDeptValue] = useState('');

  // --- 2. Shifts State ---
  const [newShiftName, setNewShiftName] = useState('');
  const [newShiftTimeRange, setNewShiftTimeRange] = useState('07:00 - 15:00');
  const [newShiftDesc, setNewShiftDesc] = useState('');
  const [editingShift, setEditingShift] = useState<WorkShift | null>(null);

  // --- 3. Custom Services State ---
  const [newServiceLabel, setNewServiceLabel] = useState('');
  const [newServiceSubtitle, setNewServiceSubtitle] = useState('');
  const [newServiceColor, setNewServiceColor] = useState('sky');
  const [newServiceApproval, setNewServiceApproval] = useState(false);
  const [editingService, setEditingService] = useState<ServiceDefinition | null>(null);

  // --- 4. Milk Options State ---
  const [newMilkName, setNewMilkName] = useState('');
  const [editingMilkIndex, setEditingMilkIndex] = useState<number | null>(null);
  const [editingMilkValue, setEditingMilkValue] = useState('');

  // Notifications
  const [notification, setNotification] = useState<string | null>(null);
  const showNotice = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  // Password-Protected Deletion State for all Master Data items
  const [pendingDelete, setPendingDelete] = useState<{
    category: string;
    title: string;
    warning?: string;
    execute: () => void;
  } | null>(null);

  // Departemen Handlers
  const handleAddDept = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDeptName.trim();
    if (!trimmed) return;
    if (departments.some(d => d.toLowerCase() === trimmed.toLowerCase())) {
      showNotice(`Departemen "${trimmed}" sudah terdaftar.`);
      return;
    }
    const updated = [...departments, trimmed];
    onSaveDepartments(updated);
    setNewDeptName('');
    showNotice(`Departemen "${trimmed}" berhasil ditambahkan & disinkronkan online.`);
  };

  const handleStartEditDept = (index: number) => {
    setEditingDeptIndex(index);
    setEditingDeptValue(departments[index]);
  };

  const handleSaveEditDept = (index: number) => {
    const trimmed = editingDeptValue.trim();
    if (!trimmed) return;
    const updated = [...departments];
    updated[index] = trimmed;
    onSaveDepartments(updated);
    setEditingDeptIndex(null);
    showNotice(`Nama departemen berhasil diperbarui.`);
  };

  const handleDeleteDept = (index: number) => {
    const target = departments[index];
    setPendingDelete({
      category: 'Master Departemen',
      title: target,
      warning: `Departemen "${target}" akan dihapus dari pilihan master departemen perusahaan.`,
      execute: () => {
        const updated = departments.filter((_, i) => i !== index);
        onSaveDepartments(updated);
        showNotice(`Departemen "${target}" telah dihapus.`);
      },
    });
  };

  // Shifts Handlers
  const handleAddShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShiftName.trim() || !newShiftTimeRange.trim()) return;
    const newShift: WorkShift = {
      id: `shift-${Date.now()}`,
      name: newShiftName.trim(),
      timeRange: newShiftTimeRange.trim(),
      description: newShiftDesc.trim() || undefined,
    };
    const updated = [...shifts, newShift];
    onSaveShifts(updated);
    setNewShiftName('');
    setNewShiftTimeRange('07:00 - 15:00');
    setNewShiftDesc('');
    showNotice(`Shift kerja "${newShift.name}" berhasil ditambahkan.`);
  };

  const handleSaveEditShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShift) return;
    const updated = shifts.map(s => s.id === editingShift.id ? editingShift : s);
    onSaveShifts(updated);
    setEditingShift(null);
    showNotice(`Jadwal shift "${editingShift.name}" berhasil diperbarui.`);
  };

  const handleDeleteShift = (shiftId: string) => {
    const target = shifts.find(s => s.id === shiftId);
    if (!target) return;
    setPendingDelete({
      category: 'Pengaturan Shift Kerja',
      title: `${target.name} (${target.timeRange})`,
      warning: `Jadwal shift "${target.name}" akan dihapus dari daftar shift operasional.`,
      execute: () => {
        const updated = shifts.filter(s => s.id !== shiftId);
        onSaveShifts(updated);
        showNotice(`Shift "${target.name}" telah dihapus.`);
      },
    });
  };

  // Services Handlers
  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServiceLabel.trim()) return;
    const key = `svc_${Date.now()}`;
    const newSvc: ServiceDefinition = {
      id: key,
      label: newServiceLabel.trim(),
      subtitle: newServiceSubtitle.trim() || 'Layanan mandiri PT Seikou Seat Cover',
      iconName: 'Sparkles',
      color: newServiceColor,
      isBuiltin: false,
      requiresSupervisorApproval: newServiceApproval,
    };
    const updated = [...services, newSvc];
    onSaveServices(updated);
    setNewServiceLabel('');
    setNewServiceSubtitle('');
    showNotice(`Formulir layanan baru "${newSvc.label}" berhasil ditambahkan & dapat diajukan karyawan.`);
  };

  const handleSaveEditService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    const updated = services.map(s => s.id === editingService.id ? editingService : s);
    onSaveServices(updated);
    setEditingService(null);
    showNotice(`Layanan "${editingService.label}" berhasil diperbarui.`);
  };

  const handleDeleteService = (serviceId: string) => {
    const target = services.find(s => s.id === serviceId);
    if (target?.isBuiltin) {
      showNotice('Layanan bawaan sistem tidak dapat dihapus, namun Anda dapat mengedit detailnya.');
      return;
    }
    if (!target) return;
    setPendingDelete({
      category: 'Formulir Layanan Kustom',
      title: target.label,
      warning: `Formulir layanan "${target.label}" akan dihapus dari portal pengajuan mandiri karyawan.`,
      execute: () => {
        const updated = services.filter(s => s.id !== serviceId);
        onSaveServices(updated);
        showNotice(`Layanan "${target.label}" telah dihapus.`);
      },
    });
  };

  // Milk Options Handlers
  const handleAddMilk = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMilkName.trim();
    if (!trimmed) return;
    const updated = [...milkOptions, trimmed];
    onSaveMilkOptions(updated);
    setNewMilkName('');
    showNotice(`Opsi susu "${trimmed}" ditambahkan.`);
  };

  const handleSaveEditMilk = (index: number) => {
    const trimmed = editingMilkValue.trim();
    if (!trimmed) return;
    const updated = [...milkOptions];
    updated[index] = trimmed;
    onSaveMilkOptions(updated);
    setEditingMilkIndex(null);
    showNotice(`Opsi susu diperbarui.`);
  };

  const handleDeleteMilk = (index: number) => {
    const target = milkOptions[index];
    setPendingDelete({
      category: 'Pilihan Susu K3',
      title: target,
      warning: `Opsi susu "${target}" akan dihapus dari daftar pilihan cepat formulir Susu K3.`,
      execute: () => {
        const updated = milkOptions.filter((_, i) => i !== index);
        onSaveMilkOptions(updated);
        showNotice(`Opsi susu "${target}" dihapus.`);
      },
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight flex items-center space-x-2">
              <Building2 className="w-6 h-6 text-sky-600" />
              <span>Pengaturan Master Data & Formulir Layanan</span>
            </h1>
            <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-50 text-amber-800 border border-amber-200 uppercase tracking-wide">
              Admin HRGA
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Sesuaikan struktur departemen, shift jam kerja pabrik, formulir layanan tambahan, dan opsi susu PT Seikou Seat Cover (Kab. Bandung).
          </p>
        </div>

        {notification && (
          <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center space-x-2 animate-in fade-in shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notification}</span>
          </div>
        )}
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex items-center space-x-2 border-b border-slate-200 pb-3 overflow-x-auto">
        <button
          onClick={() => setActiveSubTab('departments')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 shrink-0 ${
            activeSubTab === 'departments'
              ? 'bg-[#0B2545] text-white shadow-md shadow-blue-950/20'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Master Departemen ({departments.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('shifts')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 shrink-0 ${
            activeSubTab === 'shifts'
              ? 'bg-[#0B2545] text-white shadow-md shadow-blue-950/20'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Pengaturan Shift Kerja ({shifts.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('services')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 shrink-0 ${
            activeSubTab === 'services'
              ? 'bg-[#0B2545] text-white shadow-md shadow-blue-950/20'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <FolderPlus className="w-4 h-4" />
          <span>Formulir & Layanan ({services.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('milk')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 shrink-0 ${
            activeSubTab === 'milk'
              ? 'bg-[#0B2545] text-white shadow-md shadow-blue-950/20'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <Milk className="w-4 h-4" />
          <span>Pilihan Susu K3 ({milkOptions.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('branding')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 shrink-0 ${
            activeSubTab === 'branding'
              ? 'bg-[#0B2545] text-white shadow-md shadow-blue-950/20'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>Logo Perusahaan</span>
        </button>

        <button
          onClick={() => setActiveSubTab('database')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-2 shrink-0 ${
            activeSubTab === 'database'
              ? 'bg-[#0B2545] text-white shadow-md shadow-blue-950/20'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
          <span>Database Google Sheets &amp; Drive</span>
        </button>
      </div>

      {/* --- TAB 1: DEPARTEMEN --- */}
      {activeSubTab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left: Add Department Form */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <Plus className="w-4 h-4 text-sky-600" />
                <span>Tambah Departemen Baru</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Masukkan nama departemen baru jika ada divisi atau unit baru di pabrik.
              </p>
            </div>

            <form onSubmit={handleAddDept} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Departemen
                </label>
                <input
                  type="text"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="Contoh: Departemen IT & Digitalisasi"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Departemen Baru</span>
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
              <span className="font-bold text-slate-700 block">Informasi Sinkronisasi:</span>
              <p>Departemen yang ditambahkan langsung tersinkronisasi ke Database Google Sheets &amp; Drive dan muncul di semua formulir pendaftaran akun karyawan serta filter pengajuan.</p>
            </div>
          </div>

          {/* Right: List of Departments */}
          <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#0B2545]">Daftar Departemen Aktif</h2>
                <p className="text-xs text-slate-500">Total {departments.length} departemen resmi terdaftar</p>
              </div>
            </div>

            <div className="space-y-2">
              {departments.map((dept, idx) => {
                const count = allUsers.filter(u => u.department === dept).length;
                const isEditing = editingDeptIndex === idx;

                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-slate-300 flex items-center justify-between text-xs transition-colors"
                  >
                    {isEditing ? (
                      <div className="flex items-center space-x-2 flex-1 mr-2">
                        <input
                          type="text"
                          value={editingDeptValue}
                          onChange={(e) => setEditingDeptValue(e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-white border border-[#0B2545] rounded-xl text-slate-800 text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditDept(idx)}
                          className="p-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                          title="Simpan"
                        >
                          <Save className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDeptIndex(null)}
                          className="p-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-600 cursor-pointer"
                          title="Batal"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div className="font-bold text-[#0B2545] flex items-center space-x-2">
                          <span>{dept}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {count} Karyawan terdaftar di departemen ini
                        </div>
                      </div>
                    )}

                    {!isEditing && (
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditDept(idx)}
                          className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer transition-colors shadow-2xs"
                          title="Ubah Nama Departemen"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDept(idx)}
                          className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors shadow-2xs"
                          title="Hapus Departemen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* --- TAB 2: SHIFT KERJA --- */}
      {activeSubTab === 'shifts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left: Add / Configure Shift */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <Clock className="w-4 h-4 text-sky-600" />
                <span>Tambah / Atur Shift Kerja</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Atur nama shift dan rentang jam kerja aktual perusahaan Anda.
              </p>
            </div>

            <form onSubmit={handleAddShift} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Shift
                </label>
                <input
                  type="text"
                  value={newShiftName}
                  onChange={(e) => setNewShiftName(e.target.value)}
                  placeholder="Contoh: Shift 1 / Shift Khusus Weekend"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jam Kerja (Mulai - Selesai)
                </label>
                <input
                  type="text"
                  value={newShiftTimeRange}
                  onChange={(e) => setNewShiftTimeRange(e.target.value)}
                  placeholder="Contoh: 07:30 - 15:30 atau 08:00 - 17:00"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Keterangan / Posisi (Opsional)
                </label>
                <input
                  type="text"
                  value={newShiftDesc}
                  onChange={(e) => setNewShiftDesc(e.target.value)}
                  placeholder="Contoh: Line Produksi Otomotif"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Shift Kerja</span>
              </button>
            </form>
          </div>

          {/* Right: Shifts List */}
          <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545]">Daftar Jam & Shift Kerja Aktif</h2>
              <p className="text-xs text-slate-500">Digunakan pada data karyawan, formulir lembur, dan pengambilan ransum</p>
            </div>

            <div className="space-y-2.5">
              {shifts.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-slate-300 flex items-center justify-between text-xs transition-colors"
                >
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-[#0B2545] text-sm">{s.name}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {s.timeRange}
                      </span>
                    </div>
                    {s.description && (
                      <div className="text-[11px] text-slate-500 mt-1">
                        {s.description}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingShift({ ...s })}
                      className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer transition-colors shadow-2xs"
                      title="Edit Jam Kerja Shift"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteShift(s.id)}
                      className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors shadow-2xs"
                      title="Hapus Shift"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* --- TAB 3: FORMULIR & LAYANAN TAMBAHAN --- */}
      {activeSubTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left: Add New Service Form */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <FolderPlus className="w-4 h-4 text-sky-600" />
                <span>Tambah Layanan Baru</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Buat formulir pengajuan baru untuk kebutuhan karyawan (misal: Seragam, Pinjaman Koperasi, Training).
              </p>
            </div>

            <form onSubmit={handleAddService} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Layanan
                </label>
                <input
                  type="text"
                  value={newServiceLabel}
                  onChange={(e) => setNewServiceLabel(e.target.value)}
                  placeholder="Contoh: Permintaan Seragam Pabrik"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Keterangan / Subjudul
                </label>
                <input
                  type="text"
                  value={newServiceSubtitle}
                  onChange={(e) => setNewServiceSubtitle(e.target.value)}
                  placeholder="Contoh: Seragam Wearpack & Sepatu Safety"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Aksen Warna Kartu
                </label>
                <select
                  value={newServiceColor}
                  onChange={(e) => setNewServiceColor(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium cursor-pointer"
                >
                  <option value="sky">Biru Muda (Sky)</option>
                  <option value="emerald">Hijau (Emerald)</option>
                  <option value="amber">Kuning / Oranye (Amber)</option>
                  <option value="purple">Ungu (Purple)</option>
                  <option value="rose">Merah Muda (Rose)</option>
                  <option value="indigo">Indigo</option>
                </select>
              </div>

              <div className="pt-1">
                <label className="flex items-center space-x-2 text-xs text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newServiceApproval}
                    onChange={(e) => setNewServiceApproval(e.target.checked)}
                    className="rounded bg-white border-slate-300 text-[#0B2545] focus:ring-blue-500"
                  />
                  <span>Perlu persetujuan Atasan Langsung (Tier 1)</span>
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Tambahkan ke Portal Layanan</span>
              </button>
            </form>
          </div>

          {/* Right: Existing Services */}
          <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545]">Semua Formulir Layanan Aktif</h2>
              <p className="text-xs text-slate-500">Layanan yang dapat diakses & diajukan oleh karyawan</p>
            </div>

            <div className="space-y-2.5">
              {services.map((svc) => (
                <div
                  key={svc.id}
                  className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-slate-300 flex items-center justify-between text-xs transition-colors"
                >
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-[#0B2545] text-sm">{svc.label}</span>
                      {svc.isBuiltin ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/70 text-slate-600 border border-slate-300">
                          Bawaan
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          Kustom Admin
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {svc.subtitle}
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingService({ ...svc })}
                      className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer transition-colors shadow-2xs"
                      title="Edit Judul Layanan"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {!svc.isBuiltin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteService(svc.id)}
                        className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors shadow-2xs"
                        title="Hapus Layanan Kustom"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* --- TAB 4: PILIHAN SUSU K3 --- */}
      {activeSubTab === 'milk' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left: Add Milk Option */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <Milk className="w-4 h-4 text-sky-600" />
                <span>Tambah Opsi Cepat Susu K3</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Karyawan juga bisa mengetik manual merek susu di formulir. Opsi ini berfungsi sebagai tombol pilih cepat.
              </p>
            </div>

            <form onSubmit={handleAddMilk} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Merek / Varian Susu
                </label>
                <input
                  type="text"
                  value={newMilkName}
                  onChange={(e) => setNewMilkName(e.target.value)}
                  placeholder="Contoh: Susu Steril Indomilk 189ml"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Opsi Susu</span>
              </button>
            </form>
          </div>

          {/* Right: Milk Options List */}
          <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2545]">Daftar Pilihan Cepat Susu K3 Pabrik</h2>
              <p className="text-xs text-slate-500">Dapat diedit atau dihapus sesuai ketersediaan stok aktual di gudang HRGA</p>
            </div>

            <div className="space-y-2">
              {milkOptions.map((opt, idx) => {
                const isEditing = editingMilkIndex === idx;
                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-slate-300 flex items-center justify-between text-xs transition-colors"
                  >
                    {isEditing ? (
                      <div className="flex items-center space-x-2 flex-1 mr-2">
                        <input
                          type="text"
                          value={editingMilkValue}
                          onChange={(e) => setEditingMilkValue(e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-white border border-[#0B2545] rounded-xl text-slate-800 text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditMilk(idx)}
                          className="p-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                        >
                          <Save className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMilkIndex(null)}
                          className="p-1.5 rounded-xl bg-slate-200 text-slate-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="font-bold text-[#0B2545]">{opt}</span>
                    )}

                    {!isEditing && (
                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMilkIndex(idx);
                            setEditingMilkValue(opt);
                          }}
                          className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer transition-colors shadow-2xs"
                          title="Edit Nama Susu"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMilk(idx)}
                          className="p-1.5 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors shadow-2xs"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* --- TAB 5: LOGO PERUSAHAAN --- */}
      {activeSubTab === 'branding' && (
        <CompanyLogoSettingsPanel
          currentUser={currentUser}
          onSaved={(msg) => showNotice(msg)}
        />
      )}

      {/* --- TAB 6: DATABASE GOOGLE SHEETS & DRIVE --- */}
      {activeSubTab === 'database' && (
        <GoogleSheetsDriveSettings onSaved={(msg) => showNotice(msg)} />
      )}

      {/* Modal: Edit Shift */}
      {editingShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <Clock className="w-4 h-4 text-sky-600" />
                <span>Ubah Pengaturan Shift</span>
              </h3>
              <button
                onClick={() => setEditingShift(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditShift} className="space-y-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Nama Shift
                </label>
                <input
                  type="text"
                  value={editingShift.name}
                  onChange={(e) => setEditingShift({ ...editingShift, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Jam Kerja (Rentang Jam)
                </label>
                <input
                  type="text"
                  value={editingShift.timeRange}
                  onChange={(e) => setEditingShift({ ...editingShift, timeRange: e.target.value })}
                  required
                  placeholder="07:00 - 15:00"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Deskripsi
                </label>
                <input
                  type="text"
                  value={editingShift.description || ''}
                  onChange={(e) => setEditingShift({ ...editingShift, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingShift(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 cursor-pointer transition-all"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Service */}
      {editingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-[#0B2545] flex items-center space-x-2">
                <Edit3 className="w-4 h-4 text-sky-600" />
                <span>Ubah Detail Layanan</span>
              </h3>
              <button
                onClick={() => setEditingService(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditService} className="space-y-3">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Judul Layanan
                </label>
                <input
                  type="text"
                  value={editingService.label}
                  onChange={(e) => setEditingService({ ...editingService, label: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Subjudul / Keterangan
                </label>
                <input
                  type="text"
                  value={editingService.subtitle}
                  onChange={(e) => setEditingService({ ...editingService, subtitle: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 font-medium"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 cursor-pointer transition-all"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PasswordConfirmDeleteModal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        currentUser={currentUser}
        entityCategory={pendingDelete?.category || 'Master Data'}
        itemTitle={pendingDelete?.title || ''}
        warningDetails={pendingDelete?.warning}
        onConfirm={() => {
          pendingDelete?.execute();
        }}
      />

    </div>
  );
};
