import React, { useMemo, useState } from 'react';
import {
  DriverAttendance,
  DriverSchedule,
  RequestItem,
  User,
  Vehicle,
} from '../types';
import {
  getEndOdometerKm,
  getStartOdometerKm,
} from '../utils/odometer';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';

interface DriverTripHistoryTableProps {
  currentUser: User;
  trips: RequestItem[];
  allVehicles: Vehicle[];
  allUsers?: User[];
  driverSchedules?: DriverSchedule[];
  driverAttendances?: DriverAttendance[];
  onOpenDetail?: (request: RequestItem) => void;
  title?: string;
  subtitle?: string;
  showToolbar?: boolean;
  showDriverFilter?: boolean;
  maxRows?: number;
  pageSize?: number;
  onViewAll?: () => void;
}

type SortKey =
  | 'date'
  | 'no'
  | 'driver'
  | 'passenger'
  | 'plate'
  | 'destination'
  | 'departTime'
  | 'returnTime'
  | 'startKm'
  | 'endKm'
  | 'distance'
  | 'overtime';

interface NormalizedTripRow {
  id: string;
  request: RequestItem;
  isInProgress: boolean;
  isNotStarted: boolean;
  sortTimestamp: number;
  wibDateKey: string; // YYYY-MM-DD
  dateLabel: string; // e.g. "29 Oktober 2026"
  driverLabel: string; // e.g. "Indra Ciswanto"
  passengerLabel: string; // e.g. "Vivi Valentina" or "---"
  vehiclePlateLabel: string; // e.g. "Veloz - D 1167 YCM"
  destinationLabel: string; // e.g. "Holis"
  departTimeLabel: string; // HH:mm:ss
  returnTimeLabel: string; // HH:mm:ss or "00:00:00"
  startKm: number;
  endKm: number;
  distanceKm: number;
  overtimeHours: number;
}

function toSmartNameCase(raw?: string): string {
  if (!raw || !raw.trim()) return '-';
  const trimmed = raw.trim();
  // If string is all uppercase (e.g. "INDRA CISWANTO"), convert cleanly to Title Case ("Indra Ciswanto")
  if (trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }
  return trimmed;
}

function formatWibDateLong(iso?: string): { dateKey: string; label: string } {
  if (!iso) return { dateKey: '', label: '-' };
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return { dateKey: '', label: '-' };
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
    const label = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
    return { dateKey, label };
  } catch {
    return { dateKey: '', label: '-' };
  }
}

function formatWibTimeHms(iso?: string): string {
  if (!iso) return '00:00:00';
  try {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '00:00:00';
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(dt);
  } catch {
    return '00:00:00';
  }
}

function formatCompactVehicleAndPlate(
  vehicleName?: string,
  plateNumber?: string,
  matchedVehicle?: Vehicle
): string {
  const rawName = (vehicleName || matchedVehicle?.name || '').trim();
  const plate = (plateNumber || matchedVehicle?.plateNumber || '').trim();
  if (!rawName && !plate) return '-';
  if (!rawName) return plate;

  // Clean common redundant prefixes like "Toyota ", "Daihatsu ", "Mitsubishi " for concise display like "Veloz - D 1167 YCM"
  let shortModel = rawName
    .replace(/^(toyota|daihatsu|mitsubishi|honda|suzuki)\s+/i, '')
    .trim();
  if (!shortModel) shortModel = rawName;
  shortModel = toSmartNameCase(shortModel);

  return plate && plate !== '-' ? `${shortModel} - ${plate}` : shortModel;
}

function resolvePassengerName(
  req: RequestItem,
  schedules: DriverSchedule[]
): string {
  if (req.details.type !== 'kendaraan') return '---';
  const d = req.details.data;

  if (d.passengersInfo && d.passengersInfo.trim()) {
    return d.passengersInfo.trim();
  }

  // Check linked schedule if present
  const linkedSch = schedules.find(
    (s) =>
      (d.scheduleId && s.id === d.scheduleId) || s.linkedRequestId === req.id
  );
  if (linkedSch?.passengersInfo && linkedSch.passengersInfo.trim()) {
    return linkedSch.passengersInfo.trim();
  }

  // Extract trailing parenthetical passenger from purpose if formatted as "Jemput (Vivi Valentina)"
  const parenMatch = d.purpose?.match(/\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1]?.trim()) {
    const candidate = parenMatch[1].trim();
    if (
      !/^(1-klik|driver|otomatis|sistem|wib)$/i.test(candidate) &&
      candidate.length <= 45
    ) {
      return candidate;
    }
  }

  // Extract "Jemput [Name]" or "Antar [Name]" when short and clear
  const jemputMatch = d.purpose?.match(
    /^(?:jemput|antar|antar\/jemput)\s+(.+)$/i
  );
  if (jemputMatch && jemputMatch[1]?.trim() && jemputMatch[1].trim().length <= 35) {
    return toSmartNameCase(jemputMatch[1].trim());
  }

  // If booked by a non-driver requester (employee passenger with office driver)
  const driverLower = (d.driverName || '').trim().toLowerCase();
  const reqUserLower = (req.userName || '').trim().toLowerCase();
  if (
    reqUserLower &&
    driverLower &&
    reqUserLower !== driverLower &&
    !driverLower.includes('driver kantor')
  ) {
    return toSmartNameCase(req.userName);
  }

  return '---';
}

function calculateOvertimeHours(
  req: RequestItem,
  wibDateKey: string,
  driverLabel: string,
  attendances: DriverAttendance[]
): number {
  if (req.details.type !== 'kendaraan') return 0;
  const d = req.details.data;
  const tracking = d.tripTracking;
  const completedIso = tracking?.completedAt || d.returnDateTime;

  // Still in progress or not returned -> 0 overtime (matches screenshot row 1)
  if (!completedIso || tracking?.status === 'in_progress' || tracking?.status === 'not_started') {
    return 0;
  }

  // 1. Check matching driver attendance overtime on same WIB date if recorded
  if (wibDateKey) {
    const drvLower = driverLabel.trim().toLowerCase();
    const matchedAtt = attendances.find(
      (a) =>
        a.date === wibDateKey &&
        (a.driverName.trim().toLowerCase() === drvLower ||
          a.driverId === req.userId)
    );
    if (matchedAtt && matchedAtt.overtimeMinutes && matchedAtt.overtimeMinutes > 0) {
      return Math.max(0, Math.round(matchedAtt.overtimeMinutes / 60));
    }
  }

  // 2. Compute overtime hours from trip return time past standard 17:00 WIB shift end (or > 8h trip duration)
  try {
    const endDt = new Date(completedIso);
    if (isNaN(endDt.getTime())) return 0;

    const endHms = formatWibTimeHms(completedIso);
    const [endH, endM] = endHms.split(':').map((n) => parseInt(n, 10));
    const endTotalMins = (endH || 0) * 60 + (endM || 0);

    // Minutes worked past 17:00 WIB (1020 mins)
    const afterOfficeMins = endTotalMins > 17 * 60 ? endTotalMins - 17 * 60 : 0;

    // Also check total trip duration > 8 hours (480 mins)
    const startIso = tracking?.startedAt || d.departureDateTime;
    let overDurationMins = 0;
    if (startIso) {
      const startDt = new Date(startIso);
      if (!isNaN(startDt.getTime())) {
        const diffMins = Math.floor((endDt.getTime() - startDt.getTime()) / 60000);
        if (diffMins > 480) {
          overDurationMins = diffMins - 480;
        }
      }
    }

    const effectiveOverMins = Math.max(afterOfficeMins, overDurationMins);
    if (effectiveOverMins < 30) return 0;
    return Math.round(effectiveOverMins / 60);
  } catch {
    return 0;
  }
}

const SortArrows: React.FC<{ active: boolean; dir: 'asc' | 'desc' }> = ({
  active,
  dir,
}) => (
  <span className="inline-flex flex-col leading-none ml-1.5 select-none shrink-0">
    <svg
      viewBox="0 0 8 5"
      className={`w-2 h-1.25 ${
        active && dir === 'asc' ? 'text-slate-800' : 'text-slate-300'
      }`}
      fill="currentColor"
    >
      <path d="M4 0L8 5H0L4 0Z" />
    </svg>
    <svg
      viewBox="0 0 8 5"
      className={`w-2 h-1.25 mt-0.5 ${
        active && dir === 'desc' ? 'text-slate-800' : 'text-slate-300'
      }`}
      fill="currentColor"
    >
      <path d="M4 5L0 0H8L4 5Z" />
    </svg>
  </span>
);

export const DriverTripHistoryTable: React.FC<DriverTripHistoryTableProps> = ({
  currentUser,
  trips,
  allVehicles,
  driverSchedules = [],
  driverAttendances = [],
  onOpenDetail,
  title,
  subtitle,
  showToolbar = true,
  showDriverFilter = false,
  maxRows,
  pageSize = 10,
  onViewAll,
}) => {
  const isAdmin = currentUser.role === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [driverFilter, setDriverFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);

  const normalizedRows = useMemo<NormalizedTripRow[]>(() => {
    return trips
      .filter((r) => r.category === 'kendaraan' && r.details.type === 'kendaraan')
      .map((req) => {
        if (req.details.type !== 'kendaraan') {
          throw new Error('Unexpected request type');
        }
        const d = req.details.data;
        const tracking = d.tripTracking;
        const status = tracking?.status || 'not_started';
        const isInProgress = status === 'in_progress';
        const isNotStarted = status === 'not_started';

        const primaryIso =
          tracking?.startedAt || d.departureDateTime || req.createdAt;
        const { dateKey, label: dateLabel } = formatWibDateLong(primaryIso);

        const rawDriver =
          d.driverName && !d.driverName.toLowerCase().includes('driver kantor')
            ? d.driverName
            : req.userName;
        const driverLabel = toSmartNameCase(rawDriver);
        const passengerLabel = resolvePassengerName(req, driverSchedules);

        const matchedVehicle = allVehicles.find(
          (v) => v.id === d.vehicleId || v.plateNumber === d.plateNumber
        );
        const vehiclePlateLabel = formatCompactVehicleAndPlate(
          d.vehicleName,
          d.plateNumber,
          matchedVehicle
        );

        const departTimeLabel = isNotStarted
          ? '00:00:00'
          : formatWibTimeHms(tracking?.startedAt || d.departureDateTime);

        const completedIso = tracking?.completedAt || d.returnDateTime;
        const returnTimeLabel =
          isInProgress || isNotStarted || !completedIso
            ? '00:00:00'
            : formatWibTimeHms(completedIso);

        const startKm = getStartOdometerKm(tracking) ?? 0;
        const endKm =
          isInProgress || isNotStarted
            ? 0
            : getEndOdometerKm(tracking) ?? 0;

        const distanceKm =
          endKm > 0 && startKm > 0 && endKm >= startKm ? endKm - startKm : 0;

        const overtimeHours = calculateOvertimeHours(
          req,
          dateKey,
          driverLabel,
          driverAttendances
        );

        const parsedTime = new Date(primaryIso).getTime();

        return {
          id: req.id,
          request: req,
          isInProgress,
          isNotStarted,
          sortTimestamp: isNaN(parsedTime) ? 0 : parsedTime,
          wibDateKey: dateKey,
          dateLabel,
          driverLabel,
          passengerLabel,
          vehiclePlateLabel,
          destinationLabel: d.destination || '-',
          departTimeLabel,
          returnTimeLabel,
          startKm,
          endKm,
          distanceKm,
          overtimeHours,
        };
      });
  }, [trips, allVehicles, driverSchedules, driverAttendances]);

  const driverOptions = useMemo(() => {
    const names = new Set<string>();
    normalizedRows.forEach((r) => {
      if (r.driverLabel && r.driverLabel !== '-') names.add(r.driverLabel);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [normalizedRows]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = normalizedRows.filter((row) => {
      if (driverFilter !== 'all' && row.driverLabel !== driverFilter) {
        return false;
      }
      if (statusFilter === 'in_progress' && !row.isInProgress) return false;
      if (
        statusFilter === 'completed' &&
        (row.isInProgress || row.isNotStarted)
      ) {
        return false;
      }
      if (q) {
        const hay = `${row.dateLabel} ${row.driverLabel} ${row.passengerLabel} ${row.vehiclePlateLabel} ${row.destinationLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Default chronological order: active in_progress rows at top when sorting by date desc, just like row 1 in reference
    const sorted = [...filtered].sort((a, b) => {
      if (sortKey === 'date' && sortDir === 'desc') {
        if (a.isInProgress !== b.isInProgress) {
          return a.isInProgress ? -1 : 1;
        }
      }

      let cmp = 0;
      switch (sortKey) {
        case 'date':
        case 'no':
          cmp = a.sortTimestamp - b.sortTimestamp;
          break;
        case 'driver':
          cmp = a.driverLabel.localeCompare(b.driverLabel);
          break;
        case 'passenger':
          cmp = a.passengerLabel.localeCompare(b.passengerLabel);
          break;
        case 'plate':
          cmp = a.vehiclePlateLabel.localeCompare(b.vehiclePlateLabel);
          break;
        case 'destination':
          cmp = a.destinationLabel.localeCompare(b.destinationLabel);
          break;
        case 'departTime':
          cmp = a.departTimeLabel.localeCompare(b.departTimeLabel);
          break;
        case 'returnTime':
          cmp = a.returnTimeLabel.localeCompare(b.returnTimeLabel);
          break;
        case 'startKm':
          cmp = a.startKm - b.startKm;
          break;
        case 'endKm':
          cmp = a.endKm - b.endKm;
          break;
        case 'distance':
          cmp = a.distanceKm - b.distanceKm;
          break;
        case 'overtime':
          cmp = a.overtimeHours - b.overtimeHours;
          break;
      }

      if (sortKey === 'no') {
        // Row number 1..N follows newest-first by default, flips when toggled
        return sortDir === 'asc' ? -cmp : cmp;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return maxRows ? sorted.slice(0, maxRows) : sorted;
  }, [
    normalizedRows,
    driverFilter,
    statusFilter,
    searchQuery,
    sortKey,
    sortDir,
    maxRows,
  ]);

  const effectivePageSize = Math.max(1, pageSize);
  const totalItems = filteredAndSortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * effectivePageSize;
  const paginatedRows = useMemo(
    () =>
      filteredAndSortedRows.slice(
        startIndex,
        startIndex + effectivePageSize
      ),
    [filteredAndSortedRows, startIndex, effectivePageSize]
  );

  const paginationPageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis-left' | 'ellipsis-right')[] = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (start > 2) pages.push('ellipsis-left');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  const handleToggleSort = (key: SortKey) => {
    setCurrentPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' ? 'desc' : 'asc');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Tanggal',
      'No',
      'Pengemudi',
      'Penumpang',
      'Nomor polisi',
      'Tujuan & lokasi',
      'Waktu berangkat',
      'Waktu pulang',
      'KM Awal',
      'KM Akhir',
      'Jarak Tempuh',
      'Jam lembur',
    ];
    const lines = filteredAndSortedRows.map((row, idx) =>
      [
        `"${row.dateLabel}"`,
        idx + 1,
        `"${row.driverLabel.replace(/"/g, '""')}"`,
        `"${row.passengerLabel.replace(/"/g, '""')}"`,
        `"${row.vehiclePlateLabel.replace(/"/g, '""')}"`,
        `"${row.destinationLabel.replace(/"/g, '""')}"`,
        `"${row.departTimeLabel}"`,
        `"${row.returnTimeLabel}"`,
        row.startKm,
        row.endKm,
        row.distanceKm,
        row.overtimeHours,
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Riwayat_Perjalanan_Driver_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const columns: { label: string; key: SortKey; className?: string }[] = [
    { label: 'Tanggal', key: 'date', className: 'min-w-[110px]' },
    { label: 'No', key: 'no', className: 'w-14' },
    { label: 'Pengemudi', key: 'driver', className: 'min-w-[130px]' },
    { label: 'Penumpang', key: 'passenger', className: 'min-w-[125px]' },
    { label: 'Nomor polisi', key: 'plate', className: 'min-w-[130px]' },
    { label: 'Tujuan & lokasi', key: 'destination', className: 'min-w-[140px]' },
    { label: 'Waktu berangkat', key: 'departTime', className: 'min-w-[105px]' },
    { label: 'Waktu pulang', key: 'returnTime', className: 'min-w-[98px]' },
    { label: 'KM Awal', key: 'startKm', className: 'min-w-[85px]' },
    { label: 'KM Akhir', key: 'endKm', className: 'min-w-[85px]' },
    { label: 'Jarak Tempuh', key: 'distance', className: 'min-w-[95px]' },
    ...(isAdmin
      ? [{ label: 'Jam lembur', key: 'overtime' as SortKey, className: 'min-w-[85px]' }]
      : []),
  ];

  const activeOngoingCount = useMemo(
    () => normalizedRows.filter((r) => r.isInProgress).length,
    [normalizedRows]
  );

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
      {(title || showToolbar) && (
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {title ? (
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {title}
                </h3>
                {activeOngoingCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800 font-medium">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#ADF0D6] border border-emerald-400 inline-block" />
                    <span>{activeOngoingCount} sedang bertugas</span>
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
              )}
            </div>
          ) : (
            <div />
          )}

          {showToolbar && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Cari driver, plat, tujuan..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 outline-none focus:bg-white focus:border-slate-400 w-48 sm:w-56"
                />
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    statusFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('in_progress');
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    statusFilter === 'in_progress'
                      ? 'bg-white text-emerald-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Jalan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('completed');
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    statusFilter === 'completed'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Selesai
                </button>
              </div>

              {(showDriverFilter || isAdmin) && driverOptions.length > 0 && (
                <select
                  value={driverFilter}
                  onChange={(e) => {
                    setDriverFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 outline-none focus:border-slate-400 cursor-pointer"
                >
                  <option value="all">Semua Pengemudi</option>
                  {driverOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              )}

              {isAdmin && filteredAndSortedRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Unduh tabel riwayat perjalanan ke CSV/Excel"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>CSV</span>
                </button>
              )}

              {onViewAll && (
                <button
                  type="button"
                  onClick={onViewAll}
                  className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Lihat Semua
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white border-b border-slate-200">
              {columns.map((col) => {
                const isActive = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => handleToggleSort(col.key)}
                    className={`px-3.5 py-3 text-xs font-semibold text-slate-700 select-none cursor-pointer hover:bg-slate-50/80 transition-colors align-middle ${
                      col.className || ''
                    }`}
                  >
                    <div className="inline-flex items-center justify-between w-full gap-1">
                      <span className="leading-snug">{col.label}</span>
                      <SortArrows active={isActive} dir={sortDir} />
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-[13px] text-slate-700">
            {paginatedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-xs text-slate-500"
                >
                  Belum ada data riwayat perjalanan pengemudi yang sesuai filter.
                </td>
              </tr>
            ) : (
              paginatedRows.map((row, idx) => {
                const rowNumber =
                  sortKey === 'no' && sortDir === 'asc'
                    ? totalItems - (startIndex + idx)
                    : startIndex + idx + 1;

                return (
                  <tr
                    key={row.id}
                    onClick={
                      onOpenDetail ? () => onOpenDetail(row.request) : undefined
                    }
                    title={
                      onOpenDetail
                        ? 'Klik baris untuk melihat detail perjalanan'
                        : undefined
                    }
                    className={`transition-colors ${
                      row.isInProgress
                        ? 'bg-[#ADF0D6] hover:bg-[#9BE8CB] text-slate-800 border-y border-emerald-300/70'
                        : 'bg-white hover:bg-slate-50/90 text-slate-700'
                    } ${onOpenDetail ? 'cursor-pointer' : ''}`}
                  >
                    <td className="px-3.5 py-3.5 align-middle leading-snug">
                      {row.dateLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle tabular-nums">
                      {rowNumber}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle leading-snug">
                      {row.driverLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle leading-snug">
                      {row.passengerLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle leading-snug">
                      {row.vehiclePlateLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle leading-snug">
                      {row.destinationLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle tabular-nums whitespace-nowrap">
                      {row.departTimeLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle tabular-nums whitespace-nowrap">
                      {row.returnTimeLabel}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle tabular-nums whitespace-nowrap">
                      {row.startKm}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle tabular-nums whitespace-nowrap">
                      {row.endKm}
                    </td>
                    <td className="px-3.5 py-3.5 align-middle tabular-nums whitespace-nowrap">
                      {row.distanceKm}
                    </td>
                    {isAdmin && (
                      <td className="px-3.5 py-3.5 align-middle tabular-nums whitespace-nowrap">
                        {row.overtimeHours}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalItems > 0 && (
        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-600">
          <div>
            Menampilkan{' '}
            <span className="font-semibold text-slate-800">
              {startIndex + 1}–{Math.min(startIndex + effectivePageSize, totalItems)}
            </span>{' '}
            dari <span className="font-semibold text-slate-800">{totalItems}</span>{' '}
            perjalanan (maks. {effectivePageSize} per halaman)
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sebelumnya</span>
              </button>

              {paginationPageNumbers.map((item) =>
                typeof item === 'number' ? (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    className={`min-w-[30px] px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      item === safePage
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item}
                  </button>
                ) : (
                  <span key={item} className="px-1.5 text-slate-400 select-none">
                    ...
                  </span>
                )
              )}

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
                aria-label="Halaman berikutnya"
              >
                <span className="hidden sm:inline">Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
