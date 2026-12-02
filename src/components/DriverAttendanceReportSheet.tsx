import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Printer,
  FileSpreadsheet,
  PenTool,
  CheckCircle2,
  X,
  Calendar,
  User as UserIcon,
} from 'lucide-react';
import { User, Vehicle, DriverAttendance } from '../types';
import { isDriverUser } from '../utils/userUtils';
import { SeikouLogo } from './SeikouLogo';
import { SignatureParafPad } from './SignatureParafPad';

interface DriverAttendanceReportSheetProps {
  currentUser: User;
  allUsers: User[];
  allVehicles: Vehicle[];
  attendances: DriverAttendance[];
  onSaveAttendance: (attendance: DriverAttendance) => Promise<void> | void;
  onEditFullRecord?: (attendance: DriverAttendance) => void;
}

function formatDateDdMmYyyy(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMonthLabelId(yyyyMm: string): string {
  if (!yyyyMm || yyyyMm === 'all') return 'Semua Periode';
  const [y, m] = yyyyMm.split('-').map(Number);
  if (!y || !m) return yyyyMm;
  const dt = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

function getDaysInMonth(yyyyMm: string): string[] {
  const [y, m] = yyyyMm.split('-').map(Number);
  if (!y || !m) return [];
  const totalDays = new Date(y, m, 0).getDate();
  const list: string[] = [];
  for (let d = 1; d <= totalDays; d++) {
    const dd = String(d).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    list.push(`${y}-${mm}-${dd}`);
  }
  return list;
}

function getCheckInKeterangan(att: DriverAttendance): string {
  if (att.checkInNotes !== undefined && att.checkInNotes.trim() !== '') {
    return att.checkInNotes.trim();
  }
  if (att.workNotes && att.workNotes.trim() !== '') {
    return att.workNotes.trim();
  }
  return '';
}

function getCheckOutKeterangan(att: DriverAttendance): string {
  if (att.checkOutNotes !== undefined && att.checkOutNotes.trim() !== '') {
    return att.checkOutNotes.trim();
  }
  if (att.overtimeReason && att.overtimeReason.trim() !== '') {
    return att.overtimeReason.trim();
  }
  return '';
}

export const DriverAttendanceReportSheet: React.FC<
  DriverAttendanceReportSheetProps
> = ({
  currentUser,
  allUsers,
  allVehicles,
  attendances,
  onSaveAttendance,
  onEditFullRecord,
}) => {
  const isAdmin = currentUser.role === 'admin';

  const driverUsers = useMemo(() => {
    const list = allUsers.filter((u) => isDriverUser(u));
    return list.length > 0 ? list : allUsers;
  }, [allUsers]);

  // Available months from attendance records + current WIB month
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    const nowMonth = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
    })
      .format(new Date())
      .slice(0, 7);
    set.add(nowMonth);
    attendances.forEach((a) => {
      if (a.date && a.date.length >= 7) {
        set.add(a.date.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [attendances]);

  const [selectedDriverId, setSelectedDriverId] = useState<string>(
    isAdmin ? 'all_sheets' : currentUser.id
  );
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [rowLayoutMode, setRowLayoutMode] = useState<'recorded_plus_blank' | 'full_month'>(
    'recorded_plus_blank'
  );
  const [blankRowCount, setBlankRowCount] = useState<number>(6);
  const [blankParafForPrint, setBlankParafForPrint] = useState<boolean>(false);

  // Quick Paraf & Keterangan Modal state
  const [parafModalTarget, setParafModalTarget] = useState<{
    attendance: DriverAttendance;
    focusSide: 'in' | 'out';
  } | null>(null);
  const [modalCheckInNotes, setModalCheckInNotes] = useState<string>('');
  const [modalCheckInParaf, setModalCheckInParaf] = useState<string>('');
  const [modalCheckOutNotes, setModalCheckOutNotes] = useState<string>('');
  const [modalCheckOutParaf, setModalCheckOutParaf] = useState<string>('');
  const [isSavingParaf, setIsSavingParaf] = useState<boolean>(false);

  const openQuickParafModal = (att: DriverAttendance, side: 'in' | 'out') => {
    setParafModalTarget({ attendance: att, focusSide: side });
    setModalCheckInNotes(getCheckInKeterangan(att));
    setModalCheckInParaf(att.checkInParaf || '');
    setModalCheckOutNotes(getCheckOutKeterangan(att));
    setModalCheckOutParaf(att.checkOutParaf || '');
  };

  const handleSaveQuickParaf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parafModalTarget) return;
    setIsSavingParaf(true);
    try {
      const base = parafModalTarget.attendance;
      const updated: DriverAttendance = {
        ...base,
        checkInNotes: modalCheckInNotes.trim() || undefined,
        checkInParaf: modalCheckInParaf || undefined,
        checkOutNotes: modalCheckOutNotes.trim() || undefined,
        checkOutParaf: modalCheckOutParaf || undefined,
        updatedAt: new Date().toISOString(),
      };
      await onSaveAttendance(updated);
      setParafModalTarget(null);
    } finally {
      setIsSavingParaf(false);
    }
  };

  // Build driver sheets to display
  const driverSheets = useMemo(() => {
    const targetDrivers: User[] = !isAdmin
      ? [currentUser]
      : selectedDriverId === 'all_sheets'
      ? driverUsers
      : driverUsers.filter((d) => d.id === selectedDriverId || d.nik === selectedDriverId);

    return targetDrivers.map((drv) => {
      const drvRecords = attendances
        .filter(
          (a) =>
            (a.driverId === drv.id ||
              a.driverNik === drv.nik ||
              a.driverName.toLowerCase() === drv.name.toLowerCase()) &&
            (selectedMonth === 'all' || a.date.startsWith(selectedMonth))
        )
        .sort((a, b) => {
          const cmp = a.date.localeCompare(b.date);
          if (cmp !== 0) return cmp;
          return (a.checkInTime || '').localeCompare(b.checkInTime || '');
        });

      const assignedVeh = allVehicles.find(
        (v) =>
          v.assignedDriverId === drv.nik ||
          v.assignedDriverId === drv.id ||
          (v.assignedDriverName || '').toLowerCase() === drv.name.toLowerCase()
      );
      const recentPlate =
        drvRecords.find((r) => r.vehiclePlateNumber)?.vehiclePlateNumber ||
        assignedVeh?.plateNumber ||
        '-';
      const recentVehName =
        drvRecords.find((r) => r.vehicleName)?.vehicleName || assignedVeh?.name || '';

      type SheetRow = {
        key: string;
        dateLabel: string;
        att?: DriverAttendance;
      };

      const rows: SheetRow[] = [];

      if (rowLayoutMode === 'full_month' && selectedMonth !== 'all') {
        const allDates = getDaysInMonth(selectedMonth);
        for (const dStr of allDates) {
          const matches = drvRecords.filter((r) => r.date === dStr);
          if (matches.length > 0) {
            matches.forEach((m, idx) => {
              rows.push({
                key: `${m.id}-${idx}`,
                dateLabel: formatDateDdMmYyyy(dStr),
                att: m,
              });
            });
          } else {
            rows.push({
              key: `empty-${drv.id}-${dStr}`,
              dateLabel: formatDateDdMmYyyy(dStr),
            });
          }
        }
      } else {
        drvRecords.forEach((m) => {
          rows.push({
            key: m.id,
            dateLabel: formatDateDdMmYyyy(m.date),
            att: m,
          });
        });
        const minTotalRows = Math.max(rows.length + blankRowCount, 9);
        const blanksNeeded =
          blankRowCount > 0 ? Math.max(blankRowCount, minTotalRows - rows.length) : 0;
        for (let i = 0; i < blanksNeeded; i++) {
          rows.push({
            key: `blank-${drv.id}-${i}`,
            dateLabel: '',
          });
        }
      }

      return {
        driver: drv,
        vehicleLabel:
          recentPlate !== '-'
            ? `${recentPlate}${recentVehName ? ` (${recentVehName})` : ''}`
            : '-',
        recordsCount: drvRecords.length,
        rows,
      };
    });
  }, [
    isAdmin,
    currentUser,
    selectedDriverId,
    driverUsers,
    attendances,
    selectedMonth,
    allVehicles,
    rowLayoutMode,
    blankRowCount,
  ]);

  // Export real Excel (.xlsx) matching exact 7-column format
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    driverSheets.forEach((sheet, idx) => {
      const aoa: (string | number)[][] = [
        ['LAPORAN KEHADIRAN DRIVER — PT SEIKOU SEAT COVER'],
        [
          `Nama Driver: ${sheet.driver.name}`,
          '',
          `NIK: ${sheet.driver.nik}`,
          '',
          `Unit Mobil: ${sheet.vehicleLabel}`,
          `Periode: ${formatMonthLabelId(selectedMonth)}`,
          '',
        ],
        [],
        [
          'Tanggal',
          'Jam Masuk',
          'Keterangan',
          'Paraf',
          'Jam Pulang',
          'Keterangan',
          'Paraf',
        ],
      ];

      sheet.rows.forEach((r) => {
        if (!r.att) {
          aoa.push([r.dateLabel, '', '', '', '', '', '']);
        } else {
          const att = r.att;
          const parafInText = blankParafForPrint
            ? ''
            : att.checkInParaf
            ? '✓ Paraf'
            : '';
          const parafOutText = blankParafForPrint
            ? ''
            : att.checkOutParaf
            ? '✓ Paraf'
            : '';
          aoa.push([
            r.dateLabel,
            att.checkInTime || '',
            getCheckInKeterangan(att),
            parafInText,
            att.checkOutTime || '',
            getCheckOutKeterangan(att),
            parafOutText,
          ]);
        }
      });

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 14 }, // Tanggal
        { wch: 13 }, // Jam Masuk
        { wch: 30 }, // Keterangan Masuk
        { wch: 12 }, // Paraf Masuk
        { wch: 13 }, // Jam Pulang
        { wch: 30 }, // Keterangan Pulang
        { wch: 12 }, // Paraf Pulang
      ];

      const safeSheetName =
        sheet.driver.name
          .replace(/[\\/?*[\]:]/g, '')
          .trim()
          .slice(0, 28) || `Driver_${idx + 1}`;
      XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
    });

    const periodSlug = selectedMonth === 'all' ? 'Semua_Periode' : selectedMonth;
    XLSX.writeFile(wb, `Laporan_Kehadiran_Driver_Seikou_${periodSlug}.xlsx`);
  };

  const handlePrintSheet = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Control Toolbar (Hidden automatically during Print) */}
      <div className="no-print bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Driver Selector */}
          <div>
            <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
              Pilih Lembar Driver
            </label>
            {isAdmin ? (
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
              >
                <option value="all_sheets">
                  Semua Driver ({driverUsers.length} Lembar Laporan)
                </option>
                {driverUsers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.nik})
                  </option>
                ))}
              </select>
            ) : (
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-[#0B2545] flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-slate-500" />
                <span className="truncate">
                  {currentUser.name} ({currentUser.nik})
                </span>
              </div>
            )}
          </div>

          {/* Month Period Filter */}
          <div>
            <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
              Periode Bulan
            </label>
            <div className="relative">
              <select
                value={selectedMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMonth(val);
                  if (val === 'all' && rowLayoutMode === 'full_month') {
                    setRowLayoutMode('recorded_plus_blank');
                  }
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
              >
                <option value="all">Semua Periode Tersimpan</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabelId(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row Layout Mode */}
          <div>
            <label className="block text-[11px] font-bold text-[#0B2545] mb-1">
              Tampilan Baris Tabel
            </label>
            <select
              value={
                rowLayoutMode === 'full_month' && selectedMonth !== 'all'
                  ? 'full_month'
                  : `blank_${blankRowCount}`
              }
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'full_month') {
                  if (selectedMonth === 'all' && availableMonths[0]) {
                    setSelectedMonth(availableMonths[0]);
                  }
                  setRowLayoutMode('full_month');
                } else {
                  setRowLayoutMode('recorded_plus_blank');
                  setBlankRowCount(Number(v.replace('blank_', '')));
                }
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
            >
              <option value="blank_6">Data Hadir + Baris Kosong (Formulir)</option>
              <option value="blank_0">Hanya Baris yang Sudah Terisi</option>
              <option value="full_month">Kalender 1 Bulan Penuh (Tgl 1–Akhir)</option>
            </select>
          </div>

          {/* Export Excel & Print A4 */}
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              title="Download file Excel (.xlsx) sesuai format kolom"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSheet}
              className="flex-1 py-2 px-3 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              title="Cetak lembaran A4 atau Simpan sebagai PDF"
            >
              <Printer className="w-4 h-4 shrink-0 text-sky-300" />
              <span>Cetak / PDF</span>
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>
              Klik kolom <strong>Paraf</strong> atau <strong>Keterangan</strong> pada baris absensi untuk membubuhkan paraf digital atau melengkapi keterangan.
            </span>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700 shrink-0">
            <input
              type="checkbox"
              checked={blankParafForPrint}
              onChange={(e) => setBlankParafForPrint(e.target.checked)}
              className="rounded border-slate-300 text-[#0B2545]"
            />
            <span>Kosongkan kolom Paraf untuk tanda tangan basah (pulpen)</span>
          </label>
        </div>
      </div>

      {/* Official Report Sheets */}
      <div className="space-y-8">
        {driverSheets.map((sheet, sheetIdx) => {
          const isLastSheet = sheetIdx === driverSheets.length - 1;
          return (
            <div
              key={sheet.driver.id}
              className={`bg-white border border-slate-300 rounded-xl p-5 sm:p-7 shadow-xs print:shadow-none print:border-0 print:p-0 ${
                !isLastSheet ? 'print-break-after' : ''
              }`}
            >
              {/* Sheet Kop / Identity Header */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 mb-4 border-b-2 border-[#002060]">
                <div className="flex items-center gap-3.5">
                  <SeikouLogo size="md" variant="light" />
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#002060] uppercase tracking-wide">
                      Laporan Kehadiran Harian Driver
                    </h2>
                    <p className="text-xs text-slate-600">
                      PT Seikou Seat Cover &middot; HR &amp; General Affairs
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-800">
                  <div>
                    <span className="text-slate-500">Nama Driver: </span>
                    <strong className="text-slate-950">{sheet.driver.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">NIK: </span>
                    <strong className="font-mono text-slate-950">{sheet.driver.nik}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Unit Armada: </span>
                    <strong className="text-slate-950">{sheet.vehicleLabel}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Periode: </span>
                    <strong className="text-slate-950">
                      {formatMonthLabelId(selectedMonth)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Exact 7-Column Attendance Table Matching Reference Image */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-900 text-xs sm:text-[13px] text-slate-900">
                  <thead>
                    <tr className="bg-[#002060] text-white font-semibold text-center select-none">
                      <th className="border border-slate-900 px-3 py-2.5 w-[13%] whitespace-nowrap">
                        Tanggal
                      </th>
                      <th className="border border-slate-900 px-3 py-2.5 w-[12%] whitespace-nowrap">
                        Jam Masuk
                      </th>
                      <th className="border border-slate-900 px-3 py-2.5 w-[23%]">
                        Keterangan
                      </th>
                      <th className="border border-slate-900 px-2.5 py-2.5 w-[10%] whitespace-nowrap">
                        Paraf
                      </th>
                      <th className="border border-slate-900 px-3 py-2.5 w-[12%] whitespace-nowrap">
                        Jam Pulang
                      </th>
                      <th className="border border-slate-900 px-3 py-2.5 w-[20%]">
                        Keterangan
                      </th>
                      <th className="border border-slate-900 px-2.5 py-2.5 w-[10%] whitespace-nowrap">
                        Paraf
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.rows.map((row) => {
                      const att = row.att;
                      const ketMasuk = att ? getCheckInKeterangan(att) : '';
                      const ketPulang = att ? getCheckOutKeterangan(att) : '';
                      const canInteract =
                        Boolean(att) &&
                        (isAdmin ||
                          att?.driverId === currentUser.id ||
                          att?.driverNik === currentUser.nik);

                      return (
                        <tr
                          key={row.key}
                          className={`bg-white ${
                            att ? 'hover:bg-blue-50/35 print:hover:bg-white' : ''
                          }`}
                        >
                          {/* 1. Tanggal */}
                          <td
                            onClick={() => {
                              if (att && canInteract && onEditFullRecord) {
                                onEditFullRecord(att);
                              }
                            }}
                            title={
                              att && canInteract
                                ? 'Klik untuk mengedit jam / detail absensi'
                                : undefined
                            }
                            className={`border border-slate-900 px-2.5 py-2 text-center font-mono tabular-nums h-10 whitespace-nowrap ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {row.dateLabel}
                          </td>

                          {/* 2. Jam Masuk */}
                          <td
                            onClick={() => {
                              if (att && canInteract && onEditFullRecord) {
                                onEditFullRecord(att);
                              }
                            }}
                            className={`border border-slate-900 px-2.5 py-2 text-center font-mono tabular-nums h-10 whitespace-nowrap ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {att?.checkInTime || ''}
                          </td>

                          {/* 3. Keterangan (Masuk) */}
                          <td
                            onClick={() => {
                              if (att && canInteract) {
                                openQuickParafModal(att, 'in');
                              }
                            }}
                            className={`border border-slate-900 px-3 py-2 text-left h-10 align-middle ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {ketMasuk ? (
                              <span>{ketMasuk}</span>
                            ) : att && canInteract ? (
                              <span className="no-print text-[11px] text-slate-300 hover:text-blue-600 transition-colors">
                                + Isi keterangan
                              </span>
                            ) : null}
                          </td>

                          {/* 4. Paraf (Masuk) */}
                          <td
                            onClick={() => {
                              if (att && canInteract) {
                                openQuickParafModal(att, 'in');
                              }
                            }}
                            className={`border border-slate-900 px-1.5 py-1 text-center h-10 align-middle ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {!blankParafForPrint && att?.checkInParaf ? (
                              att.checkInParaf.startsWith('data:image/') ? (
                                <img
                                  src={att.checkInParaf}
                                  alt="Paraf Masuk"
                                  className="h-8 mx-auto object-contain"
                                />
                              ) : (
                                <span className="font-serif italic font-bold text-[#0B2545]">
                                  {att.checkInParaf}
                                </span>
                              )
                            ) : att && canInteract && !blankParafForPrint ? (
                              <span className="no-print inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-[#0B2545] font-medium">
                                + Paraf
                              </span>
                            ) : null}
                          </td>

                          {/* 5. Jam Pulang */}
                          <td
                            onClick={() => {
                              if (att && canInteract && onEditFullRecord) {
                                onEditFullRecord(att);
                              }
                            }}
                            className={`border border-slate-900 px-2.5 py-2 text-center font-mono tabular-nums h-10 whitespace-nowrap ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {att?.checkOutTime || ''}
                          </td>

                          {/* 6. Keterangan (Pulang) */}
                          <td
                            onClick={() => {
                              if (att && canInteract) {
                                openQuickParafModal(att, 'out');
                              }
                            }}
                            className={`border border-slate-900 px-3 py-2 text-left h-10 align-middle ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {ketPulang ? (
                              <span>{ketPulang}</span>
                            ) : att && canInteract ? (
                              <span className="no-print text-[11px] text-slate-300 hover:text-blue-600 transition-colors">
                                + Isi keterangan
                              </span>
                            ) : null}
                          </td>

                          {/* 7. Paraf (Pulang) */}
                          <td
                            onClick={() => {
                              if (att && canInteract) {
                                openQuickParafModal(att, 'out');
                              }
                            }}
                            className={`border border-slate-900 px-1.5 py-1 text-center h-10 align-middle ${
                              att && canInteract ? 'cursor-pointer' : ''
                            }`}
                          >
                            {!blankParafForPrint && att?.checkOutParaf ? (
                              att.checkOutParaf.startsWith('data:image/') ? (
                                <img
                                  src={att.checkOutParaf}
                                  alt="Paraf Pulang"
                                  className="h-8 mx-auto object-contain"
                                />
                              ) : (
                                <span className="font-serif italic font-bold text-[#0B2545]">
                                  {att.checkOutParaf}
                                </span>
                              )
                            ) : att && canInteract && !blankParafForPrint ? (
                              <span className="no-print inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-[#0B2545] font-medium">
                                + Paraf
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Print Signature Footer */}
              <div className="mt-6 pt-2 flex justify-between items-start text-xs text-slate-800 px-4">
                <div className="text-center">
                  <div>Dibuat Oleh,</div>
                  <div className="h-14" />
                  <div className="font-bold underline">{sheet.driver.name}</div>
                  <div className="text-[11px] text-slate-500">Driver Operasional</div>
                </div>
                <div className="text-center">
                  <div>Diperiksa &amp; Disetujui Oleh,</div>
                  <div className="h-14" />
                  <div className="font-bold underline">Admin HRGA</div>
                  <div className="text-[11px] text-slate-500">PT Seikou Seat Cover</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Paraf & Keterangan Modal */}
      {parafModalTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-6">
            <div className="px-5 py-4 bg-[#002060] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">
                  Isi Keterangan &amp; Paraf Kehadiran Driver
                </h3>
                <p className="text-[11px] text-blue-200 flex items-center gap-1.5 mt-0.5">
                  <Calendar className="w-3 h-3" />
                  <span>
                    {parafModalTarget.attendance.driverName} &middot; Tanggal{' '}
                    {formatDateDdMmYyyy(parafModalTarget.attendance.date)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParafModalTarget(null)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickParaf} className="p-5 space-y-5 text-xs">
              {/* Masuk Section */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <div className="font-bold text-[#002060] uppercase tracking-wider text-[11px]">
                  1. Kehadiran Masuk ({parafModalTarget.attendance.checkInTime || '-'} WIB)
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Keterangan Masuk
                  </label>
                  <input
                    type="text"
                    autoFocus={parafModalTarget.focusSide === 'in'}
                    value={modalCheckInNotes}
                    onChange={(e) => setModalCheckInNotes(e.target.value)}
                    placeholder="Contoh: Hadir tepat waktu / Siap antar ke Karawang..."
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl text-xs text-slate-900 outline-none"
                  />
                </div>
                <SignatureParafPad
                  label="Paraf Masuk"
                  value={modalCheckInParaf}
                  onChange={setModalCheckInParaf}
                  signerName={parafModalTarget.attendance.driverName}
                  height={92}
                />
              </div>

              {/* Pulang Section */}
              <div className="space-y-3">
                <div className="font-bold text-[#002060] uppercase tracking-wider text-[11px]">
                  2. Kehadiran Pulang (
                  {parafModalTarget.attendance.checkOutTime
                    ? `${parafModalTarget.attendance.checkOutTime} WIB`
                    : 'Belum Absen Pulang'}
                  )
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Keterangan Pulang
                  </label>
                  <input
                    type="text"
                    autoFocus={parafModalTarget.focusSide === 'out'}
                    value={modalCheckOutNotes}
                    onChange={(e) => setModalCheckOutNotes(e.target.value)}
                    placeholder="Contoh: Selesai tugas pengiriman, mobil parkir di pabrik..."
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 focus:border-[#0B2545] rounded-xl text-xs text-slate-900 outline-none"
                  />
                </div>
                <SignatureParafPad
                  label="Paraf Pulang"
                  value={modalCheckOutParaf}
                  onChange={setModalCheckOutParaf}
                  signerName={parafModalTarget.attendance.driverName}
                  height={92}
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setParafModalTarget(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingParaf}
                  className="px-5 py-2 rounded-xl bg-[#002060] hover:bg-[#0B2545] text-white font-bold shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>{isSavingParaf ? 'Menyimpan...' : 'Simpan Keterangan & Paraf'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
