import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Vehicle,
  VehicleDailyInspection,
  VehicleAuditLog,
  User,
} from '../../types';
import {
  formatDateWIB,
  formatDateTimeWIB,
  getTodayWibDateString,
} from '../../utils/vehicleReminderEngine';
import { FileUploadField } from './FileUploadField';
import { openMediaInNewTab } from '../../utils/mediaUrl';
import {
  ClipboardCheck,
  ShieldAlert,
  X,
  Lock,
  ExternalLink,
  Trash2,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Search,
  Sparkles,
  Car,
  Eye,
} from 'lucide-react';
import { PasswordConfirmDeleteModal } from '../PasswordConfirmDeleteModal';

interface VehicleDailyInspectionViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  inspections: VehicleDailyInspection[];
  onSaveInspection: (inspection: VehicleDailyInspection) => void;
  onDeleteInspection?: (inspectionId: string) => void;
  onUpdateVehicle: (vehicle: Vehicle) => void;
  onSaveAuditLog: (log: VehicleAuditLog) => void;
  onAttemptRestrictedAction?: (
    action: string,
    actionLabel: string,
    vehicleId?: string,
    plateNumber?: string
  ) => Promise<boolean>;
}

type TriLevel = 'baik' | 'kurang_baik' | 'rusak';

function getCurrentWibTimeStr(): string {
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }).format(new Date()) + ' WIB'
    );
  } catch {
    return new Date().toTimeString().slice(0, 5) + ' WIB';
  }
}

function formatStandardConditionLabel(
  val?: string,
  kind: 'standard' | 'cleanliness' | 'body' | 'p3k' = 'standard'
): string {
  if (!val) return 'Baik';
  if (kind === 'cleanliness') {
    if (val === 'baik') return 'Baik (Bersih)';
    if (val === 'kotor') return 'Kurang Baik (Agak Kotor)';
    return 'Kurang Bersih / Sangat Kotor';
  }
  if (kind === 'body') {
    if (val === 'baik') return 'Baik (Mulus)';
    if (val === 'ada_goresan') return 'Kurang Baik (Goresan Ringan)';
    if (val === 'penyok') return 'Kurang Baik (Ada Penyok)';
    return 'Rusak Berat';
  }
  if (kind === 'p3k') {
    if (val === 'lengkap') return 'Baik (Lengkap)';
    if (val === 'kurang') return 'Kurang Baik (Kurang Lengkap)';
    return 'Tidak Tersedia';
  }
  if (val === 'baik') return 'Baik';
  if (val === 'perlu_perhatian') return 'Kurang Baik';
  if (val === 'kritis') return 'Rusak / Kritis';
  return 'Rusak / Perlu Servis';
}

function isItemGood(
  val?: string,
  kind: 'standard' | 'cleanliness' | 'body' | 'p3k' = 'standard'
): boolean {
  if (!val) return true;
  if (kind === 'p3k') return val === 'lengkap';
  return val === 'baik';
}

export const VehicleDailyInspectionView: React.FC<VehicleDailyInspectionViewProps> = ({
  currentUser,
  vehicles,
  inspections,
  onSaveInspection,
  onDeleteInspection,
  onUpdateVehicle,
  onSaveAuditLog,
  onAttemptRestrictedAction,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const todayWib = useMemo(() => getTodayWibDateString(), []);
  const currentMonthPrefix = useMemo(() => todayWib.slice(0, 7), [todayWib]);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (text: string) => {
    setToastMsg(text);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Delete & Detail & Admin Review Modals
  const [deleteInspTarget, setDeleteInspTarget] =
    useState<VehicleDailyInspection | null>(null);
  const [detailInspection, setDetailInspection] =
    useState<VehicleDailyInspection | null>(null);
  const [reviewInspection, setReviewInspection] =
    useState<VehicleDailyInspection | null>(null);
  const [adminReviewNotes, setAdminReviewNotes] = useState('');

  // History Filters (for Daily Monitoring & Excel Audit)
  const [periodPreset, setPeriodPreset] = useState<'all' | 'today' | 'month' | 'custom'>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [filterVehicleId, setFilterVehicleId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<
    'all' | 'laik_jalan' | 'perlu_perbaikan' | 'dilarang_digunakan'
  >('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal: Quick Auto-Fill Daily Check Form
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    vehicles[0]?.id || ''
  );
  const [shift, setShift] = useState(
    currentUser.shift || 'Non-Shift (Operasional)'
  );
  const [startKm, setStartKm] = useState<number>(0);
  const [fuelLevel, setFuelLevel] = useState('80%');

  // 10 Daily Check Component States (Simplified 3-state buttons: baik | kurang_baik | rusak)
  const [oilLevel, setOilLevel] = useState<TriLevel>('baik');
  const [brakesLevel, setBrakesLevel] = useState<TriLevel>('baik');
  const [tiresLevel, setTiresLevel] = useState<TriLevel>('baik');
  const [batteryLevelState, setBatteryLevelState] = useState<TriLevel>('baik');
  const [acLevel, setAcLevel] = useState<TriLevel>('baik');
  const [lightsLevel, setLightsLevel] = useState<TriLevel>('baik');
  const [hornLevel, setHornLevel] = useState<TriLevel>('baik');
  const [bodyLevel, setBodyLevel] = useState<TriLevel>('baik');
  const [cleanLevel, setCleanLevel] = useState<TriLevel>('baik');
  const [p3kLevel, setP3kLevel] = useState<TriLevel>('baik');

  const [damageNotes, setDamageNotes] = useState('');
  const [isSafetyHazard, setIsSafetyHazard] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');

  const applyAllGoodPreset = () => {
    setOilLevel('baik');
    setBrakesLevel('baik');
    setTiresLevel('baik');
    setBatteryLevelState('baik');
    setAcLevel('baik');
    setLightsLevel('baik');
    setHornLevel('baik');
    setBodyLevel('baik');
    setCleanLevel('baik');
    setP3kLevel('baik');
    setIsSafetyHazard(false);
  };

  const handleOpenForm = (defaultVehId?: string) => {
    const targetId = defaultVehId || vehicles[0]?.id || '';
    setSelectedVehicleId(targetId);
    const targetVeh = vehicles.find((v) => v.id === targetId);
    const initialKm =
      targetVeh?.currentOdometerKm ||
      parseInt((targetVeh?.lastOdometer || '0').replace(/[^0-9]/g, ''), 10) ||
      0;

    setShift(currentUser.shift || 'Non-Shift (Operasional)');
    setStartKm(initialKm);
    setFuelLevel(targetVeh?.fuelLevel || '80%');
    applyAllGoodPreset();
    setDamageNotes('');
    setPhotoUrl('');
    setIsFormModalOpen(true);
  };

  // Auto-generated summary of non-good components so Driver doesn't have to type manually
  const nonGoodItemsSummary = useMemo(() => {
    const items: { label: string; state: TriLevel }[] = [
      { label: 'Oli & Air Radiator', state: oilLevel },
      { label: 'Sistem Rem', state: brakesLevel },
      { label: 'Ban & Tekanan Angin', state: tiresLevel },
      { label: 'Aki & Kelistrikan', state: batteryLevelState },
      { label: 'AC Kabin', state: acLevel },
      { label: 'Lampu & Sein', state: lightsLevel },
      { label: 'Klakson & Wiper', state: hornLevel },
      { label: 'Bodi & Spion', state: bodyLevel },
      { label: 'Kebersihan Mobil', state: cleanLevel },
      { label: 'P3K & Alat Darurat', state: p3kLevel },
    ];
    const flagged = items.filter((i) => i.state !== 'baik');
    if (flagged.length === 0) return '';
    return flagged
      .map(
        (f) =>
          `${f.label} (${f.state === 'kurang_baik' ? 'Kurang Baik' : 'Rusak / Perlu Perbaikan'})`
      )
      .join(', ');
  }, [
    oilLevel,
    brakesLevel,
    tiresLevel,
    batteryLevelState,
    acLevel,
    lightsLevel,
    hornLevel,
    bodyLevel,
    cleanLevel,
    p3kLevel,
  ]);

  // Status cek masing-masing mobil untuk HARI INI
  const todayFleetCheckStatus = useMemo(() => {
    return vehicles.map((veh) => {
      const todayChecks = inspections.filter(
        (insp) => insp.vehicleId === veh.id && insp.inspectionDate === todayWib
      );
      const latestToday = todayChecks[0] || null;
      return {
        vehicle: veh,
        latestToday,
      };
    });
  }, [vehicles, inspections, todayWib]);

  const checkedTodayUnitCount = useMemo(
    () => todayFleetCheckStatus.filter((u) => Boolean(u.latestToday)).length,
    [todayFleetCheckStatus]
  );

  // Filtered daily history for table & Excel export
  const filteredInspections = useMemo(() => {
    return inspections.filter((insp) => {
      if (periodPreset === 'today' && insp.inspectionDate !== todayWib) {
        return false;
      }
      if (
        periodPreset === 'month' &&
        !(insp.inspectionDate || '').startsWith(currentMonthPrefix)
      ) {
        return false;
      }
      if (dateFrom && insp.inspectionDate < dateFrom) return false;
      if (dateTo && insp.inspectionDate > dateTo) return false;
      if (filterVehicleId !== 'all' && insp.vehicleId !== filterVehicleId) {
        return false;
      }
      if (filterStatus !== 'all' && insp.status !== filterStatus) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          (insp.plateNumber || '').toLowerCase().includes(q) ||
          (insp.vehicleName || '').toLowerCase().includes(q) ||
          (insp.driverName || '').toLowerCase().includes(q) ||
          (insp.driverNik || '').toLowerCase().includes(q) ||
          (insp.damageNotes || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    inspections,
    periodPreset,
    todayWib,
    currentMonthPrefix,
    dateFrom,
    dateTo,
    filterVehicleId,
    filterStatus,
    searchQuery,
  ]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const targetVeh = vehicles.find((v) => v.id === selectedVehicleId);
    if (!targetVeh) return;

    const mapStd = (
      lvl: TriLevel
    ): 'baik' | 'perlu_perhatian' | 'rusak' =>
      lvl === 'baik'
        ? 'baik'
        : lvl === 'kurang_baik'
        ? 'perlu_perhatian'
        : 'rusak';

    const tiresCondition = mapStd(tiresLevel);
    const brakesCondition = mapStd(brakesLevel);
    const lightsAndSignals = mapStd(lightsLevel);
    const horn = mapStd(hornLevel);
    const oilAndFluids = mapStd(oilLevel);
    const batteryCondition = mapStd(batteryLevelState);
    const acCondition = mapStd(acLevel);
    const cleanliness: VehicleDailyInspection['cleanliness'] =
      cleanLevel === 'baik'
        ? 'baik'
        : cleanLevel === 'kurang_baik'
        ? 'kotor'
        : 'sangat_kotor';
    const bodyCondition: VehicleDailyInspection['bodyCondition'] =
      bodyLevel === 'baik'
        ? 'baik'
        : bodyLevel === 'kurang_baik'
        ? 'ada_goresan'
        : 'penyok';
    const safetyAndP3k: VehicleDailyInspection['safetyAndP3k'] =
      p3kLevel === 'baik'
        ? 'lengkap'
        : p3kLevel === 'kurang_baik'
        ? 'kurang'
        : 'tidak_ada';

    const hasCriticalComponent =
      brakesLevel === 'rusak' || tiresLevel === 'rusak';
    const isCritical = isSafetyHazard || hasCriticalComponent;

    let inspectionStatus: VehicleDailyInspection['status'] = 'laik_jalan';
    if (isCritical) {
      inspectionStatus = 'dilarang_digunakan';
    } else if (nonGoodItemsSummary.length > 0 || damageNotes.trim().length > 0) {
      inspectionStatus = 'perlu_perbaikan';
    }

    const finalNotes = damageNotes.trim()
      ? nonGoodItemsSummary
        ? `${nonGoodItemsSummary}. Catatan: ${damageNotes.trim()}`
        : damageNotes.trim()
      : nonGoodItemsSummary
      ? `Temuan cek harian: ${nonGoodItemsSummary}`
      : 'Semua komponen dalam kondisi baik & siap operasional.';

    const timeNowWib = getCurrentWibTimeStr();
    const newInspection: VehicleDailyInspection = {
      id: `insp-${Date.now()}`,
      vehicleId: targetVeh.id,
      plateNumber: targetVeh.plateNumber,
      vehicleName: targetVeh.name,
      driverId: currentUser.id,
      driverName: currentUser.name,
      driverNik: currentUser.nik,
      inspectionDate: todayWib,
      inspectionTime: timeNowWib,
      shift,
      startKm,
      tiresCondition,
      brakesCondition,
      lightsAndSignals,
      horn,
      oilAndFluids,
      batteryCondition,
      acCondition,
      fuelLevel,
      cleanliness,
      bodyCondition,
      safetyAndP3k,
      damageNotes: finalNotes,
      isSafetyHazard: isCritical,
      photoUrl: photoUrl.trim() || undefined,
      status: inspectionStatus,
      createdAt: new Date().toISOString(),
    };

    onSaveInspection(newInspection);

    const safeKm =
      startKm > (targetVeh.currentOdometerKm || 0)
        ? startKm
        : targetVeh.currentOdometerKm || startKm;

    if (isCritical) {
      onUpdateVehicle({
        ...targetVeh,
        status: 'Perbaikan',
        hasSafetyIssue: true,
        safetyIssueNotes: finalNotes,
        currentOdometerKm: safeKm,
        lastOdometer: `${safeKm.toLocaleString('id-ID')} KM`,
        fuelLevel,
      });
    } else if (inspectionStatus === 'perlu_perbaikan') {
      onUpdateVehicle({
        ...targetVeh,
        hasSafetyIssue: false,
        safetyIssueNotes: finalNotes,
        currentOdometerKm: safeKm,
        lastOdometer: `${safeKm.toLocaleString('id-ID')} KM`,
        fuelLevel,
      });
    } else {
      onUpdateVehicle({
        ...targetVeh,
        currentOdometerKm: safeKm,
        lastOdometer: `${safeKm.toLocaleString('id-ID')} KM`,
        fuelLevel,
      });
    }

    const isDamage = inspectionStatus !== 'laik_jalan';
    onSaveAuditLog({
      id: `log-insp-${Date.now()}`,
      vehicleId: targetVeh.id,
      plateNumber: targetVeh.plateNumber,
      actionType: isDamage ? 'lapor_kerusakan' : 'inspeksi_harian',
      title: isCritical
        ? `Temuan Bahaya Cek Harian: ${targetVeh.plateNumber}`
        : isDamage
        ? `Catatan Cek Harian Mobil: ${targetVeh.plateNumber}`
        : `Cek Perawatan Harian Mobil (Semua Baik): ${targetVeh.plateNumber}`,
      description: `${currentUser.name} (${currentUser.nik}) mengisi cek harian ${targetVeh.plateNumber} pada KM ${startKm.toLocaleString('id-ID')}. ${finalNotes}`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
      attachmentUrl: photoUrl.trim() || undefined,
    });

    setIsFormModalOpen(false);
    showToast(
      `Data perawatan & pengecekan harian ${targetVeh.plateNumber} berhasil disimpan ke riwayat audit.`
    );
  };

  const handleResolveInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !reviewInspection) return;

    const targetVeh = vehicles.find((v) => v.id === reviewInspection.vehicleId);
    const updatedInsp: VehicleDailyInspection = {
      ...reviewInspection,
      reviewedByAdmin: true,
      adminNotes: adminReviewNotes.trim(),
      resolvedAt: new Date().toISOString(),
      status: 'laik_jalan',
    };

    onSaveInspection(updatedInsp);

    if (targetVeh) {
      onUpdateVehicle({
        ...targetVeh,
        status: targetVeh.status === 'Perbaikan' ? 'Tersedia' : targetVeh.status,
        hasSafetyIssue: false,
        safetyIssueNotes: undefined,
      });
    }

    onSaveAuditLog({
      id: `log-rel-${Date.now()}`,
      vehicleId: reviewInspection.vehicleId,
      plateNumber: reviewInspection.plateNumber,
      actionType: 'status_berubah',
      title: `Tindak Lanjut Cek Harian Selesai: ${reviewInspection.plateNumber}`,
      description: `Admin HRGA (${currentUser.name}) memverifikasi tindak lanjut pengecekan harian. Catatan: ${adminReviewNotes}`,
      userName: currentUser.name,
      userNik: currentUser.nik,
      userRole: currentUser.role,
      timestamp: new Date().toISOString(),
    });

    setReviewInspection(null);
    showToast(`Tindak lanjut kendaraan ${reviewInspection.plateNumber} berhasil diverifikasi.`);
  };

  // =========================================================================
  // EKSPOR KE FILE EXCEL (.XLSX) UNTUK KEBUTUHAN AUDIT
  // =========================================================================
  const handleExportAuditExcel = () => {
    if (filteredInspections.length === 0) {
      showToast('Tidak ada data riwayat pengecekan harian pada filter saat ini untuk diekspor.');
      return;
    }

    const detailRows = filteredInspections.map((insp, idx) => {
      const timeLabel =
        insp.inspectionTime ||
        (() => {
          try {
            return (
              new Intl.DateTimeFormat('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Jakarta',
              }).format(new Date(insp.createdAt)) + ' WIB'
            );
          } catch {
            return '-';
          }
        })();

      const statusText =
        insp.status === 'dilarang_digunakan'
          ? 'RUSAK / DILARANG JALAN'
          : insp.status === 'perlu_perbaikan'
          ? 'KURANG BAIK / PERLU CEK'
          : 'BAIK / LAIK JALAN';

      return {
        No: idx + 1,
        'Tanggal Cek': insp.inspectionDate,
        'Jam Input (WIB)': timeLabel,
        Shift: insp.shift || '-',
        'Nomor Polisi': insp.plateNumber,
        'Nama Kendaraan': insp.vehicleName,
        'Nama Pemeriksa (Driver)': insp.driverName,
        'NIK Pemeriksa': insp.driverNik || '-',
        'Odometer (KM)': insp.startKm,
        'Level BBM': insp.fuelLevel,
        'Kesimpulan Kondisi': statusText,
        '1. Oli & Radiator': formatStandardConditionLabel(insp.oilAndFluids),
        '2. Sistem Rem': formatStandardConditionLabel(insp.brakesCondition),
        '3. Ban & Angin': formatStandardConditionLabel(insp.tiresCondition),
        '4. Aki & Kelistrikan': formatStandardConditionLabel(insp.batteryCondition || 'baik'),
        '5. AC Kabin': formatStandardConditionLabel(insp.acCondition || 'baik'),
        '6. Lampu & Sein': formatStandardConditionLabel(insp.lightsAndSignals),
        '7. Klakson & Wiper': formatStandardConditionLabel(insp.horn),
        '8. Bodi & Spion': formatStandardConditionLabel(insp.bodyCondition, 'body'),
        '9. Kebersihan': formatStandardConditionLabel(insp.cleanliness, 'cleanliness'),
        '10. P3K & Alat Darurat': formatStandardConditionLabel(insp.safetyAndP3k, 'p3k'),
        'Catatan / Keterangan Temuan': insp.damageNotes || 'Semua kondisi baik',
        'Status Verifikasi HRGA': insp.resolvedAt
          ? 'Sudah Ditindaklanjuti HRGA'
          : insp.status === 'laik_jalan'
          ? 'OK - Normal'
          : 'Menunggu Tindak Lanjut',
        'Catatan Admin HRGA': insp.adminNotes || '-',
      };
    });

    const summaryRows = vehicles.map((veh, idx) => {
      const unitLogs = filteredInspections.filter((i) => i.vehicleId === veh.id);
      const goodCount = unitLogs.filter((i) => i.status === 'laik_jalan').length;
      const warnCount = unitLogs.filter((i) => i.status === 'perlu_perbaikan').length;
      const critCount = unitLogs.filter((i) => i.status === 'dilarang_digunakan').length;
      const latest = unitLogs[0];

      return {
        No: idx + 1,
        'Nomor Polisi': veh.plateNumber,
        'Nama Kendaraan': veh.name,
        'Total Hari Dicek': unitLogs.length,
        'Kondisi Baik': goodCount,
        'Kurang Baik / Perlu Cek': warnCount,
        'Rusak / Stop Operasi': critCount,
        'Tanggal Cek Terakhir': latest ? latest.inspectionDate : 'Belum Ada',
        'Pemeriksa Terakhir': latest ? latest.driverName : '-',
        'Odometer Terakhir (KM)': latest
          ? latest.startKm
          : veh.currentOdometerKm || 0,
      };
    });

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 5 },
      { wch: 14 },
      { wch: 15 },
      { wch: 22 },
      { wch: 14 },
      { wch: 22 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 24 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 16 },
      { wch: 18 },
      { wch: 18 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 42 },
      { wch: 24 },
      { wch: 34 },
    ];

    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [
      { wch: 5 },
      { wch: 15 },
      { wch: 24 },
      { wch: 16 },
      { wch: 14 },
      { wch: 22 },
      { wch: 20 },
      { wch: 20 },
      { wch: 22 },
      { wch: 22 },
    ];

    XLSX.utils.book_append_sheet(wb, wsDetail, 'Riwayat Cek Harian Mobil');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekap Audit Per Mobil');

    const periodSuffix =
      dateFrom || dateTo
        ? `${dateFrom || 'Awal'}_sd_${dateTo || todayWib}`
        : periodPreset === 'today'
        ? todayWib
        : periodPreset === 'month'
        ? currentMonthPrefix
        : `Per_${todayWib}`;

    XLSX.writeFile(
      wb,
      `Audit_Perawatan_Harian_Mobil_PT_Seikou_${periodSuffix}.xlsx`
    );

    showToast(
      `Berhasil mengekspor ${filteredInspections.length} riwayat pengecekan harian ke file Excel (.xlsx) untuk audit.`
    );
  };

  const checklistDefinitions: {
    id: string;
    number: number;
    title: string;
    subtitle: string;
    value: TriLevel;
    onChange: (val: TriLevel) => void;
  }[] = [
    {
      id: 'oil',
      number: 1,
      title: 'Oli Mesin, Air Radiator & Air Wiper',
      subtitle: 'Volume cukup, tidak ada rembesan bocor',
      value: oilLevel,
      onChange: setOilLevel,
    },
    {
      id: 'brakes',
      number: 2,
      title: 'Sistem Rem Utama & Rem Tangan',
      subtitle: 'Pengereman pakem & minyak rem aman',
      value: brakesLevel,
      onChange: setBrakesLevel,
    },
    {
      id: 'tires',
      number: 3,
      title: 'Kondisi Ban & Tekanan Angin (4 Roda + Serep)',
      subtitle: 'Tekanan angin standar & alur ban layak',
      value: tiresLevel,
      onChange: setTiresLevel,
    },
    {
      id: 'battery',
      number: 4,
      title: 'Aki, Starter Mesin & Kelistrikan',
      subtitle: 'Starter sekali nyala & indikator normal',
      value: batteryLevelState,
      onChange: setBatteryLevelState,
    },
    {
      id: 'ac',
      number: 5,
      title: 'AC & Pendingin Kabin',
      subtitle: 'Hembusan dingin normal & tidak berbau',
      value: acLevel,
      onChange: setAcLevel,
    },
    {
      id: 'lights',
      number: 6,
      title: 'Lampu Utama, Lampu Sein & Lampu Rem',
      subtitle: 'Seluruh lampu menyala terang & berfungsi',
      value: lightsLevel,
      onChange: setLightsLevel,
    },
    {
      id: 'horn',
      number: 7,
      title: 'Klakson & Karet Wiper Kaca',
      subtitle: 'Klakson nyaring & sapuan wiper bersih',
      value: hornLevel,
      onChange: setHornLevel,
    },
    {
      id: 'body',
      number: 8,
      title: 'Kondisi Bodi, Kaca & Spion',
      subtitle: 'Tidak ada penyok baru atau spion retak',
      value: bodyLevel,
      onChange: setBodyLevel,
    },
    {
      id: 'clean',
      number: 9,
      title: 'Kebersihan Interior & Eksterior Mobil',
      subtitle: 'Kabin rapi, bebas sampah & bodi bersih',
      value: cleanLevel,
      onChange: setCleanLevel,
    },
    {
      id: 'p3k',
      number: 10,
      title: 'Kotak P3K, Segitiga Pengaman & Dongkrak',
      subtitle: 'Alat darurat lengkap tersimpan di bagasi',
      value: p3kLevel,
      onChange: setP3kLevel,
    },
  ];

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Utama & Tombol Isi Otomatis / Ekspor Excel Audit */}
      <div className="bg-[#0B2545] text-white p-5 sm:p-6 rounded-2xl shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
            Perawatan &amp; Pengecekan Harian Armada (Audit K3 / HRGA)
          </div>
          <h2 className="font-bold text-lg sm:text-xl mt-0.5">
            Cek Harian Kondisi Mobil &amp; Riwayat Audit
          </h2>
          <p className="text-xs text-sky-100/90 mt-1 max-w-2xl leading-relaxed">
            Driver cukup memilih mobil lalu klik kondisi (otomatis terisi{' '}
            <strong>Baik</strong>, atau tandai <strong>Kurang Baik</strong> /{' '}
            <strong>Rusak</strong> jika ada temuan). Seluruh pengisian tersimpan menjadi
            histori harian dan siap diekspor ke <strong>File Excel (.xlsx)</strong> untuk
            kebutuhan audit kapan saja.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportAuditExcel}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center space-x-2"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
            <span>Ekspor File Excel (.xlsx)</span>
          </button>

          {vehicles.length > 0 && (
            <button
              type="button"
              onClick={() => handleOpenForm()}
              className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center space-x-2"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>+ Isi Cek Harian Mobil</span>
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan Status Cek Mobil HARI INI (Klik 1x pada unit untuk langsung cek) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Status Pengecekan Armada Hari Ini ({formatDateWIB(todayWib)})
            </h3>
            <p className="text-xs text-slate-500">
              <strong>{checkedTodayUnitCount}</strong> dari{' '}
              <strong>{vehicles.length}</strong> unit mobil sudah dicek hari ini. Klik
              kartu mobil untuk langsung mengisi cek harian otomatis.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {todayFleetCheckStatus.map(({ vehicle, latestToday }) => {
            const isChecked = Boolean(latestToday);
            const hasIssue =
              latestToday && latestToday.status !== 'laik_jalan';

            return (
              <div
                key={vehicle.id}
                className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                  !isChecked
                    ? 'bg-slate-50/80 border-slate-200 hover:border-[#0B2545]/40'
                    : hasIssue
                    ? 'bg-amber-50/60 border-amber-200'
                    : 'bg-emerald-50/50 border-emerald-200'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-xs text-[#0B2545]">
                        {vehicle.plateNumber}
                      </div>
                      <div className="text-xs font-semibold text-slate-700">
                        {vehicle.name}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        !isChecked
                          ? 'text-slate-500'
                          : hasIssue
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {!isChecked
                        ? 'Belum Dicek'
                        : hasIssue
                        ? 'Ada Catatan'
                        : 'Sudah Baik'}
                    </span>
                  </div>

                  {latestToday ? (
                    <div className="mt-2 text-[11px] text-slate-600 space-y-0.5">
                      <div>
                        Oleh: <strong>{latestToday.driverName}</strong>
                      </div>
                      <div className="text-slate-500 font-mono">
                        KM {latestToday.startKm.toLocaleString('id-ID')} &middot; BBM{' '}
                        {latestToday.fuelLevel}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 text-[11px] text-slate-400">
                      Belum ada laporan cek kondisi hari ini.
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenForm(vehicle.id)}
                  className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    !isChecked
                      ? 'bg-[#0B2545] text-white hover:bg-[#071930]'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {!isChecked ? 'Cek Mobil Ini (Isi Otomatis)' : 'Isi Cek Ulang'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Peringatan Kritis jika ada kendaraan dilarang digunakan */}
      {inspections
        .filter(
          (i) =>
            (i.isSafetyHazard || i.status === 'dilarang_digunakan') &&
            !i.resolvedAt
        )
        .map((crit) => (
          <div
            key={crit.id}
            className="bg-rose-50 border border-rose-300 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-rose-600 rounded-xl text-white shrink-0 mt-0.5">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-rose-950 uppercase tracking-wide">
                  {crit.plateNumber} &middot; PERINGATAN KESELAMATAN: PERLU PERBAIKAN SEGERA
                </div>
                <p className="text-xs text-rose-800 font-medium mt-1">
                   Pemeriksa ({crit.driverName}): &ldquo;
                  {crit.damageNotes || 'Kerusakan komponen vital rem / ban'}
                  &rdquo;
                </p>
                <div className="text-[11px] text-rose-700 mt-1">
                  Dilaporkan: {formatDateTimeWIB(crit.createdAt)}
                </div>
              </div>
            </div>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setReviewInspection(crit);
                  setAdminReviewNotes(
                    'Kendaraan telah diperiksa teknisi/bengkel, komponen telah diperbaiki dan dinyatakan aman beroperasi.'
                  );
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 self-end md:self-center"
              >
                Verifikasi Selesai Diperbaiki
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onAttemptRestrictedAction) {
                    onAttemptRestrictedAction(
                      'approve_inspection',
                      `Membuka Blokir Keselamatan Kendaraan ${crit.plateNumber}`,
                      crit.vehicleId,
                      crit.plateNumber
                    );
                  }
                }}
                className="px-3 py-2 rounded-xl bg-white text-rose-800 border border-rose-200 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer shrink-0 self-end md:self-center"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Menunggu Verifikasi Admin HRGA</span>
              </button>
            )}
          </div>
        ))}

      {/* Filter & Tabel History Harian (Siap Ekspor Excel Audit) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/80 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900">
                Riwayat Harian Perawatan &amp; Pengecekan Mobil ({filteredInspections.length} Data)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Filter berdasarkan tanggal, unit mobil, atau kondisi lalu klik{' '}
                <strong>Ekspor Excel Audit</strong> untuk mengunduh laporan resmi.
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportAuditExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center space-x-1.5 self-start lg:self-auto shadow-xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor Excel Audit ({filteredInspections.length} Baris)</span>
            </button>
          </div>

          {/* Baris Filter Audit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setPeriodPreset('all');
                  setDateFrom('');
                  setDateTo('');
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  periodPreset === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeriodPreset('today');
                  setDateFrom('');
                  setDateTo('');
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  periodPreset === 'today'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => {
                  setPeriodPreset('month');
                  setDateFrom('');
                  setDateTo('');
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  periodPreset === 'month'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bulan Ini
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPeriodPreset('custom');
                }}
                title="Dari Tanggal"
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
              />
              <span className="text-xs text-slate-400">-</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPeriodPreset('custom');
                }}
                title="Sampai Tanggal"
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
              />
            </div>

            <select
              value={filterVehicleId}
              onChange={(e) => setFilterVehicleId(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
            >
              <option value="all">Semua Unit Mobil ({vehicles.length})</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber} - {v.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(
                  e.target.value as
                    | 'all'
                    | 'laik_jalan'
                    | 'perlu_perbaikan'
                    | 'dilarang_digunakan'
                )
              }
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
            >
              <option value="all">Semua Kondisi</option>
              <option value="laik_jalan">Semua Baik (Laik Jalan)</option>
              <option value="perlu_perbaikan">Ada Kurang Baik / Perlu Cek</option>
              <option value="dilarang_digunakan">Rusak / Dilarang Jalan</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari driver, nopol, catatan..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold text-[11px]">
                <th className="p-3.5">Tanggal &amp; Jam</th>
                <th className="p-3.5">Unit Mobil</th>
                <th className="p-3.5">Driver Pemeriksa</th>
                <th className="p-3.5">KM &amp; BBM</th>
                <th className="p-3.5">Ringkasan Cek 10 Komponen</th>
                <th className="p-3.5">Status Kondisi</th>
                <th className="p-3.5 text-right">Rincian &amp; Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInspections.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Belum ada riwayat pengecekan harian pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredInspections.map((insp) => {
                  const checks = [
                    { name: 'Oli/Radiator', ok: isItemGood(insp.oilAndFluids) },
                    { name: 'Rem', ok: isItemGood(insp.brakesCondition) },
                    { name: 'Ban', ok: isItemGood(insp.tiresCondition) },
                    { name: 'Aki', ok: isItemGood(insp.batteryCondition || 'baik') },
                    { name: 'AC', ok: isItemGood(insp.acCondition || 'baik') },
                    { name: 'Lampu', ok: isItemGood(insp.lightsAndSignals) },
                    { name: 'Klakson/Wiper', ok: isItemGood(insp.horn) },
                    { name: 'Bodi', ok: isItemGood(insp.bodyCondition, 'body') },
                    { name: 'Kebersihan', ok: isItemGood(insp.cleanliness, 'cleanliness') },
                    { name: 'P3K', ok: isItemGood(insp.safetyAndP3k, 'p3k') },
                  ];
                  const okCount = checks.filter((c) => c.ok).length;
                  const nonOkNames = checks
                    .filter((c) => !c.ok)
                    .map((c) => c.name);

                  return (
                    <tr
                      key={insp.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-bold text-slate-800 block">
                          {formatDateWIB(insp.inspectionDate)}
                        </span>
                        <span className="text-[11px] text-slate-500 block font-mono">
                          {insp.inspectionTime || '-'} &middot; {insp.shift}
                        </span>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-mono font-bold text-[#0B2545] block">
                          {insp.plateNumber}
                        </span>
                        <span className="text-xs text-slate-600 block mt-0.5">
                          {insp.vehicleName}
                        </span>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">
                          {insp.driverName}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          NIK: {insp.driverNik || '-'}
                        </span>
                      </td>

                      <td className="p-3.5 font-mono whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">
                          {insp.startKm.toLocaleString('id-ID')} KM
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          BBM: {insp.fuelLevel}
                        </span>
                      </td>

                      <td className="p-3.5">
                        <div className="text-xs font-semibold text-slate-800">
                          {okCount}/10 Komponen Baik
                          {nonOkNames.length > 0 && (
                            <span className="text-amber-700 font-medium">
                              {' '}
                              &middot; Perhatian: {nonOkNames.join(', ')}
                            </span>
                          )}
                        </div>
                        {insp.damageNotes && (
                          <p className="text-[11px] text-slate-500 mt-0.5 max-w-md line-clamp-2">
                            {insp.damageNotes}
                          </p>
                        )}
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            insp.status === 'dilarang_digunakan'
                              ? 'text-rose-700'
                              : insp.status === 'perlu_perbaikan'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {insp.status === 'dilarang_digunakan'
                            ? 'Rusak / Stop'
                            : insp.status === 'perlu_perbaikan'
                            ? 'Kurang Baik / Cek'
                            : 'Semua Baik'}
                        </span>
                        {insp.resolvedAt && (
                          <span className="text-[10px] text-emerald-700 block mt-0.5 font-semibold">
                            Diverifikasi HRGA
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailInspection(insp)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center space-x-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail</span>
                          </button>

                          {insp.photoUrl && (
                            <button
                              type="button"
                              onClick={() => openMediaInNewTab(insp.photoUrl)}
                              className="inline-flex items-center space-x-1 px-2 py-1.5 rounded-lg bg-sky-50 text-xs text-sky-700 hover:bg-sky-100 font-semibold cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Foto</span>
                            </button>
                          )}

                          {isAdmin &&
                            (insp.status === 'dilarang_digunakan' ||
                              insp.status === 'perlu_perbaikan') &&
                            !insp.resolvedAt && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewInspection(insp);
                                  setAdminReviewNotes(
                                    'Komponen yang kurang baik telah dicek/diperbaiki dan mobil siap operasional kembali.'
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold transition-colors cursor-pointer"
                              >
                                Verifikasi
                              </button>
                            )}

                          {isAdmin && onDeleteInspection && (
                            <button
                              type="button"
                              onClick={() => setDeleteInspTarget(insp)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-600 text-slate-500 hover:text-white transition-colors cursor-pointer"
                              title="Hapus Catatan Cek Harian (Khusus Admin HRGA)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================================================
          MODAL FORMULIR ISI OTOMATIS PERAWATAN & PENGECEKAN HARIAN MOBIL
         ===================================================================== */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="p-2.5 rounded-xl bg-[#0B2545] text-white">
                  <ClipboardCheck className="w-5 h-5 text-sky-300" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Form Cek &amp; Perawatan Harian Mobil (Isi Otomatis)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pemeriksa: <strong>{currentUser.name}</strong> ({currentUser.nik}) &middot;{' '}
                    {formatDateWIB(todayWib)} &middot; Jam Sistem Otomatis
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-4">
              {/* Baris Pilih Mobil, KM Otomatis, BBM */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pilih Unit Mobil*
                  </label>
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => {
                      setSelectedVehicleId(e.target.value);
                      const targetVeh = vehicles.find(
                        (v) => v.id === e.target.value
                      );
                      if (targetVeh) {
                        setStartKm(
                          targetVeh.currentOdometerKm ||
                            parseInt(
                              (targetVeh.lastOdometer || '0').replace(
                                /[^0-9]/g,
                                ''
                              ),
                              10
                            ) ||
                            0
                        );
                        setFuelLevel(targetVeh.fuelLevel || '80%');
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
                    Kilometer Saat Cek (KM)*
                  </label>
                  <input
                    type="number"
                    value={startKm}
                    onChange={(e) => setStartKm(parseInt(e.target.value, 10) || 0)}
                    required
                    min={0}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Posisi BBM Saat Ini*
                  </label>
                  <select
                    value={fuelLevel}
                    onChange={(e) => setFuelLevel(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  >
                    <option value="100% (Full)">100% (Full)</option>
                    <option value="80%">80%</option>
                    <option value="60%">60%</option>
                    <option value="50% (Setengah)">50% (Setengah)</option>
                    <option value="40%">40%</option>
                    <option value="25% (Perlu Isi)">25% (Perlu Isi)</option>
                    <option value="Kritis (Menipis)">Kritis (Menipis)</option>
                  </select>
                </div>
              </div>

              {/* Tombol Isi Otomatis 1-Klik + Daftar 10 Komponen */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      10 Poin Cek Harian (Otomatis Terisi &ldquo;Baik&rdquo;)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Jika ada komponen yang kurang normal, tinggal klik tombol{' '}
                      <strong>Kurang Baik</strong> atau <strong>Rusak</strong> pada barisnya.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={applyAllGoodPreset}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center space-x-1.5 shrink-0 self-start sm:self-auto"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Set Semua: Baik</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {checklistDefinitions.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 sm:px-3.5 sm:py-2.5 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800">
                          {item.number}. {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.subtitle}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => item.onChange('baik')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                            item.value === 'baik'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          Baik
                        </button>
                        <button
                          type="button"
                          onClick={() => item.onChange('kurang_baik')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                            item.value === 'kurang_baik'
                              ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700'
                          }`}
                        >
                          Kurang Baik
                        </button>
                        <button
                          type="button"
                          onClick={() => item.onChange('rusak')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                            item.value === 'rusak'
                              ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700'
                          }`}
                        >
                          Rusak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ringkasan Otomatis Keterangan */}
              {nonGoodItemsSummary ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Ringkasan Otomatis (Akan Tercatat di Laporan Audit):
                    </div>
                    <div className="mt-0.5">{nonGoodItemsSummary}</div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Seluruh 10 poin pengecekan berstatus <strong>Baik</strong>. Tinggal
                    klik <strong>Simpan Cek Harian</strong> di bawah.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Catatan Tambahan Driver (Opsional)
                  </label>
                  <textarea
                    value={damageNotes}
                    onChange={(e) => setDamageNotes(e.target.value)}
                    rows={2}
                    placeholder="Kosongkan jika tidak ada tambahan (keterangan sudah terisi otomatis)..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div>
                  <FileUploadField
                    label="Foto Kondisi / Bukti Cek (Opsional)"
                    value={photoUrl}
                    onChange={setPhotoUrl}
                    placeholder="Unggah foto jika ada temuan kerusakan..."
                  />
                </div>
              </div>

              {(brakesLevel === 'rusak' ||
                tiresLevel === 'rusak' ||
                oilLevel === 'rusak' ||
                isSafetyHazard) && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-2xl">
                  <label className="flex items-start space-x-2 text-xs font-bold text-rose-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        isSafetyHazard ||
                        brakesLevel === 'rusak' ||
                        tiresLevel === 'rusak'
                      }
                      onChange={(e) => setIsSafetyHazard(e.target.checked)}
                      className="mt-0.5 rounded text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                    />
                    <span>
                      Kerusakan Membahayakan Keselamatan — Tandai kendaraan agar tidak
                      digunakan sampai diperbaiki &amp; diverifikasi Admin HRGA
                    </span>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#0B2545] text-white hover:bg-[#071930] shadow-sm transition-all cursor-pointer"
                >
                  Simpan Cek Harian Mobil
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail 10 Komponen untuk Audit */}
      {detailInspection && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <Car className="w-5 h-5 text-[#0B2545]" />
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Lembar Audit Cek Harian: {detailInspection.plateNumber}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {detailInspection.vehicleName} &middot;{' '}
                    {formatDateWIB(detailInspection.inspectionDate)}{' '}
                    {detailInspection.inspectionTime || ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailInspection(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Driver Pemeriksa</span>
                  <strong className="text-slate-900">
                    {detailInspection.driverName} ({detailInspection.driverNik || '-'})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">KM &amp; Posisi BBM</span>
                  <strong className="text-slate-900 font-mono">
                    {detailInspection.startKm.toLocaleString('id-ID')} KM &middot;{' '}
                    {detailInspection.fuelLevel}
                  </strong>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {[
                  {
                    label: '1. Oli Mesin, Air Radiator & Wiper',
                    val: formatStandardConditionLabel(detailInspection.oilAndFluids),
                    ok: isItemGood(detailInspection.oilAndFluids),
                  },
                  {
                    label: '2. Sistem Rem Utama & Rem Tangan',
                    val: formatStandardConditionLabel(detailInspection.brakesCondition),
                    ok: isItemGood(detailInspection.brakesCondition),
                  },
                  {
                    label: '3. Kondisi Ban & Tekanan Angin',
                    val: formatStandardConditionLabel(detailInspection.tiresCondition),
                    ok: isItemGood(detailInspection.tiresCondition),
                  },
                  {
                    label: '4. Aki, Starter & Kelistrikan',
                    val: formatStandardConditionLabel(
                      detailInspection.batteryCondition || 'baik'
                    ),
                    ok: isItemGood(detailInspection.batteryCondition || 'baik'),
                  },
                  {
                    label: '5. AC & Pendingin Kabin',
                    val: formatStandardConditionLabel(
                      detailInspection.acCondition || 'baik'
                    ),
                    ok: isItemGood(detailInspection.acCondition || 'baik'),
                  },
                  {
                    label: '6. Lampu Utama, Sein & Rem',
                    val: formatStandardConditionLabel(detailInspection.lightsAndSignals),
                    ok: isItemGood(detailInspection.lightsAndSignals),
                  },
                  {
                    label: '7. Klakson & Wiper Kaca',
                    val: formatStandardConditionLabel(detailInspection.horn),
                    ok: isItemGood(detailInspection.horn),
                  },
                  {
                    label: '8. Kondisi Bodi, Kaca & Spion',
                    val: formatStandardConditionLabel(
                      detailInspection.bodyCondition,
                      'body'
                    ),
                    ok: isItemGood(detailInspection.bodyCondition, 'body'),
                  },
                  {
                    label: '9. Kebersihan Interior & Eksterior',
                    val: formatStandardConditionLabel(
                      detailInspection.cleanliness,
                      'cleanliness'
                    ),
                    ok: isItemGood(detailInspection.cleanliness, 'cleanliness'),
                  },
                  {
                    label: '10. P3K, Segitiga & Dongkrak',
                    val: formatStandardConditionLabel(
                      detailInspection.safetyAndP3k,
                      'p3k'
                    ),
                    ok: isItemGood(detailInspection.safetyAndP3k, 'p3k'),
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="px-3.5 py-2 flex items-center justify-between bg-white"
                  >
                    <span className="text-slate-700 font-medium">{row.label}</span>
                    <span
                      className={`font-bold ${
                        row.ok ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {row.val}
                    </span>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 block mb-0.5">
                  Catatan / Keterangan Pemeriksaan:
                </span>
                <p className="font-medium text-slate-800">
                  {detailInspection.damageNotes || 'Semua komponen baik.'}
                </p>
                {detailInspection.adminNotes && (
                  <p className="mt-2 pt-2 border-t border-slate-200 text-emerald-800 font-semibold">
                    Verifikasi Admin HRGA: {detailInspection.adminNotes}
                  </p>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setDetailInspection(null)}
                  className="px-4 py-2 rounded-xl bg-[#0B2545] text-white font-bold text-xs cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Admin Review & Release Vehicle */}
      {reviewInspection && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                Verifikasi Tindak Lanjut Cek Harian
              </h3>
              <button
                type="button"
                onClick={() => setReviewInspection(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResolveInspection} className="mt-4 space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <div className="font-bold text-slate-800">
                  {reviewInspection.plateNumber} - {reviewInspection.vehicleName}
                </div>
                <div className="text-slate-500 mt-0.5">
                  Dilaporkan oleh: {reviewInspection.driverName}
                </div>
                <div className="text-amber-800 font-semibold mt-1">
                  Temuan: &ldquo;{reviewInspection.damageNotes}&rdquo;
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Verifikasi Admin HRGA*
                </label>
                <textarea
                  value={adminReviewNotes}
                  onChange={(e) => setAdminReviewNotes(e.target.value)}
                  rows={3}
                  required
                  placeholder="Jelaskan tindak lanjut perbaikan atau pengecekan yang telah dilakukan..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewInspection(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs transition-all cursor-pointer"
                >
                  Simpan Verifikasi Aman
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAdmin && onDeleteInspection && (
        <PasswordConfirmDeleteModal
          isOpen={Boolean(deleteInspTarget)}
          onClose={() => setDeleteInspTarget(null)}
          currentUser={currentUser}
          entityCategory="Catatan Cek Perawatan Harian Mobil"
          itemTitle={
            deleteInspTarget
              ? `${deleteInspTarget.plateNumber} — ${deleteInspTarget.driverName} (${formatDateWIB(
                  deleteInspTarget.inspectionDate
                )})`
              : ''
          }
          warningDetails="Catatan riwayat pengecekan harian kendaraan ini akan dihapus permanen."
          onConfirm={() => {
            if (!deleteInspTarget || !onDeleteInspection) return;
            onDeleteInspection(deleteInspTarget.id);
            onSaveAuditLog({
              id: `log-delinsp-${Date.now()}`,
              vehicleId: deleteInspTarget.vehicleId,
              plateNumber: deleteInspTarget.plateNumber,
              actionType: 'hapus_data',
              title: `Penghapusan Catatan Cek Harian: ${deleteInspTarget.plateNumber}`,
              description: `Catatan cek harian tanggal ${deleteInspTarget.inspectionDate} (${deleteInspTarget.driverName}) dihapus oleh Admin ${currentUser.name}.`,
              userName: currentUser.name,
              userNik: currentUser.nik,
              userRole: currentUser.role,
              timestamp: new Date().toISOString(),
            });
          }}
        />
      )}
    </div>
  );
};
