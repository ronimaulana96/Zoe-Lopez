import React from 'react';
import { RequestItem, User } from '../types';
import { formatDateIndo, formatDateTimeIndo, formatRupiah } from '../utils/storage';
import { formatOdometerKm, getEndOdometerKm, getStartOdometerKm, getTripDistanceKm } from '../utils/odometer';
import { isSpjConfiguredByAdmin } from '../utils/userUtils';
import { X, Printer } from 'lucide-react';
import { SeikouLogo } from './SeikouLogo';

interface PrintSlipModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: RequestItem | null;
  currentUser?: User | null;
  allUsers?: User[];
}

export const PrintSlipModal: React.FC<PrintSlipModalProps> = ({ 
  isOpen, 
  onClose, 
  request,
  currentUser,
  allUsers = []
}) => {
  if (!isOpen || !request) return null;

  const handlePrint = () => {
    window.print();
  };

  // Determine current active HR & General Affairs Department Head / Administrator from database
  const activeHrgaAdmin = 
    allUsers.find(u => u.role === 'admin' && u.isActive && (u.department === 'Departemen HRGA' || u.position?.toLowerCase().includes('hr') || u.position?.toLowerCase().includes('general'))) ||
    allUsers.find(u => u.role === 'admin' && u.isActive) ||
    (currentUser?.role === 'admin' && currentUser.isActive ? currentUser : null);

  const activeHrgaName = activeHrgaAdmin?.name || (currentUser?.role === 'admin' ? currentUser.name : 'Roni Maulana (HRGA Supervisor)');

  // Verify if request.reviewedBy matches a valid, ACTIVE admin currently in the employee database
  const isDeletedReviewer = !request.reviewedBy ||
    request.reviewedBy.toLowerCase().includes('siti rahmawati') ||
    request.reviewedBy.toLowerCase().includes('rahmawati') ||
    (allUsers.length > 0 && !allUsers.some(u => 
      u.role === 'admin' && 
      u.isActive && 
      (u.name.trim().toLowerCase() === request.reviewedBy?.trim().toLowerCase() ||
       request.reviewedBy?.toLowerCase().includes(u.name.trim().toLowerCase()))
    ));

  // The official HR & General Affairs signer MUST ALWAYS be an active HRGA in the database
  const hrgaSignerName = isDeletedReviewer ? activeHrgaName : request.reviewedBy;

  // Determine valid supervisor name (never display deleted Siti Rahmawati or nonexistent supervisor)
  const isDeletedSupervisor = !request.supervisorName ||
    request.supervisorName.toLowerCase().includes('siti rahmawati') ||
    request.supervisorName.toLowerCase().includes('rahmawati') ||
    (allUsers.length > 0 && !allUsers.some(u => 
      u.isActive && 
      (u.id === request.supervisorId ||
       u.name.trim().toLowerCase() === request.supervisorName?.trim().toLowerCase() ||
       request.supervisorName?.toLowerCase().includes(u.name.trim().toLowerCase()))
    ));

  // If supervisor was deleted, try to get the applicant's current active supervisor from database
  const applicantUser = allUsers.find(u => u.id === request.userId || u.nik === request.userNik);
  const applicantCurrentSupervisor = applicantUser?.supervisorName && 
    !applicantUser.supervisorName.toLowerCase().includes('siti rahmawati') &&
    !applicantUser.supervisorName.toLowerCase().includes('rahmawati')
    ? applicantUser.supervisorName
    : null;

  const supervisorSignerName = isDeletedSupervisor 
    ? (applicantCurrentSupervisor || 'Supervisor / Foreman Lini') 
    : request.supervisorName;

  const docTitleMap: Record<string, string> = {
    cuti: 'SURAT KETERANGAN IZIN CUTI KARYAWAN',
    susu: 'BON DISTRIBUSI SUSU KESEHATAN K3',
    atk: 'FORMULIR PERMINTAAN ALAT TULIS & PERLENGKAPAN KERJA (ATK)',
    kendaraan: 'SURAT JALAN & IZIN PENGGUNAAN KENDARAAN DINAS',
    obat: 'FORMULIR PEMBERIAN OBAT & FASILITAS P3K KLINIK',
    lembur: 'SURAT PERINTAH KERJA LEMBUR (SPL)',
  };

  const title = docTitleMap[request.category] || (request.categoryLabel ? `FORMULIR PERMINTAAN ${request.categoryLabel.toUpperCase()}` : 'FORMULIR LAYANAN HRGA');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white text-slate-900 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Top Control Bar (Hidden when printing) */}
        <div className="no-print px-6 py-3.5 bg-[#0B2545] text-white flex items-center justify-between border-b border-[#071930]">
          <div className="flex items-center space-x-2 text-xs font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
            <span>Pratinjau Dokumen Cetak Resmi • PT SEIKOU SEAT COVER</span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-xl bg-white text-[#0B2545] hover:bg-slate-100 text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4 text-[#0B2545]" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-blue-200 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Paper Area */}
        <div className="p-8 sm:p-10 bg-white font-sans text-xs text-black leading-relaxed">
          
          {/* Letterhead (Kop Surat) */}
          <div className="flex items-center justify-between border-b-2 border-black pb-4 mb-6">
            <div className="flex items-center space-x-4">
              <SeikouLogo size="lg" variant="light" className="shrink-0" />
              <div>
                <h1 className="text-xl font-black tracking-tight text-black">
                  PT SEIKOU SEAT COVER
                </h1>
                <p className="text-[11px] font-semibold tracking-wider text-slate-700 uppercase">
                  Automotive & Non Automotive Seat Cover Manufacturing
                </p>
                <p className="text-[10px] text-slate-600">
                  Kawasan Industri, Kab. Bandung, Jawa Barat • Telp: (022) 8780-xxxx • Email: hrga@seikou-seatcover.co.id
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-500 uppercase">DEPARTEMEN HRGA</div>
              <div className="font-mono text-xs font-bold text-black border border-black px-2 py-0.5 rounded">
                {request.ticketNumber}
              </div>
            </div>
          </div>

          {/* Document Title */}
          <div className="text-center my-4">
            <h2 className="text-sm font-black uppercase tracking-wide underline">
              {title}
            </h2>
            <p className="text-[10px] text-slate-600 font-mono mt-0.5">
              Ref: {request.ticketNumber} / HRGA / SSC / {new Date().getFullYear()}
            </p>
          </div>

          {/* Employee Info Box */}
          <div className="my-5 p-3 border border-slate-400 rounded-lg bg-slate-50/50">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-300 pb-1 mb-2">
              Data Karyawan / Pemohon
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              <div>
                <span className="text-slate-600">Nama Lengkap:</span>{' '}
                <strong className="text-black">{request.userName}</strong>
              </div>
              <div>
                <span className="text-slate-600">Nomor Induk Karyawan:</span>{' '}
                <strong className="font-mono text-black">{request.userNik}</strong>
              </div>
              <div>
                <span className="text-slate-600">Departemen / Divisi:</span>{' '}
                <strong className="text-black">{request.userDepartment}</strong>
              </div>
              <div>
                <span className="text-slate-600">Jabatan:</span>{' '}
                <strong className="text-black">{request.userPosition}</strong>
              </div>
              <div>
                <span className="text-slate-600">Waktu Pengajuan:</span>{' '}
                <span className="font-mono">{formatDateTimeIndo(request.createdAt)}</span>
              </div>
              <div>
                <span className="text-slate-600">Status Persetujuan:</span>{' '}
                <strong className="uppercase font-bold">
                  {request.status === 'approved' ? 'DISETUJUI (APPROVED)' : request.status === 'rejected' ? 'DITOLAK (REJECTED)' : 'MENUNGGU VERIFIKASI (PENDING)'}
                </strong>
              </div>
            </div>
          </div>

          {/* Request Details Specific Content */}
          <div className="my-5 p-4 border border-black rounded-lg">
            <div className="text-[10px] font-bold uppercase tracking-wider text-black border-b border-slate-300 pb-1 mb-3">
              Rincian Kebutuhan & Spesifikasi Layanan
            </div>

            {request.category === 'cuti' && request.details.type === 'cuti' && (
              <div className="space-y-2 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <div>Jenis Izin / Cuti: <strong>{request.details.data.leaveType}</strong></div>
                  <div>Durasi: <strong>{request.details.data.totalDays} Hari Kerja</strong></div>
                </div>
                <div>
                  Periode Cuti: <strong>{formatDateIndo(request.details.data.startDate)} s/d {formatDateIndo(request.details.data.endDate)}</strong>
                </div>
                <div>
                  Alasan / Keperluan: <span className="italic">{request.details.data.reason}</span>
                </div>
                <div>
                  Kontak Darurat: <span className="font-mono">{request.details.data.emergencyContact}</span>
                </div>
              </div>
            )}

            {request.category === 'susu' && request.details.type === 'susu' && (
              <div className="space-y-2 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <div>Jenis / Merek Susu: <strong>{request.details.data.milkType}</strong></div>
                  <div>Jumlah: <strong>{request.details.data.quantity} Kaleng / Pack</strong></div>
                </div>
                <div>Shift Kerja: <strong>{request.details.data.shift}</strong></div>
                <div>Faktor Risiko K3: <strong>{request.details.data.hazardReason}</strong></div>
                <div>Tanggal Pengambilan: <strong>{formatDateIndo(request.details.data.distributionDate)}</strong></div>
              </div>
            )}

            {request.category === 'atk' && request.details.type === 'atk' && (
              <div className="space-y-2 text-[11px]">
                <div>Lini / Proyek: <strong>{request.details.data.targetLineOrProject}</strong></div>
                <div>Keperluan: <span className="italic">{request.details.data.purpose}</span></div>
                <div className="mt-2">
                  <div className="font-bold mb-1">Daftar Barang Diminta:</div>
                  <table className="w-full border-collapse border border-slate-400 text-[10px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-400 p-1 text-center w-8">No</th>
                        <th className="border border-slate-400 p-1 text-left">Nama Barang ATK</th>
                        <th className="border border-slate-400 p-1 text-center w-20">Jumlah</th>
                        <th className="border border-slate-400 p-1 text-center w-20">Satuan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {request.details.data.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="border border-slate-400 p-1 text-center">{idx + 1}</td>
                          <td className="border border-slate-400 p-1">{it.name}</td>
                          <td className="border border-slate-400 p-1 text-center font-bold">{it.quantity}</td>
                          <td className="border border-slate-400 p-1 text-center">{it.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {request.category === 'kendaraan' && request.details.type === 'kendaraan' && (
              <div className="space-y-2 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <div>Mobil Dinas: <strong>{request.details.data.vehicleName}</strong></div>
                  <div>Nomor Polisi: <strong className="font-mono">{request.details.data.plateNumber}</strong></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>Wilayah Tugas: <strong>{request.details.data.tripType || (request.details.data.isOutOfTown ? 'Luar Kota' : 'Dalam Kota')}</strong></div>
                  <div>Jumlah Penumpang: <strong>{request.details.data.passengersCount} Orang</strong></div>
                </div>
                <div>Tujuan: <strong>{request.details.data.destination}</strong></div>
                <div className="grid grid-cols-2 gap-2">
                  <div>Waktu Berangkat (Sistem): <span className="font-mono">{formatDateTimeIndo(request.details.data.departureDateTime)}</span></div>
                  <div>Waktu Kembali (Sistem): <span className="font-mono">{request.details.data.returnDateTime ? formatDateTimeIndo(request.details.data.returnDateTime) : 'Menunggu Selesai (Otomatis Sistem)'}</span></div>
                </div>
                <div>Pengemudi: <strong>{request.details.data.driverType} ({request.details.data.driverName})</strong></div>
                <div>Tugas Kedinasan: <span className="italic">{request.details.data.purpose}</span></div>

                {/* Catatan Kilometer (Odometer) Perjalanan Driver */}
                {(() => {
                  const t = request.details.data.tripTracking;
                  const sKm = getStartOdometerKm(t);
                  const eKm = getEndOdometerKm(t);
                  const distKm = getTripDistanceKm(t);
                  return (
                    <div className="mt-2 p-2.5 border border-slate-500 rounded bg-slate-50/70 text-[10px]">
                      <div className="font-bold uppercase tracking-wider text-black border-b border-slate-300 pb-1 mb-1.5">
                        CATATAN KILOMETER (ODOMETER) PERJALANAN DRIVER
                      </div>
                      <div className="grid grid-cols-3 gap-2 font-mono">
                        <div>
                          KM Awal: <strong>{sKm !== null ? formatOdometerKm(sKm) : '................ KM'}</strong>
                        </div>
                        <div>
                          KM Akhir: <strong>{eKm !== null ? formatOdometerKm(eKm) : '................ KM'}</strong>
                        </div>
                        <div>
                          Total Tempuh: <strong>{distKm !== null ? `${distKm.toLocaleString('id-ID')} KM` : '................ KM'}</strong>
                        </div>
                      </div>
                    </div>
                  );
                })()}
                
                {/* Rincian Uang SPJ Resmi & Status 2 Persetujuan HRGA (Hanya jika diatur Admin atau Luar Kota) */}
                {(() => {
                  const d = request.details.data;
                  const configured = isSpjConfiguredByAdmin(d);
                  const isOut = d.tripType === 'Luar Kota' || Boolean(d.isOutOfTown);
                  const approvedNominal =
                    configured && d.spjApprovalStatus === 'approved'
                      ? Number(d.spjAmount || 0)
                      : 0;

                  if (!configured && !isOut) return null;

                  return (
                    <div className="mt-2.5 p-2.5 border border-slate-700 rounded bg-slate-50 text-[10px]">
                      <div className="font-bold uppercase tracking-wider text-black border-b border-slate-300 pb-1 mb-1.5 flex justify-between items-center">
                        <span>FASILITAS UANG SPJ (DITETAPKAN ADMIN HRGA)</span>
                        <span>{d.spjDays || 1} HARI DINAS</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          Nominal Kasbon SPJ:{' '}
                          <strong className="font-mono tabular-nums text-xs">
                            {configured && d.spjApprovalStatus === 'approved' && approvedNominal > 0
                              ? formatRupiah(approvedNominal)
                              : configured && d.spjApprovalStatus === 'rejected'
                              ? 'Rp 0 (Tanpa SPJ)'
                              : 'Menunggu Penentuan Admin HRGA'}
                          </strong>
                        </div>
                        <div>
                          Peruntukan:{' '}
                          <span className="italic">
                            {configured && d.spjNotes
                              ? d.spjNotes
                              : 'Ditentukan oleh Admin HRGA'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 pt-1.5 border-t border-slate-300 grid grid-cols-2 gap-2 font-mono">
                        <div className="flex items-center space-x-1">
                          <span>Persetujuan Mobil:</span>
                          <strong className={d.vehicleApprovalStatus === 'rejected' ? 'text-rose-700' : 'text-black'}>
                            {d.vehicleApprovalStatus === 'approved'
                              ? '✓ DISETUJUI'
                              : d.vehicleApprovalStatus === 'rejected'
                              ? '✕ DITOLAK'
                              : 'MENUNGGU'}
                          </strong>
                        </div>
                        <div className="flex items-center space-x-1">
                          <span>Keputusan Uang SPJ:</span>
                          <strong className={d.spjApprovalStatus === 'rejected' ? 'text-rose-700' : 'text-black'}>
                            {configured && d.spjApprovalStatus === 'approved' && approvedNominal > 0
                              ? '✓ DISETUJUI ADMIN (CAIR)'
                              : configured && d.spjApprovalStatus === 'rejected'
                              ? '✕ TANPA SPJ'
                              : 'MENUNGGU ADMIN HRGA'}
                          </strong>
                        </div>
                      </div>

                      <div className="text-[9px] text-slate-600 mt-1.5">
                        * Nominal Uang SPJ hanya sah apabila telah ditetapkan dan disetujui oleh Admin HRGA PT Seikou Seat Cover.
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {request.category === 'obat' && request.details.type === 'obat' && (
              <div className="space-y-2 text-[11px]">
                <div>Keluhan / Gejala: <strong>{request.details.data.symptoms}</strong> ({request.details.data.severity})</div>
                <div className="mt-2">
                  <div className="font-bold mb-1">Daftar Obat Diberikan Petugas P3K:</div>
                  <ul className="list-disc pl-5">
                    {request.details.data.medicines.map((m, idx) => (
                      <li key={idx}>
                        <strong>{m.medicineName}</strong> - {m.quantity} {m.unit}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {request.category === 'lembur' && request.details.type === 'lembur' && (
              <div className="space-y-2 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <div>Tanggal Pelaksanaan: <strong>{formatDateIndo(request.details.data.overtimeDate)}</strong></div>
                  <div>
                    {currentUser?.role === 'admin' ? (
                      <>Total Jam: <strong className="font-mono tabular-nums">{request.details.data.totalHours} Jam ({request.details.data.startTime} - {request.details.data.endTime})</strong></>
                    ) : (
                      <>Jam Pelaksanaan: <strong className="font-mono tabular-nums">{request.details.data.startTime} - {request.details.data.endTime}</strong></>
                    )}
                  </div>
                </div>
                <div>Target Output: <strong>{request.details.data.targetOutput}</strong></div>
                <div>Uraian Tugas: <span className="italic">{request.details.data.jobDescription}</span></div>
                <div>Bentuk Kompensasi: <strong>{request.details.data.compensationType}</strong></div>
                <div>Supervisor Penanggungjawab: <strong>{request.details.data.supervisorName}</strong></div>
              </div>
            )}

            {/* Custom Dynamic Service Request */}
            {request.details.type === 'custom' && (
              <div className="space-y-2 text-[11px]">
                <div className="grid grid-cols-2 gap-2">
                  <div>Jenis Layanan: <strong>{request.details.data.serviceName}</strong></div>
                  <div>Perihal: <strong>{request.details.data.requestSubject}</strong></div>
                </div>
                {request.details.data.quantity !== undefined && (
                  <div>Jumlah Permintaan: <strong>{request.details.data.quantity}</strong></div>
                )}
                {request.details.data.neededDate && (
                  <div>Dibutuhkan Tanggal: <strong>{formatDateIndo(request.details.data.neededDate)}</strong></div>
                )}
                {request.details.data.lineOrLocation && (
                  <div>Lini / Lokasi Penggunaan: <strong>{request.details.data.lineOrLocation}</strong></div>
                )}
                <div>
                  Keterangan / Deskripsi Kebutuhan: <span className="italic">{request.details.data.description}</span>
                </div>
              </div>
            )}

            {/* HRGA & Supervisor Review Notes */}
            {request.supervisorReviewNotes && (
              <div className="mt-2 pt-2 border-t border-slate-300 text-[10px] text-slate-700">
                Catatan Atasan Langsung ({supervisorSignerName}): <span className="italic font-medium">{request.supervisorReviewNotes}</span>
              </div>
            )}
            {request.reviewNotes && (
              <div className="mt-2 pt-2 border-t border-slate-300 text-[10px] text-slate-700">
                Catatan Verifikasi HRGA: <span className="italic font-medium">{request.reviewNotes}</span>
              </div>
            )}
          </div>

          {/* Official Signatures Grid */}
          <div className="mt-8 pt-4 border-t border-black grid grid-cols-3 gap-4 text-center text-[10px]">
            <div>
              <p className="text-slate-600 mb-1">Pemohon / Karyawan,</p>
              <div className="h-16 flex items-end justify-center font-bold text-black pb-1">
                ({request.userName})
              </div>
              <p className="text-slate-500 font-mono text-[9px]">NIK: {request.userNik}</p>
            </div>
            <div>
              <p className="text-slate-600 mb-1">Atasan / Foreman Lini,</p>
              <div className="h-16 flex flex-col items-center justify-end pb-1">
                {request.supervisorStatus === 'approved' && (
                  <div className="border border-sky-600 text-sky-700 px-2 py-0.5 rounded font-bold text-[8px] uppercase tracking-wider mb-1">
                    VERIFIED BY ATASAN
                  </div>
                )}
                <span className="font-bold text-black">
                  ({supervisorSignerName})
                </span>
              </div>
              <p className="text-slate-500 text-[9px]">Atasan Langsung (Tahap 1)</p>
            </div>
            <div>
              <p className="text-slate-600 mb-1">HR & General Affairs,</p>
              <div className="h-16 flex flex-col items-center justify-end pb-1">
                {request.status === 'approved' ? (
                  <div className="border-2 border-sky-600 text-sky-700 px-2 py-0.5 rounded font-black text-[9px] uppercase tracking-wider transform -rotate-2 mb-1">
                    FINAL APPROVED
                  </div>
                ) : null}
                <span className="font-bold text-black">
                  ({hrgaSignerName})
                </span>
              </div>
              <p className="text-slate-500 text-[9px]">HRGA Department Head (Tahap 2)</p>
            </div>
          </div>

          {/* Document Footer */}
          <div className="mt-8 pt-2 border-t border-slate-300 text-[9px] text-slate-500 flex justify-between items-center">
            <span>Dokumen ini dicetak secara sah dari Sistem HRGA PT SEIKOU SEAT COVER - Kab. Bandung.</span>
            <span>Halaman 1 / 1</span>
          </div>

        </div>

      </div>
    </div>
  );
};
