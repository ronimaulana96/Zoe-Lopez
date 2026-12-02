import React, { useState } from 'react';
import { Vehicle, MaintenanceScheduleItem, VehicleAuditLog, User } from '../../types';
import {
  evaluateMaintenanceStatus,
  formatDateWIB,
  formatRupiahCurrency,
  getTodayWibDateString,
} from '../../utils/vehicleReminderEngine';
import { FileUploadField } from './FileUploadField';
import {
  Gauge,
  Calendar,
  Plus,
  CheckCircle2,
  Search,
  Building2,
  Check,
  X,
  Settings2,
  Upload,
  Lock,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from '../PasswordConfirmDeleteModal';

interface VehicleMaintenanceViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  onSaveVehicle: (vehicle: Vehicle) => void;
  onSaveAuditLog: (log: VehicleAuditLog) => void;
  onAttemptRestrictedAction: (
    action: string,
    actionLabel: string,
    vehicleId?: string,
    plateNumber?: string
  ) => Promise<boolean>;
}

export const VehicleMaintenanceView: React.FC<VehicleMaintenanceViewProps> = ({
  currentUser,
  vehicles,
  onSaveVehicle,
  onSaveAuditLog,
  onAttemptRestrictedAction,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal 1: Complete Service / Log Work (Admin Approval)
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [activeVehicle, setActiveVehicle] = useState<Vehicle | null>(null);
  const [activeSchedule, setActiveSchedule] = useState<MaintenanceScheduleItem | null>(
    null
  );

  const [actualCost, setActualCost] = useState<number>(650000);
  const [serviceKmDone, setServiceKmDone] = useState<number>(45185);
  const [vendorUsed, setVendorUsed] = useState('Auto2000 Katapang Bandung');
  const [workNotesDone, setWorkNotesDone] = useState(
    'Pekerjaan servis dan penggantian part selesai sesuai standar pabrik.'
  );
  const [invoiceUrl, setInvoiceUrl] = useState('');

  // Modal 2: Add / Edit Maintenance Schedule Interval (Admin Only)
  const [isAddScheduleModalOpen, setIsAddScheduleModalOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schedVehId, setSchedVehId] = useState('');
  const [schedServiceType, setSchedServiceType] =
    useState<MaintenanceScheduleItem['serviceType']>('oli_mesin');
  const [schedTitle, setSchedTitle] = useState('Ganti Oli Mesin & Filter Oli');
  const [schedIntervalDays, setSchedIntervalDays] = useState(90);
  const [schedIntervalKm, setSchedIntervalKm] = useState(5000);
  const [schedNextDueDate, setSchedNextDueDate] = useState('');
  const [schedNextDueKm, setSchedNextDueKm] = useState(50000);
  const [schedStatus, setSchedStatus] =
    useState<MaintenanceScheduleItem['status']>('terjadwal');
  const [schedVendor, setSchedVendor] = useState('Auto2000 Katapang Bandung');
  const [schedEstCost, setSchedEstCost] = useState(650000);
  const [schedWorkNotes, setSchedWorkNotes] = useState('');

  // Modal 3: Driver Field Note & Proof Upload (Driver within authorized scope)
  const [driverNoteTarget, setDriverNoteTarget] = useState<{
    vehicle: Vehicle;
    schedule: MaintenanceScheduleItem;
  } | null>(null);
  const [driverFieldNote, setDriverFieldNote] = useState('');
  const [driverProofUrl, setDriverProofUrl] = useState('');

  // Password-protected Delete Schedule Target
  const [deleteSchedTarget, setDeleteSchedTarget] = useState<{
    vehicle: Vehicle;
    schedule: MaintenanceScheduleItem;
  } | null>(null);

  const handleOpenComplete = async (veh: Vehicle, sched: MaintenanceScheduleItem) => {
    if (!isAdmin) {
      await onAttemptRestrictedAction(
        'complete_maintenance',
        `Menyetujui Penyelesaian Servis ${sched.title} (${veh.plateNumber})`,
        veh.id,
        veh.plateNumber
      );
      return;
    }
    setActiveVehicle(veh);
    setActiveSchedule(sched);
    const curKm =
      veh.currentOdometerKm ||
      parseInt((veh.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
      0;
    setServiceKmDone(curKm);
    setActualCost(sched.estimatedCost || 500000);
    setVendorUsed(sched.vendorName || 'Auto2000 Katapang Bandung');
    setWorkNotesDone(`Servis ${sched.title} telah selesai dikerjakan sesuai standar.`);
    setInvoiceUrl(sched.invoiceFileUrl || '');
    setIsCompleteModalOpen(true);
  };

  const handleSaveCompletion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !activeVehicle || !activeSchedule) return;

    const todayStr = getTodayWibDateString();
    const nextDateObj = new Date();
    nextDateObj.setDate(nextDateObj.getDate() + (activeSchedule.intervalDays || 90));
    const nextDueDateStr = nextDateObj.toISOString().split('T')[0];
    const nextDueKmVal = serviceKmDone + (activeSchedule.intervalKm || 5000);

    const updatedSchedules = (activeVehicle.maintenanceSchedules || []).map((s) => {
      if (s.id === activeSchedule.id) {
        return {
          ...s,
          lastServiceDate: todayStr,
          lastServiceKm: serviceKmDone,
          nextDueDate: nextDueDateStr,
          nextDueKm: nextDueKmVal,
          vendorName: vendorUsed.trim() || s.vendorName,
          actualCost,
          status: 'selesai' as const,
          workNotes: workNotesDone.trim(),
          invoiceFileUrl: invoiceUrl.trim() || s.invoiceFileUrl,
          completedAt: new Date().toISOString(),
          completedBy: currentUser.name,
        };
      }
      return s;
    });

    const updatedVehicle: Vehicle = {
      ...activeVehicle,
      lastOdometer: `${serviceKmDone.toLocaleString('id-ID')} KM`,
      currentOdometerKm: serviceKmDone,
      status:
        activeVehicle.status === 'Servis Berkala' ||
        activeVehicle.status === 'Perbaikan'
          ? 'Tersedia'
          : activeVehicle.status,
      maintenanceSchedules: updatedSchedules,
    };

    onSaveVehicle(updatedVehicle);

    const auditLog: VehicleAuditLog = {
      id: `log-mnt-${Date.now()}`,
      vehicleId: activeVehicle.id,
      plateNumber: activeVehicle.plateNumber,
      actionType: 'selesai_servis',
      title: `Penyelesaian Servis: ${activeSchedule.title}`,
      description: `Servis selesai pada ${serviceKmDone.toLocaleString('id-ID')} KM di ${vendorUsed}. Target berikutnya otomatis dihitung: ${nextDueKmVal.toLocaleString('id-ID')} KM atau ${formatDateWIB(nextDueDateStr)}. Catatan: ${workNotesDone}`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
      cost: actualCost,
      attachmentUrl: invoiceUrl || undefined,
    };
    onSaveAuditLog(auditLog);

    setIsCompleteModalOpen(false);
  };

  const handleOpenAddOrEditSchedule = async (
    veh?: Vehicle,
    sched?: MaintenanceScheduleItem
  ) => {
    if (!isAdmin) {
      await onAttemptRestrictedAction(
        'edit_maintenance_interval',
        'Mengubah Interval / Menghapus Jadwal Servis Kendaraan',
        veh?.id,
        veh?.plateNumber
      );
      return;
    }

    if (veh && sched) {
      setEditingScheduleId(sched.id);
      setSchedVehId(veh.id);
      setSchedServiceType(sched.serviceType);
      setSchedTitle(sched.title);
      setSchedIntervalDays(sched.intervalDays);
      setSchedIntervalKm(sched.intervalKm);
      setSchedNextDueDate(sched.nextDueDate);
      setSchedNextDueKm(sched.nextDueKm);
      setSchedStatus(sched.status);
      setSchedVendor(sched.vendorName);
      setSchedEstCost(sched.estimatedCost || 0);
      setSchedWorkNotes(sched.workNotes || '');
    } else {
      const defVeh = vehicles[0];
      const curKm = defVeh?.currentOdometerKm || 40000;
      const nextDt = new Date();
      nextDt.setDate(nextDt.getDate() + 90);
      setEditingScheduleId(null);
      setSchedVehId(defVeh?.id || '');
      setSchedServiceType('oli_mesin');
      setSchedTitle('Ganti Oli Mesin & Filter Oli');
      setSchedIntervalDays(90);
      setSchedIntervalKm(5000);
      setSchedNextDueDate(nextDt.toISOString().split('T')[0]);
      setSchedNextDueKm(curKm + 5000);
      setSchedStatus('terjadwal');
      setSchedVendor('Auto2000 Katapang Bandung');
      setSchedEstCost(650000);
      setSchedWorkNotes('');
    }
    setIsAddScheduleModalOpen(true);
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const veh = vehicles.find((v) => v.id === schedVehId);
    if (!veh) return;

    const curKm =
      veh.currentOdometerKm ||
      parseInt((veh.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
      0;
    const todayStr = getTodayWibDateString();

    if (editingScheduleId) {
      const updatedSchedules = (veh.maintenanceSchedules || []).map((s) =>
        s.id === editingScheduleId
          ? {
              ...s,
              serviceType: schedServiceType,
              title: schedTitle.trim(),
              intervalDays: schedIntervalDays,
              intervalKm: schedIntervalKm,
              nextDueDate: schedNextDueDate,
              nextDueKm: schedNextDueKm,
              vendorName: schedVendor.trim(),
              estimatedCost: schedEstCost,
              status: schedStatus,
              workNotes: schedWorkNotes.trim(),
            }
          : s
      );

      const nextVehStatus =
        schedStatus === 'sedang_dikerjakan' ? 'Servis Berkala' : veh.status;

      onSaveVehicle({
        ...veh,
        status: nextVehStatus,
        maintenanceSchedules: updatedSchedules,
      });

      onSaveAuditLog({
        id: `log-mntcfg-${Date.now()}`,
        vehicleId: veh.id,
        plateNumber: veh.plateNumber,
        actionType: 'update_identitas',
        title: `Pengaturan Interval / Status Servis: ${schedTitle}`,
        description: `Interval diatur ${schedIntervalKm.toLocaleString('id-ID')} KM / ${schedIntervalDays} Hari. Target: ${schedNextDueKm.toLocaleString('id-ID')} KM atau ${formatDateWIB(schedNextDueDate)}. Status: ${schedStatus}.`,
        userName: currentUser.name,
        userNik: currentUser.nik,
        userRole: currentUser.role,
        timestamp: new Date().toISOString(),
      });
    } else {
      const nextDateObj = new Date();
      nextDateObj.setDate(nextDateObj.getDate() + schedIntervalDays);
      const computedNextDate =
        schedNextDueDate || nextDateObj.toISOString().split('T')[0];

      const newSchedule: MaintenanceScheduleItem = {
        id: `mnt-${Date.now()}`,
        serviceType: schedServiceType,
        title: schedTitle.trim(),
        lastServiceDate: todayStr,
        lastServiceKm: curKm,
        intervalDays: schedIntervalDays,
        intervalKm: schedIntervalKm,
        nextDueDate: computedNextDate,
        nextDueKm: schedNextDueKm || curKm + schedIntervalKm,
        vendorName: schedVendor.trim(),
        estimatedCost: schedEstCost,
        status: schedStatus,
        workNotes: schedWorkNotes.trim(),
      };

      onSaveVehicle({
        ...veh,
        maintenanceSchedules: [...(veh.maintenanceSchedules || []), newSchedule],
      });

      onSaveAuditLog({
        id: `log-mntnew-${Date.now()}`,
        vehicleId: veh.id,
        plateNumber: veh.plateNumber,
        actionType: 'update_identitas',
        title: `Penambahan Jadwal Perawatan: ${newSchedule.title}`,
        description: `Jadwal perawatan baru ditambahkan untuk ${veh.plateNumber} (Interval ${schedIntervalKm.toLocaleString('id-ID')} KM / ${schedIntervalDays} Hari).`,
        userName: currentUser.name,
        userNik: currentUser.nik,
        userRole: currentUser.role,
        timestamp: new Date().toISOString(),
      });
    }

    setIsAddScheduleModalOpen(false);
  };

  const handleSaveDriverNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverNoteTarget) return;
    const { vehicle, schedule } = driverNoteTarget;

    const updatedSchedules = (vehicle.maintenanceSchedules || []).map((s) =>
      s.id === schedule.id
        ? {
            ...s,
            workNotes: driverFieldNote.trim()
              ? `[Catatan Driver ${currentUser.name}]: ${driverFieldNote.trim()}`
              : s.workNotes,
            invoiceFileUrl: driverProofUrl.trim() || s.invoiceFileUrl,
          }
        : s
    );

    onSaveVehicle({
      ...vehicle,
      maintenanceSchedules: updatedSchedules,
    });

    onSaveAuditLog({
      id: `log-drvnote-${Date.now()}`,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      actionType: 'update_identitas',
      title: `Unggahan Catatan / Bukti Servis oleh Driver: ${schedule.title}`,
      description: `Driver ${currentUser.name} mengunggah catatan/bukti pada jadwal ${schedule.title}: "${driverFieldNote.trim()}". Menunggu verifikasi penyelesaian Admin HRGA.`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
      attachmentUrl: driverProofUrl.trim() || undefined,
    });

    setDriverNoteTarget(null);
  };

  interface FlatMaintenanceItem {
    vehicle: Vehicle;
    schedule: MaintenanceScheduleItem;
    evaluation: ReturnType<typeof evaluateMaintenanceStatus>;
  }

  const allFlatMaintenance: FlatMaintenanceItem[] = [];
  vehicles.forEach((veh) => {
    const curKm =
      veh.currentOdometerKm ||
      parseInt((veh.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
      0;
    (veh.maintenanceSchedules || []).forEach((sched) => {
      allFlatMaintenance.push({
        vehicle: veh,
        schedule: sched,
        evaluation: evaluateMaintenanceStatus(sched, curKm),
      });
    });
  });

  const filteredMaintenance = allFlatMaintenance.filter(
    ({ vehicle, schedule, evaluation }) => {
      const matchesSearch =
        vehicle.plateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        vehicle.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        schedule.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        schedule.vendorName.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;
      if (typeFilter !== 'all' && schedule.serviceType !== typeFilter) return false;
      if (statusFilter === 'overdue' && evaluation.color !== 'merah') return false;
      if (
        statusFilter === 'urgent' &&
        evaluation.color !== 'oranye' &&
        evaluation.color !== 'kuning'
      )
        return false;
      if (
        statusFilter === 'in_progress' &&
        schedule.status !== 'sedang_dikerjakan'
      )
        return false;
      if (statusFilter === 'safe' && evaluation.color !== 'hijau') return false;
      return true;
    }
  );

  return (
    <div className="space-y-6">
      {/* Top Explainer Header */}
      <div className="bg-[#0B2545] text-white p-5 rounded-2xl shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Pemicu Ganda Otomatis &middot; Kilometer atau Tanggal (Mana yang Tercapai Lebih Dahulu)
            </div>
            <h3 className="font-bold text-base mt-0.5">
              Pengingat Perawatan Berkala &amp; Riwayat Bengkel
            </h3>
            <p className="text-xs text-sky-200 mt-1 max-w-2xl leading-relaxed">
              Interval servis dapat diatur berbeda untuk setiap kendaraan sesuai buku manual pabrikan atau rekomendasi bengkel resmi. Pengingat otomatis menyala saat batas KM atau tanggal servis tercapai lebih dulu.
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={() => handleOpenAddOrEditSchedule()}
              className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-[#0B2545] text-xs font-bold rounded-xl shadow transition-all cursor-pointer flex items-center space-x-2 shrink-0 self-start md:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Atur Jadwal Servis Baru</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor polisi, jenis perawatan (oli/rem/aki/AC), atau bengkel rekanan..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">Semua 9 Kategori Perawatan</option>
            <option value="oli_mesin">Ganti Oli Mesin</option>
            <option value="servis_berkala">Servis Berkala (Tune Up)</option>
            <option value="rem">Pemeriksaan Rem</option>
            <option value="ban_rotasi">Pemeriksaan Ban &amp; Rotasi Ban</option>
            <option value="aki">Pemeriksaan Aki</option>
            <option value="radiator_cairan">Pemeriksaan Radiator &amp; Cairan</option>
            <option value="lampu_keselamatan">Lampu, Klakson, Wiper &amp; Keselamatan</option>
            <option value="ac">Pemeriksaan AC</option>
            <option value="perbaikan_lainnya">Perbaikan Kerusakan Lainnya</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">Semua Status</option>
            <option value="overdue">Terlambat / Lewat Target (Merah)</option>
            <option value="urgent">Segera Servis (Oranye / Kuning)</option>
            <option value="in_progress">Sedang Dikerjakan di Bengkel</option>
            <option value="safe">Terjadwal / Selesai (Hijau)</option>
          </select>
        </div>
      </div>

      {/* Maintenance Schedule Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3.5">Kendaraan &amp; KM</th>
                <th className="p-3.5">Jenis Perawatan &amp; Interval</th>
                <th className="p-3.5">Servis Terakhir</th>
                <th className="p-3.5">Target Berikutnya</th>
                <th className="p-3.5">Status Indikator</th>
                <th className="p-3.5">Bengkel &amp; Biaya</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMaintenance.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Tidak ada jadwal perawatan yang sesuai kriteria filter.
                  </td>
                </tr>
              ) : (
                filteredMaintenance.map(({ vehicle, schedule, evaluation }) => {
                  const currentKm =
                    vehicle.currentOdometerKm ||
                    parseInt((vehicle.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
                    0;

                  return (
                    <tr
                      key={`${vehicle.id}_${schedule.id}`}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      {/* Vehicle */}
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-[#0B2545] block">
                          {vehicle.plateNumber}
                        </span>
                        <span className="font-semibold text-slate-800 block mt-0.5">
                          {vehicle.name}
                        </span>
                        <div className="flex items-center space-x-1 text-[11px] text-slate-500 mt-0.5">
                          <Gauge className="w-3 h-3 text-slate-400" />
                          <span>
                            Saat ini:{' '}
                            <strong className="font-mono text-slate-800">
                              {currentKm.toLocaleString('id-ID')} KM
                            </strong>
                          </span>
                        </div>
                      </td>

                      {/* Service Title & Interval */}
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">
                          {schedule.title}
                        </span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          Interval: {schedule.intervalKm.toLocaleString('id-ID')} KM /{' '}
                          {schedule.intervalDays} Hari
                        </span>
                        {schedule.workNotes && (
                          <span className="text-[11px] text-slate-600 italic block mt-1 max-w-xs">
                            &ldquo;{schedule.workNotes}&rdquo;
                          </span>
                        )}
                        {schedule.invoiceFileUrl && (
                          <a
                            href={schedule.invoiceFileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center space-x-1 text-[11px] text-sky-600 hover:text-sky-800 font-semibold mt-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Lihat Bukti / Nota Pekerjaan</span>
                          </a>
                        )}
                      </td>

                      {/* Last Service */}
                      <td className="p-3.5">
                        <span className="font-semibold text-slate-700 block">
                          {formatDateWIB(schedule.lastServiceDate)}
                        </span>
                        <span className="text-[11px] text-slate-500 block font-mono">
                          {schedule.lastServiceKm.toLocaleString('id-ID')} KM
                        </span>
                      </td>

                      {/* Next Targets */}
                      <td className="p-3.5">
                        <div className="space-y-0.5">
                          <div className="flex items-center space-x-1.5 font-bold text-slate-900">
                            <Gauge className="w-3.5 h-3.5 text-[#0B2545]" />
                            <span className="font-mono">
                              {schedule.nextDueKm.toLocaleString('id-ID')} KM
                            </span>
                          </div>
                          <div className="flex items-center space-x-1.5 text-xs text-slate-600">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{formatDateWIB(schedule.nextDueDate)}</span>
                          </div>
                        </div>
                      </td>

                      {/* Status & Indicator */}
                      <td className="p-3.5">
                        <div className="flex items-center space-x-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              evaluation.color === 'merah'
                                ? 'bg-rose-500'
                                : evaluation.color === 'oranye'
                                ? 'bg-orange-500'
                                : evaluation.color === 'kuning'
                                ? 'bg-amber-400'
                                : evaluation.color === 'abu'
                                ? 'bg-slate-400'
                                : 'bg-emerald-500'
                            }`}
                          />
                          <span
                            className={`font-bold ${
                              evaluation.color === 'merah'
                                ? 'text-rose-700'
                                : evaluation.color === 'oranye'
                                ? 'text-orange-700'
                                : evaluation.color === 'kuning'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {evaluation.label}
                          </span>
                        </div>
                      </td>

                      {/* Vendor & Cost */}
                      <td className="p-3.5">
                        <div className="flex items-center space-x-1 text-slate-700 font-medium">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[140px]">
                            {schedule.vendorName}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 block mt-0.5 font-mono">
                          Est: {formatRupiahCurrency(schedule.estimatedCost)}
                        </span>
                        {schedule.actualCost !== undefined && (
                          <span className="text-[11px] text-emerald-700 font-bold block font-mono">
                            Aktual: {formatRupiahCurrency(schedule.actualCost)}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        {isAdmin ? (
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() =>
                                handleOpenAddOrEditSchedule(vehicle, schedule)
                              }
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                              title="Atur Interval KM/Hari & Status Pengerjaan"
                            >
                              <Settings2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenComplete(vehicle, schedule)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm cursor-pointer inline-flex items-center space-x-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Selesai Servis</span>
                            </button>
                            <button
                              onClick={() => setDeleteSchedTarget({ vehicle, schedule })}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
                              title="Hapus Jadwal Servis (Wajib Konfirmasi Password)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() => {
                                setDriverNoteTarget({ vehicle, schedule });
                                setDriverFieldNote('');
                                setDriverProofUrl(schedule.invoiceFileUrl || '');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B2545] border border-blue-200 text-[11px] font-bold cursor-pointer inline-flex items-center space-x-1"
                              title="Unggah foto bukti atau catatan servis sesuai kewenangan Driver"
                            >
                              <Upload className="w-3 h-3" />
                              <span>Unggah Bukti</span>
                            </button>
                            <button
                              onClick={() =>
                                onAttemptRestrictedAction(
                                  'delete_maintenance',
                                  `Menghapus / Mengubah Interval Servis ${schedule.title}`,
                                  vehicle.id,
                                  vehicle.plateNumber
                                )
                              }
                              className="p-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-700 cursor-pointer"
                              title="Driver dilarang menghapus riwayat atau mengubah interval servis"
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Complete Service & Recalculate */}
      {isCompleteModalOpen && activeVehicle && activeSchedule && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Setujui Penyelesaian Servis
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeVehicle.plateNumber} &middot; {activeSchedule.title}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCompleteModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCompletion} className="mt-4 space-y-4">
              <div className="bg-emerald-50 p-3 rounded-2xl border border-emerald-200 text-xs text-emerald-900">
                <p className="font-semibold">
                  Interval Kendaraan Ini:{' '}
                  {activeSchedule.intervalKm.toLocaleString('id-ID')} KM atau{' '}
                  {activeSchedule.intervalDays} Hari.
                </p>
                <p className="text-[11px] text-emerald-700 mt-1">
                  Setelah disetujui, status pengingat kembali aman (hijau) dan jadwal servis berikutnya otomatis dihitung ulang.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kilometer Saat Servis (KM)*
                  </label>
                  <input
                    type="number"
                    value={serviceKmDone}
                    onChange={(e) => setServiceKmDone(parseInt(e.target.value) || 0)}
                    required
                    min={0}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Biaya Aktual (Rp)*
                  </label>
                  <input
                    type="number"
                    value={actualCost}
                    onChange={(e) => setActualCost(parseInt(e.target.value) || 0)}
                    min={0}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Bengkel / Vendor Pengerjaan*
                </label>
                <input
                  type="text"
                  value={vendorUsed}
                  onChange={(e) => setVendorUsed(e.target.value)}
                  placeholder="Contoh: Auto2000 Katapang Bandung"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <FileUploadField
                label="Unggah Bukti Pekerjaan / Nota Bengkel"
                value={invoiceUrl}
                onChange={setInvoiceUrl}
                placeholder="Atau tempel URL foto nota servis..."
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Pekerjaan / Suku Cadang Diganti
                </label>
                <textarea
                  value={workNotesDone}
                  onChange={(e) => setWorkNotesDone(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCompleteModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow transition-all cursor-pointer"
                >
                  Simpan &amp; Hitung Jadwal Berikutnya
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Add / Edit Schedule Interval & Status */}
      {isAddScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                {editingScheduleId
                  ? 'Ubah Interval & Status Jadwal Servis'
                  : 'Atur Jadwal Servis Baru'}
              </h3>
              <button
                onClick={() => setIsAddScheduleModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kendaraan*
                  </label>
                  <select
                    value={schedVehId}
                    disabled={Boolean(editingScheduleId)}
                    onChange={(e) => {
                      setSchedVehId(e.target.value);
                      const v = vehicles.find((x) => x.id === e.target.value);
                      if (v) {
                        setSchedNextDueKm(
                          (v.currentOdometerKm || 40000) + schedIntervalKm
                        );
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plateNumber} - {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status Pengerjaan
                  </label>
                  <select
                    value={schedStatus}
                    onChange={(e) =>
                      setSchedStatus(e.target.value as MaintenanceScheduleItem['status'])
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    <option value="terjadwal">Terjadwal</option>
                    <option value="segera_servis">Segera Servis</option>
                    <option value="terlambat">Terlambat</option>
                    <option value="sedang_dikerjakan">Sedang Dikerjakan</option>
                    <option value="selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jenis Perawatan*
                </label>
                <select
                  value={schedServiceType}
                  onChange={(e) => {
                    const st = e.target.value as MaintenanceScheduleItem['serviceType'];
                    setSchedServiceType(st);
                    const mapTitles: Record<
                      MaintenanceScheduleItem['serviceType'],
                      string
                    > = {
                      oli_mesin: 'Ganti Oli Mesin & Filter Oli',
                      servis_berkala: 'Servis Berkala & Tune Up',
                      rem: 'Pemeriksaan Kampas & Minyak Rem',
                      ban_rotasi: 'Pemeriksaan Ban & Rotasi Ban',
                      aki: 'Pemeriksaan Aki & Pengisian Alternator',
                      radiator_cairan: 'Pemeriksaan Radiator & Cairan Kendaraan',
                      lampu_keselamatan:
                        'Pemeriksaan Lampu, Klakson, Wiper & Keselamatan',
                      ac: 'Pemeriksaan Filter Kabin & Sistem AC',
                      perbaikan_lainnya: 'Perbaikan Kerusakan Lainnya',
                    };
                    setSchedTitle(mapTitles[st]);
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                >
                  <option value="oli_mesin">Ganti Oli Mesin</option>
                  <option value="servis_berkala">Servis Berkala</option>
                  <option value="rem">Pemeriksaan Rem</option>
                  <option value="ban_rotasi">Pemeriksaan Ban &amp; Rotasi Ban</option>
                  <option value="aki">Pemeriksaan Aki</option>
                  <option value="radiator_cairan">Pemeriksaan Radiator &amp; Cairan</option>
                  <option value="lampu_keselamatan">
                    Lampu, Klakson, Wiper &amp; Keselamatan
                  </option>
                  <option value="ac">Pemeriksaan AC</option>
                  <option value="perbaikan_lainnya">Perbaikan Kerusakan Lainnya</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Jadwal Servis*
                </label>
                <input
                  type="text"
                  value={schedTitle}
                  onChange={(e) => setSchedTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Interval Kilometer (KM)*
                  </label>
                  <input
                    type="number"
                    value={schedIntervalKm}
                    onChange={(e) => setSchedIntervalKm(parseInt(e.target.value) || 5000)}
                    min={500}
                    step={500}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Interval Hari*
                  </label>
                  <input
                    type="number"
                    value={schedIntervalDays}
                    onChange={(e) => setSchedIntervalDays(parseInt(e.target.value) || 90)}
                    min={7}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Target KM Berikutnya*
                  </label>
                  <input
                    type="number"
                    value={schedNextDueKm}
                    onChange={(e) => setSchedNextDueKm(parseInt(e.target.value) || 0)}
                    min={0}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jadwal Tanggal Berikutnya*
                  </label>
                  <input
                    type="date"
                    value={schedNextDueDate}
                    onChange={(e) => setSchedNextDueDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bengkel / Vendor
                  </label>
                  <input
                    type="text"
                    value={schedVendor}
                    onChange={(e) => setSchedVendor(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Estimasi Biaya (Rp)
                  </label>
                  <input
                    type="number"
                    value={schedEstCost}
                    onChange={(e) => setSchedEstCost(parseInt(e.target.value) || 0)}
                    min={0}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Buku Manual / Rekomendasi Bengkel
                </label>
                <textarea
                  value={schedWorkNotes}
                  onChange={(e) => setSchedWorkNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddScheduleModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow transition-all cursor-pointer"
                >
                  Simpan Pengaturan Servis
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Driver Field Note & Proof Upload */}
      {driverNoteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Unggah Bukti / Catatan Servis Driver
                </h3>
                <p className="text-xs text-slate-500">
                  {driverNoteTarget.vehicle.plateNumber} &middot;{' '}
                  {driverNoteTarget.schedule.title}
                </p>
              </div>
              <button
                onClick={() => setDriverNoteTarget(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDriverNote} className="mt-4 space-y-4">
              <FileUploadField
                label="Foto Bukti Bengkel / Struk Servis"
                value={driverProofUrl}
                onChange={setDriverProofUrl}
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Lapangan Driver*
                </label>
                <textarea
                  value={driverFieldNote}
                  onChange={(e) => setDriverFieldNote(e.target.value)}
                  required
                  rows={2}
                  placeholder="Contoh: Unit sudah dibawa ke Auto2000 Katapang, estimasi selesai jam 14:00..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDriverNoteTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow cursor-pointer"
                >
                  Kirim Catatan &amp; Bukti
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PasswordConfirmDeleteModal
        isOpen={Boolean(deleteSchedTarget)}
        onClose={() => setDeleteSchedTarget(null)}
        currentUser={currentUser}
        entityCategory="Jadwal Perawatan Berkala"
        itemTitle={
          deleteSchedTarget
            ? `${deleteSchedTarget.schedule.title} — ${deleteSchedTarget.vehicle.plateNumber}`
            : ''
        }
        warningDetails="Jadwal perawatan berkala ini akan dihapus dari daftar pemantauan servis kendaraan."
        onConfirm={() => {
          if (!deleteSchedTarget) return;
          const { vehicle, schedule } = deleteSchedTarget;
          const nextSchedules = (vehicle.maintenanceSchedules || []).filter(
            (s) => s.id !== schedule.id
          );
          onSaveVehicle({ ...vehicle, maintenanceSchedules: nextSchedules });
          onSaveAuditLog({
            id: `log-delmnt-${Date.now()}`,
            vehicleId: vehicle.id,
            plateNumber: vehicle.plateNumber,
            actionType: 'hapus_data',
            title: `Penghapusan Jadwal Servis Terverifikasi Password: ${schedule.title}`,
            description: `Jadwal servis "${schedule.title}" (${vehicle.plateNumber}) dihapus dengan konfirmasi kata sandi oleh ${currentUser.name}.`,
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
