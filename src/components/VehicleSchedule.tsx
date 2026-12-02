import React, { useState } from 'react';
import {
  Vehicle,
  RequestItem,
  User,
  DriverSchedule,
  DriverAttendance,
} from '../types';
import { isDriverUser } from '../utils/userUtils';
import {
  Car,
  Fuel,
  Gauge,
  Users,
  Plus,
  Edit,
  Trash2,
  X,
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from './PasswordConfirmDeleteModal';
import { DriverTripHistoryTable } from './DriverTripHistoryTable';

interface VehicleScheduleProps {
  currentUser: User;
  allVehicles: Vehicle[];
  allRequests: RequestItem[];
  driverSchedules?: DriverSchedule[];
  driverAttendances?: DriverAttendance[];
  onOpenNewBooking: () => void;
  onOpenDetail: (request: RequestItem) => void;
  onUpdateVehicleStatus?: (vehicleId: string, status: Vehicle['status']) => void;
  onAddVehicle?: (newVehicle: Vehicle) => void;
  onEditVehicle?: (updatedVehicle: Vehicle) => void;
  onDeleteVehicle?: (vehicleId: string) => void;
}

export const VehicleSchedule: React.FC<VehicleScheduleProps> = ({
  currentUser,
  allVehicles,
  allRequests,
  driverSchedules = [],
  driverAttendances = [],
  onOpenNewBooking,
  onOpenDetail,
  onUpdateVehicleStatus,
  onAddVehicle,
  onEditVehicle,
  onDeleteVehicle,
}) => {
  const isAdmin = currentUser.role === 'admin';

  // Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);

  // New vehicle form fields
  const [name, setName] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [type, setType] = useState('Mobil Operasional (MPV)');
  const [capacity, setCapacity] = useState('7 Penumpang');
  const [fuelLevel, setFuelLevel] = useState('80%');
  const [lastOdometer, setLastOdometer] = useState('15.000 KM');
  const [status, setStatus] = useState<Vehicle['status']>('Tersedia');
  const [formError, setFormError] = useState<string | null>(null);

  // Filter vehicle bookings
  const vehicleBookings = allRequests.filter(
    (r) => r.category === 'kendaraan' && r.details.type === 'kendaraan'
  );

  const handleOpenAdd = () => {
    setName('');
    setPlateNumber('');
    setType('Mobil Operasional (MPV)');
    setCapacity('7 Penumpang');
    setFuelLevel('80%');
    setLastOdometer('15.000 KM');
    setStatus('Tersedia');
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !plateNumber.trim()) {
      setFormError('Harap isi nama kendaraan dan plat nomor polisi!');
      return;
    }
    const newVeh: Vehicle = {
      id: `vhc-${Date.now()}`,
      name: name.trim(),
      plateNumber: plateNumber.trim().toUpperCase(),
      type: type.trim(),
      capacity: capacity.trim(),
      fuelLevel: fuelLevel.trim(),
      lastOdometer: lastOdometer.trim(),
      status,
    };
    if (onAddVehicle) {
      onAddVehicle(newVeh);
    }
    setIsAddModalOpen(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    if (onEditVehicle) {
      onEditVehicle(editingVehicle);
    }
    setEditingVehicle(null);
  };

  const handleDelete = (v: Vehicle) => {
    setVehicleToDelete(v);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight flex items-center space-x-2">
            <Car className="w-6 h-6 text-blue-600" />
            <span>Jadwal & Armada Kendaraan PT Seikou Seat Cover</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manajemen kendaraan operasional, mobil dinas VIP & armada logistik resmi perusahaan
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {isAdmin && (
            <button
              onClick={handleOpenAdd}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition-all flex items-center space-x-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 text-blue-600" />
              <span>Tambah Kendaraan</span>
            </button>
          )}

          <button
            onClick={onOpenNewBooking}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all flex items-center space-x-1.5 cursor-pointer ${
              isDriverUser(currentUser)
                ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-950/20'
                : 'bg-[#0B2545] hover:bg-[#071930] shadow-[#0B2545]/20'
            }`}
          >
            <Plus className={`w-4 h-4 ${isDriverUser(currentUser) ? 'text-emerald-100' : 'text-sky-300'}`} />
            <span>
              {isDriverUser(currentUser)
                ? 'Booking & Langsung Jalan (Driver)'
                : 'Pesan Mobil Operasional'}
            </span>
          </button>
        </div>
      </div>

      {/* Fleet Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {allVehicles.map((vhc) => {
          const statusColor = 
            vhc.status === 'Tersedia' 
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
              : vhc.status === 'Sedang Digunakan'
              ? 'bg-amber-50 text-amber-700 border-amber-200' 
              : 'bg-rose-50 text-rose-700 border-rose-200';

          return (
            <div 
              key={vhc.id}
              className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-blue-200 flex flex-col justify-between transition-all relative group"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                    <Car className="w-5 h-5" />
                  </div>
                  <div className="flex items-center space-x-1">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusColor}`}>
                      {vhc.status}
                    </span>
                    {isAdmin && (
                      <div className="flex items-center ml-1">
                        <button
                          onClick={() => setEditingVehicle({ ...vhc })}
                          className="p-1 rounded text-slate-400 hover:text-blue-700 cursor-pointer"
                          title="Edit Kendaraan"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(vhc)}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus Kendaraan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <h3 className="text-sm font-bold text-[#0B2545] mt-3">{vhc.name}</h3>
                <div className="font-mono text-xs text-slate-600 font-semibold mt-0.5">{vhc.plateNumber}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{vhc.type}</div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center space-x-1">
                      <Users className="w-3.5 h-3.5" />
                      <span>Kapasitas</span>
                    </span>
                    <span className="font-semibold text-slate-700">{vhc.capacity}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center space-x-1">
                      <Fuel className="w-3.5 h-3.5" />
                      <span>BBM</span>
                    </span>
                    <span className="font-mono font-medium text-slate-700">{vhc.fuelLevel}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center space-x-1">
                      <Gauge className="w-3.5 h-3.5" />
                      <span>Odometer</span>
                    </span>
                    <span className="font-mono font-medium text-slate-700">{vhc.lastOdometer}</span>
                  </div>
                </div>
              </div>

              {/* Admin quick status toggle */}
              {isAdmin && onUpdateVehicleStatus && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <label className="text-[10px] font-semibold text-slate-500 block mb-1">Status Kesiapan Armada:</label>
                  <select
                    value={vhc.status}
                    onChange={(e: any) => onUpdateVehicleStatus(vhc.id, e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-xs rounded-lg px-2 py-1.5 text-slate-700 outline-none focus:border-[#0B2545]"
                  >
                    <option value="Tersedia">Tersedia</option>
                    <option value="Sedang Digunakan">Sedang Digunakan</option>
                    <option value="Servis Berkala">Servis Berkala</option>
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Simple Driver Trip History Table */}
      <DriverTripHistoryTable
        currentUser={currentUser}
        trips={vehicleBookings.filter(
          (b) =>
            b.status !== 'rejected' &&
            (b.details.type !== 'kendaraan' ||
              b.details.data.vehicleApprovalStatus !== 'rejected')
        )}
        allVehicles={allVehicles}
        driverSchedules={driverSchedules}
        driverAttendances={driverAttendances}
        onOpenDetail={onOpenDetail}
        title="Riwayat Perjalanan Driver & Kendaraan"
        subtitle="Daftar perjalanan operasional seluruh pengemudi (baris hijau menandakan sedang dalam perjalanan)"
        showToolbar={true}
        showDriverFilter={true}
      />

      {/* Modal: Tambah Kendaraan Baru */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center space-x-2">
                <Car className="w-4 h-4 text-sky-300" />
                <span>Tambah Kendaraan Baru</span>
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs animate-in fade-in">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-[#0B2545] font-bold mb-1">
                  Nama Kendaraan / Merk & Tipe
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Contoh: Toyota Rush 1.5 S / Isuzu D-Max Double Cabin"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Plat Nomor Polisi
                  </label>
                  <input
                    type="text"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    required
                    placeholder="Contoh: B 1234 SKO"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 font-mono uppercase outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Tipe / Kategori
                  </label>
                  <input
                    type="text"
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    required
                    placeholder="Contoh: MPV Operasional"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Kapasitas Penumpang / Box
                  </label>
                  <input
                    type="text"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    required
                    placeholder="Contoh: 7 Kursi / 1.5 Ton Kargo"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Level Bahan Bakar (BBM)
                  </label>
                  <input
                    type="text"
                    value={fuelLevel}
                    onChange={(e) => setFuelLevel(e.target.value)}
                    placeholder="Contoh: 85% / Full Tank"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Kilometer Odometer
                  </label>
                  <input
                    type="text"
                    value={lastOdometer}
                    onChange={(e) => setLastOdometer(e.target.value)}
                    placeholder="Contoh: 24.500 KM"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Status Armada
                  </label>
                  <select
                    value={status}
                    onChange={(e: any) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  >
                    <option value="Tersedia">Tersedia</option>
                    <option value="Sedang Digunakan">Sedang Digunakan</option>
                    <option value="Servis Berkala">Servis Berkala</option>
                    <option value="Perbaikan">Dalam Perbaikan</option>
                    <option value="Tidak Aktif">Tidak Aktif</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-sm transition-all cursor-pointer"
                >
                  Simpan Armada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Kendaraan */}
      {editingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center space-x-2">
                <Edit className="w-4 h-4 text-amber-300" />
                <span>Edit Informasi Kendaraan</span>
              </h3>
              <button
                onClick={() => setEditingVehicle(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-[#0B2545] font-bold mb-1">
                  Nama Kendaraan
                </label>
                <input
                  type="text"
                  value={editingVehicle.name}
                  onChange={(e) => setEditingVehicle({ ...editingVehicle, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Plat Nomor Polisi
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.plateNumber}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, plateNumber: e.target.value.toUpperCase() })}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 font-mono uppercase outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Tipe Kendaraan
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.type}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, type: e.target.value })}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Kapasitas
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.capacity}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, capacity: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    BBM
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.fuelLevel}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, fuelLevel: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Odometer
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.lastOdometer}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, lastOdometer: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#0B2545] font-bold mb-1">
                    Status Armada
                  </label>
                  <select
                    value={editingVehicle.status}
                    onChange={(e: any) => setEditingVehicle({ ...editingVehicle, status: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0B2545] rounded-xl text-slate-800 outline-none"
                  >
                    <option value="Tersedia">Tersedia</option>
                    <option value="Sedang Digunakan">Sedang Digunakan</option>
                    <option value="Servis Berkala">Servis Berkala</option>
                    <option value="Perbaikan">Dalam Perbaikan</option>
                    <option value="Tidak Aktif">Tidak Aktif</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-sm transition-all cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PasswordConfirmDeleteModal
        isOpen={Boolean(vehicleToDelete)}
        onClose={() => setVehicleToDelete(null)}
        currentUser={currentUser}
        entityCategory="Armada Kendaraan Operasional"
        itemTitle={
          vehicleToDelete
            ? `${vehicleToDelete.name} (${vehicleToDelete.plateNumber})`
            : ''
        }
        warningDetails="Unit kendaraan beserta pengaturan jadwal terkait akan dihapus dari daftar armada aktif PT Seikou Seat Cover."
        onConfirm={() => {
          if (vehicleToDelete && onDeleteVehicle) {
            onDeleteVehicle(vehicleToDelete.id);
          }
        }}
      />

    </div>
  );
};
