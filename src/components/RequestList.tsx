import React, { useState, useMemo } from 'react';
import { User, RequestItem, RequestCategory } from '../types';
import { formatDateIndo, formatDateTimeIndo } from '../utils/storage';
import { 
  Search, 
  CheckCircle2, 
  Clock3, 
  XCircle, 
  Plus, 
  Download, 
  Palmtree, 
  Milk, 
  Paperclip, 
  Car, 
  Pill, 
  Clock, 
  ChevronRight,
  FileText,
  Printer,
  Lock,
  Trash2
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from './PasswordConfirmDeleteModal';
import { isSpjConfiguredByAdmin } from '../utils/userUtils';
import { PaginationControl } from './PaginationControl';

interface RequestListProps {
  currentUser: User;
  allRequests: RequestItem[];
  onOpenNewRequest: (category?: RequestCategory) => void;
  onOpenDetail: (request: RequestItem) => void;
  onOpenPrintSlip: (request: RequestItem) => void;
  onApproveQuick?: (request: RequestItem) => void;
  onRejectQuick?: (request: RequestItem) => void;
  onDeleteRequest?: (requestId: string) => Promise<void> | void;
}

export const RequestList: React.FC<RequestListProps> = ({
  currentUser,
  allRequests,
  onOpenNewRequest,
  onOpenDetail,
  onOpenPrintSlip,
  onApproveQuick,
  onRejectQuick,
  onDeleteRequest,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [requestToDelete, setRequestToDelete] = useState<RequestItem | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDept, setSelectedDept] = useState<string>('all');

  // Base list filtered by role: employee sees their own requests + subordinate leave requests assigned to them
  const baseRequests = useMemo(() => {
    if (isAdmin) return allRequests;
    return allRequests.filter((r) => r.userId === currentUser.id || (r.category === 'cuti' && r.supervisorId === currentUser.id));
  }, [allRequests, isAdmin, currentUser.id]);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Filtered requests based on user filters
  const filteredRequests = useMemo(() => {
    return baseRequests.filter((r) => {
      // Status filter
      if (selectedStatus === 'pending') {
        if (r.status !== 'pending' && r.status !== 'pending_supervisor' && r.status !== 'pending_hrga') return false;
      } else if (selectedStatus !== 'all' && r.status !== selectedStatus) {
        return false;
      }

      // Category filter
      if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;

      // Dept filter
      if (selectedDept !== 'all' && !r.userDepartment.toLowerCase().includes(selectedDept.toLowerCase())) return false;

      // Search term
      if (searchTerm.trim() !== '') {
        const q = searchTerm.toLowerCase();
        const matchNik = r.userNik.toLowerCase().includes(q);
        const matchName = r.userName.toLowerCase().includes(q);
        const matchTicket = r.ticketNumber.toLowerCase().includes(q);
        const matchDept = r.userDepartment.toLowerCase().includes(q);
        if (!matchNik && !matchName && !matchTicket && !matchDept) return false;
      }

      return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [baseRequests, selectedStatus, selectedCategory, selectedDept, searchTerm]);

  // Reset page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedStatus, selectedCategory, selectedDept]);

  const paginatedRequests = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRequests.slice(start, start + pageSize);
  }, [filteredRequests, currentPage, pageSize]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['No Tiket', 'Kategori', 'NIK', 'Nama', 'Departemen', 'Status', 'Tanggal Pengajuan', 'Catatan HRGA'];
    const rows = filteredRequests.map((r) => [
      r.ticketNumber,
      r.category.toUpperCase(),
      r.userNik,
      `"${r.userName}"`,
      `"${r.userDepartment}"`,
      r.status.toUpperCase(),
      r.createdAt,
      `"${r.reviewNotes || '-'}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `rekap_pengajuan_seikou_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const categoryIcons: Record<string, React.ElementType> = {
    cuti: Palmtree,
    susu: Milk,
    atk: Paperclip,
    kendaraan: Car,
    obat: Pill,
    lembur: Clock,
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight flex items-center space-x-2">
            <span>{isAdmin ? 'Semua Pengajuan Layanan Pabrik' : 'Daftar Pengajuan Saya'}</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0B2545] border border-blue-200 font-mono font-bold">
              {filteredRequests.length} Tiket
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin 
              ? 'Kelola dan setujui permohonan 6 fasilitas karyawan PT Seikou Seat Cover' 
              : 'Pantau histori permohonan mandiri Anda (Hanya menampilkan tiket Anda)'}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {isAdmin && (
            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
              title="Unduh Rekap Spreadsheet CSV"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>Ekspor CSV</span>
            </button>
          )}

          <button
            onClick={() => onOpenNewRequest()}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-[#0B2545]/20 transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-sky-300" />
            <span>Buat Pengajuan Baru</span>
          </button>
        </div>
      </div>

      {/* Role notice for employee */}
      {!isAdmin && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center space-x-2 shadow-xs">
          <Lock className="w-4 h-4 text-blue-700 shrink-0" />
          <span>
            Privasi Terjamin: Anda hanya dapat melihat data pengajuan milik Anda sendiri (<strong className="text-[#0B2545] font-bold">{currentUser.nik} - {currentUser.name}</strong>).
          </span>
        </div>
      )}

      {/* Filter & Search Controls */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          
          {/* Search box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari Tiket, NIK, atau Nama..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B2545] focus:ring-1 focus:ring-[#0B2545]/20"
            />
          </div>

          {/* Status filter */}
          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B2545]"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Menunggu (Pending)</option>
              <option value="approved">Disetujui (Approved)</option>
              <option value="rejected">Ditolak (Rejected)</option>
            </select>
          </div>

          {/* Category filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B2545]"
            >
              <option value="all">Semua 6 Layanan</option>
              <option value="cuti">Pengajuan Cuti</option>
              <option value="susu">Permintaan Susu K3</option>
              <option value="atk">Pengajuan ATK & Tool</option>
              <option value="kendaraan">Booking Kendaraan</option>
              <option value="obat">Permintaan Obat P3K</option>
              <option value="lembur">Surat Lembur (SPL)</option>
            </select>
          </div>

          {/* Dept filter (Admin) */}
          {isAdmin ? (
            <div>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#0B2545]"
              >
                <option value="all">Semua Departemen</option>
                <option value="sewing">Sewing / Penjahitan</option>
                <option value="cutting">Cutting / Pola</option>
                <option value="assembly">Assembly & Trimming</option>
                <option value="quality">Quality Control (QC)</option>
                <option value="maintenance">Maintenance & Utility</option>
                <option value="warehouse">Warehouse & Logistik</option>
                <option value="ppic">PPIC & Engineering</option>
                <option value="hr">HR & General Affairs</option>
              </select>
            </div>
          ) : (
            <div className="flex items-center justify-end text-xs text-slate-500">
              Departemen: <strong className="text-[#0B2545] ml-1">{currentUser.department.split('/')[0]}</strong>
            </div>
          )}

        </div>
      </div>

      {/* Requests List Cards */}
      {filteredRequests.length === 0 ? (
        <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-2xl">
          <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-700">Tidak ada pengajuan ditemukan</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Tidak ada data yang cocok dengan kriteria pencarian atau filter yang dipilih.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {paginatedRequests.map((req) => {
            const Icon = categoryIcons[req.category] || FileText;

            return (
              <div
                key={req.id}
                className="p-4 rounded-xl bg-white hover:bg-blue-50/40 border border-slate-200/90 hover:border-blue-200 shadow-sm transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                {/* Left Section */}
                <div 
                  onClick={() => onOpenDetail(req)}
                  className="flex items-start space-x-3.5 cursor-pointer flex-1"
                >
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100 text-[#0B2545] shrink-0 mt-0.5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0B2545]">
                        {req.ticketNumber}
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {req.category}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Diajukan: {formatDateTimeIndo(req.createdAt)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-800 mt-1.5 font-semibold">
                      <strong>{req.userName}</strong> <span className="font-mono text-slate-500 text-[11px]">({req.userNik})</span>
                      <span className="text-slate-400 mx-1.5">•</span>
                      <span className="text-slate-600 font-normal">{req.userDepartment}</span>
                      <span className="text-slate-400 mx-1.5">•</span>
                      <span className="text-slate-600 font-normal">{req.userPosition}</span>
                    </div>
                    {/* Excerpt */}
                    <div className="text-xs text-slate-500 mt-1 italic">
                      {req.category === 'cuti' && req.details.type === 'cuti' && (
                        `Cuti ${req.details.data.leaveType}: ${req.details.data.totalDays} hari (${formatDateIndo(req.details.data.startDate)} s/d ${formatDateIndo(req.details.data.endDate)}) - ${req.details.data.reason}`
                      )}
                      {req.category === 'susu' && req.details.type === 'susu' && (
                        `${req.details.data.quantity}x ${req.details.data.milkType} - ${req.details.data.hazardReason}`
                      )}
                      {req.category === 'atk' && req.details.type === 'atk' && (
                        `Item ATK: ${req.details.data.items.map(i => `${i.name} (${i.quantity} ${i.unit})`).join(', ')} - Keperluan: ${req.details.data.purpose}`
                      )}
                      {req.category === 'kendaraan' && req.details.type === 'kendaraan' && (
                        `${req.details.data.vehicleName} ke ${req.details.data.destination} (${formatDateTimeIndo(req.details.data.departureDateTime)})`
                      )}
                      {req.category === 'obat' && req.details.type === 'obat' && (
                        `Obat P3K: ${req.details.data.medicines.map(m => `${m.medicineName} (${m.quantity} ${m.unit})`).join(', ')} - ${req.details.data.symptoms}`
                      )}
                      {req.category === 'lembur' && req.details.type === 'lembur' && (
                        isAdmin
                          ? `Lembur ${req.details.data.totalHours} Jam (${formatDateIndo(req.details.data.overtimeDate)}) - ${req.details.data.jobDescription}`
                          : `Lembur (${formatDateIndo(req.details.data.overtimeDate)} • ${req.details.data.startTime}-${req.details.data.endTime}) - ${req.details.data.jobDescription}`
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Action & Status Section */}
                <div className="flex items-center space-x-2 shrink-0 justify-end pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  
                  {/* Status Badge */}
                  {req.category === 'cuti' && req.supervisorId === currentUser.id && req.status === 'pending_supervisor' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200 animate-pulse">
                      ★ Perlu Persetujuan Anda
                    </span>
                  )}

                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold border flex items-center space-x-1.5 ${
                    req.status === 'approved'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : req.status === 'rejected'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : req.status === 'pending_supervisor'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}>
                    {req.status === 'approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {req.status === 'rejected' && <XCircle className="w-3.5 h-3.5" />}
                    {(req.status === 'pending' || req.status === 'pending_hrga' || req.status === 'pending_supervisor') && <Clock3 className="w-3.5 h-3.5" />}
                    <span>
                      {req.category === 'kendaraan' && req.details.type === 'kendaraan' && isSpjConfiguredByAdmin(req.details.data) ? (
                        req.details.data.vehicleApprovalStatus === 'approved' && req.details.data.spjApprovalStatus === 'rejected'
                          ? 'Mobil Disetujui (Tanpa SPJ)'
                          : req.details.data.vehicleApprovalStatus === 'approved' && req.details.data.spjApprovalStatus === 'approved'
                          ? 'Mobil & SPJ Disetujui'
                          : req.status === 'approved'
                          ? 'Disetujui'
                          : req.status === 'rejected'
                          ? 'Ditolak'
                          : 'Menunggu Review'
                      ) : (
                        req.status === 'approved' 
                          ? 'Disetujui' 
                          : req.status === 'rejected' 
                          ? 'Ditolak' 
                          : req.status === 'pending_supervisor'
                          ? 'Menunggu Atasan'
                          : req.status === 'pending_hrga'
                          ? 'Menunggu HRGA'
                          : 'Menunggu Review'
                      )}
                    </span>
                  </span>

                  {/* Admin Shortcut untuk atur Uang SPJ Luar Kota pada perjalanan 1-klik driver */}
                  {isAdmin &&
                    req.category === 'kendaraan' &&
                    req.details.type === 'kendaraan' &&
                    req.status === 'approved' &&
                    (req.details.data.tripType === 'Luar Kota' || req.details.data.isOutOfTown) &&
                    !isSpjConfiguredByAdmin(req.details.data) && (
                      <button
                        onClick={() => onOpenDetail(req)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                        title="Atur Uang SPJ Perjalanan Luar Kota (Khusus Admin HRGA)"
                      >
                        Atur SPJ
                      </button>
                    )}

                  {/* Admin Fast Actions */}
                  {isAdmin && (req.status === 'pending' || req.status === 'pending_hrga') && (
                    req.category === 'kendaraan' && req.details.type === 'kendaraan' && (req.details.data.tripType === 'Luar Kota' || req.details.data.isOutOfTown || isSpjConfiguredByAdmin(req.details.data)) ? (
                      <button
                        onClick={() => onOpenDetail(req)}
                        className="px-2.5 py-1 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer flex items-center space-x-1"
                        title="Verifikasi 2 Keputusan: Mobil & SPJ"
                      >
                        <span>2 Approval HRGA</span>
                      </button>
                    ) : onApproveQuick && onRejectQuick ? (
                      <div className="flex items-center space-x-1">
                        <button
                          onClick={() => onApproveQuick(req)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          title="Setujui Cepat"
                        >
                          Setujui
                        </button>
                        <button
                          onClick={() => onRejectQuick(req)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          title="Tolak Cepat"
                        >
                          Tolak
                        </button>
                      </div>
                    ) : null
                  )}

                  {/* Print Slip Button */}
                  <button
                    onClick={() => onOpenPrintSlip(req)}
                    className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 hover:text-[#0B2545] transition-colors cursor-pointer border border-slate-200 shadow-xs"
                    title="Cetak Dokumen Resmi"
                  >
                    <Printer className="w-4 h-4 text-blue-600" />
                  </button>

                  {/* Detail Arrow */}
                  <button
                    onClick={() => onOpenDetail(req)}
                    className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 hover:text-[#0B2545] transition-colors cursor-pointer border border-slate-200 shadow-xs"
                    title="Buka Detail"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {isAdmin && onDeleteRequest && (
                    <button
                      onClick={() => setRequestToDelete(req)}
                      className="p-1.5 rounded-lg bg-white hover:bg-rose-600 text-slate-400 hover:text-white transition-colors cursor-pointer border border-slate-200 shadow-xs"
                      title="Hapus Tiket Pengajuan (Wajib Konfirmasi Password)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Control (per 10 nomor) */}
      {filteredRequests.length > 0 && (
        <PaginationControl
          currentPage={currentPage}
          totalItems={filteredRequests.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemName="tiket pengajuan"
        />
      )}

      <PasswordConfirmDeleteModal
        isOpen={Boolean(requestToDelete)}
        onClose={() => setRequestToDelete(null)}
        currentUser={currentUser}
        entityCategory="Tiket Pengajuan Layanan"
        itemTitle={
          requestToDelete
            ? `${requestToDelete.ticketNumber} — ${requestToDelete.userName} (${requestToDelete.category.toUpperCase()})`
            : ''
        }
        warningDetails="Tiket pengajuan ini akan dihapus permanen dari daftar pengajuan layanan HRGA."
        onConfirm={async () => {
          if (requestToDelete && onDeleteRequest) {
            await onDeleteRequest(requestToDelete.id);
          }
        }}
      />

    </div>
  );
};
