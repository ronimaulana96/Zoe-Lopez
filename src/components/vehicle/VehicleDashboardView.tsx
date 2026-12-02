import React, { useState } from 'react';
import {
  Vehicle,
  VehicleDailyInspection,
  VehicleReminderNotification,
  User,
} from '../../types';
import {
  evaluateDocumentStatus,
  evaluateMaintenanceStatus,
  formatDateWIB,
  createWhatsAppNotificationUrl,
} from '../../utils/vehicleReminderEngine';
import {
  Car,
  AlertTriangle,
  Clock,
  FileCheck2,
  Wrench,
  Droplet,
  ShieldAlert,
  CheckCircle2,
  ChevronRight,
  Filter,
  Send,
  Calendar,
  Gauge,
  HelpCircle,
} from 'lucide-react';

interface VehicleDashboardViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  inspections: VehicleDailyInspection[];
  notifications: VehicleReminderNotification[];
  onNavigateTab: (tabId: string) => void;
  onSelectVehicle?: (vehicle: Vehicle) => void;
  onResolveNotification: (notifId: string) => void;
}

export const VehicleDashboardView: React.FC<VehicleDashboardViewProps> = ({
  currentUser,
  vehicles,
  inspections,
  notifications,
  onNavigateTab,
  onResolveNotification,
}) => {
  const [filterColor, setFilterColor] = useState<
    'all' | 'merah' | 'oranye' | 'kuning' | 'hijau' | 'abu'
  >('all');

  // 1. Metric: Total Kendaraan
  const totalVehicles = vehicles.length;

  // 2. Metric: Kendaraan Aktif vs Tidak Aktif / Perbaikan
  const activeVehicles = vehicles.filter(
    (v) => v.status === 'Tersedia' || v.status === 'Sedang Digunakan'
  ).length;
  const inRepairOrInactive = vehicles.filter(
    (v) =>
      v.status === 'Servis Berkala' ||
      v.status === 'Perbaikan' ||
      v.status === 'Tidak Aktif'
  ).length;

  // 3. Metric: STNK Jatuh Tempo (<30 hari & Overdue)
  let stnkDueCount = 0;
  let stnkOverdueCount = 0;
  let unverifiedItemsCount = 0;
  const unverifiedRecords: Array<{
    id: string;
    plateNumber: string;
    vehicleName: string;
    title: string;
    category: 'dokumen' | 'servis';
    notes: string;
  }> = [];

  vehicles.forEach((v) => {
    (v.documents || []).forEach((d) => {
      const evalDoc = evaluateDocumentStatus(d);
      if (evalDoc.color === 'abu') {
        unverifiedItemsCount++;
        unverifiedRecords.push({
          id: `unv-doc-${v.id}-${d.id}`,
          plateNumber: v.plateNumber,
          vehicleName: v.name,
          title: d.title,
          category: 'dokumen',
          notes: d.notes || 'Tanggal masa berlaku belum diisi atau menunggu verifikasi Admin HRGA.',
        });
      }
      if (d.docType.includes('stnk')) {
        if (evalDoc.color === 'merah') stnkOverdueCount++;
        else if (evalDoc.color === 'oranye' || evalDoc.color === 'kuning') stnkDueCount++;
      }
    });
  });

  // 4. Metric: Pajak Kendaraan Jatuh Tempo
  let taxDueCount = 0;
  let taxOverdueCount = 0;
  vehicles.forEach((v) => {
    (v.documents || []).forEach((d) => {
      if (d.docType === 'tax_vehicle') {
        const evalDoc = evaluateDocumentStatus(d);
        if (evalDoc.color === 'merah') taxOverdueCount++;
        else if (evalDoc.color === 'oranye' || evalDoc.color === 'kuning') taxDueCount++;
      }
    });
  });

  // 5. Metric: Kendaraan Waktunya Servis & 6. Jadwal Ganti Oli Mesin
  let serviceDueCount = 0;
  let serviceOverdueCount = 0;
  let oilDueCount = 0;
  let oilOverdueCount = 0;
  let safeItemsCount = 0;

  vehicles.forEach((v) => {
    const curKm =
      v.currentOdometerKm ||
      parseInt((v.lastOdometer || '0').replace(/[^0-9]/g, '')) ||
      0;

    (v.documents || []).forEach((d) => {
      if (evaluateDocumentStatus(d).color === 'hijau') safeItemsCount++;
    });

    (v.maintenanceSchedules || []).forEach((m) => {
      const evalM = evaluateMaintenanceStatus(m, curKm);
      if (evalM.color === 'abu') {
        unverifiedItemsCount++;
        unverifiedRecords.push({
          id: `unv-mnt-${v.id}-${m.id}`,
          plateNumber: v.plateNumber,
          vehicleName: v.name,
          title: m.title,
          category: 'servis',
          notes: m.workNotes || 'Target interval KM/tanggal belum dilengkapi.',
        });
      } else if (evalM.color === 'hijau') {
        safeItemsCount++;
      }

      if (evalM.color === 'merah') serviceOverdueCount++;
      else if (evalM.color === 'oranye' || evalM.color === 'kuning') serviceDueCount++;

      if (m.serviceType === 'oli_mesin') {
        if (evalM.color === 'merah') oilOverdueCount++;
        else if (evalM.color === 'oranye' || evalM.color === 'kuning') oilDueCount++;
      }
    });
  });

  // 7. Metric: Temuan Kerusakan Kendaraan Belum Selesai
  const unresolvedInspections = inspections.filter(
    (i) =>
      (i.status === 'dilarang_digunakan' || i.status === 'perlu_perbaikan') &&
      !i.resolvedAt
  );
  const criticalHazards = unresolvedInspections.filter(
    (i) => i.isSafetyHazard || i.status === 'dilarang_digunakan'
  ).length;

  // 8. Metric: Pengingat Terlambat Ditindaklanjuti
  const activeNotifications = notifications.filter((n) => !n.isResolved);
  const overdueReminders = activeNotifications.filter(
    (n) => n.colorCode === 'merah'
  ).length;

  const filteredNotifications =
    filterColor === 'all'
      ? activeNotifications
      : activeNotifications.filter((n) => n.colorCode === filterColor);

  return (
    <div className="space-y-6">
      {/* Critical Safety Alert Banner if any vehicle is blocked */}
      {criticalHazards > 0 && (
        <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-4 shadow-sm flex items-start space-x-3.5">
          <div className="p-2 bg-rose-600 rounded-xl text-white shrink-0 mt-0.5">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <div className="flex items-center space-x-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-rose-700">
                DILARANG BEROPERASI &middot; PERINGATAN KESELAMATAN
              </span>
            </div>
            <h3 className="text-sm font-bold text-rose-950 mt-0.5">
              {criticalHazards} Unit Kendaraan Memiliki Temuan Kerusakan Membahayakan Keselamatan!
            </h3>
            <p className="text-xs text-rose-800 mt-1 leading-relaxed">
              Berdasarkan pemeriksaan harian driver (P2H), kendaraan berstatus{' '}
              <strong>DILARANG DIGUNAKAN</strong> sampai dinyatakan aman dan selesai diperbaiki oleh petugas yang berwenang.
            </p>
            <button
              onClick={() => onNavigateTab('inspeksi')}
              className="mt-2.5 inline-flex items-center space-x-1.5 text-xs font-bold text-rose-700 bg-white px-3.5 py-2 rounded-xl border border-rose-300 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <span>Buka Pemeriksaan Harian & Tangani</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 8 Metric KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {/* 1. Total Kendaraan */}
        <div
          onClick={() => onNavigateTab('armada')}
          className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm hover:border-[#0B2545] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Kendaraan</span>
            <div className="p-2 rounded-xl bg-blue-50 text-[#0B2545] group-hover:bg-[#0B2545] group-hover:text-white transition-colors">
              <Car className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-900">{totalVehicles}</span>
            <span className="text-xs text-slate-400">Unit Terdaftar</span>
          </div>
          <div className="mt-2 flex items-center space-x-2 text-[11px] text-slate-500">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{activeVehicles} Aktif &middot; {inRepairOrInactive} Nonaktif/Servis</span>
          </div>
        </div>

        {/* 2. Kendaraan Aktif vs Perbaikan */}
        <div
          onClick={() => onNavigateTab('armada')}
          className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm hover:border-[#0B2545] transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Kondisi Aktif & Nonaktif</span>
            <div
              className={`p-2 rounded-xl ${
                inRepairOrInactive > 0
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-slate-900">{activeVehicles}</span>
            <span className="text-xs text-slate-400">/ {totalVehicles} Siap Operasi</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            {inRepairOrInactive > 0 ? (
              <span className="text-amber-700 font-semibold">
                {inRepairOrInactive} unit perbaikan / tidak aktif
              </span>
            ) : (
              <span className="text-emerald-700">Semua armada beroperasi normal</span>
            )}
          </div>
        </div>

        {/* 3. STNK Jatuh Tempo */}
        <div
          onClick={() => onNavigateTab('dokumen')}
          className={`bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer group ${
            stnkOverdueCount > 0
              ? 'border-rose-300 bg-rose-50/20'
              : 'border-slate-200/90 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Masa Berlaku STNK</span>
            <div
              className={`p-2 rounded-xl ${
                stnkOverdueCount > 0
                  ? 'bg-rose-100 text-rose-600'
                  : stnkDueCount > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span
              className={`text-2xl font-black ${
                stnkOverdueCount > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {stnkOverdueCount + stnkDueCount}
            </span>
            <span className="text-xs text-slate-400">Segera Habis</span>
          </div>
          <div className="mt-2 text-[11px]">
            {stnkOverdueCount > 0 ? (
              <span className="text-rose-700 font-bold">
                {stnkOverdueCount} STNK terlambat!
              </span>
            ) : stnkDueCount > 0 ? (
              <span className="text-amber-700 font-medium">
                {stnkDueCount} STNK habis dlm 30 hari
              </span>
            ) : (
              <span className="text-emerald-700">Semua STNK aman</span>
            )}
          </div>
        </div>

        {/* 4. Pajak Kendaraan (PKB) */}
        <div
          onClick={() => onNavigateTab('dokumen')}
          className={`bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer group ${
            taxOverdueCount > 0
              ? 'border-rose-300 bg-rose-50/20'
              : 'border-slate-200/90 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pajak Kendaraan (PKB)</span>
            <div
              className={`p-2 rounded-xl ${
                taxOverdueCount > 0
                  ? 'bg-rose-100 text-rose-600'
                  : taxDueCount > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span
              className={`text-2xl font-black ${
                taxOverdueCount > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {taxOverdueCount + taxDueCount}
            </span>
            <span className="text-xs text-slate-400">Jatuh Tempo</span>
          </div>
          <div className="mt-2 text-[11px]">
            {taxOverdueCount > 0 ? (
              <span className="text-rose-700 font-bold">
                {taxOverdueCount} Pajak terlambat!
              </span>
            ) : taxDueCount > 0 ? (
              <span className="text-amber-700 font-medium">
                {taxDueCount} Pajak dalam 30 hari
              </span>
            ) : (
              <span className="text-emerald-700">Semua pajak lunas</span>
            )}
          </div>
        </div>

        {/* 5. Waktunya Servis */}
        <div
          onClick={() => onNavigateTab('servis')}
          className={`bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer group ${
            serviceOverdueCount > 0
              ? 'border-rose-300 bg-rose-50/20'
              : 'border-slate-200/90 hover:border-indigo-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Waktunya Servis</span>
            <div
              className={`p-2 rounded-xl ${
                serviceOverdueCount > 0
                  ? 'bg-rose-100 text-rose-600'
                  : serviceDueCount > 0
                  ? 'bg-orange-100 text-orange-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Gauge className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span
              className={`text-2xl font-black ${
                serviceOverdueCount > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {serviceOverdueCount + serviceDueCount}
            </span>
            <span className="text-xs text-slate-400">Jadwal Servis</span>
          </div>
          <div className="mt-2 text-[11px]">
            {serviceOverdueCount > 0 ? (
              <span className="text-rose-700 font-bold">
                {serviceOverdueCount} lewat target KM / tgl
              </span>
            ) : serviceDueCount > 0 ? (
              <span className="text-orange-700 font-medium">
                {serviceDueCount} segera servis
              </span>
            ) : (
              <span className="text-emerald-700">Kondisi servis prima</span>
            )}
          </div>
        </div>

        {/* 6. Jadwal Ganti Oli Mesin */}
        <div
          onClick={() => onNavigateTab('servis')}
          className={`bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer group ${
            oilOverdueCount > 0
              ? 'border-rose-300 bg-rose-50/20'
              : 'border-slate-200/90 hover:border-sky-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Jadwal Ganti Oli</span>
            <div
              className={`p-2 rounded-xl ${
                oilOverdueCount > 0
                  ? 'bg-rose-100 text-rose-600'
                  : oilDueCount > 0
                  ? 'bg-sky-100 text-sky-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Droplet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span
              className={`text-2xl font-black ${
                oilOverdueCount > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {oilOverdueCount + oilDueCount}
            </span>
            <span className="text-xs text-slate-400">Ganti Oli</span>
          </div>
          <div className="mt-2 text-[11px]">
            {oilOverdueCount > 0 ? (
              <span className="text-rose-700 font-bold">
                {oilOverdueCount} unit lewat target KM oli!
              </span>
            ) : oilDueCount > 0 ? (
              <span className="text-sky-700 font-medium">
                {oilDueCount} unit mendekati target oli
              </span>
            ) : (
              <span className="text-emerald-700">Oli mesin aman</span>
            )}
          </div>
        </div>

        {/* 7. Temuan Kerusakan P2H Driver */}
        <div
          onClick={() => onNavigateTab('inspeksi')}
          className={`bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer group ${
            unresolvedInspections.length > 0
              ? 'border-amber-300 bg-amber-50/20'
              : 'border-slate-200/90 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Kerusakan Belum Selesai</span>
            <div
              className={`p-2 rounded-xl ${
                unresolvedInspections.length > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span
              className={`text-2xl font-black ${
                unresolvedInspections.length > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {unresolvedInspections.length}
            </span>
            <span className="text-xs text-slate-400">Temuan</span>
          </div>
          <div className="mt-2 text-[11px]">
            {criticalHazards > 0 ? (
              <span className="text-rose-700 font-bold">
                {criticalHazards} bahaya kritis stop operasi!
              </span>
            ) : unresolvedInspections.length > 0 ? (
              <span className="text-amber-700 font-medium">
                Perlu tindak lanjut teknisi
              </span>
            ) : (
              <span className="text-emerald-700">Tidak ada keluhan kerusakan</span>
            )}
          </div>
        </div>

        {/* 8. Pengingat Terlambat Ditindaklanjuti */}
        <div
          onClick={() => onNavigateTab('notifikasi')}
          className={`bg-white rounded-2xl p-4 border shadow-sm transition-all cursor-pointer group ${
            overdueReminders > 0
              ? 'border-rose-400 bg-rose-50/30'
              : 'border-slate-200/90 hover:border-rose-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pengingat Terlambat</span>
            <div
              className={`p-2 rounded-xl ${
                overdueReminders > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span
              className={`text-2xl font-black ${
                overdueReminders > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {overdueReminders}
            </span>
            <span className="text-xs text-slate-400">Terlambat</span>
          </div>
          <div className="mt-2 text-[11px]">
            {overdueReminders > 0 ? (
              <span className="text-rose-700 font-bold">
                Wajib tindakan segera Admin
              </span>
            ) : (
              <span className="text-emerald-700">Semua pengingat tertangani</span>
            )}
          </div>
        </div>
      </div>

      {/* 5-Color Indicator Standard Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold text-slate-700">
              Indikator Warna Pengingat:
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFilterColor('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterColor === 'all'
                  ? 'bg-[#0B2545] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Semua Aktif ({activeNotifications.length})
            </button>
            <button
              onClick={() => setFilterColor('merah')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                filterColor === 'merah'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              <span>
                Merah: Jatuh Tempo / Terlambat (
                {activeNotifications.filter((n) => n.colorCode === 'merah').length})
              </span>
            </button>
            <button
              onClick={() => setFilterColor('oranye')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                filterColor === 'oranye'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-orange-500"></span>
              <span>
                Oranye: &le; 7 Hari (
                {activeNotifications.filter((n) => n.colorCode === 'oranye').length})
              </span>
            </button>
            <button
              onClick={() => setFilterColor('kuning')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                filterColor === 'kuning'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              <span>
                Kuning: &le; 30 Hari (
                {activeNotifications.filter((n) => n.colorCode === 'kuning').length})
              </span>
            </button>
            <button
              onClick={() => setFilterColor('hijau')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                filterColor === 'hijau'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Hijau: Aman ({safeItemsCount})</span>
            </button>
            <button
              onClick={() => setFilterColor('abu')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                filterColor === 'abu'
                  ? 'bg-slate-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-slate-500"></span>
              <span>Abu-abu: Perlu Verifikasi ({unverifiedItemsCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main List: Active Reminders or Gray Unverified View */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900">
              {filterColor === 'abu'
                ? 'Daftar Dokumen & Jadwal Belum Diisi / Perlu Verifikasi (Abu-abu)'
                : 'Daftar Pengingat Otomatis & Terlambat Ditindaklanjuti'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Dipindai otomatis berdasarkan masa berlaku dokumen (WIB) dan target kilometer servis armada.
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('notifikasi')}
            className="text-xs font-bold text-[#0B2545] hover:text-blue-700 flex items-center space-x-1 cursor-pointer"
          >
            <span>Buka Pusat Notifikasi</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {filterColor === 'abu' ? (
          unverifiedRecords.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <h4 className="font-bold text-sm text-slate-800">Semua Data Telah Terverifikasi</h4>
              <p className="text-xs text-slate-500 mt-1">
                Tidak ada dokumen atau jadwal perawatan yang kosong / menunggu verifikasi.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {unverifiedRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="flex items-start space-x-3">
                    <HelpCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-700">
                        <strong className="font-mono text-[#0B2545]">{rec.plateNumber}</strong>
                        <span className="mx-1.5">&middot;</span>
                        <span className="font-semibold">{rec.vehicleName}</span>
                        <span className="mx-1.5">&middot;</span>
                        <span className="text-slate-500">Perlu Verifikasi Data</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5">{rec.title}</div>
                      <p className="text-xs text-slate-500 mt-0.5">{rec.notes}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => onNavigateTab(rec.category)}
                    className="px-3.5 py-2 rounded-xl bg-slate-700 text-white hover:bg-slate-800 text-xs font-bold cursor-pointer self-end md:self-center"
                  >
                    Lengkapi & Verifikasi
                  </button>
                </div>
              ))}
            </div>
          )
        ) : filterColor === 'hijau' ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h4 className="font-bold text-sm text-slate-800">
              {safeItemsCount} Dokumen & Jadwal Servis Berstatus Aman (Hijau)
            </h4>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Seluruh dokumen dengan masa berlaku di atas 30 hari dan jadwal servis dengan sisa jarak di atas 1.000 KM terpantau aman.
            </p>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h4 className="font-bold text-sm text-slate-800">Semua Pengingat Aman</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Tidak ada pengingat masa berlaku dokumen atau jadwal servis pada kategori ini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-x-auto">
            {filteredNotifications.slice(0, 10).map((notif) => {
              const matchingVehicle = vehicles.find((v) => v.id === notif.vehicleId);
              const waUrl = matchingVehicle
                ? createWhatsAppNotificationUrl(
                    notif,
                    matchingVehicle.assignedDriverName || '081234567890'
                  )
                : '#';

              return (
                <div
                  key={notif.id}
                  className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-start space-x-3">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1.5 ${
                        notif.colorCode === 'merah'
                          ? 'bg-rose-500'
                          : notif.colorCode === 'oranye'
                          ? 'bg-orange-500'
                          : notif.colorCode === 'kuning'
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                      }`}
                    />

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        <strong className="font-mono text-[#0B2545]">
                          {notif.plateNumber}
                        </strong>
                        <span>&middot;</span>
                        <span className="font-semibold text-slate-800">
                          {notif.vehicleName}
                        </span>
                        <span>&middot;</span>
                        <span
                          className={`font-bold uppercase ${
                            notif.priority === 'kritis'
                              ? 'text-rose-700'
                              : notif.priority === 'segera'
                              ? 'text-orange-700'
                              : 'text-amber-700'
                          }`}
                        >
                          Prioritas {notif.priority}
                        </span>
                      </div>

                      <div className="text-sm font-bold text-slate-900 mt-0.5">
                        {notif.reminderType}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 max-w-2xl leading-relaxed">
                        {notif.description}
                      </p>

                      {(notif.dueDate || notif.targetKm) && (
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                          {notif.dueDate && (
                            <span>
                              Jatuh Tempo: <strong className="text-slate-700">{formatDateWIB(notif.dueDate)}</strong>
                            </span>
                          )}
                          {notif.dueDate && notif.targetKm ? <span>&middot;</span> : null}
                          {notif.targetKm ? (
                            <span>
                              Target KM: <strong className="text-slate-700">{notif.targetKm.toLocaleString('id-ID')} KM</strong>
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center space-x-2 shrink-0 self-end md:self-center">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 text-xs font-bold flex items-center space-x-1.5 transition-colors"
                      title="Kirim Notifikasi Pengingat via WhatsApp Resmi"
                    >
                      <Send className="w-3.5 h-3.5 text-emerald-600" />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      onClick={() => {
                        if (notif.reminderCategory === 'document') onNavigateTab('dokumen');
                        else if (notif.reminderCategory === 'maintenance') onNavigateTab('servis');
                        else onNavigateTab('inspeksi');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#0B2545] text-white hover:bg-[#071930] text-xs font-bold transition-colors cursor-pointer shadow-sm"
                    >
                      Buka Detail
                    </button>

                    {currentUser.role === 'admin' && (
                      <button
                        onClick={() => onResolveNotification(notif.id)}
                        className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                        title="Tandai Sudah Ditindaklanjuti"
                      >
                        Selesai
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
