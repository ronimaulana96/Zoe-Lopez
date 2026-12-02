import React, { useState, useEffect, useMemo } from 'react';
import { Vehicle, VehicleDocumentRecord, VehicleAuditLog, User } from '../../types';
import {
  evaluateDocumentStatus,
  formatDateWIB,
  getTodayWibDateString,
} from '../../utils/vehicleReminderEngine';
import { FileUploadField } from './FileUploadField';
import { PaginationControl } from '../PaginationControl';
import {
  FileCheck2,
  Calendar,
  Plus,
  Edit,
  Search,
  ExternalLink,
  X,
  BellRing,
  Lock,
  Trash2,
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from '../PasswordConfirmDeleteModal';

interface VehicleDocumentsViewProps {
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

export const VehicleDocumentsView: React.FC<VehicleDocumentsViewProps> = ({
  currentUser,
  vehicles,
  onSaveVehicle,
  onSaveAuditLog,
  onAttemptRestrictedAction,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [searchQuery, setSearchQuery] = useState('');
  const [docFilter, setDocFilter] = useState<
    'all' | 'stnk' | 'tax' | 'kir' | 'overdue' | 'unverified'
  >('all');

  // Renewal / Verify Document Modal
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<VehicleDocumentRecord | null>(null);

  // Form Fields for renewal
  const [newExpiryDate, setNewExpiryDate] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [cost, setCost] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [proofUrl, setProofUrl] = useState('');

  // Add New Document Modal
  const [isAddDocModalOpen, setIsAddDocModalOpen] = useState(false);
  const [addDocVehId, setAddDocVehId] = useState('');
  const [addDocType, setAddDocType] =
    useState<VehicleDocumentRecord['docType']>('stnk_annual');
  const [addDocTitle, setAddDocTitle] = useState('Masa Berlaku STNK Tahunan');
  const [addDocExpiryDate, setAddDocExpiryDate] = useState('');
  const [addDocNumber, setAddDocNumber] = useState('');
  const [addDocProofUrl, setAddDocProofUrl] = useState('');

  // Password-protected Delete Document Target
  const [deleteDocTarget, setDeleteDocTarget] = useState<{
    vehicle: Vehicle;
    doc: VehicleDocumentRecord;
  } | null>(null);

  const handleOpenRenew = async (veh: Vehicle, doc: VehicleDocumentRecord) => {
    if (!isAdmin) {
      await onAttemptRestrictedAction(
        'renew_document',
        `Mengubah Tanggal Berlaku ${doc.title} (${veh.plateNumber})`,
        veh.id,
        veh.plateNumber
      );
      return;
    }

    setSelectedVehicle(veh);
    setSelectedDoc(doc);

    const baseDate = doc.expiryDate ? new Date(doc.expiryDate) : new Date();
    if (!isNaN(baseDate.getTime())) {
      if (doc.docType === 'kir') {
        baseDate.setMonth(baseDate.getMonth() + 6);
      } else {
        baseDate.setFullYear(baseDate.getFullYear() + 1);
      }
      setNewExpiryDate(baseDate.toISOString().split('T')[0]);
    } else {
      setNewExpiryDate('');
    }

    setDocumentNumber(doc.documentNumber || '');
    setCost(doc.docType === 'tax_vehicle' ? 2850000 : doc.docType === 'kir' ? 250000 : 150000);
    setNotes(
      doc.status === 'unverified'
        ? `Verifikasi & pencatatan dokumen resmi ${doc.title}`
        : `Perpanjangan resmi ${doc.title} di Samsat / Dishub`
    );
    setProofUrl(doc.documentFileUrl || '');
    setIsRenewModalOpen(true);
  };

  const handleSaveRenewal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !selectedVehicle || !selectedDoc || !newExpiryDate) return;

    const todayStr = getTodayWibDateString();
    const updatedDocuments = (selectedVehicle.documents || []).map((d) => {
      if (d.id === selectedDoc.id) {
        return {
          ...d,
          expiryDate: newExpiryDate,
          lastRenewedDate: todayStr,
          documentNumber: documentNumber.trim() || d.documentNumber,
          documentFileUrl: proofUrl.trim() || d.documentFileUrl,
          notes: notes.trim(),
          updatedBy: currentUser.name,
          updatedAt: new Date().toISOString(),
          status: 'safe' as const,
        };
      }
      return d;
    });

    const updatedVehicle: Vehicle = {
      ...selectedVehicle,
      documents: updatedDocuments,
    };

    onSaveVehicle(updatedVehicle);

    const auditLog: VehicleAuditLog = {
      id: `log-doc-${Date.now()}`,
      vehicleId: selectedVehicle.id,
      plateNumber: selectedVehicle.plateNumber,
      actionType: 'perpanjang_dokumen',
      title: `Perpanjangan / Verifikasi Dokumen: ${selectedDoc.title}`,
      description: `Masa berlaku diperbarui dari ${selectedDoc.expiryDate ? formatDateWIB(selectedDoc.expiryDate) : 'Belum Diisi'} menjadi ${formatDateWIB(newExpiryDate)}. Pengingat dihitung ulang otomatis (H-30, H-14, H-7, H-3, Hari H). No. Dokumen: ${documentNumber || '-'} (${notes})`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
      cost: cost > 0 ? cost : undefined,
      attachmentUrl: proofUrl || undefined,
    };
    onSaveAuditLog(auditLog);

    setIsRenewModalOpen(false);
  };

  const handleSaveAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const veh = vehicles.find((v) => v.id === addDocVehId);
    if (!veh) return;

    const isUnverified = !addDocExpiryDate.trim();
    const newDoc: VehicleDocumentRecord = {
      id: `doc-${Date.now()}`,
      docType: addDocType,
      title: addDocTitle.trim(),
      expiryDate: addDocExpiryDate.trim(),
      reminderDays: [30, 14, 7, 3, 0],
      status: isUnverified ? 'unverified' : 'safe',
      documentNumber: addDocNumber.trim() || undefined,
      documentFileUrl: addDocProofUrl.trim() || undefined,
      updatedBy: currentUser.name,
      updatedAt: new Date().toISOString(),
    };

    const updatedVehicle: Vehicle = {
      ...veh,
      documents: [...(veh.documents || []), newDoc],
    };

    onSaveVehicle(updatedVehicle);
    onSaveAuditLog({
      id: `log-adddoc-${Date.now()}`,
      vehicleId: veh.id,
      plateNumber: veh.plateNumber,
      actionType: 'perpanjang_dokumen',
      title: `Pendaftaran Dokumen Baru: ${newDoc.title}`,
      description: `Dokumen ${newDoc.title} didaftarkan untuk ${veh.plateNumber} dengan jatuh tempo ${newDoc.expiryDate ? formatDateWIB(newDoc.expiryDate) : 'Menunggu Verifikasi'}.`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
      attachmentUrl: addDocProofUrl.trim() || undefined,
    });
    setIsAddDocModalOpen(false);
  };

  interface FlatDocItem {
    vehicle: Vehicle;
    doc: VehicleDocumentRecord;
    evaluation: ReturnType<typeof evaluateDocumentStatus>;
  }

  const allFlatDocs: FlatDocItem[] = [];
  vehicles.forEach((veh) => {
    (veh.documents || []).forEach((doc) => {
      allFlatDocs.push({
        vehicle: veh,
        doc,
        evaluation: evaluateDocumentStatus(doc),
      });
    });
  });

  const filteredDocs = allFlatDocs.filter(({ vehicle, doc, evaluation }) => {
    const matchesSearch =
      vehicle.plateNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      vehicle.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.title.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (docFilter === 'stnk') return doc.docType.includes('stnk');
    if (docFilter === 'tax') return doc.docType === 'tax_vehicle';
    if (docFilter === 'kir') return doc.docType === 'kir';
    if (docFilter === 'overdue')
      return evaluation.color === 'merah' || evaluation.color === 'oranye';
    if (docFilter === 'unverified') return evaluation.color === 'abu';
    return true;
  });

  // Pagination per 10 items
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, docFilter]);

  const paginatedDocs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDocs.slice(start, start + pageSize);
  }, [filteredDocs, currentPage, pageSize]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Notification Rules Summary */}
      <div className="bg-[#0B2545] text-white p-5 rounded-2xl shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Jadwal Otomatis &middot; H-30, H-14, H-7, H-3, Hari H &amp; Harian Terlambat
            </div>
            <h3 className="font-bold text-base mt-0.5">
              Pengingat Masa Berlaku Dokumen Kendaraan (STNK, Pajak PKB, Uji KIR)
            </h3>
            <p className="text-xs text-sky-200 mt-1 max-w-2xl leading-relaxed">
              Sistem memantau seluruh dokumen armada pada zona waktu Indonesia (WIB) dan mengirim pengingat bertahap pada{' '}
              <strong>30 hari, 14 hari, 7 hari, 3 hari sebelum jatuh tempo, tepat hari jatuh tempo</strong>, serta{' '}
              <strong>setiap hari saat terlambat</strong> hingga diperpanjang Admin HRGA.
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={() => {
                setAddDocVehId(vehicles[0]?.id || '');
                setAddDocType('stnk_annual');
                setAddDocTitle('Masa Berlaku STNK Tahunan');
                setAddDocExpiryDate('');
                setAddDocNumber('');
                setAddDocProofUrl('');
                setIsAddDocModalOpen(true);
              }}
              className="px-4 py-2.5 bg-sky-400 hover:bg-sky-300 text-[#0B2545] text-xs font-bold rounded-xl shadow transition-all cursor-pointer flex items-center space-x-2 shrink-0 self-start md:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Daftarkan Dokumen Baru</span>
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
            placeholder="Cari plat nomor, nama kendaraan, atau jenis dokumen..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDocFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              docFilter === 'all'
                ? 'bg-[#0B2545] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua ({allFlatDocs.length})
          </button>
          <button
            onClick={() => setDocFilter('stnk')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              docFilter === 'stnk'
                ? 'bg-[#0B2545] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            STNK
          </button>
          <button
            onClick={() => setDocFilter('tax')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              docFilter === 'tax'
                ? 'bg-[#0B2545] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Pajak PKB
          </button>
          <button
            onClick={() => setDocFilter('kir')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              docFilter === 'kir'
                ? 'bg-[#0B2545] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Uji KIR
          </button>
          <button
            onClick={() => setDocFilter('overdue')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              docFilter === 'overdue'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            Mendesak / Terlambat
          </button>
          <button
            onClick={() => setDocFilter('unverified')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              docFilter === 'unverified'
                ? 'bg-slate-700 text-white'
                : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
            }`}
          >
            Perlu Verifikasi
          </button>
        </div>
      </div>

      {/* Table of Documents */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="p-3.5">Kendaraan</th>
                <th className="p-3.5">Jenis Dokumen</th>
                <th className="p-3.5">Tanggal Jatuh Tempo</th>
                <th className="p-3.5">Tahap &amp; Tanggal Pengingat</th>
                <th className="p-3.5">Status Indikator</th>
                <th className="p-3.5">No. Seri &amp; Bukti</th>
                <th className="p-3.5 text-right">Aksi Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Tidak ada dokumen yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                paginatedDocs.map(({ vehicle, doc, evaluation }) => {
                  return (
                    <tr
                      key={`${vehicle.id}_${doc.id}`}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      {/* Vehicle Identity */}
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-[#0B2545] block">
                          {vehicle.plateNumber}
                        </span>
                        <span className="font-semibold text-slate-800 block mt-0.5">
                          {vehicle.name}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          PIC: {vehicle.assignedDriverName || 'Pool HRGA'}
                        </span>
                      </td>

                      {/* Doc Title & Type */}
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">
                          {doc.title}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {doc.docType === 'stnk_annual'
                            ? 'STNK Tahunan'
                            : doc.docType === 'stnk_5year'
                            ? 'STNK 5 Tahunan & Ganti Plat'
                            : doc.docType === 'tax_vehicle'
                            ? 'Pajak Tahunan PKB'
                            : doc.docType === 'kir'
                            ? 'Uji KIR Dishub (6 Bulanan)'
                            : 'Dokumen Operasional'}
                        </span>
                      </td>

                      {/* Expiry Date */}
                      <td className="p-3.5">
                        <div className="flex items-center space-x-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-bold text-slate-800">
                            {doc.expiryDate ? formatDateWIB(doc.expiryDate) : 'Belum Diisi'}
                          </span>
                        </div>
                        {doc.lastRenewedDate && (
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            Diperbarui: {formatDateWIB(doc.lastRenewedDate)}
                          </span>
                        )}
                      </td>

                      {/* Reminder Date & Milestone */}
                      <td className="p-3.5">
                        <div className="flex items-center space-x-1.5 text-slate-800 font-semibold">
                          <BellRing className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          <span>{evaluation.milestoneLabel}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          {evaluation.nextReminderDate
                            ? `Jadwal: ${formatDateWIB(evaluation.nextReminderDate)}`
                            : 'Menunggu input tanggal'}
                        </span>
                      </td>

                      {/* Status Indicator */}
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
                                : evaluation.color === 'abu'
                                ? 'text-slate-600'
                                : 'text-emerald-700'
                            }`}
                          >
                            {evaluation.label}
                          </span>
                        </div>
                      </td>

                      {/* Proof File & Number */}
                      <td className="p-3.5">
                        <div className="text-[11px] text-slate-700">
                          <span className="font-mono text-slate-600 block">
                            {doc.documentNumber || 'Belum Tercatat'}
                          </span>
                          {doc.documentFileUrl && (
                            <a
                              href={doc.documentFileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center space-x-1 text-sky-600 hover:text-sky-800 font-semibold text-[11px] mt-0.5"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Lihat Bukti Pembaruan</span>
                            </a>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        {isAdmin ? (
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              onClick={() => handleOpenRenew(vehicle, doc)}
                              className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold transition-all shadow-sm cursor-pointer inline-flex items-center space-x-1.5"
                            >
                              <Edit className="w-3.5 h-3.5 text-sky-300" />
                              <span>
                                {evaluation.color === 'abu'
                                  ? 'Verifikasi Tanggal'
                                  : 'Perpanjang Dokumen'}
                              </span>
                            </button>
                            <button
                              onClick={() => setDeleteDocTarget({ vehicle, doc })}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-rose-600 text-slate-600 hover:text-white transition-colors cursor-pointer"
                              title="Hapus Dokumen (Wajib Konfirmasi Password)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleOpenRenew(vehicle, doc)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-700 text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center space-x-1"
                            title="Driver dilarang mengubah masa berlaku STNK/Pajak"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Ubah Tanggal (Terkunci)</span>
                          </button>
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
          totalItems={filteredDocs.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          itemLabel="dokumen kendaraan"
        />
      </div>

      {/* Renewal Modal */}
      {isRenewModalOpen && selectedVehicle && selectedDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-blue-50 text-[#0B2545]">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Perbarui Masa Berlaku &amp; Unggah Bukti
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedVehicle.plateNumber} &middot; {selectedDoc.title}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRenewModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRenewal} className="mt-4 space-y-4">
              <div className="bg-blue-50/60 p-3 rounded-2xl border border-blue-100 text-xs text-blue-900 space-y-1">
                <div className="font-bold">Masa Berlaku Sebelumnya:</div>
                <div className="font-mono text-slate-700">
                  {selectedDoc.expiryDate
                    ? formatDateWIB(selectedDoc.expiryDate)
                    : 'Belum Terverifikasi'}
                </div>
                <p className="text-[11px] text-slate-500">
                  Setelah disimpan, sistem otomatis menghitung ulang jadwal pengingat H-30, H-14, H-7, H-3, dan Hari H berdasarkan tanggal berlaku terbaru.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Jatuh Tempo Baru*
                </label>
                <input
                  type="date"
                  value={newExpiryDate}
                  onChange={(e) => setNewExpiryDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Dokumen / Seri Baru
                  </label>
                  <input
                    type="text"
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="Contoh: STNK/2026/11/98124"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Biaya Pajak / Perpanjangan (Rp)
                  </label>
                  <input
                    type="number"
                    value={cost}
                    onChange={(e) => setCost(parseInt(e.target.value) || 0)}
                    min={0}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>
              </div>

              <FileUploadField
                label="Unggah Foto / Dokumen Bukti Terbaru"
                value={proofUrl}
                onChange={setProofUrl}
                placeholder="Atau tempel URL foto STNK / resi pajak..."
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Pembaruan (SAMSAT / Kantor Dishub)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRenewModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow transition-all cursor-pointer"
                >
                  Simpan &amp; Hitung Ulang Pengingat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Document Modal */}
      {isAddDocModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                Daftarkan Dokumen Baru
              </h3>
              <button
                onClick={() => setIsAddDocModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAddDoc} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pilih Kendaraan*
                </label>
                <select
                  value={addDocVehId}
                  onChange={(e) => setAddDocVehId(e.target.value)}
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
                  Jenis Dokumen*
                </label>
                <select
                  value={addDocType}
                  onChange={(e) => {
                    const t = e.target.value as VehicleDocumentRecord['docType'];
                    setAddDocType(t);
                    if (t === 'stnk_annual') setAddDocTitle('Masa Berlaku STNK Tahunan');
                    else if (t === 'stnk_5year')
                      setAddDocTitle('STNK 5 Tahunan & Plat Nomor');
                    else if (t === 'tax_vehicle')
                      setAddDocTitle('Pajak Kendaraan Bermotor (PKB)');
                    else if (t === 'kir')
                      setAddDocTitle('Masa Berlaku Uji Berkala KIR (Dishub)');
                    else if (t === 'insurance') setAddDocTitle('Asuransi Kendaraan');
                    else setAddDocTitle('Izin Operasional Khusus');
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                >
                  <option value="stnk_annual">Masa Berlaku STNK Tahunan</option>
                  <option value="stnk_5year">STNK 5 Tahunan &amp; Ganti Plat</option>
                  <option value="tax_vehicle">Pajak Kendaraan Bermotor (PKB)</option>
                  <option value="kir">Uji Berkala KIR (Dishub)</option>
                  <option value="insurance">Asuransi Kendaraan</option>
                  <option value="other">Dokumen Lainnya</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama / Judul Dokumen
                </label>
                <input
                  type="text"
                  value={addDocTitle}
                  onChange={(e) => setAddDocTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Jatuh Tempo (Kosongkan jika menunggu verifikasi)
                </label>
                <input
                  type="date"
                  value={addDocExpiryDate}
                  onChange={(e) => setAddDocExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor Dokumen
                </label>
                <input
                  type="text"
                  value={addDocNumber}
                  onChange={(e) => setAddDocNumber(e.target.value)}
                  placeholder="Nomor seri..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <FileUploadField
                label="Bukti Dokumen Awal (Opsional)"
                value={addDocProofUrl}
                onChange={setAddDocProofUrl}
              />

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddDocModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow transition-all cursor-pointer"
                >
                  Simpan Dokumen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PasswordConfirmDeleteModal
        isOpen={Boolean(deleteDocTarget)}
        onClose={() => setDeleteDocTarget(null)}
        currentUser={currentUser}
        entityCategory="Dokumen Kendaraan"
        itemTitle={
          deleteDocTarget
            ? `${deleteDocTarget.doc.title} — ${deleteDocTarget.vehicle.plateNumber}`
            : ''
        }
        warningDetails="Data masa berlaku dokumen kendaraan ini beserta pengingat otomatis terkait akan dihapus."
        onConfirm={() => {
          if (!deleteDocTarget) return;
          const { vehicle, doc } = deleteDocTarget;
          const nextDocs = (vehicle.documents || []).filter((d) => d.id !== doc.id);
          onSaveVehicle({ ...vehicle, documents: nextDocs });
          onSaveAuditLog({
            id: `log-deldoc-${Date.now()}`,
            vehicleId: vehicle.id,
            plateNumber: vehicle.plateNumber,
            actionType: 'hapus_data',
            title: `Penghapusan Dokumen Terverifikasi Password: ${doc.title}`,
            description: `Dokumen "${doc.title}" pada kendaraan ${vehicle.plateNumber} dihapus dengan konfirmasi kata sandi oleh ${currentUser.name}.`,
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
