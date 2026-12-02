import React, { useState, useMemo } from 'react';
import {
  Vehicle,
  VehicleRepairRecord,
  VehicleFuelLog,
  VehicleAuditLog,
  RequestItem,
  User,
} from '../../types';
import { formatRupiahCurrency } from '../../utils/vehicleReminderEngine';
import { PaginationControl } from '../PaginationControl';
import { resolveMediaDisplayUrl } from '../../utils/mediaUrl';
import * as XLSX from 'xlsx';
import {
  DollarSign,
  Receipt,
  Wrench,
  Fuel,
  FileCheck2,
  Calendar,
  Search,
  Filter,
  Download,
  Plus,
  Car,
  ShieldAlert,
  Lock,
  Eye,
  X,
  Upload,
  CheckCircle2,
  CreditCard,
  Building,
  TrendingUp,
} from 'lucide-react';

interface VehicleTotalCostViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  vehicleRepairs?: VehicleRepairRecord[];
  fuelLogs?: VehicleFuelLog[];
  auditLogs?: VehicleAuditLog[];
  allRequests?: RequestItem[];
  onSaveAuditLog?: (log: VehicleAuditLog) => Promise<void> | void;
}

export interface UnifiedCostItem {
  id: string;
  sourceType: 'pajak_dokumen' | 'perbaikan' | 'bbm' | 'spj' | 'lainnya';
  categoryLabel: string;
  plateNumber: string;
  vehicleName: string;
  date: string; // YYYY-MM-DD or ISO
  cost: number;
  title: string;
  description: string;
  referenceNumber?: string;
  attachmentUrl?: string;
  picName: string;
  statusBadge?: string;
}

export const VehicleTotalCostView: React.FC<VehicleTotalCostViewProps> = ({
  currentUser,
  vehicles,
  vehicleRepairs = [],
  fuelLogs = [],
  auditLogs = [],
  allRequests = [],
  onSaveAuditLog,
}) => {
  const isAdmin = currentUser.role === 'admin';

  // Filters
  const [selectedPlate, setSelectedPlate] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  // Modal: Add New Tax / Expense
  const [isAddExpenseModalOpen, setIsAddExpenseModalOpen] = useState<boolean>(false);
  const [formPlate, setFormPlate] = useState<string>('');
  const [formCategory, setFormCategory] = useState<string>('pajak_tahunan');
  const [formTitle, setFormTitle] = useState<string>('Pembayaran Pajak Tahunan (PKB)');
  const [formCost, setFormCost] = useState<number>(0);
  const [formDate, setFormDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [formReceiptNo, setFormReceiptNo] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formProofUrl, setFormProofUrl] = useState<string>('');

  // Modal: Preview Proof
  const [previewItem, setPreviewItem] = useState<UnifiedCostItem | null>(null);

  // Map Plate -> Vehicle Name
  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    vehicles.forEach((v) => map.set(v.plateNumber, v));
    return map;
  }, [vehicles]);

  // Aggregate All Costs into a Unified List
  const allUnifiedCosts: UnifiedCostItem[] = useMemo(() => {
    const items: UnifiedCostItem[] = [];

    // 1. Vehicle Repairs & Spareparts
    vehicleRepairs.forEach((rep) => {
      if (rep.cost && rep.cost > 0 && rep.status !== 'ditolak') {
        items.push({
          id: `repair-${rep.id}`,
          sourceType: 'perbaikan',
          categoryLabel: 'Perbaikan & Servis',
          plateNumber: rep.plateNumber,
          vehicleName: rep.vehicleName,
          date: rep.repairDate || rep.reportedDate || new Date().toISOString().slice(0, 10),
          cost: rep.cost,
          title: `Perbaikan: ${rep.partCategoryLabel || rep.partCategory}`,
          description: rep.issueDescription || `${rep.partPositionOrSpec || ''} di ${rep.workshopName || 'Bengkel'}`,
          referenceNumber: rep.ticketNumber,
          attachmentUrl: rep.photoOrInvoiceUrl,
          picName: rep.driverName || 'Admin HRGA',
          statusBadge: rep.status === 'selesai' ? 'Selesai' : 'Diproses',
        });
      }
    });

    // 2. Fuel Refuel Logs
    fuelLogs.forEach((f) => {
      if (f.totalCost && f.totalCost > 0) {
        items.push({
          id: `fuel-${f.id}`,
          sourceType: 'bbm',
          categoryLabel: 'Bahan Bakar (BBM)',
          plateNumber: f.plateNumber,
          vehicleName: f.vehicleName,
          date: f.date,
          cost: f.totalCost,
          title: f.liters ? `Isi BBM ${f.fuelType} (${f.liters}L)` : `Isi BBM ${f.fuelType}`,
          description: `SPBU: ${f.stationName || 'SPBU'} • Odometer: ${f.odometerKm} KM`,
          referenceNumber: f.tripTicketNumber,
          attachmentUrl: f.receiptPhotoUrl,
          picName: f.driverName,
          statusBadge: f.verifiedByAdmin ? 'Terverifikasi' : 'Struk Driver',
        });
      }
    });

    // 3. Tax, STNK, KIR & Audit Expenses
    auditLogs.forEach((log) => {
      if (log.cost && log.cost > 0) {
        const isTaxOrDoc =
          log.actionType === 'perpanjang_dokumen' ||
          log.title.toLowerCase().includes('pajak') ||
          log.title.toLowerCase().includes('stnk') ||
          log.title.toLowerCase().includes('kir');

        items.push({
          id: `audit-${log.id}`,
          sourceType: isTaxOrDoc ? 'pajak_dokumen' : 'lainnya',
          categoryLabel: isTaxOrDoc ? 'Pajak & Dokumen (STNK/KIR)' : 'Biaya Operasional',
          plateNumber: log.plateNumber,
          vehicleName: vehicleMap.get(log.plateNumber)?.name || log.plateNumber,
          date: log.timestamp ? log.timestamp.slice(0, 10) : new Date().toISOString().slice(0, 10),
          cost: log.cost,
          title: log.title,
          description: log.description,
          referenceNumber: log.title,
          attachmentUrl: log.attachmentUrl,
          picName: log.userName || 'Admin HRGA',
          statusBadge: 'Tercatat',
        });
      }
    });

    // 4. SPJ Driver / Uang Jalan Dinas
    allRequests.forEach((req) => {
      if (
        req.category === 'kendaraan' &&
        req.details.type === 'kendaraan' &&
        req.status === 'approved' &&
        req.details.data.spjAmount &&
        req.details.data.spjAmount > 0
      ) {
        items.push({
          id: `spj-${req.id}`,
          sourceType: 'spj',
          categoryLabel: 'Uang SPJ Dinas Driver',
          plateNumber: req.details.data.plateNumber || '-',
          vehicleName: req.details.data.vehicleName || 'Armada Operasional',
          date: req.details.data.departureDateTime.slice(0, 10),
          cost: req.details.data.spjAmount,
          title: `Uang SPJ: ${req.details.data.destination} (${req.details.data.tripType || 'Dinas'})`,
          description: `Driver: ${req.details.data.driverName || req.userName} (${req.details.data.spjDays || 1} Hari) • ${req.details.data.purpose}`,
          referenceNumber: req.ticketNumber,
          picName: req.reviewedBy || 'Admin HRGA',
          statusBadge: 'Disetujui',
        });
      }
    });

    // Sort descending by date
    items.sort((a, b) => b.date.localeCompare(a.date));
    return items;
  }, [vehicleRepairs, fuelLogs, auditLogs, allRequests, vehicleMap]);

  // Totals Breakdown
  const totals = useMemo(() => {
    let grandTotal = 0;
    let repairTotal = 0;
    let fuelTotal = 0;
    let taxTotal = 0;
    let spjTotal = 0;

    allUnifiedCosts.forEach((item) => {
      grandTotal += item.cost;
      if (item.sourceType === 'perbaikan') repairTotal += item.cost;
      else if (item.sourceType === 'bbm') fuelTotal += item.cost;
      else if (item.sourceType === 'pajak_dokumen') taxTotal += item.cost;
      else if (item.sourceType === 'spj') spjTotal += item.cost;
      else taxTotal += item.cost; // other direct costs
    });

    return {
      grandTotal,
      repairTotal,
      fuelTotal,
      taxTotal,
      spjTotal,
    };
  }, [allUnifiedCosts]);

  // Filtered Costs
  const filteredCosts = useMemo(() => {
    return allUnifiedCosts.filter((item) => {
      // Plate filter
      if (selectedPlate !== 'all' && item.plateNumber !== selectedPlate) return false;

      // Category filter
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'perbaikan' && item.sourceType !== 'perbaikan') return false;
        if (selectedCategory === 'bbm' && item.sourceType !== 'bbm') return false;
        if (selectedCategory === 'pajak' && item.sourceType !== 'pajak_dokumen') return false;
        if (selectedCategory === 'spj' && item.sourceType !== 'spj') return false;
      }

      // Period filter
      if (selectedPeriod !== 'all') {
        if (!item.date.startsWith(selectedPeriod)) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchDesc = item.description.toLowerCase().includes(q);
        const matchPlate = item.plateNumber.toLowerCase().includes(q);
        const matchVeh = item.vehicleName.toLowerCase().includes(q);
        const matchRef = item.referenceNumber?.toLowerCase().includes(q);
        const matchPic = item.picName.toLowerCase().includes(q);
        if (!matchTitle && !matchDesc && !matchPlate && !matchVeh && !matchRef && !matchPic) {
          return false;
        }
      }

      return true;
    });
  }, [allUnifiedCosts, selectedPlate, selectedCategory, selectedPeriod, searchQuery]);

  // Filtered Totals for active view
  const activeFilteredTotal = useMemo(() => {
    return filteredCosts.reduce((acc, it) => acc + it.cost, 0);
  }, [filteredCosts]);

  // Paginated Costs (10 per page)
  const paginatedCosts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredCosts.slice(start, start + pageSize);
  }, [filteredCosts, currentPage, pageSize]);

  // Reset page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [selectedPlate, selectedCategory, selectedPeriod, searchQuery]);

  // Save new tax / expense
  const handleSaveNewExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!formPlate) {
      alert('Silakan pilih unit kendaraan.');
      return;
    }
    if (formCost <= 0) {
      alert('Nominal biaya harus lebih dari Rp 0.');
      return;
    }

    const veh = vehicleMap.get(formPlate);
    const newLog: VehicleAuditLog = {
      id: `log-exp-${Date.now()}`,
      vehicleId: veh?.id || 'system',
      plateNumber: formPlate,
      actionType: 'perpanjang_dokumen',
      title: formTitle,
      description: `${formTitle} sebesar ${formatRupiahCurrency(formCost)}. No. Kwitansi/Ketetapan: ${formReceiptNo || '-'}. Catatan: ${formNotes || '-'}`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date(`${formDate}T12:00:00`).toISOString(),
      cost: formCost,
      attachmentUrl: formProofUrl || undefined,
    };

    if (onSaveAuditLog) {
      await onSaveAuditLog(newLog);
    }

    setIsAddExpenseModalOpen(false);
    setFormCost(0);
    setFormReceiptNo('');
    setFormNotes('');
    setFormProofUrl('');
  };

  // Export to Excel
  const handleExportExcel = () => {
    if (filteredCosts.length === 0) {
      alert('Tidak ada data biaya untuk diekspor.');
      return;
    }

    const rows = filteredCosts.map((it, idx) => ({
      No: idx + 1,
      Tanggal: it.date,
      'Nomor Polisi': it.plateNumber,
      'Nama Kendaraan': it.vehicleName,
      'Kategori Biaya': it.categoryLabel,
      'Judul Pengeluaran': it.title,
      'Keterangan & Rincian': it.description,
      'No. Bukti / Struk': it.referenceNumber || '-',
      'Nominal Biaya (Rp)': it.cost,
      'Petugas / PIC': it.picName,
      'Status Verifikasi': it.statusBadge || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Biaya Operasional');

    const fileName = `Rekap_Biaya_Operasional_Kendaraan_PT_Seikou_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  if (!isAdmin) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-800">Akses Dibatasi — Khusus Administrator HRGA</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Informasi rekapitulasi biaya keseluruhan operasional kendaraan, pajak, servis, dan SPJ bersifat rahasia dan hanya dapat diakses oleh Admin HRGA.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Module Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#002060] text-white">
              <DollarSign className="w-5 h-5 text-amber-300" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                Rekapitulasi Biaya Operasional Kendaraan &amp; Armada
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                  Khusus Admin HRGA
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Total akumulasi seluruh pengeluaran armada: servis perbaikan, pengisian BBM, pembayaran pajak tahunan/KIR, dan uang SPJ driver.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (vehicles.length > 0 && !formPlate) {
                setFormPlate(vehicles[0].plateNumber);
              }
              setIsAddExpenseModalOpen(true);
            }}
            className="flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Biaya Pajak / Operasional</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white font-bold text-xs transition-colors shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4 text-sky-300" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Grand Total Hero Banner & KPI Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
        {/* Grand Total Card */}
        <div className="md:col-span-5 bg-gradient-to-r from-[#002060] via-[#0B2545] to-[#133E6E] p-6 rounded-2xl text-white shadow-md relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-80 bg-radial from-amber-400/10 to-transparent pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4" />
                Grand Total Biaya Operasional Armada Terjumlah
              </span>
              <div className="text-2xl sm:text-4xl font-black font-mono mt-1 text-white">
                {formatRupiahCurrency(totals.grandTotal)}
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Dari total <strong>{allUnifiedCosts.length} transaksi</strong> (servis, bensin, pajak STNK/KIR, dan SPJ luar kota).
              </p>
            </div>
            {selectedPlate !== 'all' || selectedCategory !== 'all' || selectedPeriod !== 'all' ? (
              <div className="text-right bg-white/10 p-3 rounded-xl backdrop-blur-xs border border-white/10">
                <span className="text-[11px] text-slate-300 block">Total Sesuai Filter Aktif:</span>
                <span className="text-xl font-bold font-mono text-amber-300">
                  {formatRupiahCurrency(activeFilteredTotal)}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {/* 1. Biaya Servis & Perbaikan */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">
                Servis &amp; Perbaikan
              </span>
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
                <Wrench className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-2">
              {formatRupiahCurrency(totals.repairTotal)}
            </div>
          </div>
          <span className="text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
            Suku cadang ban, rem, oli, dll
          </span>
        </div>

        {/* 2. Biaya Pajak & STNK / KIR */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                Pajak, STNK &amp; KIR
              </span>
              <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                <FileCheck2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-2">
              {formatRupiahCurrency(totals.taxTotal)}
            </div>
          </div>
          <span className="text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
            PKB tahunan, 5 tahunan, KIR Dishub
          </span>
        </div>

        {/* 3. Biaya BBM / Bensin */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                Bahan Bakar (BBM)
              </span>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                <Fuel className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-2">
              {formatRupiahCurrency(totals.fuelTotal)}
            </div>
          </div>
          <span className="text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
            Pengisian bensin struk driver
          </span>
        </div>

        {/* 4. Biaya Uang SPJ Dinas */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                Uang SPJ Driver
              </span>
              <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-2">
              {formatRupiahCurrency(totals.spjTotal)}
            </div>
          </div>
          <span className="text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
            Perjalanan luar kota disetujui HRGA
          </span>
        </div>

        {/* 5. Total Transaksi */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Total Catatan
              </span>
              <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-2">
              {allUnifiedCosts.length} <span className="text-xs font-semibold text-slate-500">Kuitansi</span>
            </div>
          </div>
          <span className="text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-100">
            Terintegrasi sistem otomatis
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari plat nomor, kwitansi, perbaikan, atau nama driver..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Vehicle Plate Filter */}
          <select
            value={selectedPlate}
            onChange={(e) => setSelectedPlate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
          >
            <option value="all">Semua Kendaraan</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.plateNumber}>
                {v.plateNumber} ({v.name})
              </option>
            ))}
          </select>

          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
          >
            <option value="all">Semua Kategori Biaya</option>
            <option value="perbaikan">Hanya Servis &amp; Perbaikan</option>
            <option value="pajak">Hanya Pajak, STNK &amp; KIR</option>
            <option value="bbm">Hanya Bahan Bakar (BBM)</option>
            <option value="spj">Hanya Uang SPJ Driver</option>
          </select>

          {/* Period Filter */}
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
          >
            <option value="all">Semua Periode</option>
            <option value="2026-11">November 2026</option>
            <option value="2026-10">Oktober 2026</option>
            <option value="2026-09">September 2026</option>
            <option value="2026">Tahun 2026</option>
          </select>
        </div>
      </div>

      {/* Main Table: Paginated 10 Per Page */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#002060] text-white border-b border-slate-900">
                <th className="py-3 px-3.5 font-bold w-12 text-center border-r border-slate-800">No</th>
                <th className="py-3 px-3.5 font-bold w-28 border-r border-slate-800">Tanggal</th>
                <th className="py-3 px-3.5 font-bold w-36 border-r border-slate-800">Kendaraan</th>
                <th className="py-3 px-3.5 font-bold w-36 border-r border-slate-800">Kategori Biaya</th>
                <th className="py-3 px-3.5 font-bold border-r border-slate-800">Keterangan / Keperluan</th>
                <th className="py-3 px-3.5 font-bold w-32 border-r border-slate-800 text-right">Nominal Biaya</th>
                <th className="py-3 px-3.5 font-bold w-28 border-r border-slate-800 text-center">No. Bukti</th>
                <th className="py-3 px-3.5 font-bold w-24 text-center border-r border-slate-800">Bukti Foto</th>
                <th className="py-3 px-3.5 font-bold w-28">Petugas / PIC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCosts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Tidak ada catatan biaya operasional yang cocok dengan kriteria filter.
                  </td>
                </tr>
              ) : (
                paginatedCosts.map((item, idx) => {
                  const globalIndex = (currentPage - 1) * pageSize + idx + 1;
                  const isRepair = item.sourceType === 'perbaikan';
                  const isFuel = item.sourceType === 'bbm';
                  const isTax = item.sourceType === 'pajak_dokumen';
                  const isSpj = item.sourceType === 'spj';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors align-top">
                      <td className="py-3 px-3.5 text-center font-medium text-slate-500 border-r border-slate-100">
                        {globalIndex}
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{item.date}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">WIB</div>
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100">
                        <div className="font-mono font-black text-[#0B2545]">{item.plateNumber}</div>
                        <div className="text-[11px] text-slate-600 font-medium">{item.vehicleName}</div>
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            isRepair
                              ? 'bg-rose-100 text-rose-800'
                              : isFuel
                              ? 'bg-emerald-100 text-emerald-800'
                              : isTax
                              ? 'bg-amber-100 text-amber-800'
                              : isSpj
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {item.categoryLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100">
                        <div className="font-bold text-slate-900">{item.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {item.description}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100 text-right whitespace-nowrap">
                        <div className="font-mono font-black text-slate-900 text-xs sm:text-sm">
                          {formatRupiahCurrency(item.cost)}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100 text-center font-mono text-[11px] text-slate-700">
                        {item.referenceNumber || '-'}
                      </td>
                      <td className="py-3 px-3.5 border-r border-slate-100 text-center">
                        {item.attachmentUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[10px] transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Lihat</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Tanpa Foto</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-slate-700 font-medium">
                        <div>{item.picName}</div>
                        {item.statusBadge && (
                          <span className="text-[9px] text-slate-400 block mt-0.5">
                            {item.statusBadge}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Control (10 per page) */}
        {filteredCosts.length > 0 && (
          <div className="p-3 bg-slate-50 border-t border-slate-200">
            <PaginationControl
              currentPage={currentPage}
              totalItems={filteredCosts.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              itemName="catatan biaya operasional"
            />
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* MODAL: INPUT BIAYA PAJAK / OPERASIONAL BARU OLEH ADMIN             */}
      {/* =================================================================== */}
      {isAddExpenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-[#002060] text-white">
              <div className="flex items-center space-x-2">
                <FileCheck2 className="w-5 h-5 text-amber-300" />
                <h3 className="font-bold text-sm">Catat Pembayaran Pajak / Biaya Armada</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddExpenseModalOpen(false)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewExpense} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pilih Unit Kendaraan <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formPlate}
                  onChange={(e) => setFormPlate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545] font-semibold"
                  required
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.plateNumber}>
                      {v.plateNumber} — {v.name} ({v.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Kategori Pengeluaran <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormCategory(val);
                      if (val === 'pajak_tahunan') setFormTitle('Pembayaran Pajak Tahunan (PKB)');
                      else if (val === 'pajak_5tahunan') setFormTitle('Pajak 5 Tahunan & Ganti Plat STNK');
                      else if (val === 'kir') setFormTitle('Uji Berkala KIR (Dishub)');
                      else if (val === 'asuransi') setFormTitle('Asuransi Kendaraan');
                      else if (val === 'cuci_tol') setFormTitle('Biaya Cuci, Tol & Parkir');
                      else setFormTitle('Biaya Operasional Kendaraan');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  >
                    <option value="pajak_tahunan">Pajak Tahunan (PKB)</option>
                    <option value="pajak_5tahunan">Pajak 5 Tahunan STNK</option>
                    <option value="kir">Uji Berkala KIR</option>
                    <option value="asuransi">Asuransi Kendaraan</option>
                    <option value="cuci_tol">Cuci Mobil, Tol &amp; Parkir</option>
                    <option value="lainnya">Lain-lain / Darurat</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tanggal Pembayaran <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Judul / Uraian Biaya <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nominal Biaya (Rp) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formCost || ''}
                    onChange={(e) => setFormCost(Number(e.target.value) || 0)}
                    placeholder="Contoh: 2500000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    No. Kwitansi / SKPD Pajak
                  </label>
                  <input
                    type="text"
                    value={formReceiptNo}
                    onChange={(e) => setFormReceiptNo(e.target.value)}
                    placeholder="No. Surat / Kuitansi"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Catatan Samsat, Dishub, atau keperluan perpanjangan..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              {/* Upload Proof */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Foto Bukti Struk / SKPD Pajak (Opsional)
                </label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = () => {
                        setFormProofUrl(reader.result as string);
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#002060] hover:bg-[#0B2545] text-white font-bold shadow-md cursor-pointer"
                >
                  Simpan Biaya
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: PREVIEW FOTO STRUK / BUKTI PEMBAYARAN                        */}
      {/* =================================================================== */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-200 my-6 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm">{previewItem.title}</h4>
                <p className="text-xs text-slate-300">
                  {previewItem.plateNumber} • {formatRupiahCurrency(previewItem.cost)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[70vh] overflow-auto">
              {previewItem.attachmentUrl ? (
                previewItem.attachmentUrl.startsWith('data:application/pdf') ||
                /\.pdf(\?|$)/i.test(previewItem.attachmentUrl) ? (
                  <iframe
                    src={resolveMediaDisplayUrl(previewItem.attachmentUrl)}
                    className="w-full h-96 rounded-lg"
                    title="PDF Struk"
                  />
                ) : (
                  <img
                    src={resolveMediaDisplayUrl(previewItem.attachmentUrl)}
                    alt="Bukti Kwitansi"
                    className="max-h-[65vh] max-w-full object-contain rounded-lg shadow-sm"
                  />
                )
              ) : (
                <div className="text-slate-400 text-xs">Tidak ada lampiran dokumen.</div>
              )}
            </div>
            <div className="p-3 bg-white border-t border-slate-200 text-right">
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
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
