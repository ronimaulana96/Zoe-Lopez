import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  User,
  HydrantCheckSheet,
  HydrantActivityItem,
  HydrantCellStatus,
  DEFAULT_HYDRANT_ACTIVITIES,
  AparUnit,
  AparInspectionRecord,
  AparInspectionChecks,
} from '../../types';
import {
  subscribeHydrantActivities,
  saveHydrantActivitiesToDb,
  subscribeHydrantSheets,
  saveHydrantSheetToDb,
  deleteHydrantSheetFromDb,
  subscribeAparUnits,
  saveAparUnitToDb,
  deleteAparUnitFromDb,
  subscribeAparChecks,
  saveAparCheckToDb,
  deleteAparCheckFromDb,
} from '../../services/aparHydrantSync';
import { SignatureParafPad } from '../SignatureParafPad';
import { FileUploadField } from '../vehicle/FileUploadField';
import { hasAparHydrantAccess } from '../../utils/userUtils';
import * as XLSX from 'xlsx';
import {
  Flame,
  Droplets,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Printer,
  FileSpreadsheet,
  Save,
  Plus,
  Edit3,
  Trash2,
  RotateCcw,
  Calendar,
  Check,
  X,
  ClipboardCheck,
  Archive,
  Search,
  Camera,
  UserCheck,
  Sparkles,
  QrCode,
  Download,
  Copy,
  ExternalLink,
  MapPin,
} from 'lucide-react';
import QRCode from 'qrcode';

interface AparHydrantModuleProps {
  currentUser: User;
  allUsers: User[];
  departments?: string[];
  onOpenAuditorPreview?: (month?: string, loc?: string) => void;
}

const DEFAULT_APAR_CHECKS: AparInspectionChecks = {
  pressureGauge: true,
  pinAndSeal: true,
  hoseAndNozzle: true,
  cylinderAndLabel: true,
  accessAndSign: true,
  powderShaken: true,
};

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getDaysInYearMonth(ym: string): number {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  return new Date(y, m, 0).getDate();
}

function isWeekendDay(ym: string, day: number): boolean {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const dow = new Date(y, m, day).getDay();
  return dow === 0 || dow === 6;
}

function formatMonthIndo(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  try {
    return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return ym;
  }
}

function cycleHydrantStatus(cur?: HydrantCellStatus): HydrantCellStatus {
  if (!cur) return 'ok';
  if (cur === 'ok') return 'issue';
  if (cur === 'issue') return 'na';
  return '';
}

export const AparHydrantModule: React.FC<AparHydrantModuleProps> = ({
  currentUser,
  allUsers,
  departments = [],
  onOpenAuditorPreview,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const canAccessAparHydrant = hasAparHydrantAccess(currentUser);
  const [activeSubTab, setActiveSubTab] = useState<'hydrant' | 'apar' | 'master'>('hydrant');

  // Data state synced with Google Sheets & Drive
  const [hydrantActivities, setHydrantActivities] = useState<HydrantActivityItem[]>(
    DEFAULT_HYDRANT_ACTIVITIES
  );
  const [hydrantSheets, setHydrantSheets] = useState<HydrantCheckSheet[]>([]);
  const [aparUnits, setAparUnits] = useState<AparUnit[]>([]);
  const [aparChecks, setAparChecks] = useState<AparInspectionRecord[]>([]);

  useEffect(() => {
    const unsubAct = subscribeHydrantActivities(setHydrantActivities);
    const unsubSheets = subscribeHydrantSheets(setHydrantSheets);
    const unsubUnits = subscribeAparUnits(setAparUnits);
    const unsubChecks = subscribeAparChecks(setAparChecks);
    return () => {
      unsubAct();
      unsubSheets();
      unsubUnits();
      unsubChecks();
    };
  }, []);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const effectiveDepts = useMemo(() => {
    const base = [
      'Departemen Automotive',
      'Departemen Non Automotive',
      'Departemen QA/MTC',
      'Departemen PPIC/WH',
      'Departemen HRGA',
    ];
    return Array.from(new Set([...base, ...departments])).sort();
  }, [departments]);

  // =========================================================================
  // TAB 1: CHECK SHEET HYDRANT STATE
  // =========================================================================
  const [selectedHydrantMonth, setSelectedHydrantMonth] = useState<string>(() =>
    getCurrentYearMonth()
  );
  const [quickFillDay, setQuickFillDay] = useState<number>(() => new Date().getDate());
  const [draftSheet, setDraftSheet] = useState<HydrantCheckSheet>(() => ({
    id: `hydrant-${getCurrentYearMonth()}`,
    month: getCurrentYearMonth(),
    petugasName: currentUser.name,
    pemeriksaName: 'Yatno',
    departmentLabel: 'P2K3 - HRGA DEPT',
    activities: DEFAULT_HYDRANT_ACTIVITIES,
    entries: {},
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
  const [hasUnsavedHydrantChanges, setHasUnsavedHydrantChanges] = useState(false);
  const [isSavingHydrant, setIsSavingHydrant] = useState(false);
  const [isPrintHydrantOpen, setIsPrintHydrantOpen] = useState(false);
  const [isQrHydrantOpen, setIsQrHydrantOpen] = useState(false);
  const [qrMode, setQrMode] = useState<'permanent' | 'month'>('permanent');
  const [qrLocationLabel, setQrLocationLabel] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('seikou_hydrant_qr_location') ||
        'Area Pompa Hydrant Utama — Pabrik PT Seikou Seat Cover'
      );
    } catch {
      return 'Area Pompa Hydrant Utama — Pabrik PT Seikou Seat Cover';
    }
  });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [hydrantMediaError, setHydrantMediaError] = useState<string | null>(null);
  const hydrantMediaSectionRef = useRef<HTMLDivElement | null>(null);

  const hydrantQrTargetUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams();
    params.set('scan', 'hydrant');
    if (qrMode === 'month' && selectedHydrantMonth) {
      params.set('month', selectedHydrantMonth);
    }
    if (qrLocationLabel.trim()) {
      params.set('loc', qrLocationLabel.trim());
    }
    return `${origin}/?${params.toString()}`;
  }, [qrMode, selectedHydrantMonth, qrLocationLabel]);

  useEffect(() => {
    if (!isQrHydrantOpen) return;
    let cancelled = false;
    QRCode.toDataURL(hydrantQrTargetUrl, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0B2545',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [isQrHydrantOpen, hydrantQrTargetUrl]);

  const getHydrantMediaList = (sheet: HydrantCheckSheet): string[] => {
    if (Array.isArray(sheet.mediaUrls) && sheet.mediaUrls.length > 0) {
      return sheet.mediaUrls.filter((u) => typeof u === 'string' && u.trim() !== '');
    }
    if (sheet.photoUrl && sheet.photoUrl.trim() !== '') {
      return [sheet.photoUrl.trim()];
    }
    return [];
  };

  // Sync draftSheet when selectedHydrantMonth or hydrantSheets/hydrantActivities change (unless actively editing unsaved changes)
  useEffect(() => {
    if (hasUnsavedHydrantChanges) return;
    const existing = hydrantSheets.find((s) => s.month === selectedHydrantMonth);
    if (existing) {
      setDraftSheet({
        ...existing,
        activities:
          existing.activities && existing.activities.length > 0
            ? existing.activities
            : hydrantActivities,
      });
    } else {
      setDraftSheet({
        id: `hydrant-${selectedHydrantMonth}`,
        month: selectedHydrantMonth,
        petugasName: currentUser.name,
        pemeriksaName: 'Yatno',
        departmentLabel: 'P2K3 - HRGA DEPT',
        activities: hydrantActivities,
        entries: {},
        notes: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }, [selectedHydrantMonth, hydrantSheets, hydrantActivities, currentUser.name, hasUnsavedHydrantChanges]);

  const handleSelectHydrantMonth = (ym: string) => {
    if (!ym) return;
    setHasUnsavedHydrantChanges(false);
    setHydrantMediaError(null);
    setSelectedHydrantMonth(ym);
    const maxDays = getDaysInYearMonth(ym);
    if (quickFillDay > maxDays) setQuickFillDay(maxDays);
  };

  const daysInSelectedMonth = useMemo(
    () => getDaysInYearMonth(selectedHydrantMonth),
    [selectedHydrantMonth]
  );

  const dayNumbers = useMemo(
    () => Array.from({ length: daysInSelectedMonth }, (_, i) => i + 1),
    [daysInSelectedMonth]
  );

  const activeHydrantActivities = useMemo(() => {
    return draftSheet.activities && draftSheet.activities.length > 0
      ? draftSheet.activities
      : hydrantActivities;
  }, [draftSheet.activities, hydrantActivities]);

  const handleToggleHydrantCell = (activityId: string, day: number) => {
    const dayKey = String(day);
    setHasUnsavedHydrantChanges(true);
    setDraftSheet((prev) => {
      const actEntries = prev.entries[activityId] || {};
      const nextStatus = cycleHydrantStatus(actEntries[dayKey]);
      return {
        ...prev,
        entries: {
          ...prev.entries,
          [activityId]: {
            ...actEntries,
            [dayKey]: nextStatus,
          },
        },
      };
    });
  };

  const handleQuickMarkDay = (mode: 'weekly' | 'all' | 'clear') => {
    const dayKey = String(Math.min(Math.max(1, quickFillDay), daysInSelectedMonth));
    setHasUnsavedHydrantChanges(true);
    setDraftSheet((prev) => {
      const nextEntries = { ...prev.entries };
      activeHydrantActivities.forEach((act) => {
        const shouldAffect =
          mode === 'all' ||
          mode === 'clear' ||
          act.period.toLowerCase().includes('minggu') ||
          act.period.toLowerCase().includes('hari');
        if (!shouldAffect) return;
        nextEntries[act.id] = {
          ...(nextEntries[act.id] || {}),
          [dayKey]: mode === 'clear' ? '' : 'ok',
        };
      });
      return {
        ...prev,
        entries: nextEntries,
      };
    });
    showToast(
      mode === 'clear'
        ? `Checklist tanggal ${dayKey} dikosongkan.`
        : `Kegiatan tanggal ${dayKey} ditandai selesai (✓). Jangan lupa klik Simpan Check Sheet.`,
      'success'
    );
  };

  const handleSaveHydrantSheet = async () => {
    if (!draftSheet.petugasName.trim()) {
      showToast('Nama Petugas Kebersihan / Pelaksana wajib diisi!', 'error');
      return;
    }
    const mediaList = getHydrantMediaList(draftSheet);
    if (mediaList.length === 0) {
      const msg =
        'Wajib mengunggah minimal 1 foto atau video kondisi mesin Hydrant sebelum menyimpan Check Sheet!';
      setHydrantMediaError(msg);
      showToast(msg, 'error');
      hydrantMediaSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setHydrantMediaError(null);
    setIsSavingHydrant(true);
    try {
      const toSave: HydrantCheckSheet = {
        ...draftSheet,
        id: draftSheet.id || `hydrant-${draftSheet.month}`,
        activities: activeHydrantActivities,
        mediaUrls: mediaList,
        photoUrl: mediaList[0] || '',
        departmentLabel: draftSheet.departmentLabel || 'P2K3 - HRGA DEPT',
        updatedBy: currentUser.name,
        updatedAt: new Date().toISOString(),
      };
      await saveHydrantSheetToDb(toSave);
      setHasUnsavedHydrantChanges(false);
      showToast(
        `Check Sheet Hydrant ${formatMonthIndo(toSave.month)} berhasil disimpan ke database!`,
        'success'
      );
    } catch {
      showToast('Gagal menyimpan Check Sheet Hydrant.', 'error');
    } finally {
      setIsSavingHydrant(false);
    }
  };

  const handleVerifyHydrantPemeriksa = async () => {
    const mediaList = getHydrantMediaList(draftSheet);
    if (mediaList.length === 0) {
      const msg =
        'Wajib mengunggah minimal 1 foto atau video kondisi mesin Hydrant sebelum verifikasi & simpan Check Sheet!';
      setHydrantMediaError(msg);
      showToast(msg, 'error');
      hydrantMediaSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setHydrantMediaError(null);
    const updated: HydrantCheckSheet = {
      ...draftSheet,
      mediaUrls: mediaList,
      photoUrl: mediaList[0] || '',
      pemeriksaName: draftSheet.pemeriksaName.trim() || currentUser.name,
      pemeriksaVerifiedAt: new Date().toISOString(),
      pemeriksaVerifiedBy: currentUser.name,
      updatedBy: currentUser.name,
      updatedAt: new Date().toISOString(),
    };
    setDraftSheet(updated);
    setHasUnsavedHydrantChanges(false);
    await saveHydrantSheetToDb(updated);
    showToast(`Check Sheet Hydrant diverifikasi oleh ${currentUser.name}!`, 'success');
  };

  const hydrantStats = useMemo(() => {
    let okCount = 0;
    let issueCount = 0;
    activeHydrantActivities.forEach((act) => {
      const row = draftSheet.entries[act.id] || {};
      Object.values(row).forEach((val) => {
        if (val === 'ok') okCount++;
        else if (val === 'issue') issueCount++;
      });
    });
    return { okCount, issueCount };
  }, [activeHydrantActivities, draftSheet.entries]);

  const handleExportHydrantExcel = () => {
    const headerRow: Record<string, string | number> = {
      NO: 'NO',
      'JENIS KEGIATAN': 'JENIS KEGIATAN',
      PERIODE: 'PERIODE',
    };
    dayNumbers.forEach((d) => {
      headerRow[String(d)] = d;
    });

    const dataRows = activeHydrantActivities.map((act, idx) => {
      const row: Record<string, string | number> = {
        NO: idx + 1,
        'JENIS KEGIATAN': act.name,
        PERIODE: act.period,
      };
      const actEntries = draftSheet.entries[act.id] || {};
      dayNumbers.forEach((d) => {
        const st = actEntries[String(d)] || '';
        row[String(d)] = st === 'ok' ? '✓' : st === 'issue' ? '✕' : st === 'na' ? '-' : '';
      });
      return row;
    });

    dataRows.push({
      NO: '',
      'JENIS KEGIATAN': `Pelaksana: ${draftSheet.petugasName}`,
      PERIODE: `Pemeriksa: ${draftSheet.pemeriksaName}`,
    });
    if (draftSheet.notes) {
      dataRows.push({
        NO: '',
        'JENIS KEGIATAN': `Catatan: ${draftSheet.notes}`,
        PERIODE: draftSheet.departmentLabel || 'P2K3 - HRGA DEPT',
      });
    }

    const ws = XLSX.utils.json_to_sheet(dataRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Hydrant ${draftSheet.month}`);
    XLSX.writeFile(wb, `Check_Sheet_Hydrant_${draftSheet.month}_PT_Seikou.xlsx`);
    showToast('File Excel Check Sheet Hydrant berhasil diunduh!', 'success');
  };

  // Admin: Manage Hydrant Master Activities Modal
  const [isManageHydrantActOpen, setIsManageHydrantActOpen] = useState(false);
  const [editingHydActList, setEditingHydActList] = useState<HydrantActivityItem[]>([]);
  const [newHydActName, setNewHydActName] = useState('');
  const [newHydActPeriod, setNewHydActPeriod] = useState('Mingguan');

  const openManageHydrantActivities = () => {
    setEditingHydActList([...activeHydrantActivities]);
    setNewHydActName('');
    setNewHydActPeriod('Mingguan');
    setIsManageHydrantActOpen(true);
  };

  const handleSaveHydrantActivitiesMaster = async () => {
    if (editingHydActList.length === 0) {
      showToast('Minimal harus ada 1 kegiatan check sheet Hydrant.', 'error');
      return;
    }
    const normalized = editingHydActList.map((it, idx) => ({ ...it, no: idx + 1 }));
    await saveHydrantActivitiesToDb(normalized);
    setDraftSheet((prev) => ({ ...prev, activities: normalized }));
    setHasUnsavedHydrantChanges(true);
    setIsManageHydrantActOpen(false);
    showToast('Daftar kegiatan Check Sheet Hydrant berhasil diperbarui!', 'success');
  };

  // =========================================================================
  // TAB 2: E-FORM INSPEKSI APAR STATE
  // =========================================================================
  const [selectedAparMonth, setSelectedAparMonth] = useState<string>(() => getCurrentYearMonth());
  const [aparSearchQuery, setAparSearchQuery] = useState('');
  const [aparFormModalOpen, setAparFormModalOpen] = useState(false);
  const [aparFormUnitId, setAparFormUnitId] = useState('');
  const [aparFormDate, setAparFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [aparFormInspectorName, setAparFormInspectorName] = useState(currentUser.name);
  const [aparFormVerifierName, setAparFormVerifierName] = useState('Yatno');
  const [aparFormChecks, setAparFormChecks] = useState<AparInspectionChecks>({
    ...DEFAULT_APAR_CHECKS,
  });
  const [aparFormNotes, setAparFormNotes] = useState('');
  const [aparFormPhotoUrl, setAparFormPhotoUrl] = useState('');
  const [aparFormSignature, setAparFormSignature] = useState('');
  const [aparFormVerifierSig, setAparFormVerifierSig] = useState('');
  const [editingAparCheckId, setEditingAparCheckId] = useState<string | null>(null);
  const [isPrintAparOpen, setIsPrintAparOpen] = useState(false);

  const activeAparUnits = useMemo(
    () => aparUnits.filter((u) => u.isActive !== false),
    [aparUnits]
  );

  const monthlyAparChecks = useMemo(
    () => aparChecks.filter((c) => c.month === selectedAparMonth),
    [aparChecks, selectedAparMonth]
  );

  const checkByUnitId = useMemo(() => {
    const map = new Map<string, AparInspectionRecord>();
    monthlyAparChecks.forEach((rec) => {
      if (!map.has(rec.unitId)) map.set(rec.unitId, rec);
    });
    return map;
  }, [monthlyAparChecks]);

  const aparSummary = useMemo(() => {
    const total = activeAparUnits.length;
    let inspected = 0;
    let layak = 0;
    let needAction = 0;
    let nearExpired = 0;
    const todayMs = Date.now();

    activeAparUnits.forEach((u) => {
      const expMs = u.expiredDate ? new Date(u.expiredDate).getTime() : 0;
      if (expMs && expMs - todayMs <= 30 * 24 * 60 * 60 * 1000) nearExpired++;
      const chk = checkByUnitId.get(u.id);
      if (chk) {
        inspected++;
        if (chk.overallResult === 'layak') layak++;
        else needAction++;
      }
    });

    return { total, inspected, layak, needAction, nearExpired };
  }, [activeAparUnits, checkByUnitId]);

  const filteredAparUnits = useMemo(() => {
    const q = aparSearchQuery.trim().toLowerCase();
    if (!q) return activeAparUnits;
    return activeAparUnits.filter(
      (u) =>
        u.code.toLowerCase().includes(q) ||
        u.location.toLowerCase().includes(q) ||
        u.areaDept.toLowerCase().includes(q) ||
        u.mediaType.toLowerCase().includes(q)
    );
  }, [activeAparUnits, aparSearchQuery]);

  const openAparInspectionForm = (unit?: AparUnit, existing?: AparInspectionRecord) => {
    const targetUnit = unit || activeAparUnits[0];
    if (!targetUnit && !existing) {
      showToast('Tambahkan minimal 1 unit APAR di tab Master Unit APAR terlebih dahulu.', 'error');
      return;
    }
    if (existing) {
      setEditingAparCheckId(existing.id);
      setAparFormUnitId(existing.unitId);
      setAparFormDate(existing.inspectionDate);
      setAparFormInspectorName(existing.inspectorName);
      setAparFormVerifierName(existing.verifierName || 'Yatno');
      setAparFormChecks({ ...existing.checks });
      setAparFormNotes(existing.notes || '');
      setAparFormPhotoUrl(existing.photoUrl || '');
      setAparFormSignature(existing.inspectorSignatureUrl || '');
      setAparFormVerifierSig(existing.verifierSignatureUrl || '');
    } else if (targetUnit) {
      setEditingAparCheckId(null);
      setAparFormUnitId(targetUnit.id);
      setAparFormDate(new Date().toISOString().slice(0, 10));
      setAparFormInspectorName(currentUser.name);
      setAparFormVerifierName('Yatno');
      setAparFormChecks({ ...DEFAULT_APAR_CHECKS });
      setAparFormNotes('');
      setAparFormPhotoUrl('');
      setAparFormSignature('');
      setAparFormVerifierSig('');
    }
    setAparFormModalOpen(true);
  };

  const handleSaveAparInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    const unit = aparUnits.find((u) => u.id === aparFormUnitId);
    if (!unit) {
      showToast('Pilih unit APAR terlebih dahulu.', 'error');
      return;
    }

    const isPowder = unit.mediaType.toLowerCase().includes('powder');
    const allOk =
      aparFormChecks.pressureGauge &&
      aparFormChecks.pinAndSeal &&
      aparFormChecks.hoseAndNozzle &&
      aparFormChecks.cylinderAndLabel &&
      aparFormChecks.accessAndSign &&
      (!isPowder || aparFormChecks.powderShaken);

    const month = aparFormDate.slice(0, 7) || selectedAparMonth;
    const recordId = editingAparCheckId || `apar-chk-${month}-${unit.id}`;
    const existing = aparChecks.find((c) => c.id === recordId);

    const record: AparInspectionRecord = {
      id: recordId,
      month,
      inspectionDate: aparFormDate,
      unitId: unit.id,
      unitCode: unit.code,
      unitLocation: unit.location,
      areaDept: unit.areaDept,
      mediaType: unit.mediaType,
      capacityKg: unit.capacityKg,
      checks: aparFormChecks,
      overallResult: allOk ? 'layak' : 'perlu_tindakan',
      notes: aparFormNotes.trim() || undefined,
      photoUrl: aparFormPhotoUrl || undefined,
      inspectorName: aparFormInspectorName.trim() || currentUser.name,
      inspectorNik: currentUser.nik,
      verifierName: aparFormVerifierName.trim() || 'Yatno',
      inspectorSignatureUrl: aparFormSignature || undefined,
      verifierSignatureUrl: aparFormVerifierSig || undefined,
      verifiedAt: aparFormVerifierSig ? new Date().toISOString() : existing?.verifiedAt,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveAparCheckToDb(record);
    setSelectedAparMonth(month);
    setAparFormModalOpen(false);
    showToast(`E-Form Inspeksi ${unit.code} (${formatMonthIndo(month)}) tersimpan!`, 'success');
  };

  const handleExportAparExcel = () => {
    const rows = activeAparUnits.map((u, idx) => {
      const chk = checkByUnitId.get(u.id);
      return {
        No: idx + 1,
        'Kode APAR': u.code,
        'Lokasi Penempatan': u.location,
        Departemen: u.areaDept,
        'Jenis Media': u.mediaType,
        'Kapasitas (Kg)': u.capacityKg,
        'Tgl Kadaluarsa': u.expiredDate,
        'Status Cek Bulan Ini': chk
          ? chk.overallResult === 'layak'
            ? 'LAYAK PAKAI'
            : 'PERLU TINDAKAN'
          : 'BELUM DICEK',
        'Tekanan Gauge': chk ? (chk.checks.pressureGauge ? 'Baik' : 'Tidak Normal') : '-',
        'Pin & Segel': chk ? (chk.checks.pinAndSeal ? 'Utuh' : 'Rusak/Hilang') : '-',
        'Selang & Nozzle': chk ? (chk.checks.hoseAndNozzle ? 'Baik' : 'Rusak') : '-',
        'Tabung & Label': chk ? (chk.checks.cylinderAndLabel ? 'Baik' : 'Karat/Penyok') : '-',
        'Akses & Rambu': chk ? (chk.checks.accessAndSign ? 'Bebas Hambatan' : 'Terhalang') : '-',
        'Pelaksana Cek': chk?.inspectorName || '-',
        'Pemeriksa (P2K3)': chk?.verifierName || '-',
        'Tanggal Cek': chk?.inspectionDate || '-',
        Catatan: chk?.notes || '-',
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `APAR ${selectedAparMonth}`);
    XLSX.writeFile(wb, `Rekap_Inspeksi_APAR_${selectedAparMonth}_PT_Seikou.xlsx`);
    showToast('Rekap Excel Inspeksi APAR berhasil diunduh!', 'success');
  };

  // =========================================================================
  // TAB 3: MASTER UNIT APAR MODAL
  // =========================================================================
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [uCode, setUCode] = useState('');
  const [uLocation, setULocation] = useState('');
  const [uAreaDept, setUAreaDept] = useState(effectiveDepts[0] || 'Departemen Automotive');
  const [uMedia, setUMedia] = useState('Powder (ABC)');
  const [uCap, setUCap] = useState(6);
  const [uExpired, setUExpired] = useState('2027-06-30');
  const [uLastRefill, setULastRefill] = useState('2026-06-30');

  const openUnitModal = (unit?: AparUnit) => {
    if (unit) {
      setEditingUnitId(unit.id);
      setUCode(unit.code);
      setULocation(unit.location);
      setUAreaDept(unit.areaDept);
      setUMedia(unit.mediaType);
      setUCap(unit.capacityKg);
      setUExpired(unit.expiredDate);
      setULastRefill(unit.lastRefillDate || '');
    } else {
      setEditingUnitId(null);
      setUCode(`APAR-${String(aparUnits.length + 1).padStart(2, '0')}`);
      setULocation('');
      setUAreaDept(effectiveDepts[0] || 'Departemen Automotive');
      setUMedia('Powder (ABC)');
      setUCap(6);
      setUExpired('2027-12-31');
      setULastRefill(new Date().toISOString().slice(0, 10));
    }
    setUnitModalOpen(true);
  };

  const handleSaveAparUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!uCode.trim() || !uLocation.trim()) {
      showToast('Kode APAR dan Lokasi penempatan wajib diisi!', 'error');
      return;
    }
    const unit: AparUnit = {
      id: editingUnitId || `apar-unit-${Date.now()}`,
      code: uCode.trim().toUpperCase(),
      location: uLocation.trim(),
      areaDept: uAreaDept,
      mediaType: uMedia,
      capacityKg: Number(uCap) || 6,
      expiredDate: uExpired,
      lastRefillDate: uLastRefill || undefined,
      isActive: true,
    };
    await saveAparUnitToDb(unit);
    setUnitModalOpen(false);
    showToast(`Unit ${unit.code} berhasil disimpan!`, 'success');
  };

  const handleDeleteAparUnit = async (unit: AparUnit) => {
    if (!isAdmin) return;
    await deleteAparUnitFromDb(unit.id);
    showToast(`Unit ${unit.code} dihapus.`, 'success');
  };

  if (!canAccessAparHydrant) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-black text-[#0B2545]">
          Akses Terbatas — Khusus PIC APAR &amp; Hydrant
        </h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          Akun Anda tidak memiliki hak akses untuk mengisi atau mengelola Check Sheet APAR &amp;
          Hydrant. Hubungi Admin HRGA jika Anda ditunjuk sebagai PIC APAR &amp; Hydrant.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl text-white text-xs font-bold flex items-center space-x-2 animate-in fade-in slide-in-from-bottom-3 ${
            toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Module Header Banner */}
      <div
        className={`${
          isPrintHydrantOpen || isPrintAparOpen || isQrHydrantOpen ? 'no-print ' : ''
        }bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0B2545] to-[#0277D4] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Flame className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-[#0B2545] tracking-tight">
                Digital E-Form APAR &amp; Hydrant
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                P2K3 - HRGA DEPT
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Check Sheet Hydrant &amp; Inspeksi APAR digital tanpa formulir kertas manual — tersinkron otomatis ke Google Sheets &amp; Drive.
            </p>
          </div>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200/80">
          <button
            type="button"
            onClick={() => setActiveSubTab('hydrant')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'hydrant'
                ? 'bg-[#0B2545] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Droplets className="w-3.5 h-3.5 text-sky-400" />
            <span>Check Sheet Hydrant</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('apar')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'apar'
                ? 'bg-[#0B2545] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>E-Form Inspeksi APAR</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('master')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'master'
                ? 'bg-[#0B2545] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Master APAR &amp; Arsip</span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: DIGITAL CHECK SHEET HYDRANT (MATCHING ATTACHED FORMAT)       */}
      {/* =================================================================== */}
      {activeSubTab === 'hydrant' && (
        <div
          className={`${
            isPrintHydrantOpen || isPrintAparOpen || isQrHydrantOpen ? 'no-print ' : ''
          }space-y-4`}
        >
          {/* Action Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <Calendar className="w-4 h-4 text-[#0B2545]" />
                <label className="text-xs font-bold text-slate-700">Bulan Check Sheet:</label>
                <input
                  type="month"
                  value={selectedHydrantMonth}
                  onChange={(e) => handleSelectHydrantMonth(e.target.value)}
                  className="text-xs font-black text-[#0B2545] bg-transparent focus:outline-none cursor-pointer"
                />
              </div>

              {hydrantSheets.length > 0 && (
                <select
                  value={selectedHydrantMonth}
                  onChange={(e) => handleSelectHydrantMonth(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  aria-label="Pilih bulan check sheet tersimpan"
                >
                  {Array.from(
                    new Set([selectedHydrantMonth, ...hydrantSheets.map((s) => s.month)])
                  )
                    .sort((a, b) => b.localeCompare(a))
                    .map((m) => (
                      <option key={m} value={m}>
                        {formatMonthIndo(m)}{' '}
                        {hydrantSheets.some((s) => s.month === m) ? '(Tersimpan)' : '(Baru)'}
                      </option>
                    ))}
                </select>
              )}

              {hasUnsavedHydrantChanges && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                  Ada perubahan belum disimpan
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={openManageHydrantActivities}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Kelola Kegiatan</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportHydrantExcel}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#0B2545] border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Ekspor Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setIsQrHydrantOpen(true)}
                className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-amber-700" />
                <span>QR Lokasi Audit</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPrintHydrantOpen(true)}
                className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Check Sheet</span>
              </button>
              <button
                type="button"
                onClick={handleSaveHydrantSheet}
                disabled={isSavingHydrant}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Save className="w-4 h-4 text-emerald-400" />
                <span>{isSavingHydrant ? 'Menyimpan...' : 'Simpan Check Sheet'}</span>
              </button>
            </div>
          </div>

          {/* Official Digital Check Sheet Hydrant Card */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden">
            {/* Sheet Title Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#0B2545] via-[#0F315C] to-[#0B2545] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-black tracking-wide uppercase">
                  CHECK SHEET HYDRANT
                </h2>
                <p className="text-xs text-sky-200 mt-0.5">
                  PT Seikou Seat Cover &bull; Periode {formatMonthIndo(selectedHydrantMonth)}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold tabular-nums">
                  {hydrantStats.okCount} Selesai (✓)
                </span>
                {hydrantStats.issueCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-400/50 text-rose-200 font-bold tabular-nums">
                    {hydrantStats.issueCount} Temuan (✕)
                  </span>
                )}
                <span className="px-3 py-1 rounded-lg bg-white text-[#0B2545] font-black tracking-wider">
                  {draftSheet.departmentLabel || 'P2K3 - HRGA DEPT'}
                </span>
              </div>
            </div>

            {/* Metadata Header matching Check Sheet */}
            <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Bulan</label>
                <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-[#0B2545]">
                  {formatMonthIndo(selectedHydrantMonth)}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">
                    Petugas Kebersihan / Pelaksana *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, petugasName: currentUser.name }));
                    }}
                    className="text-[10px] font-bold text-[#0277D4] hover:underline cursor-pointer"
                  >
                    Isi Nama Saya
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftSheet.petugasName}
                    onChange={(e) => {
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, petugasName: e.target.value }));
                    }}
                    placeholder="Contoh: Ahmad"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 font-semibold text-slate-900 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                  <select
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, petugasName: e.target.value }));
                    }}
                    className="w-32 px-2 py-2 rounded-xl bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                    title="Pilih dari daftar karyawan"
                  >
                    <option value="">Pilih Nama...</option>
                    {allUsers
                      .filter((u) => u.isActive !== false)
                      .map((u) => (
                        <option key={u.id} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pemeriksa (P2K3 - HRGA)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftSheet.pemeriksaName}
                    onChange={(e) => {
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, pemeriksaName: e.target.value }));
                    }}
                    placeholder="Contoh: Yatno"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 font-semibold text-slate-900 focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyHydrantPemeriksa}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    title="Verifikasi sebagai pemeriksa"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Verifikasi</span>
                  </button>
                </div>
                {draftSheet.pemeriksaVerifiedAt && (
                  <div className="text-[10px] text-emerald-700 font-semibold mt-1">
                    ✓ Diverifikasi oleh {draftSheet.pemeriksaVerifiedBy || draftSheet.pemeriksaName}
                  </div>
                )}
              </div>
            </div>

            {/* Quick-Fill Bar & Interactive Legend */}
            <div className="px-4 sm:px-5 py-3 bg-amber-50/70 border-b border-amber-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700">
                <span className="font-bold text-[#0B2545]">Cara Pengisian:</span>
                <span>Klik sel tanggal untuk mengubah tanda:</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                  ✓ Baik / Selesai
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                  ✕ Temuan / Abnormal
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-bold">
                  - Tidak Berlaku
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-100 text-orange-900 border border-orange-200 font-semibold">
                  Sabtu / Minggu
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-700">Isi Cepat Tanggal:</span>
                <select
                  value={Math.min(quickFillDay, daysInSelectedMonth)}
                  onChange={(e) => setQuickFillDay(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono font-bold text-xs"
                >
                  {dayNumbers.map((d) => (
                    <option key={d} value={d}>
                      Tgl {d}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleQuickMarkDay('weekly')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>✓ Kegiatan Mingguan</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickMarkDay('all')}
                  className="px-2.5 py-1 rounded-lg bg-[#0277D4] hover:bg-[#0264B5] text-white text-[11px] font-bold cursor-pointer"
                >
                  ✓ Semua (1–{activeHydrantActivities.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickMarkDay('clear')}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-[11px] font-semibold cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            {/* Interactive Monthly Matrix Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs min-w-[1060px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                    <th
                      rowSpan={2}
                      className="py-2 px-2.5 border-r border-slate-300 text-center w-10 sticky left-0 bg-slate-100 z-10"
                    >
                      NO
                    </th>
                    <th
                      rowSpan={2}
                      className="py-2 px-3 border-r border-slate-300 text-left min-w-[230px] sticky left-10 bg-slate-100 z-10"
                    >
                      JENIS KEGIATAN
                    </th>
                    <th
                      rowSpan={2}
                      className="py-2 px-2.5 border-r border-slate-300 text-center w-24"
                    >
                      PERIODE
                    </th>
                    <th
                      colSpan={daysInSelectedMonth}
                      className="py-1.5 px-2 border-b border-slate-300 text-center bg-white font-bold"
                    >
                      Tanggal
                    </th>
                  </tr>
                  <tr className="border-b border-slate-300 font-bold text-[11px]">
                    {dayNumbers.map((d) => {
                      const weekend = isWeekendDay(selectedHydrantMonth, d);
                      return (
                        <th
                          key={d}
                          className={`py-1 px-0.5 border-r border-slate-300 text-center w-7 min-w-[28px] tabular-nums ${
                            weekend ? 'bg-orange-200/80 text-orange-950' : 'bg-amber-100/90 text-slate-900'
                          }`}
                        >
                          {d}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {activeHydrantActivities.map((act, idx) => {
                    const rowEntries = draftSheet.entries[act.id] || {};
                    return (
                      <tr key={act.id} className="border-b border-slate-200 hover:bg-sky-50/40">
                        <td className="py-2 px-2.5 border-r border-slate-300 text-center font-bold text-slate-700 sticky left-0 bg-white z-10">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-300 font-semibold text-slate-900 sticky left-10 bg-white z-10">
                          {act.name}
                        </td>
                        <td className="py-2 px-2.5 border-r border-slate-300 text-center text-[11px] font-medium text-slate-700 whitespace-nowrap">
                          {act.period}
                        </td>
                        {dayNumbers.map((d) => {
                          const status = rowEntries[String(d)] || '';
                          const weekend = isWeekendDay(selectedHydrantMonth, d);
                          return (
                            <td
                              key={d}
                              className={`p-0 border-r border-slate-200 text-center ${
                                weekend ? 'bg-orange-100/80' : 'bg-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleHydrantCell(act.id, d)}
                                title={`${act.name} • Tanggal ${d} (Klik untuk ubah status)`}
                                className={`w-full h-8 flex items-center justify-center font-black text-sm cursor-pointer transition-colors hover:bg-sky-100/70 ${
                                  status === 'ok'
                                    ? 'text-emerald-700 bg-emerald-50/80'
                                    : status === 'issue'
                                    ? 'text-rose-700 bg-rose-100/90'
                                    : status === 'na'
                                    ? 'text-slate-500'
                                    : 'text-transparent'
                                }`}
                              >
                                {status === 'ok'
                                  ? '✓'
                                  : status === 'issue'
                                  ? '✕'
                                  : status === 'na'
                                  ? '-'
                                  : '·'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {/* Pelaksana & Pemeriksa summary rows matching the paper form */}
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs">
                    <td className="py-2 px-2.5 border-r border-slate-300 sticky left-0 bg-slate-50 z-10" />
                    <td className="py-2 px-3 border-r border-slate-300 font-bold text-slate-800 sticky left-10 bg-slate-50 z-10">
                      Pelaksana : <span className="text-[#0B2545]">{draftSheet.petugasName || '-'}</span>
                    </td>
                    <td className="py-2 px-2.5 border-r border-slate-300 text-center text-[10px] text-slate-500">
                      Petugas
                    </td>
                    <td colSpan={daysInSelectedMonth} className="px-3 py-2 text-[11px] text-slate-500 italic">
                      {draftSheet.pelaksanaSignatureUrl
                        ? '✓ Tanda tangan digital Pelaksana terlampir di bawah'
                        : 'Isi paraf digital Pelaksana di bagian bawah sebelum menyimpan'}
                    </td>
                  </tr>

                  <tr className="border-b border-slate-300 bg-slate-50/80 text-xs">
                    <td className="py-2 px-2.5 border-r border-slate-300 sticky left-0 bg-slate-50 z-10" />
                    <td className="py-2 px-3 border-r border-slate-300 font-bold text-slate-800 sticky left-10 bg-slate-50 z-10">
                      Pemeriksa : <span className="text-[#0B2545]">{draftSheet.pemeriksaName || '-'}</span>
                    </td>
                    <td className="py-2 px-2.5 border-r border-slate-300 text-center text-[10px] text-slate-500">
                      P2K3/HRGA
                    </td>
                    <td colSpan={daysInSelectedMonth} className="px-3 py-2 text-[11px] text-slate-500 italic">
                      {draftSheet.pemeriksaVerifiedAt
                        ? `✓ Diverifikasi oleh ${draftSheet.pemeriksaVerifiedBy || draftSheet.pemeriksaName}`
                        : 'Menunggu verifikasi / paraf Pemeriksa'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Footer: Notes, Documentation Photo, Digital Signatures, P2K3 Stamp */}
            <div className="p-5 space-y-5 bg-white border-t border-slate-200">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Catatan keluhan, masukan atau lainnya jika ada
                  </label>
                  <textarea
                    rows={3}
                    value={draftSheet.notes || ''}
                    onChange={(e) => {
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, notes: e.target.value }));
                    }}
                    placeholder="Tuliskan kondisi abnormal, kebutuhan penggantian solar/accu/oli, atau catatan perawatan mesin Hydrant..."
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />
                </div>

                <div
                  ref={hydrantMediaSectionRef}
                  className={
                    hydrantMediaError
                      ? 'p-3 rounded-2xl border-2 border-rose-400 bg-rose-50/40 transition-colors'
                      : ''
                  }
                >
                  <FileUploadField
                    label="Foto / Video Kondisi Mesin Hydrant"
                    required
                    multiple
                    allowVideo
                    values={getHydrantMediaList(draftSheet)}
                    onChangeMultiple={(urls) => {
                      setHasUnsavedHydrantChanges(true);
                      if (urls.length > 0) setHydrantMediaError(null);
                      setDraftSheet((prev) => ({
                        ...prev,
                        mediaUrls: urls,
                        photoUrl: urls[0] || '',
                      }));
                    }}
                    errorText={hydrantMediaError}
                    helperText="Wajib isi minimal 1 foto atau video sebelum menyimpan Check Sheet. Bisa unggah lebih dari 1 foto (JPG/PNG) atau video (MP4, WebM, MOV maks. 35 MB)."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Paraf Digital Pelaksana ({draftSheet.petugasName || 'Petugas'})</span>
                    {draftSheet.pelaksanaSignatureUrl && (
                      <span className="text-[11px] text-emerald-600 font-bold">✓ Terisi</span>
                    )}
                  </div>
                  <SignatureParafPad
                    value={draftSheet.pelaksanaSignatureUrl}
                    onChange={(val) => {
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, pelaksanaSignatureUrl: val }));
                    }}
                    signerName={draftSheet.petugasName || currentUser.name}
                    label="Paraf Pelaksana"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Paraf Digital Pemeriksa ({draftSheet.pemeriksaName || 'Pemeriksa'})</span>
                    {draftSheet.pemeriksaSignatureUrl && (
                      <span className="text-[11px] text-emerald-600 font-bold">✓ Terisi</span>
                    )}
                  </div>
                  <SignatureParafPad
                    value={draftSheet.pemeriksaSignatureUrl}
                    onChange={(val) => {
                      setHasUnsavedHydrantChanges(true);
                      setDraftSheet((prev) => ({ ...prev, pemeriksaSignatureUrl: val }));
                    }}
                    signerName={draftSheet.pemeriksaName || 'Yatno'}
                    label="Paraf Pemeriksa"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs font-black tracking-wider text-[#0B2545] px-3 py-1.5 rounded-lg border-2 border-[#0B2545] inline-block w-fit">
                  {draftSheet.departmentLabel || 'P2K3 - HRGA DEPT'}
                </div>

                <button
                  type="button"
                  onClick={handleSaveHydrantSheet}
                  disabled={isSavingHydrant}
                  className="px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <Save className="w-4 h-4 text-emerald-400" />
                  <span>{isSavingHydrant ? 'Menyimpan...' : 'Simpan Check Sheet Hydrant'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: E-FORM INSPEKSI APAR BULANAN                                 */}
      {/* =================================================================== */}
      {activeSubTab === 'apar' && (
        <div
          className={`${
            isPrintHydrantOpen || isPrintAparOpen || isQrHydrantOpen ? 'no-print ' : ''
          }space-y-4`}
        >
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Total Unit APAR</div>
              <div className="text-2xl font-black font-mono text-[#0B2545] mt-1">
                {aparSummary.total}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Terdaftar di area pabrik</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">
                Terperiksa ({formatMonthIndo(selectedAparMonth)})
              </div>
              <div className="text-2xl font-black font-mono text-[#0277D4] mt-1">
                {aparSummary.inspected} / {aparSummary.total}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Bulan inspeksi aktif</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-2xs">
              <div className="text-[11px] font-bold text-emerald-700 uppercase">Status Layak Pakai</div>
              <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
                {aparSummary.layak}
              </div>
              <div className="text-[11px] text-emerald-600 mt-0.5">Lolos 6 poin cek APAR</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-2xs">
              <div className="text-[11px] font-bold text-rose-700 uppercase">
                Perlu Tindakan / Exp.
              </div>
              <div className="text-2xl font-black font-mono text-rose-700 mt-1">
                {aparSummary.needAction + aparSummary.nearExpired}
              </div>
              <div className="text-[11px] text-rose-600 mt-0.5">
                {aparSummary.needAction} temuan &bull; {aparSummary.nearExpired} mendekati exp
              </div>
            </div>
          </div>

          {/* Filter & Action Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <Calendar className="w-4 h-4 text-[#0B2545]" />
                <label className="text-xs font-bold text-slate-700">Bulan:</label>
                <input
                  type="month"
                  value={selectedAparMonth}
                  onChange={(e) => setSelectedAparMonth(e.target.value)}
                  className="text-xs font-black text-[#0B2545] bg-transparent focus:outline-none cursor-pointer"
                />
              </div>

              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={aparSearchQuery}
                  onChange={(e) => setAparSearchQuery(e.target.value)}
                  placeholder="Cari kode APAR, lokasi, media..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportAparExcel}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#0B2545] border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Ekspor Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPrintAparOpen(true)}
                className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Rekap APAR</span>
              </button>
              <button
                type="button"
                onClick={() => openAparInspectionForm()}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <ClipboardCheck className="w-4 h-4 text-amber-300" />
                <span>Isi E-Form Inspeksi APAR</span>
              </button>
            </div>
          </div>

          {/* APAR Inspection Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B2545] text-white font-bold uppercase text-[11px]">
                    <th className="py-3 px-3.5 text-center w-12">No</th>
                    <th className="py-3 px-3.5">Kode &amp; Lokasi APAR</th>
                    <th className="py-3 px-3.5">Media &amp; Kadaluarsa</th>
                    <th className="py-3 px-3.5 text-center">Checklist 6 Poin</th>
                    <th className="py-3 px-3.5 text-center">Status Bulan Ini</th>
                    <th className="py-3 px-3.5">Pelaksana &amp; Pemeriksa</th>
                    <th className="py-3 px-3.5 text-right">Aksi E-Form</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAparUnits.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Belum ada unit APAR yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAparUnits.map((unit, idx) => {
                      const chk = checkByUnitId.get(unit.id);
                      const isExpired =
                        unit.expiredDate &&
                        new Date(unit.expiredDate).getTime() < Date.now();
                      const passedCount = chk
                        ? [
                            chk.checks.pressureGauge,
                            chk.checks.pinAndSeal,
                            chk.checks.hoseAndNozzle,
                            chk.checks.cylinderAndLabel,
                            chk.checks.accessAndSign,
                            chk.checks.powderShaken,
                          ].filter(Boolean).length
                        : 0;

                      return (
                        <tr key={unit.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3.5 text-center font-bold text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-black px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                                {unit.code}
                              </span>
                              <span className="font-bold text-slate-900">{unit.location}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{unit.areaDept}</div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-800">
                              {unit.mediaType} &bull; {unit.capacityKg} Kg
                            </div>
                            <div
                              className={`text-[11px] font-mono mt-0.5 ${
                                isExpired ? 'text-rose-600 font-bold' : 'text-slate-500'
                              }`}
                            >
                              Exp: {unit.expiredDate} {isExpired ? '(KADALUARSA)' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-center">
                            {chk ? (
                              <span className="font-mono font-bold text-slate-800">
                                {passedCount} / 6 Baik
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-center">
                            {!chk ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                Belum Dicek
                              </span>
                            ) : chk.overallResult === 'layak' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Layak Pakai</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                <XCircle className="w-3 h-3" />
                                <span>Perlu Tindakan</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            {chk ? (
                              <div>
                                <div className="font-semibold text-slate-800">
                                  Pelaksana: {chk.inspectorName}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Pemeriksa: {chk.verifierName || '-'} &bull; {chk.inspectionDate}
                                </div>
                                {chk.notes && (
                                  <div className="text-[11px] text-rose-700 mt-0.5 truncate max-w-[200px]">
                                    Catatan: {chk.notes}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Menunggu inspeksi</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAparInspectionForm(unit, chk)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                                  chk
                                    ? 'bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-800'
                                    : 'bg-[#0277D4] hover:bg-[#0264B5] text-white'
                                }`}
                              >
                                {chk ? 'Lihat / Edit Cek' : 'Isi E-Form Cek'}
                              </button>
                              {isAdmin && chk && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteAparCheckFromDb(chk.id);
                                    showToast(`Data cek ${unit.code} dihapus.`, 'success');
                                  }}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 cursor-pointer"
                                  title="Hapus record cek"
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
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: MASTER UNIT APAR & ARSIP CHECK SHEET                         */}
      {/* =================================================================== */}
      {activeSubTab === 'master' && (
        <div
          className={`${
            isPrintHydrantOpen || isPrintAparOpen || isQrHydrantOpen ? 'no-print ' : ''
          }space-y-5`}
        >
          {/* Master APAR Units */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-[#0B2545]">
                  Master Inventaris Tabung APAR PT Seikou Seat Cover
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola daftar kode tabung, lokasi area, media pemadam, dan tanggal kadaluarsa media.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openUnitModal()}
                  className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-sky-300" />
                  <span>Tambah Unit APAR</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B2545] text-white font-bold uppercase text-[11px]">
                    <th className="py-3 px-3.5">Kode</th>
                    <th className="py-3 px-3.5">Lokasi Penempatan</th>
                    <th className="py-3 px-3.5">Departemen</th>
                    <th className="py-3 px-3.5">Media &amp; Berat</th>
                    <th className="py-3 px-3.5">Tgl Kadaluarsa</th>
                    {isAdmin && <th className="py-3 px-3.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeAparUnits.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3.5 font-mono font-black text-rose-700">{u.code}</td>
                      <td className="py-3 px-3.5 font-bold text-slate-900">{u.location}</td>
                      <td className="py-3 px-3.5 text-slate-600">{u.areaDept}</td>
                      <td className="py-3 px-3.5 font-medium">
                        {u.mediaType} ({u.capacityKg} Kg)
                      </td>
                      <td className="py-3 px-3.5 font-mono">{u.expiredDate}</td>
                      {isAdmin && (
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openUnitModal(u)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-700 cursor-pointer"
                              title="Edit Unit APAR"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAparUnit(u)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 cursor-pointer"
                              title="Hapus Unit APAR"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Saved Monthly Hydrant Check Sheets Archive */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200">
              <h3 className="text-sm font-black text-[#0B2545]">
                Arsip Check Sheet Hydrant Bulanan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar formulir Check Sheet Hydrant yang sudah tersimpan per bulan.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <th className="py-2.5 px-4">Bulan</th>
                    <th className="py-2.5 px-4">Pelaksana</th>
                    <th className="py-2.5 px-4">Pemeriksa</th>
                    <th className="py-2.5 px-4">Status Verifikasi</th>
                    <th className="py-2.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hydrantSheets.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Belum ada arsip Check Sheet Hydrant tersimpan.
                      </td>
                    </tr>
                  ) : (
                    hydrantSheets.map((sh) => (
                      <tr key={sh.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-[#0B2545]">
                          {formatMonthIndo(sh.month)}
                        </td>
                        <td className="py-3 px-4 font-medium">{sh.petugasName}</td>
                        <td className="py-3 px-4 font-medium">{sh.pemeriksaName}</td>
                        <td className="py-3 px-4">
                          {sh.pemeriksaVerifiedAt ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              ✓ Terverifikasi
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              Menunggu Verifikasi
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectHydrantMonth(sh.month);
                                setActiveSubTab('hydrant');
                              }}
                              className="px-3 py-1 rounded-lg bg-[#0277D4] hover:bg-[#0264B5] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Buka E-Form
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteHydrantSheetFromDb(sh.id);
                                  showToast(`Arsip Hydrant ${formatMonthIndo(sh.month)} dihapus.`, 'success');
                                }}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 cursor-pointer"
                                title="Hapus Arsip"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: KELOLA KEGIATAN CHECK SHEET HYDRANT (ADMIN)                  */}
      {/* =================================================================== */}
      {isAdmin && isManageHydrantActOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-base">Kelola Kegiatan Check Sheet Hydrant</h3>
                <p className="text-xs text-sky-200">
                  Tambah, ubah, atau kembalikan ke 8 kegiatan standar awal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsManageHydrantActOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3 text-xs">
              {editingHydActList.map((act, idx) => (
                <div
                  key={act.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2"
                >
                  <span className="font-mono font-bold text-slate-500 w-6 text-center">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={act.name}
                    onChange={(e) =>
                      setEditingHydActList((prev) =>
                        prev.map((p) => (p.id === act.id ? { ...p, name: e.target.value } : p))
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                  />
                  <select
                    value={act.period}
                    onChange={(e) =>
                      setEditingHydActList((prev) =>
                        prev.map((p) => (p.id === act.id ? { ...p, period: e.target.value } : p))
                      )
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-medium"
                  >
                    <option value="Harian">Harian</option>
                    <option value="Mingguan">Mingguan</option>
                    <option value="1 bulan 1 x">1 bulan 1 x</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingHydActList((prev) => prev.filter((p) => p.id !== act.id))
                    }
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer"
                    title="Hapus kegiatan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <div className="p-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 space-y-2">
                <div className="font-bold text-[#0B2545]">Tambah Kegiatan Baru</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHydActName}
                    onChange={(e) => setNewHydActName(e.target.value)}
                    placeholder="Contoh: Pengecekan selang & nozzle box hydrant"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <select
                    value={newHydActPeriod}
                    onChange={(e) => setNewHydActPeriod(e.target.value)}
                    className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-medium"
                  >
                    <option value="Harian">Harian</option>
                    <option value="Mingguan">Mingguan</option>
                    <option value="1 bulan 1 x">1 bulan 1 x</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newHydActName.trim()) return;
                      setEditingHydActList((prev) => [
                        ...prev,
                        {
                          id: `hyd-act-${Date.now()}`,
                          no: prev.length + 1,
                          name: newHydActName.trim(),
                          period: newHydActPeriod,
                        },
                      ]);
                      setNewHydActName('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0277D4] text-white font-bold cursor-pointer"
                  >
                    + Tambah
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setEditingHydActList([...DEFAULT_HYDRANT_ACTIVITIES])}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Standar (8 Kegiatan)</span>
              </button>
              <button
                type="button"
                onClick={handleSaveHydrantActivitiesMaster}
                className="px-4 py-2 rounded-xl bg-[#0B2545] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Simpan Daftar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ISI / EDIT E-FORM INSPEKSI APAR                              */}
      {/* =================================================================== */}
      {aparFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-400" />
                  <span>Digital E-Form Inspeksi APAR</span>
                </h3>
                <p className="text-xs text-sky-200 mt-0.5">P2K3 - HRGA DEPT • PT Seikou Seat Cover</p>
              </div>
              <button
                type="button"
                onClick={() => setAparFormModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAparInspection} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit APAR *</label>
                  <select
                    value={aparFormUnitId}
                    onChange={(e) => setAparFormUnitId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold"
                    required
                  >
                    {activeAparUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.location} ({u.mediaType} {u.capacityKg}Kg)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal Inspeksi *</label>
                  <input
                    type="date"
                    value={aparFormDate}
                    onChange={(e) => setAparFormDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pelaksana / Petugas *</label>
                  <input
                    type="text"
                    value={aparFormInspectorName}
                    onChange={(e) => setAparFormInspectorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pemeriksa (P2K3 - HRGA)</label>
                  <input
                    type="text"
                    value={aparFormVerifierName}
                    onChange={(e) => setAparFormVerifierName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  />
                </div>
              </div>

              {/* 6 P2K3 APAR Checklist Toggles */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="font-bold text-[#0B2545]">Checklist Kondisi Tabung APAR</div>
                {(
                  [
                    { key: 'pressureGauge', label: '1. Tekanan / Pressure Gauge berada di zona hijau (Normal)' },
                    { key: 'pinAndSeal', label: '2. Pin pengaman & segel plastik dalam kondisi utuh' },
                    { key: 'hoseAndNozzle', label: '3. Selang & nozzle bersih, tidak retak / tersumbat' },
                    { key: 'cylinderAndLabel', label: '4. Kondisi fisik tabung baik (tidak berkarat/penyok) & label jelas' },
                    { key: 'accessAndSign', label: '5. Posisi pemasangan sesuai standar, rambu terlihat & bebas hambatan' },
                    { key: 'powderShaken', label: '6. Tabung dibalik / dikocok agar serbuk tidak menggumpal (Powder)' },
                  ] as const
                ).map((item) => {
                  const checked = aparFormChecks[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-slate-200"
                    >
                      <span className="font-medium text-slate-800">{item.label}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setAparFormChecks((prev) => ({ ...prev, [item.key]: true }))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            checked
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          ✓ Baik
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAparFormChecks((prev) => ({ ...prev, [item.key]: false }))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            !checked
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          ✕ Temuan
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Catatan Temuan / Kebutuhan Isi Ulang
                </label>
                <textarea
                  rows={2}
                  value={aparFormNotes}
                  onChange={(e) => setAparFormNotes(e.target.value)}
                  placeholder="Isi catatan apabila ada tekanan turun, segel putus, atau jadwal isi ulang..."
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <FileUploadField
                  label="Foto Kondisi APAR (Opsional)"
                  value={aparFormPhotoUrl}
                  onChange={setAparFormPhotoUrl}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <SignatureParafPad
                  value={aparFormSignature}
                  onChange={setAparFormSignature}
                  signerName={aparFormInspectorName}
                  label="Paraf Pelaksana Inspeksi"
                />
                <SignatureParafPad
                  value={aparFormVerifierSig}
                  onChange={setAparFormVerifierSig}
                  signerName={aparFormVerifierName}
                  label="Paraf Pemeriksa (P2K3 - HRGA)"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAparFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Simpan E-Form APAR</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: TAMBAH / EDIT UNIT APAR (ADMIN)                              */}
      {/* =================================================================== */}
      {isAdmin && unitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingUnitId ? `Edit Unit ${uCode}` : 'Tambah Unit APAR Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setUnitModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAparUnit} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kode APAR *</label>
                  <input
                    type="text"
                    value={uCode}
                    onChange={(e) => setUCode(e.target.value)}
                    placeholder="APAR-07"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kapasitas (Kg) *</label>
                  <input
                    type="number"
                    step="0.5"
                    value={uCap}
                    onChange={(e) => setUCap(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Lokasi Penempatan *</label>
                <input
                  type="text"
                  value={uLocation}
                  onChange={(e) => setULocation(e.target.value)}
                  placeholder="Contoh: Lini Sewing Line 3"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Departemen *</label>
                  <select
                    value={uAreaDept}
                    onChange={(e) => setUAreaDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    {effectiveDepts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jenis Media *</label>
                  <select
                    value={uMedia}
                    onChange={(e) => setUMedia(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="Powder (ABC)">Powder (ABC)</option>
                    <option value="CO2">CO2</option>
                    <option value="Foam">Foam</option>
                    <option value="Clean Agent">Clean Agent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tgl Isi Ulang Terakhir</label>
                  <input
                    type="date"
                    value={uLastRefill}
                    onChange={(e) => setULastRefill(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tgl Kadaluarsa *</label>
                  <input
                    type="date"
                    value={uExpired}
                    onChange={(e) => setUExpired(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0B2545] text-white font-bold cursor-pointer"
                >
                  Simpan Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CETAK CHECK SHEET HYDRANT RESMI                              */}
      {/* =================================================================== */}
      {isPrintHydrantOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto">
            <div className="no-print flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="text-xs font-bold text-slate-600">
                Pratinjau Cetak Resmi Check Sheet Hydrant
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-[#0B2545] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintHydrantOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="border-2 border-slate-900 p-4 space-y-3 text-slate-900">
              <div className="text-center font-black text-base tracking-wide uppercase">
                CHECK SHEET HYDRANT
              </div>
              <div className="grid grid-cols-2 text-xs gap-1">
                <div>
                  <span className="inline-block w-36 font-semibold">Bulan</span>: {formatMonthIndo(draftSheet.month)}
                </div>
                <div className="text-right font-bold">PT SEIKOU SEAT COVER</div>
                <div>
                  <span className="inline-block w-36 font-semibold">Petugas kebersihan</span>: {draftSheet.petugasName}
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-800 text-[10px]">
                <thead>
                  <tr>
                    <th rowSpan={2} className="border border-slate-800 p-1 text-center w-7">
                      NO
                    </th>
                    <th rowSpan={2} className="border border-slate-800 p-1 text-left">
                      JENIS KEGIATAN
                    </th>
                    <th rowSpan={2} className="border border-slate-800 p-1 text-center w-20">
                      PERIODE
                    </th>
                    <th colSpan={daysInSelectedMonth} className="border border-slate-800 p-1 text-center">
                      Tanggal
                    </th>
                  </tr>
                  <tr>
                    {dayNumbers.map((d) => (
                      <th
                        key={d}
                        className={`border border-slate-800 p-0.5 text-center w-5 ${
                          isWeekendDay(draftSheet.month, d) ? 'bg-orange-100' : 'bg-amber-100'
                        }`}
                      >
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeHydrantActivities.map((act, idx) => (
                    <tr key={act.id}>
                      <td className="border border-slate-800 p-1 text-center font-bold">{idx + 1}</td>
                      <td className="border border-slate-800 p-1">{act.name}</td>
                      <td className="border border-slate-800 p-1 text-center">{act.period}</td>
                      {dayNumbers.map((d) => {
                        const st = draftSheet.entries[act.id]?.[String(d)] || '';
                        return (
                          <td
                            key={d}
                            className={`border border-slate-800 p-0.5 text-center font-bold ${
                              isWeekendDay(draftSheet.month, d) ? 'bg-orange-100' : ''
                            }`}
                          >
                            {st === 'ok' ? '✓' : st === 'issue' ? '✕' : st === 'na' ? '-' : ''}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr>
                    <td className="border border-slate-800 p-1" />
                    <td className="border border-slate-800 p-1 font-bold">
                      Pelaksana : {draftSheet.petugasName}
                    </td>
                    <td className="border border-slate-800 p-1" />
                    <td colSpan={daysInSelectedMonth} className="border border-slate-800 p-1 text-[9px]">
                      {draftSheet.pelaksanaSignatureUrl ? '✓ Paraf Digital Tervalidasi' : ''}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 p-1" />
                    <td className="border border-slate-800 p-1 font-bold">
                      Pemeriksa : {draftSheet.pemeriksaName}
                    </td>
                    <td className="border border-slate-800 p-1" />
                    <td colSpan={daysInSelectedMonth} className="border border-slate-800 p-1 text-[9px]">
                      {draftSheet.pemeriksaSignatureUrl || draftSheet.pemeriksaVerifiedAt
                        ? '✓ Terverifikasi Pemeriksa'
                        : ''}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex items-start justify-between gap-4 pt-1 text-xs">
                <div className="border border-slate-800 p-2 flex-1 min-h-[60px]">
                  <div className="font-semibold text-[11px] mb-1">
                    catatan keluhan, masukan atau lainnya jika ada:
                  </div>
                  <div>{draftSheet.notes || '-'}</div>
                </div>
                <div className="border border-slate-800 px-4 py-2 font-black text-xs text-center">
                  {draftSheet.departmentLabel || 'P2K3 - HRGA DEPT'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CETAK REKAP INSPEKSI APAR                                    */}
      {/* =================================================================== */}
      {isPrintAparOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto">
            <div className="no-print flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="text-xs font-bold text-slate-600">
                Pratinjau Cetak Rekap Inspeksi APAR
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-[#0B2545] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintAparOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="border-2 border-slate-900 p-5 space-y-4 text-slate-900 text-xs">
              <div className="flex items-center justify-between border-b-2 border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-black uppercase">CHECK SHEET INSPEKSI APAR</h2>
                  <div className="font-bold text-slate-700">
                    PT SEIKOU SEAT COVER &bull; Bulan {formatMonthIndo(selectedAparMonth)}
                  </div>
                </div>
                <div className="border border-slate-800 px-3 py-1 font-black">
                  P2K3 - HRGA DEPT
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-800 text-[11px]">
                <thead>
                  <tr className="bg-slate-100 font-bold">
                    <th className="border border-slate-800 p-1.5 text-center">No</th>
                    <th className="border border-slate-800 p-1.5">Kode</th>
                    <th className="border border-slate-800 p-1.5">Lokasi</th>
                    <th className="border border-slate-800 p-1.5">Media</th>
                    <th className="border border-slate-800 p-1.5 text-center">Exp</th>
                    <th className="border border-slate-800 p-1.5 text-center">Status</th>
                    <th className="border border-slate-800 p-1.5">Pelaksana / Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {activeAparUnits.map((u, idx) => {
                    const chk = checkByUnitId.get(u.id);
                    return (
                      <tr key={u.id}>
                        <td className="border border-slate-800 p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-800 p-1.5 font-mono font-bold">{u.code}</td>
                        <td className="border border-slate-800 p-1.5">{u.location}</td>
                        <td className="border border-slate-800 p-1.5">
                          {u.mediaType} ({u.capacityKg}Kg)
                        </td>
                        <td className="border border-slate-800 p-1.5 text-center font-mono">
                          {u.expiredDate}
                        </td>
                        <td className="border border-slate-800 p-1.5 text-center font-bold">
                          {!chk
                            ? 'Belum Dicek'
                            : chk.overallResult === 'layak'
                            ? 'LAYAK PAKAI'
                            : 'PERLU TINDAKAN'}
                        </td>
                        <td className="border border-slate-800 p-1.5">
                          {chk ? `${chk.inspectorName}${chk.notes ? ` — ${chk.notes}` : ''}` : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: QR CODE / BARCODE LOKASI HYDRANT (UNTUK AUDITOR)             */}
      {/* =================================================================== */}
      {isQrHydrantOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto print:static print:bg-white print:p-0">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-5 my-6 max-h-[92vh] overflow-y-auto print:shadow-none print:border-0 print:p-0 print:max-h-none print:overflow-visible">
            {/* Modal Controls (hidden when printing) */}
            <div className="no-print flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#0B2545]" />
                <div>
                  <h3 className="text-sm font-black text-[#0B2545]">
                    QR Code Lokasi Hydrant (Scan Auditor)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Tempelkan kartu QR ini di area Hydrant agar auditor bisa langsung cek status pemeriksaan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQrHydrantOpen(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Configuration Controls (hidden when printing) */}
            <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mode QR Code</label>
                <select
                  value={qrMode}
                  onChange={(e) => setQrMode(e.target.value as 'permanent' | 'month')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
                >
                  <option value="permanent">
                    QR Lokasi Permanen (Otomatis Bulan Berjalan)
                  </option>
                  <option value="month">
                    QR Khusus Bulan {formatMonthIndo(selectedHydrantMonth)}
                  </option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Label Lokasi Hydrant (Tercetak di Kartu)
                </label>
                <input
                  type="text"
                  value={qrLocationLabel}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQrLocationLabel(val);
                    try {
                      localStorage.setItem('seikou_hydrant_qr_location', val);
                    } catch {
                      // ignore
                    }
                  }}
                  placeholder="Area Pompa Hydrant Utama..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
                />
              </div>
            </div>

            {/* Printable QR Placard / Poster */}
            <div className="mx-auto max-w-md bg-white border-[3px] border-[#0B2545] rounded-2xl overflow-hidden shadow-sm print:shadow-none">
              <div className="bg-[#0B2545] text-white px-5 py-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-black tracking-widest text-amber-300 uppercase">
                    PT SEIKOU SEAT COVER
                  </div>
                  <div className="text-base font-black tracking-wide uppercase">
                    CHECK SHEET HYDRANT DIGITAL
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white/15 border border-white/25 text-[10px] font-black uppercase">
                  P2K3 - HRGA
                </span>
              </div>

              <div className="p-6 flex flex-col items-center text-center space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-50 border border-sky-200 text-[#0B2545] text-xs font-bold">
                  <MapPin className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>{qrLocationLabel || 'Area Pompa Hydrant Utama'}</span>
                </div>

                <div className="p-3 bg-white border-2 border-slate-900 rounded-2xl shadow-2xs">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR Code Audit Check Sheet Hydrant"
                      className="w-56 h-56 object-contain"
                    />
                  ) : (
                    <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">
                      Membuat QR Code...
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="text-sm font-black text-[#0B2545] uppercase tracking-wide">
                    SCAN DI SINI UNTUK AUDIT HYDRANT
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed max-w-xs mx-auto">
                    Arahkan kamera HP / Scanner ke QR Code untuk melihat status pemeriksaan Hydrant
                    oleh Pelaksana &amp; Pemeriksa secara real-time{' '}
                    {qrMode === 'month'
                      ? `(Periode ${formatMonthIndo(selectedHydrantMonth)})`
                      : '(Otomatis Bulan Berjalan)'}
                    .
                  </p>
                </div>

                <div className="w-full pt-2.5 border-t border-slate-200 text-[10px] font-mono text-slate-500 break-all">
                  {hydrantQrTargetUrl}
                </div>
              </div>
            </div>

            {/* Action Buttons (hidden when printing) */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(hydrantQrTargetUrl);
                    showToast('Link QR Audit berhasil disalin!', 'success');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!qrDataUrl) return;
                    const a = document.createElement('a');
                    a.href = qrDataUrl;
                    a.download = `QR_Hydrant_Seikou_${
                      qrMode === 'month' ? selectedHydrantMonth : 'Permanen'
                    }.png`;
                    a.click();
                  }}
                  disabled={!qrDataUrl}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PNG QR</span>
                </button>
                {onOpenAuditorPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsQrHydrantOpen(false);
                      onOpenAuditorPreview(
                        qrMode === 'month' ? selectedHydrantMonth : undefined,
                        qrLocationLabel
                      );
                    }}
                    className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Pratinjau Halaman Auditor</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Printer className="w-4 h-4 text-amber-300" />
                <span>Cetak Poster / Stiker QR</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

