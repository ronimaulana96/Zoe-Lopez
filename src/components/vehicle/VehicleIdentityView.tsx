import React, { useState } from 'react';
import { Vehicle, VehicleAuditLog, User } from '../../types';
import { FileUploadField } from './FileUploadField';
import { resolveMediaDisplayUrl } from '../../utils/mediaUrl';
import {
  Car,
  Plus,
  Search,
  Edit,
  Trash2,
  X,
  User as UserIcon,
  Gauge,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from '../PasswordConfirmDeleteModal';

interface VehicleIdentityViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  allUsers: User[];
  onSaveVehicle: (vehicle: Vehicle) => void;
  onDeleteVehicle: (vehicleId: string) => void;
  onSaveAuditLog: (log: VehicleAuditLog) => void;
  onAttemptRestrictedAction: (
    action: string,
    actionLabel: string,
    vehicleId?: string,
    plateNumber?: string
  ) => Promise<boolean>;
}

export const VehicleIdentityView: React.FC<VehicleIdentityViewProps> = ({
  currentUser,
  vehicles,
  allUsers,
  onSaveVehicle,
  onDeleteVehicle,
  onSaveAuditLog,
  onAttemptRestrictedAction,
}) => {
  const isAdmin = currentUser.role === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Vehicle['status']>('all');

  // Password-Protected Delete Confirmation
  const [deleteTargetVehicle, setDeleteTargetVehicle] = useState<Vehicle | null>(null);

  // Quick Odometer Update Modal
  const [kmModalVehicle, setKmModalVehicle] = useState<Vehicle | null>(null);
  const [newOdometerInput, setNewOdometerInput] = useState<number>(0);

  // Add / Edit Vehicle Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  // Form Fields
  const [plateNumber, setPlateNumber] = useState('');
  const [brand, setBrand] = useState('Toyota');
  const [model, setModel] = useState('');
  const [year, setYear] = useState<number>(2023);
  const [vehicleCategory, setVehicleCategory] = useState('MPV Operasional');
  const [chassisNumber, setChassisNumber] = useState('');
  const [engineNumber, setEngineNumber] = useState('');
  const [assignedDriverName, setAssignedDriverName] = useState('');
  const [assignedDriverId, setAssignedDriverId] = useState('');
  const [currentOdometerKm, setCurrentOdometerKm] = useState<number>(45000);
  const [status, setStatus] = useState<Vehicle['status']>('Tersedia');
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [isKirRequired, setIsKirRequired] = useState(false);
  const [capacity, setCapacity] = useState('7 Kursi');
  const [fuelLevel, setFuelLevel] = useState('80%');
  const [formError, setFormError] = useState<string | null>(null);

  const driversList = allUsers.filter(
    (u) =>
      u.isDriver ||
      (u.position || '').toLowerCase().includes('driver') ||
      u.role === 'admin'
  );

  const handleOpenAdd = async () => {
    if (!isAdmin) {
      await onAttemptRestrictedAction(
        'manage_vehicle',
        'Menambah Unit Kendaraan Baru'
      );
      return;
    }
    setEditingVehicle(null);
    setPlateNumber('');
    setBrand('Toyota');
    setModel('');
    setYear(2023);
    setVehicleCategory('MPV Operasional');
    setChassisNumber('');
    setEngineNumber('');
    setAssignedDriverName('');
    setAssignedDriverId('');
    setCurrentOdometerKm(15000);
    setStatus('Tersedia');
    setPhotoUrl(
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=600&q=80'
    );
    setNotes('');
    setIsKirRequired(false);
    setCapacity('7 Kursi');
    setFuelLevel('80%');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = async (v: Vehicle) => {
    if (!isAdmin) {
      await onAttemptRestrictedAction(
        'manage_vehicle',
        `Mengubah Data Identitas Kendaraan ${v.plateNumber}`,
        v.id,
        v.plateNumber
      );
      return;
    }
    setEditingVehicle(v);
    setPlateNumber(v.plateNumber);
    setBrand(v.brand || 'Toyota');
    setModel(v.model || v.name.replace(`${v.brand || ''} `, ''));
    setYear(v.year || 2022);
    setVehicleCategory(v.vehicleCategory || v.type || 'MPV Operasional');
    setChassisNumber(v.chassisNumber || '');
    setEngineNumber(v.engineNumber || '');
    setAssignedDriverName(v.assignedDriverName || '');
    setAssignedDriverId(v.assignedDriverId || '');
    setCurrentOdometerKm(
      v.currentOdometerKm ||
        parseInt((v.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
        0
    );
    setStatus(v.status);
    setPhotoUrl(v.photoUrl || '');
    setNotes(v.notes || '');
    setIsKirRequired(v.isKirRequired || false);
    setCapacity(v.capacity || '7 Kursi');
    setFuelLevel(v.fuelLevel || '80%');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (!plateNumber.trim() || !model.trim()) {
      setFormError('Nomor Polisi dan Merek/Tipe Kendaraan wajib diisi!');
      return;
    }

    const formattedOdo = `${currentOdometerKm.toLocaleString('id-ID')} KM`;
    const fullName = model.toLowerCase().startsWith(brand.toLowerCase())
      ? model.trim()
      : `${brand} ${model}`.trim();

    const vehicleToSave: Vehicle = {
      ...(editingVehicle || {}),
      id: editingVehicle ? editingVehicle.id : `vhc-${Date.now()}`,
      name: fullName,
      plateNumber: plateNumber.trim().toUpperCase(),
      brand: brand.trim(),
      model: model.trim(),
      year,
      type: vehicleCategory,
      vehicleCategory,
      capacity,
      fuelLevel,
      lastOdometer: formattedOdo,
      currentOdometerKm,
      status,
      chassisNumber: chassisNumber.trim().toUpperCase(),
      engineNumber: engineNumber.trim().toUpperCase(),
      assignedDriverName: assignedDriverName.trim(),
      assignedDriverId: assignedDriverId.trim(),
      photoUrl:
        photoUrl.trim() ||
        'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=600&q=80',
      notes: notes.trim(),
      isKirRequired,
      documents: editingVehicle?.documents || [],
      maintenanceSchedules: editingVehicle?.maintenanceSchedules || [],
    };

    onSaveVehicle(vehicleToSave);

    onSaveAuditLog({
      id: `log-veh-${Date.now()}`,
      vehicleId: vehicleToSave.id,
      plateNumber: vehicleToSave.plateNumber,
      actionType: editingVehicle ? 'update_identitas' : 'status_berubah',
      title: editingVehicle
        ? `Pembaruan Identitas Kendaraan: ${vehicleToSave.plateNumber}`
        : `Penambahan Kendaraan Baru: ${vehicleToSave.plateNumber}`,
      description: `${vehicleToSave.name} (Tahun ${vehicleToSave.year}), Status: ${vehicleToSave.status}, PIC: ${vehicleToSave.assignedDriverName || 'Pool HRGA'}, Odometer: ${formattedOdo}.`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
    });

    setIsModalOpen(false);
  };

  const handleSaveQuickKm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kmModalVehicle) return;

    const formattedOdo = `${newOdometerInput.toLocaleString('id-ID')} KM`;
    const updated: Vehicle = {
      ...kmModalVehicle,
      currentOdometerKm: newOdometerInput,
      lastOdometer: formattedOdo,
    };

    onSaveVehicle(updated);
    onSaveAuditLog({
      id: `log-km-${Date.now()}`,
      vehicleId: updated.id,
      plateNumber: updated.plateNumber,
      actionType: 'update_identitas',
      title: `Pembaruan Kilometer Odometer: ${updated.plateNumber}`,
      description: `Odometer diperbarui dari ${(kmModalVehicle.currentOdometerKm || 0).toLocaleString('id-ID')} KM menjadi ${formattedOdo} oleh ${currentUser.name}. Sistem menghitung ulang pengingat servis otomatis.`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
    });

    setKmModalVehicle(null);
  };

  const filteredVehicles = vehicles.filter((v) => {
    const matchesSearch =
      v.plateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (v.assignedDriverName || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || v.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex-1 flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor polisi (D 1284 SKO), merek/tipe mobil, atau nama driver PIC..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
            />
          </div>

          <div className="flex items-center space-x-2">
            <span className="text-xs text-slate-500 font-medium shrink-0">
              Filter Status:
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | Vehicle['status'])}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            >
              <option value="all">Semua Status</option>
              <option value="Tersedia">Aktif — Tersedia</option>
              <option value="Sedang Digunakan">Aktif — Sedang Digunakan</option>
              <option value="Servis Berkala">Perbaikan / Servis Berkala</option>
              <option value="Perbaikan">Dalam Perbaikan</option>
              <option value="Tidak Aktif">Tidak Aktif</option>
            </select>
          </div>
        </div>

        {isAdmin ? (
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center space-x-2 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kendaraan Baru</span>
          </button>
        ) : (
          <button
            onClick={handleOpenAdd}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-xs font-semibold border border-slate-200 flex items-center space-x-1.5 cursor-pointer shrink-0"
            title="Hanya Admin HRGA yang diizinkan menambah unit kendaraan"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Tambah Unit (Khusus Admin)</span>
          </button>
        )}
      </div>

      {/* Grid of Vehicles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredVehicles.map((veh) => {
          const curKm =
            veh.currentOdometerKm ||
            parseInt((veh.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
            0;

          return (
            <div
              key={veh.id}
              className="bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 transition-all shadow-sm overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* Photo & Header Overlay */}
                <div className="relative h-44 bg-slate-100 overflow-hidden">
                  <img
                    src={
                      resolveMediaDisplayUrl(veh.photoUrl) ||
                      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=600&q=80'
                    }
                    alt={veh.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-black px-2.5 py-1 rounded-lg bg-black/85 text-white border border-white/30 tracking-wider shadow">
                      {veh.plateNumber}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold shadow ${
                        veh.status === 'Tersedia'
                          ? 'bg-emerald-600 text-white'
                          : veh.status === 'Sedang Digunakan'
                          ? 'bg-sky-600 text-white'
                          : veh.status === 'Servis Berkala' || veh.status === 'Perbaikan'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-700 text-white'
                      }`}
                    >
                      {veh.status}
                    </span>
                  </div>

                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <div className="text-[11px] text-sky-200 font-semibold">
                      {veh.vehicleCategory || veh.type} &middot; Tahun {veh.year || 2022}
                    </div>
                    <h4 className="font-bold text-base leading-tight drop-shadow-sm">
                      {veh.name}
                    </h4>
                  </div>
                </div>

                {/* Technical Specs & Identity Details */}
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                          Kilometer Terakhir
                        </span>
                        <div className="flex items-center space-x-1.5 mt-0.5">
                          <Gauge className="w-3.5 h-3.5 text-[#0B2545]" />
                          <span className="font-mono font-bold text-slate-900">
                            {curKm.toLocaleString('id-ID')} KM
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setKmModalVehicle(veh);
                          setNewOdometerInput(curKm);
                        }}
                        className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0B2545] text-[10px] font-bold border border-blue-200 cursor-pointer"
                        title="Catat pembaruan angka odometer terbaru"
                      >
                        Update KM
                      </button>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Driver / Penanggung Jawab
                      </span>
                      <div className="flex items-center space-x-1.5 mt-0.5 truncate">
                        <UserIcon className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                        <span className="font-semibold text-slate-900 truncate">
                          {veh.assignedDriverName || 'Pool HRGA'}
                        </span>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 col-span-2">
                      <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                        <span>Nomor Rangka & Mesin</span>
                        {veh.isKirRequired && (
                          <span className="text-blue-800 font-bold">Wajib Uji KIR</span>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-slate-700 flex flex-col sm:flex-row sm:justify-between gap-1">
                        <span>
                          Rangka: <strong>{veh.chassisNumber || '-'}</strong>
                        </span>
                        <span>
                          Mesin: <strong>{veh.engineNumber || '-'}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {veh.notes && (
                    <div className="p-2.5 bg-blue-50/50 rounded-xl text-[11px] text-slate-600 border border-blue-100/70">
                      <span className="font-semibold text-blue-950">Catatan: </span>
                      {veh.notes}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Footer */}
              <div className="p-4 pt-2 border-t border-slate-100 flex items-center justify-between">
                <div className="text-[11px] text-slate-500">
                  {(veh.documents || []).length} Dokumen &middot;{' '}
                  {(veh.maintenanceSchedules || []).length} Jadwal Servis
                </div>

                <div className="flex items-center space-x-2">
                  {isAdmin ? (
                    <>
                      <button
                        onClick={() => handleOpenEdit(veh)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-700 text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Ubah Identitas</span>
                      </button>

                      <button
                        onClick={() => setDeleteTargetVehicle(veh)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-rose-600 hover:text-white text-slate-700 transition-colors cursor-pointer"
                        title="Hapus Kendaraan (Wajib Konfirmasi Password)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => handleOpenEdit(veh)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-700 text-[11px] font-semibold transition-colors cursor-pointer flex items-center space-x-1"
                      title="Hanya Admin HRGA yang dapat mengubah identitas kendaraan"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Ubah Data (Terkunci)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Update Kilometer Modal */}
      {kmModalVehicle && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Perbarui Kilometer Terakhir
                </h3>
                <p className="text-xs text-slate-500">
                  {kmModalVehicle.plateNumber} &middot; {kmModalVehicle.name}
                </p>
              </div>
              <button
                onClick={() => setKmModalVehicle(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickKm} className="mt-4 space-y-4">
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs text-slate-700">
                Jika angka odometer baru melewati target kilometer servis berkala / ganti oli, sistem otomatis mengaktifkan pengingat meskipun jadwal tanggal servis belum tiba.
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Angka Speedometer / Odometer Saat Ini (KM)*
                </label>
                <input
                  type="number"
                  value={newOdometerInput}
                  onChange={(e) => setNewOdometerInput(parseInt(e.target.value) || 0)}
                  min={0}
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setKmModalVehicle(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow cursor-pointer"
                >
                  Simpan Odometer Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Vehicle Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-blue-50 text-[#0B2545]">
                  <Car className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    {editingVehicle ? 'Edit Identitas Kendaraan' : 'Tambah Kendaraan Baru'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    PT Seikou Seat Cover &middot; Departemen HRGA
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Polisi (Plat No)*
                  </label>
                  <input
                    type="text"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                    placeholder="Contoh: D 1284 SKO"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Merek Kendaraan*
                  </label>
                  <select
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    <option value="Toyota">Toyota</option>
                    <option value="Daihatsu">Daihatsu</option>
                    <option value="Isuzu">Isuzu</option>
                    <option value="Mitsubishi">Mitsubishi</option>
                    <option value="Honda">Honda</option>
                    <option value="Suzuki">Suzuki</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tipe / Model Kendaraan*
                  </label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Contoh: Avanza 1.5 G / Gran Max Blind Van"
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tahun Kendaraan
                  </label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(parseInt(e.target.value) || 2023)}
                    min={2000}
                    max={2035}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jenis Kendaraan
                  </label>
                  <select
                    value={vehicleCategory}
                    onChange={(e) => setVehicleCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    <option value="MPV Operasional">MPV Operasional</option>
                    <option value="Van Pengiriman">Van Pengiriman Sampel</option>
                    <option value="Truk Ringan Box">Truk Ringan Box Material</option>
                    <option value="Pick Up">Pick Up Terbuka</option>
                    <option value="Mobil VIP/Tamu">Mobil Direksi / VIP</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status Kendaraan
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as Vehicle['status'])}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    <option value="Tersedia">Aktif — Tersedia</option>
                    <option value="Sedang Digunakan">Aktif — Sedang Digunakan</option>
                    <option value="Servis Berkala">Perbaikan — Servis Berkala</option>
                    <option value="Perbaikan">Perbaikan — Kerusakan</option>
                    <option value="Tidak Aktif">Tidak Aktif</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Rangka (VIN)
                  </label>
                  <input
                    type="text"
                    value={chassisNumber}
                    onChange={(e) => setChassisNumber(e.target.value.toUpperCase())}
                    placeholder="Contoh: MHFM2BA3NKK012849"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono uppercase focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Mesin
                  </label>
                  <input
                    type="text"
                    value={engineNumber}
                    onChange={(e) => setEngineNumber(e.target.value.toUpperCase())}
                    placeholder="Contoh: 2NR-FE-8812391"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono uppercase focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Driver / Penanggung Jawab
                  </label>
                  <select
                    value={assignedDriverName}
                    onChange={(e) => {
                      const selName = e.target.value;
                      setAssignedDriverName(selName);
                      const matched = driversList.find((d) => d.name === selName);
                      setAssignedDriverId(matched ? matched.id : '');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    <option value="">-- Pilih PIC Driver --</option>
                    {driversList.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.nik})
                      </option>
                    ))}
                    <option value="Pool Driver HRGA">Pool Driver HRGA</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kilometer Terakhir (KM)
                  </label>
                  <input
                    type="number"
                    value={currentOdometerKm}
                    onChange={(e) =>
                      setCurrentOdometerKm(parseInt(e.target.value) || 0)
                    }
                    placeholder="Contoh: 45185"
                    min={0}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center space-x-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isKirRequired}
                    onChange={(e) => setIsKirRequired(e.target.checked)}
                    className="rounded text-[#0B2545] focus:ring-[#0B2545] w-4 h-4 cursor-pointer"
                  />
                  <span>
                    Kendaraan Wajib Uji Berkala KIR (Armada Box / Van Komersial)
                  </span>
                </label>
              </div>

              <FileUploadField
                label="Foto Kendaraan"
                value={photoUrl}
                onChange={setPhotoUrl}
                placeholder="Atau tempel URL foto kendaraan (https://...)"
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Tambahan
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Catatan operasional, kelengkapan kunci cadangan, kartu e-Toll, dll..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow-sm transition-all cursor-pointer"
                >
                  Simpan Data Kendaraan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PasswordConfirmDeleteModal
        isOpen={Boolean(deleteTargetVehicle)}
        onClose={() => setDeleteTargetVehicle(null)}
        currentUser={currentUser}
        entityCategory="Identitas Armada Kendaraan"
        itemTitle={
          deleteTargetVehicle
            ? `${deleteTargetVehicle.name} (${deleteTargetVehicle.plateNumber})`
            : ''
        }
        warningDetails="Seluruh data identitas unit kendaraan beserta jadwal dokumen & servis di dalamnya akan dihapus permanen."
        onConfirm={() => {
          if (!deleteTargetVehicle) return;
          onDeleteVehicle(deleteTargetVehicle.id);
          onSaveAuditLog({
            id: `log-del-${Date.now()}`,
            vehicleId: deleteTargetVehicle.id,
            plateNumber: deleteTargetVehicle.plateNumber,
            actionType: 'hapus_data',
            title: `Penghapusan Kendaraan Terverifikasi Password: ${deleteTargetVehicle.plateNumber}`,
            description: `Unit ${deleteTargetVehicle.name} (${deleteTargetVehicle.plateNumber}) dihapus dengan konfirmasi kata sandi oleh Admin HRGA (${currentUser.name}).`,
            userName: currentUser.name,
            userNik: currentUser.nik,
            userRole: currentUser.role,
            timestamp: new Date().toISOString(),
          });
        }}
      />
    </div>
  );
};
