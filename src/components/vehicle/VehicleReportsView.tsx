import React, { useState, useMemo, useEffect } from 'react';
import { Vehicle, VehicleAuditLog, User } from '../../types';
import {
  formatDateTimeWIB,
  formatRupiahCurrency,
} from '../../utils/vehicleReminderEngine';
import { PaginationControl } from '../PaginationControl';
import { resolveMediaDisplayUrl, openMediaInNewTab } from '../../utils/mediaUrl';
import {
  FileSpreadsheet,
  Printer,
  Search,
  History,
  User as UserIcon,
  ExternalLink,
  Eye,
  X,
  Download,
} from 'lucide-react';

interface VehicleReportsViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  auditLogs: VehicleAuditLog[];
}

export const VehicleReportsView: React.FC<VehicleReportsViewProps> = ({
  vehicles,
  auditLogs,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlate, setSelectedPlate] = useState('all');
  const [actionTypeFilter, setActionTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [picFilter, setPicFilter] = useState('all');
  const [selectedPeriod, setSelectedPeriod] = useState<
    'all' | 'month' | 'quarter' | 'year'
  >('all');
  const [previewAttachmentLog, setPreviewAttachmentLog] =
    useState<VehicleAuditLog | null>(null);

  // Map plateNumber -> Vehicle metadata (status & PIC)
  const vehicleByPlate = useMemo(() => {
    const map = new Map<string, Vehicle>();
    vehicles.forEach((v) => map.set(v.plateNumber, v));
    return map;
  }, [vehicles]);

  // Unique PIC / Driver list from vehicles & logs
  const uniquePics = useMemo(() => {
    const set = new Set<string>();
    vehicles.forEach((v) => {
      if (v.assignedDriverName) set.add(v.assignedDriverName);
    });
    auditLogs.forEach((l) => {
      if (l.userName) set.add(l.userName);
    });
    return Array.from(set).sort();
  }, [vehicles, auditLogs]);

  const totalCost = auditLogs.reduce((acc, log) => acc + (log.cost || 0), 0);

  const filteredLogs = auditLogs.filter((log) => {
    const matchesSearch =
      log.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.plateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.userName.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (selectedPlate !== 'all' && log.plateNumber !== selectedPlate) return false;
    if (actionTypeFilter !== 'all' && log.actionType !== actionTypeFilter)
      return false;

    const veh = vehicleByPlate.get(log.plateNumber);

    if (statusFilter !== 'all') {
      if (!veh || veh.status !== statusFilter) return false;
    }

    if (picFilter !== 'all') {
      const matchesVehPic = veh?.assignedDriverName === picFilter;
      const matchesActor = log.userName === picFilter;
      if (!matchesVehPic && !matchesActor) return false;
    }

    if (selectedPeriod !== 'all') {
      const logDate = new Date(log.timestamp);
      const now = new Date();
      if (selectedPeriod === 'month') {
        const isThisMonth =
          logDate.getMonth() === now.getMonth() &&
          logDate.getFullYear() === now.getFullYear();
        if (!isThisMonth) return false;
      } else if (selectedPeriod === 'quarter') {
        const diffDays =
          (now.getTime() - logDate.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 90) return false;
      } else if (selectedPeriod === 'year') {
        if (logDate.getFullYear() !== now.getFullYear()) return false;
      }
    }

    return true;
  });

  // Pagination per 10 items
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedPlate, actionTypeFilter, statusFilter, picFilter, selectedPeriod]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  const filteredCost = filteredLogs.reduce(
    (acc, log) => acc + (log.cost || 0),
    0
  );

  const handleExportCSV = () => {
    const headers = [
      'Waktu Perubahan (WIB)',
      'Nomor Polisi',
      'Status Kendaraan',
      'PIC Driver',
      'Jenis Aktivitas',
      'Judul Riwayat',
      'Rincian Perubahan / Tindak Lanjut',
      'Biaya Perawatan (Rp)',
      'Pelaksana Perubahan',
      'Peran Pengguna',
    ];
    const rows = filteredLogs.map((log) => {
      const veh = vehicleByPlate.get(log.plateNumber);
      return [
        `"${formatDateTimeWIB(log.timestamp)}"`,
        `"${log.plateNumber}"`,
        `"${veh?.status || '-'}"`,
        `"${veh?.assignedDriverName || 'Pool HRGA'}"`,
        `"${log.actionType}"`,
        `"${log.title.replace(/"/g, '""')}"`,
        `"${log.description.replace(/"/g, '""')}"`,
        log.cost || 0,
        `"${log.userName}"`,
        `"${log.userRole}"`,
      ];
    });

    const csvString = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Laporan_Riwayat_Kendaraan_Seikou_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Export Buttons */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-blue-50 text-[#0B2545]">
              <History className="w-5 h-5" />
            </span>
            <h3 className="font-bold text-base text-slate-900">
              Laporan, Biaya &amp; Riwayat Lengkap Audit Kendaraan
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Menampilkan riwayat perubahan dokumen, perpanjangan STNK/pajak, servis &amp; suku cadang, laporan kerusakan &amp; tindak lanjut, biaya perawatan, serta identitas pengguna dan waktu perubahan (WIB).
          </p>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ekspor Excel (CSV)</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3.5 py-2 bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">
            Total Biaya pada Filter Aktif
          </span>
          <div className="text-2xl font-black text-[#0B2545] mt-1 font-mono">
            {formatRupiahCurrency(filteredCost)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Dari {filteredLogs.length} catatan riwayat terpilih
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">
            Total Akumulasi Biaya Perawatan &amp; Pajak
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
            {formatRupiahCurrency(totalCost)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Mencakup servis berkala, suku cadang, dan perpanjangan STNK/KIR
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">
            Cakupan Kendaraan dalam Laporan
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1">
            {vehicles.length} Unit
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            PT Seikou Seat Cover &middot; Zona Waktu WIB
          </p>
        </div>
      </div>

      {/* Complete 5-Dimension Filter Bar (Periode, Nomor Polisi, Jenis Perawatan, Status, Penanggung Jawab) */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari rincian aktivitas, suku cadang, nomor dokumen, atau nama pelaksana..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {/* 1. Periode */}
          <select
            value={selectedPeriod}
            onChange={(e) =>
              setSelectedPeriod(
                e.target.value as 'all' | 'month' | 'quarter' | 'year'
              )
            }
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">Periode: Semua Waktu</option>
            <option value="month">Periode: Bulan Ini</option>
            <option value="quarter">Periode: 3 Bulan Terakhir</option>
            <option value="year">Periode: Tahun Ini</option>
          </select>

          {/* 2. Nomor Polisi */}
          <select
            value={selectedPlate}
            onChange={(e) => setSelectedPlate(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">No. Polisi: Semua Unit</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.plateNumber}>
                {v.plateNumber} ({v.name})
              </option>
            ))}
          </select>

          {/* 3. Jenis Perawatan / Aktivitas */}
          <select
            value={actionTypeFilter}
            onChange={(e) => setActionTypeFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">Jenis: Semua Riwayat</option>
            <option value="perbaikan_kendaraan">Perbaikan Kerusakan &amp; Ganti Part</option>
            <option value="isi_bbm">Pengisian Bahan Bakar (BBM) &amp; Struk</option>
            <option value="perpanjang_dokumen">Perpanjangan STNK / Pajak / KIR</option>
            <option value="selesai_servis">Servis Berkala</option>
            <option value="lapor_kerusakan">Kerusakan &amp; Temuan P2H</option>
            <option value="inspeksi_harian">Pemeriksaan Harian Driver</option>
            <option value="update_identitas">Perubahan Data / Interval / KM</option>
            <option value="status_berubah">Perubahan Status &amp; Audit Akses</option>
          </select>

          {/* 4. Status Kendaraan */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">Status Unit: Semua</option>
            <option value="Tersedia">Aktif — Tersedia</option>
            <option value="Sedang Digunakan">Aktif — Sedang Digunakan</option>
            <option value="Servis Berkala">Servis Berkala</option>
            <option value="Perbaikan">Dalam Perbaikan</option>
            <option value="Tidak Aktif">Tidak Aktif</option>
          </select>

          {/* 5. Penanggung Jawab / Pelaksana */}
          <select
            value={picFilter}
            onChange={(e) => setPicFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          >
            <option value="all">PIC / Pengguna: Semua</option>
            {uniquePics.map((pic) => (
              <option key={pic} value={pic}>
                {pic}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3.5">Waktu Perubahan (WIB)</th>
                <th className="p-3.5">Kendaraan &amp; PIC</th>
                <th className="p-3.5">Riwayat Aktivitas &amp; Tindak Lanjut</th>
                <th className="p-3.5">Biaya (Rp)</th>
                <th className="p-3.5">Pengguna Pelaksana</th>
                <th className="p-3.5 text-right">Bukti</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    Tidak ada catatan riwayat audit pada kombinasi filter ini.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log) => {
                  const veh = vehicleByPlate.get(log.plateNumber);
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="p-3.5 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateTimeWIB(log.timestamp)}
                      </td>

                      <td className="p-3.5">
                        <span className="font-mono font-bold text-[#0B2545] block">
                          {log.plateNumber}
                        </span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          PIC: {veh?.assignedDriverName || 'Pool HRGA'}
                        </span>
                      </td>

                      <td className="p-3.5 max-w-md">
                        <span className="font-bold text-slate-900 block">
                          {log.title}
                        </span>
                        <p className="text-slate-600 text-[11px] mt-0.5 leading-relaxed">
                          {log.description}
                        </p>
                      </td>

                      <td className="p-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {log.cost ? formatRupiahCurrency(log.cost) : '-'}
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center space-x-1.5">
                          <UserIcon className="w-3 h-3 text-slate-400" />
                          <span className="font-semibold text-slate-800">
                            {log.userName}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                          {log.userRole.toUpperCase()} &middot; {log.userNik || '-'}
                        </span>
                      </td>

                      <td className="p-3.5 text-right">
                          {log.attachmentUrl ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewAttachmentLog(log)}
                                className="inline-flex items-center space-x-1 text-sky-600 hover:text-sky-800 font-bold text-[11px] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Lihat Bukti</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openMediaInNewTab(log.attachmentUrl)}
                                className="inline-flex items-center text-sky-600 hover:text-sky-800 cursor-pointer"
                                title="Buka di tab baru"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationControl
          currentPage={currentPage}
          totalItems={filteredLogs.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemLabel="catatan audit"
        />
      </div>

      {/* Modal Preview Lampiran / Struk pada Audit Trail */}
      {previewAttachmentLog && previewAttachmentLog.attachmentUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewAttachmentLog(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-200 my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black">{previewAttachmentLog.title}</h4>
                <p className="text-[11px] text-sky-200">
                  {previewAttachmentLog.plateNumber} • {previewAttachmentLog.userName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAttachmentLog(null)}
                className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 bg-slate-100 flex items-center justify-center max-h-[60vh] overflow-y-auto">
              {previewAttachmentLog.attachmentUrl.startsWith('data:application/pdf') ||
              /\.pdf(\?|$)/i.test(previewAttachmentLog.attachmentUrl) ? (
                <iframe
                  src={resolveMediaDisplayUrl(previewAttachmentLog.attachmentUrl)}
                  title="Lampiran PDF"
                  className="w-full h-96 rounded-xl border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={resolveMediaDisplayUrl(previewAttachmentLog.attachmentUrl)}
                  alt={previewAttachmentLog.title}
                  className="max-h-[54vh] w-auto rounded-xl border border-slate-300 shadow-sm bg-white object-contain"
                />
              )}
            </div>
            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end space-x-2">
              <a
                href={resolveMediaDisplayUrl(previewAttachmentLog.attachmentUrl)}
                download={`Bukti_${previewAttachmentLog.plateNumber.replace(/\s+/g, '_')}.jpg`}
                className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B2545] border border-blue-200 text-xs font-bold flex items-center space-x-1.5"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" />
                <span>Unduh Bukti</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewAttachmentLog(null)}
                className="px-4 py-2 rounded-xl bg-[#0B2545] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
