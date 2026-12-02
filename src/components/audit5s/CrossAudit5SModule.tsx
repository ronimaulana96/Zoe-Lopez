import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Audit5SRecord,
  Audit5SSchedule,
  Audit5SItemScore,
  Audit5SChecklistItem,
  Audit5SFindingPhoto,
  DEFAULT_5S_CHECKLIST,
  SEIKOU_5S_PILLARS,
  Pillar5S,
} from '../../types';
import {
  subscribe5SRecords,
  subscribe5SSchedules,
  subscribe5SChecklist,
  save5SChecklistToDb,
  save5SRecordToDb,
  save5SScheduleToDb,
  create5SNotificationForAuditee,
} from '../../services/audit5SSync';
import { PaginationControl } from '../PaginationControl';
import { SignatureParafPad } from '../SignatureParafPad';
import { FileUploadField } from '../vehicle/FileUploadField';
import { hasCrossAudit5SAccess, isPic5SUser } from '../../utils/userUtils';
import { resolveMediaDisplayUrl, openMediaInNewTab } from '../../utils/mediaUrl';
import * as XLSX from 'xlsx';
import { Audit5SDashboardView } from './Audit5SDashboardView';
import { Audit5SPicDirectoryView } from './Audit5SPicDirectoryView';
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  Users,
  AlertTriangle,
  AlertOctagon,
  FileSpreadsheet,
  Printer,
  Eye,
  Check,
  X,
  ShieldCheck,
  Camera,
  MessageSquare,
  BellRing,
  Home,
  ClipboardCheck,
  Calendar,
  User as UserIcon,
  Edit3,
  Trash2,
  RotateCcw,
  ImagePlus,
  ExternalLink,
} from 'lucide-react';

interface CrossAudit5SModuleProps {
  currentUser: User;
  allUsers: User[];
  departments?: string[];
  initialSubTab?: 'dashboard' | 'schedules' | 'new-audit' | 'pic5s' | 'capa' | 'records';
}

export const CrossAudit5SModule: React.FC<CrossAudit5SModuleProps> = ({
  currentUser,
  allUsers,
  departments = [],
  initialSubTab = 'dashboard',
}) => {
  const isAdmin = currentUser.role === 'admin';
  const canAccess5S = hasCrossAudit5SAccess(currentUser);

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'schedules' | 'new-audit' | 'pic5s' | 'capa' | 'records'
  >(initialSubTab);

  // Selected Periode Audit filter (for Dashboard KPI, charts & Area table)
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');

  useEffect(() => {
    if (initialSubTab) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Google Sheets & Local State
  const [records, setRecords] = useState<Audit5SRecord[]>([]);
  const [schedules, setSchedules] = useState<Audit5SSchedule[]>([]);
  const [checklistItems, setChecklistItems] = useState<Audit5SChecklistItem[]>(DEFAULT_5S_CHECKLIST);

  useEffect(() => {
    const unsubRecords = subscribe5SRecords((data) => setRecords(data));
    const unsubSchedules = subscribe5SSchedules((data) => setSchedules(data));
    const unsubChecklist = subscribe5SChecklist((items) => setChecklistItems(items));
    return () => {
      unsubRecords();
      unsubSchedules();
      unsubChecklist();
    };
  }, []);

  // Only active employees who have been granted PIC 5S access
  const pic5SEmployees = useMemo(() => {
    return allUsers
      .filter((u) => u.isActive !== false && isPic5SUser(u))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allUsers]);

  // Derive distinct YYYY-MM month periods from records and schedules
  const availablePeriods = useMemo(() => {
    const monthSet = new Set<string>();
    records.forEach((r) => {
      if (r.date && r.date.length >= 7) monthSet.add(r.date.slice(0, 7));
    });
    schedules.forEach((s) => {
      if (s.auditDate && s.auditDate.length >= 7) monthSet.add(s.auditDate.slice(0, 7));
    });
    return Array.from(monthSet)
      .sort((a, b) => b.localeCompare(a))
      .map((ym) => {
        const [y, m] = ym.split('-');
        let label = ym;
        try {
          label = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('id-ID', {
            month: 'long',
            year: 'numeric',
          });
        } catch {
          label = ym;
        }
        return { value: ym, label };
      });
  }, [records, schedules]);

  const periodFilteredRecords = useMemo(() => {
    if (selectedPeriod === 'all') return records;
    return records.filter((r) => r.date?.startsWith(selectedPeriod));
  }, [records, selectedPeriod]);

  const periodFilteredSchedules = useMemo(() => {
    if (selectedPeriod === 'all') return schedules;
    return schedules.filter((s) => s.auditDate?.startsWith(selectedPeriod));
  }, [schedules, selectedPeriod]);

  // Standard Department list
  const effectiveDepts = useMemo(() => {
    const defaultDepts = [
      'Departemen Automotive',
      'Departemen Non Automotive',
      'Departemen QA/MTC',
      'Departemen PPIC/WH',
      'Departemen Sales & Marketing',
      'Departemen Finance & Accounting',
      'Departemen Purchasing',
      'Departemen HRGA',
      'Departemen MSDC',
    ];
    const combined = Array.from(new Set([...defaultDepts, ...(departments || [])]));
    return combined.sort();
  }, [departments]);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // =========================================================================
  // FORM AUDIT STATE
  // =========================================================================
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [formAuditedDept, setFormAuditedDept] = useState<string>(
    effectiveDepts[0] || 'Departemen Automotive'
  );
  const [formAuditedArea, setFormAuditedArea] = useState<string>('Lini Sewing Line 1 & Line 2');
  const [formAuditorDept, setFormAuditorDept] = useState<string>(
    effectiveDepts[2] || 'Departemen QA/MTC'
  );
  const [formAuditorName, setFormAuditorName] = useState<string>(currentUser.name);
  const [formAuditorNik, setFormAuditorNik] = useState<string>(currentUser.nik);
  const [formAuditeePicName, setFormAuditeePicName] = useState<string>('');
  const [formAuditeePicNik, setFormAuditeePicNik] = useState<string>('');
  const [formAuditeePicId, setFormAuditeePicId] = useState<string>('');
  const [formAuditeePicPhone, setFormAuditeePicPhone] = useState<string>('');
  const [submittedAuditNotice, setSubmittedAuditNotice] = useState<{
    record: Audit5SRecord;
    findingsCount: number;
    picName: string;
    picNik?: string;
    picPhone?: string;
    earliestDueDate?: string;
  } | null>(null);
  const [formAuditDate, setFormAuditDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [formAuditTime, setFormAuditTime] = useState<string>(
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
  );
  const [formOverallNotes, setFormOverallNotes] = useState<string>('');

  // Checklist score state: Map<itemId, Audit5SItemScore>
  const [itemScores, setItemScores] = useState<Record<string, Audit5SItemScore>>(() => {
    const initial: Record<string, Audit5SItemScore> = {};
    DEFAULT_5S_CHECKLIST.forEach((item) => {
      initial[item.id] = {
        itemId: item.id,
        pillar: item.pillar,
        score: 4,
        notes: '',
        hasFinding: false,
        status: 'closed',
      };
    });
    return initial;
  });

  // Sync itemScores whenever checklistItems changes (add new items, update pillar)
  useEffect(() => {
    setItemScores((prev) => {
      const next: Record<string, Audit5SItemScore> = {};
      checklistItems.forEach((item) => {
        const existing = prev[item.id];
        next[item.id] = existing
          ? { ...existing, pillar: item.pillar }
          : {
              itemId: item.id,
              pillar: item.pillar,
              score: 4,
              notes: '',
              hasFinding: false,
              status: 'closed',
            };
      });
      return next;
    });
  }, [checklistItems]);

  // End-of-form Finding Photos (multiple photos + descriptions)
  const [formFindingPhotos, setFormFindingPhotos] = useState<Audit5SFindingPhoto[]>([]);
  const [isCompressingBatchPhotos, setIsCompressingBatchPhotos] = useState(false);

  const compressFindingImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const resultStr = ev.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_DIM = 900;
          let width = img.width;
          let height = img.height;
          if (width > height && width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(resultStr);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.onerror = () => reject(new Error('Gagal memproses gambar.'));
        img.src = resultStr;
      };
      reader.onerror = () => reject(new Error('Gagal membaca file.'));
      reader.readAsDataURL(file);
    });
  };

  const handleAddFindingPhotoSlot = () => {
    setFormFindingPhotos((prev) => [
      ...prev,
      {
        id: `fphoto-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        photoUrl: '',
        caption: '',
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleBatchFindingPhotosUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsCompressingBatchPhotos(true);
    try {
      const newEntries: Audit5SFindingPhoto[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await compressFindingImage(file);
        newEntries.push({
          id: `fphoto-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          photoUrl: dataUrl,
          caption: '',
          createdAt: new Date().toISOString(),
        });
      }
      if (newEntries.length > 0) {
        setFormFindingPhotos((prev) => [...prev, ...newEntries]);
        showToast(`${newEntries.length} foto temuan siap diberi keterangan.`, 'success');
      }
    } catch {
      showToast('Sebagian foto gagal diproses.', 'error');
    } finally {
      setIsCompressingBatchPhotos(false);
      e.target.value = '';
    }
  };

  const handleUpdateFindingPhoto = (id: string, patch: Partial<Audit5SFindingPhoto>) => {
    setFormFindingPhotos((prev) => prev.map((fp) => (fp.id === id ? { ...fp, ...patch } : fp)));
  };

  const handleRemoveFindingPhoto = (id: string) => {
    setFormFindingPhotos((prev) => prev.filter((fp) => fp.id !== id));
  };

  // Admin Checklist Editor Modal State
  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);
  const [checklistModalMode, setChecklistModalMode] = useState<'list' | 'form'>('list');
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [chkPillar, setChkPillar] = useState<Pillar5S>('seiri');
  const [chkCode, setChkCode] = useState('');
  const [chkTitle, setChkTitle] = useState('');
  const [chkQuestion, setChkQuestion] = useState('');
  const [chkCriteria, setChkCriteria] = useState('');
  const [isSavingChecklist, setIsSavingChecklist] = useState(false);

  const suggestNextCodeForPillar = (pillar: Pillar5S) => {
    const prefixMap: Record<Pillar5S, string> = {
      seiri: 'S1',
      seiton: 'S2',
      seiso: 'S3',
      seiketsu: 'S4',
      shitsuke: 'S5',
    };
    const count = checklistItems.filter((i) => i.pillar === pillar).length;
    return `${prefixMap[pillar]}.${count + 1}`;
  };

  const openChecklistManager = () => {
    setChecklistModalMode('list');
    setEditingChecklistId(null);
    setIsChecklistModalOpen(true);
  };

  const openAddChecklistPointModal = (defaultPillar: Pillar5S = 'seiri') => {
    setEditingChecklistId(null);
    setChkPillar(defaultPillar);
    setChkCode(suggestNextCodeForPillar(defaultPillar));
    setChkTitle('');
    setChkQuestion('');
    setChkCriteria('');
    setChecklistModalMode('form');
    setIsChecklistModalOpen(true);
  };

  const openEditChecklistPointModal = (item: Audit5SChecklistItem) => {
    setEditingChecklistId(item.id);
    setChkPillar(item.pillar);
    setChkCode(item.code);
    setChkTitle(item.title);
    setChkQuestion(item.question);
    setChkCriteria(item.standardCriteria || '');
    setChecklistModalMode('form');
    setIsChecklistModalOpen(true);
  };

  const handleSaveChecklistPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!chkCode.trim() || !chkTitle.trim() || !chkQuestion.trim()) {
      showToast('Kode, Judul Poin, dan Pertanyaan Audit wajib diisi!', 'error');
      return;
    }

    setIsSavingChecklist(true);
    try {
      let nextItems: Audit5SChecklistItem[];
      if (editingChecklistId) {
        nextItems = checklistItems.map((it) =>
          it.id === editingChecklistId
            ? {
                ...it,
                pillar: chkPillar,
                code: chkCode.trim(),
                title: chkTitle.trim(),
                question: chkQuestion.trim(),
                standardCriteria: chkCriteria.trim() || '-',
              }
            : it
        );
      } else {
        const newItem: Audit5SChecklistItem = {
          id: `chk-custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          pillar: chkPillar,
          code: chkCode.trim(),
          title: chkTitle.trim(),
          question: chkQuestion.trim(),
          standardCriteria: chkCriteria.trim() || '-',
        };
        nextItems = [...checklistItems, newItem];
      }

      await save5SChecklistToDb(nextItems);
      setChecklistItems(nextItems);
      showToast(
        editingChecklistId
          ? `Poin ${chkCode.trim()} berhasil diperbarui!`
          : `Poin baru ${chkCode.trim()} berhasil ditambahkan!`,
        'success'
      );
      setChecklistModalMode('list');
      setEditingChecklistId(null);
    } catch {
      showToast('Gagal menyimpan perubahan poin audit 5S.', 'error');
    } finally {
      setIsSavingChecklist(false);
    }
  };

  const handleDeleteChecklistPoint = async (item: Audit5SChecklistItem) => {
    if (!isAdmin) return;
    if (checklistItems.length <= 1) {
      showToast('Minimal harus tersisa 1 poin audit 5S.', 'error');
      return;
    }
    const nextItems = checklistItems.filter((it) => it.id !== item.id);
    await save5SChecklistToDb(nextItems);
    setChecklistItems(nextItems);
    showToast(`Poin ${item.code} (${item.title}) dihapus dari checklist.`, 'success');
  };

  const handleResetChecklistToDefault = async () => {
    if (!isAdmin) return;
    await save5SChecklistToDb(DEFAULT_5S_CHECKLIST);
    setChecklistItems(DEFAULT_5S_CHECKLIST);
    showToast('Poin checklist 5S dikembalikan ke standar awal PT Seikou.', 'success');
  };

  // Signatures for current audit
  const [auditorSignature, setAuditorSignature] = useState<string>('');
  const [auditeeSignature, setAuditeeSignature] = useState<string>('');
  const [isSubmittingAudit, setIsSubmittingAudit] = useState(false);

  // Initialize or load schedule into form
  const handleStartAuditFromSchedule = (sch: Audit5SSchedule) => {
    setSelectedScheduleId(sch.id);
    setFormAuditedDept(sch.auditedDept);
    setFormAuditedArea(sch.auditedArea);
    setFormAuditorDept(sch.auditorDept);
    setFormAuditorName(sch.auditorName);
    setFormAuditeePicName(sch.auditeePicName);
    setFormAuditeePicNik(sch.auditeePicNik || '');
    setFormAuditeePicId(sch.auditeePicId || '');
    setFormAuditeePicPhone(sch.auditeePicPhone || '');
    setFormAuditDate(new Date().toISOString().slice(0, 10));
    setActiveTab('new-audit');
    showToast(`Memulai Cross Audit untuk ${sch.auditedDept} (${sch.auditedArea})`, 'success');
  };

  const handleScoreChange = (itemId: string, score: number) => {
    setItemScores((prev) => {
      const cur = prev[itemId] || {
        itemId,
        pillar: checklistItems.find((c) => c.id === itemId)?.pillar || 'seiri',
        score: 4,
        hasFinding: false,
        status: 'closed',
      };
      const autoFinding = score <= 3;
      return {
        ...prev,
        [itemId]: {
          ...cur,
          score,
          hasFinding: autoFinding ? true : cur.hasFinding,
          status: autoFinding ? (cur.status === 'closed' ? 'open' : cur.status) : 'closed',
        },
      };
    });
  };

  const handleFindingDetailChange = (
    itemId: string,
    field: keyof Audit5SItemScore,
    val: unknown
  ) => {
    setItemScores((prev) => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        [field]: val,
      },
    }));
  };

  // Realtime Live Calculation of Total & Pillar Scores based on active checklistItems
  const liveCalculation = useMemo(() => {
    if (checklistItems.length === 0) {
      return {
        pillarScores: { seiri: 0, seiton: 0, seiso: 0, seiketsu: 0, shitsuke: 0 },
        totalScore: 0,
        grade: 'D' as const,
        findingsCount: 0,
      };
    }

    const pillarTotals: Record<Pillar5S, { sum: number; count: number }> = {
      seiri: { sum: 0, count: 0 },
      seiton: { sum: 0, count: 0 },
      seiso: { sum: 0, count: 0 },
      seiketsu: { sum: 0, count: 0 },
      shitsuke: { sum: 0, count: 0 },
    };

    let totalScoreSum = 0;
    let totalMaxSum = 0;
    let findingsCount = 0;

    checklistItems.forEach((item) => {
      const sc = itemScores[item.id];
      const scoreVal = sc ? sc.score : 4;
      const hasFinding = sc ? sc.hasFinding : false;
      pillarTotals[item.pillar].sum += scoreVal;
      pillarTotals[item.pillar].count += 1;
      totalScoreSum += scoreVal;
      totalMaxSum += 5;
      if (hasFinding) findingsCount++;
    });

    const calcPillarPct = (p: Pillar5S) => {
      const { sum, count } = pillarTotals[p];
      if (count === 0) return 0;
      return Math.round((sum / (count * 5)) * 1000) / 10;
    };

    const pillarScores = {
      seiri: calcPillarPct('seiri'),
      seiton: calcPillarPct('seiton'),
      seiso: calcPillarPct('seiso'),
      seiketsu: calcPillarPct('seiketsu'),
      shitsuke: calcPillarPct('shitsuke'),
    };

    const totalPct = totalMaxSum > 0 ? Math.round((totalScoreSum / totalMaxSum) * 1000) / 10 : 0;
    let grade: 'A' | 'B' | 'C' | 'D' = 'D';
    if (totalPct >= 90) grade = 'A';
    else if (totalPct >= 80) grade = 'B';
    else if (totalPct >= 70) grade = 'C';

    return { pillarScores, totalScore: totalPct, grade, findingsCount };
  }, [checklistItems, itemScores]);

  // Submit Audit Form
  const handleSubmitAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAuditedArea.trim()) {
      showToast('Nama Lini / Area yang diaudit wajib diisi!', 'error');
      return;
    }
    if (!formAuditeePicName.trim()) {
      showToast('Nama PIC Area (Auditee) wajib diisi!', 'error');
      return;
    }

    const nonEmptyPhotos = formFindingPhotos.filter(
      (fp) => fp.photoUrl.trim() !== '' || fp.caption.trim() !== ''
    );
    const missingPhotoSlot = nonEmptyPhotos.find((fp) => !fp.photoUrl.trim());
    if (missingPhotoSlot) {
      showToast('Mohon unggah foto pada slot temuan yang sudah diisi keterangannya.', 'error');
      return;
    }
    const missingCaptionSlot = nonEmptyPhotos.find((fp) => fp.photoUrl.trim() && !fp.caption.trim());
    if (missingCaptionSlot) {
      showToast('Mohon isi keterangan temuan pada setiap foto temuan yang diunggah.', 'error');
      return;
    }

    setIsSubmittingAudit(true);
    try {
      const nowIso = new Date().toISOString();
      const auditNum = `5S-${formAuditDate.replace(/-/g, '').slice(2)}-${Math.floor(
        100 + Math.random() * 900
      )}`;
      const recordId = `audit-5s-${Date.now()}`;

      const finalScores: Audit5SItemScore[] = checklistItems.map((item) => {
        const userSc = itemScores[item.id] || {
          itemId: item.id,
          pillar: item.pillar,
          score: 4,
          hasFinding: false,
          status: 'closed',
        };
        return {
          ...userSc,
          itemId: item.id,
          pillar: item.pillar,
        };
      });

      const openFindings = finalScores.filter(
        (s) => s.hasFinding && (s.status === 'open' || s.status === 'in_progress')
      ).length;

      const newRecord: Audit5SRecord = {
        id: recordId,
        auditNumber: auditNum,
        scheduleId: selectedScheduleId || undefined,
        date: formAuditDate,
        time: formAuditTime,
        auditorId: currentUser.id,
        auditorName: formAuditorName,
        auditorNik: formAuditorNik,
        auditorDept: formAuditorDept,
        auditedDept: formAuditedDept,
        auditedArea: formAuditedArea,
        auditeePicId: formAuditeePicId || undefined,
        auditeePicName: formAuditeePicName,
        auditeePicNik: formAuditeePicNik || undefined,
        auditeePicPhone: formAuditeePicPhone || undefined,
        scores: finalScores,
        pillarScores: liveCalculation.pillarScores,
        totalScore: liveCalculation.totalScore,
        grade: liveCalculation.grade,
        totalFindingsCount: liveCalculation.findingsCount,
        openFindingsCount: openFindings,
        findingPhotos: nonEmptyPhotos.length > 0 ? nonEmptyPhotos : undefined,
        checklistSnapshot: checklistItems,
        auditorSignatureUrl: auditorSignature || undefined,
        auditeeSignatureUrl: auditeeSignature || undefined,
        overallNotes: formOverallNotes || undefined,
        createdAt: nowIso,
      };

      await save5SRecordToDb(newRecord);

      // If there are findings, automatically dispatch notification to the assigned employee!
      if (openFindings > 0) {
        await create5SNotificationForAuditee(newRecord, {
          id: formAuditeePicId,
          nik: formAuditeePicNik,
          name: formAuditeePicName,
          phone: formAuditeePicPhone,
        });

        const dueDates = finalScores
          .filter((s) => s.hasFinding && s.actionTargetDate)
          .map((s) => s.actionTargetDate as string)
          .sort();

        setSubmittedAuditNotice({
          record: newRecord,
          findingsCount: openFindings,
          picName: formAuditeePicName,
          picNik: formAuditeePicNik,
          picPhone: formAuditeePicPhone,
          earliestDueDate: dueDates[0],
        });
      }

      // If linked to a schedule, mark schedule as completed
      if (selectedScheduleId) {
        const sch = schedules.find((s) => s.id === selectedScheduleId);
        if (sch) {
          await save5SScheduleToDb({
            ...sch,
            status: 'completed',
            completedAuditId: recordId,
            scoreResult: liveCalculation.totalScore,
            gradeResult: liveCalculation.grade,
          });
        }
      }

      showToast(`Cross Audit ${auditNum} berhasil disimpan! Nilai: ${liveCalculation.totalScore}% (Grade ${liveCalculation.grade})`, 'success');

      // Reset form
      setSelectedScheduleId('');
      setFormAuditeePicId('');
      setFormAuditeePicPhone('');
      setFormOverallNotes('');
      setFormFindingPhotos([]);
      const resetScores: Record<string, Audit5SItemScore> = {};
      checklistItems.forEach((item) => {
        resetScores[item.id] = {
          itemId: item.id,
          pillar: item.pillar,
          score: 4,
          notes: '',
          hasFinding: false,
          status: 'closed',
        };
      });
      setItemScores(resetScores);
      setAuditorSignature('');
      setAuditeeSignature('');
      setActiveTab('records');

    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan saat menyimpan audit.', 'error');
    } finally {
      setIsSubmittingAudit(false);
    }
  };

  // =========================================================================
  // CAPA / CORRECTIVE ACTION MANAGEMENT
  // =========================================================================
  const allFindings = useMemo(() => {
    const list: {
      record: Audit5SRecord;
      finding: Audit5SItemScore;
      checklistItem: Audit5SChecklistItem;
    }[] = [];

    records.forEach((rec) => {
      const lookupPool = [
        ...(rec.checklistSnapshot || []),
        ...checklistItems,
        ...DEFAULT_5S_CHECKLIST,
      ];
      rec.scores.forEach((sc) => {
        if (sc.hasFinding) {
          const chk = lookupPool.find((c) => c.id === sc.itemId) || {
            id: sc.itemId,
            pillar: sc.pillar,
            code: sc.pillar.toUpperCase(),
            title: 'Kriteria 5S',
            question: '',
            standardCriteria: '',
          };
          list.push({ record: rec, finding: sc, checklistItem: chk });
        }
      });
    });

    return list;
  }, [records, checklistItems]);

  // CAPA Filters & Pagination
  const [capaScopeFilter, setCapaScopeFilter] = useState<'all' | 'mine'>('all');
  const [capaStatusFilter, setCapaStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'closed'>('all');
  const [capaDeptFilter, setCapaDeptFilter] = useState<string>('all');
  const [capaSearchQuery, setCapaSearchQuery] = useState<string>('');
  const [capaCurrentPage, setCapaCurrentPage] = useState(1);
  const capaPageSize = 10;

  const myFindingsCount = useMemo(() => {
    return allFindings.filter(({ record, finding }) => {
      const isMine =
        (record.auditeePicNik && record.auditeePicNik.trim() === currentUser.nik.trim()) ||
        (record.auditeePicId && record.auditeePicId === currentUser.id) ||
        (record.auditeePicName && (
          record.auditeePicName.trim().toLowerCase() === currentUser.name.trim().toLowerCase() ||
          record.auditeePicName.toLowerCase().includes(currentUser.name.toLowerCase()) ||
          currentUser.name.toLowerCase().includes(record.auditeePicName.toLowerCase())
        ));
      const isOpen = finding.status === 'open' || finding.status === 'in_progress';
      return isMine && isOpen;
    }).length;
  }, [allFindings, currentUser]);

  useEffect(() => {
    setCapaCurrentPage(1);
  }, [capaScopeFilter, capaStatusFilter, capaDeptFilter, capaSearchQuery]);

  const filteredFindings = useMemo(() => {
    return allFindings.filter(({ record, finding, checklistItem }) => {
      if (capaScopeFilter === 'mine') {
        const isMine =
          (record.auditeePicNik && record.auditeePicNik.trim() === currentUser.nik.trim()) ||
          (record.auditeePicId && record.auditeePicId === currentUser.id) ||
          (record.auditeePicName && (
            record.auditeePicName.trim().toLowerCase() === currentUser.name.trim().toLowerCase() ||
            record.auditeePicName.toLowerCase().includes(currentUser.name.toLowerCase()) ||
            currentUser.name.toLowerCase().includes(record.auditeePicName.toLowerCase())
          ));
        if (!isMine) return false;
      }

      if (capaStatusFilter !== 'all' && finding.status !== capaStatusFilter) return false;
      if (capaDeptFilter !== 'all' && record.auditedDept !== capaDeptFilter) return false;
      if (capaSearchQuery.trim()) {
        const q = capaSearchQuery.toLowerCase();
        const mArea = record.auditedArea.toLowerCase().includes(q);
        const mDept = record.auditedDept.toLowerCase().includes(q);
        const mTitle = checklistItem.title.toLowerCase().includes(q);
        const mDesc = (finding.findingDescription || '').toLowerCase().includes(q);
        const mAction = (finding.correctiveAction || '').toLowerCase().includes(q);
        const mPic = (record.auditeePicName || '').toLowerCase().includes(q);
        return mArea || mDept || mTitle || mDesc || mAction || mPic;
      }
      return true;
    });
  }, [allFindings, capaScopeFilter, capaStatusFilter, capaDeptFilter, capaSearchQuery, currentUser]);


  const paginatedFindings = useMemo(() => {
    const start = (capaCurrentPage - 1) * capaPageSize;
    return filteredFindings.slice(start, start + capaPageSize);
  }, [filteredFindings, capaCurrentPage, capaPageSize]);

  // Modal Update CAPA
  const [editingFindingTarget, setEditingFindingTarget] = useState<{
    record: Audit5SRecord;
    finding: Audit5SItemScore;
  } | null>(null);
  const [capaActionInput, setCapaActionInput] = useState('');
  const [capaAfterPhoto, setCapaAfterPhoto] = useState('');
  const [capaNewStatus, setCapaNewStatus] = useState<'open' | 'in_progress' | 'closed'>('in_progress');

  const openUpdateCapaModal = (record: Audit5SRecord, finding: Audit5SItemScore) => {
    setEditingFindingTarget({ record, finding });
    setCapaActionInput(finding.correctiveAction || '');
    setCapaAfterPhoto(finding.afterPhotoUrl || '');
    setCapaNewStatus(finding.status);
  };

  const handleSaveCapaUpdate = async () => {
    if (!editingFindingTarget) return;
    const { record, finding } = editingFindingTarget;

    const updatedScores = record.scores.map((sc) => {
      if (sc.itemId === finding.itemId) {
        return {
          ...sc,
          correctiveAction: capaActionInput,
          afterPhotoUrl: capaAfterPhoto || undefined,
          status: capaNewStatus,
          closedAt: capaNewStatus === 'closed' ? new Date().toISOString() : undefined,
          closedBy: capaNewStatus === 'closed' ? currentUser.name : undefined,
        };
      }
      return sc;
    });

    const openCount = updatedScores.filter(
      (s) => s.hasFinding && (s.status === 'open' || s.status === 'in_progress')
    ).length;

    const updatedRecord: Audit5SRecord = {
      ...record,
      scores: updatedScores,
      openFindingsCount: openCount,
    };

    await save5SRecordToDb(updatedRecord);
    showToast('Tindakan perbaikan CAPA berhasil diperbarui!', 'success');
    setEditingFindingTarget(null);
  };

  // =========================================================================
  // SCHEDULES MANAGEMENT & PAGINATION
  // =========================================================================
  const [schStatusFilter, setSchStatusFilter] = useState<'all' | 'scheduled' | 'completed'>('all');
  const [schCurrentPage, setSchCurrentPage] = useState(1);
  const schPageSize = 10;
  const [isAddScheduleModalOpen, setIsAddScheduleModalOpen] = useState(false);
  const [newSchPeriod, setNewSchPeriod] = useState('Minggu 3 - November 2026');
  const [newSchDate, setNewSchDate] = useState(new Date().toISOString().slice(0, 10));
  const [newSchAuditorDept, setNewSchAuditorDept] = useState(effectiveDepts[0]);
  const [newSchAuditorName, setNewSchAuditorName] = useState(currentUser.name);
  const [newSchAuditedDept, setNewSchAuditedDept] = useState(effectiveDepts[1] || effectiveDepts[0]);
  const [newSchAuditedArea, setNewSchAuditedArea] = useState('Lini Sewing Automotive Line 1');
  const [newSchAuditeePic, setNewSchAuditeePic] = useState('');
  const [newSchAuditeePicId, setNewSchAuditeePicId] = useState('');
  const [newSchAuditeePicNik, setNewSchAuditeePicNik] = useState('');
  const [newSchAuditeePicPhone, setNewSchAuditeePicPhone] = useState('');

  useEffect(() => {
    setSchCurrentPage(1);
  }, [schStatusFilter]);

  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => {
      if (schStatusFilter !== 'all' && s.status !== schStatusFilter) return false;
      return true;
    });
  }, [schedules, schStatusFilter]);

  const paginatedSchedules = useMemo(() => {
    const start = (schCurrentPage - 1) * schPageSize;
    return filteredSchedules.slice(start, start + schPageSize);
  }, [filteredSchedules, schCurrentPage, schPageSize]);

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSchAuditorDept === newSchAuditedDept) {
      showToast('Perhatian Cross-Audit: Auditor harus dari departemen yang BERBEDA untuk objektivitas!', 'error');
      return;
    }
    if (!newSchAuditedArea.trim() || !newSchAuditeePic.trim()) {
      showToast('Area dan PIC Auditee wajib diisi!', 'error');
      return;
    }

    const newSch: Audit5SSchedule = {
      id: `sch-5s-${Date.now()}`,
      period: newSchPeriod,
      auditDate: newSchDate,
      auditorId: currentUser.id,
      auditorName: newSchAuditorName,
      auditorDept: newSchAuditorDept,
      auditedDept: newSchAuditedDept,
      auditedArea: newSchAuditedArea,
      auditeePicId: newSchAuditeePicId || undefined,
      auditeePicName: newSchAuditeePic,
      auditeePicNik: newSchAuditeePicNik || undefined,
      auditeePicPhone: newSchAuditeePicPhone || undefined,
      status: 'scheduled',
      createdAt: new Date().toISOString(),
    };

    await save5SScheduleToDb(newSch);
    showToast('Jadwal Cross-Audit berhasil ditambahkan!', 'success');
    setIsAddScheduleModalOpen(false);
    setNewSchAuditedArea('');
    setNewSchAuditeePic('');
    setNewSchAuditeePicId('');
    setNewSchAuditeePicNik('');
    setNewSchAuditeePicPhone('');
  };

  // =========================================================================
  // RECORDS VIEW & PAGINATION
  // =========================================================================
  const [recordDeptFilter, setRecordDeptFilter] = useState('all');
  const [recordGradeFilter, setRecordGradeFilter] = useState('all');
  const [recordSearchQuery, setRecordSearchQuery] = useState('');
  const [recordCurrentPage, setRecordCurrentPage] = useState(1);
  const recordPageSize = 10;
  const [previewRecordDetail, setPreviewRecordDetail] = useState<Audit5SRecord | null>(null);
  const [printRecordTarget, setPrintRecordTarget] = useState<Audit5SRecord | null>(null);

  useEffect(() => {
    setRecordCurrentPage(1);
  }, [recordDeptFilter, recordGradeFilter, recordSearchQuery]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (recordDeptFilter !== 'all' && r.auditedDept !== recordDeptFilter) return false;
      if (recordGradeFilter !== 'all' && r.grade !== recordGradeFilter) return false;
      if (recordSearchQuery.trim()) {
        const q = recordSearchQuery.toLowerCase();
        return (
          r.auditNumber.toLowerCase().includes(q) ||
          r.auditedArea.toLowerCase().includes(q) ||
          r.auditedDept.toLowerCase().includes(q) ||
          r.auditorName.toLowerCase().includes(q) ||
          r.auditeePicName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, recordDeptFilter, recordGradeFilter, recordSearchQuery]);

  const paginatedRecords = useMemo(() => {
    const start = (recordCurrentPage - 1) * recordPageSize;
    return filteredRecords.slice(start, start + recordPageSize);
  }, [filteredRecords, recordCurrentPage, recordPageSize]);

  // Export Excel
  const handleExportExcel = () => {
    if (records.length === 0) {
      showToast('Tidak ada data audit untuk diekspor.', 'error');
      return;
    }

    const rows = records.map((r, idx) => ({
      No: idx + 1,
      'No. Dokumen Audit': r.auditNumber,
      Tanggal: r.date,
      Waktu: r.time || '-',
      'Departemen Diaudit': r.auditedDept,
      'Area / Lini': r.auditedArea,
      'PIC Area (Auditee)': r.auditeePicName,
      'Auditor Silang': r.auditorName,
      'Departemen Auditor': r.auditorDept,
      'Seiri (Ringkas)': `${r.pillarScores.seiri}%`,
      'Seiton (Rapi)': `${r.pillarScores.seiton}%`,
      'Seiso (Resik)': `${r.pillarScores.seiso}%`,
      'Seiketsu (Rawat)': `${r.pillarScores.seiketsu}%`,
      'Shitsuke (Rajin)': `${r.pillarScores.shitsuke}%`,
      'Total Nilai 5S': `${r.totalScore}%`,
      Grade: r.grade,
      'Total Temuan': r.totalFindingsCount,
      'Temuan Belum Selesai': r.openFindingsCount,
      'Catatan Umum': r.overallNotes || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Cross Audit 5S');
    XLSX.writeFile(wb, `Rekap_Cross_Audit_5S_PT_Seikou_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Laporan Excel 5S berhasil diunduh!', 'success');
  };

  // KPI Statistics for Dashboard
  const dashboardKpi = useMemo(() => {
    const totalAuditCount = records.length;
    if (totalAuditCount === 0) {
      return {
        avgScore: 0,
        gradeACount: 0,
        totalFindings: 0,
        openFindings: 0,
        avgPillars: { seiri: 0, seiton: 0, seiso: 0, seiketsu: 0, shitsuke: 0 },
        deptRankings: [],
      };
    }

    const sumScore = records.reduce((acc, r) => acc + r.totalScore, 0);
    const avgScore = Math.round((sumScore / totalAuditCount) * 10) / 10;
    const gradeACount = records.filter((r) => r.grade === 'A').length;

    let totFind = 0;
    let opnFind = 0;
    const pSums = { seiri: 0, seiton: 0, seiso: 0, seiketsu: 0, shitsuke: 0 };

    records.forEach((r) => {
      totFind += r.totalFindingsCount;
      opnFind += r.openFindingsCount;
      pSums.seiri += r.pillarScores.seiri;
      pSums.seiton += r.pillarScores.seiton;
      pSums.seiso += r.pillarScores.seiso;
      pSums.seiketsu += r.pillarScores.seiketsu;
      pSums.shitsuke += r.pillarScores.shitsuke;
    });

    const avgPillars = {
      seiri: Math.round((pSums.seiri / totalAuditCount) * 10) / 10,
      seiton: Math.round((pSums.seiton / totalAuditCount) * 10) / 10,
      seiso: Math.round((pSums.seiso / totalAuditCount) * 10) / 10,
      seiketsu: Math.round((pSums.seiketsu / totalAuditCount) * 10) / 10,
      shitsuke: Math.round((pSums.shitsuke / totalAuditCount) * 10) / 10,
    };

    // Department Performance Ranking
    const deptMap = new Map<string, { sum: number; count: number; openFindings: number }>();
    records.forEach((r) => {
      const cur = deptMap.get(r.auditedDept) || { sum: 0, count: 0, openFindings: 0 };
      deptMap.set(r.auditedDept, {
        sum: cur.sum + r.totalScore,
        count: cur.count + 1,
        openFindings: cur.openFindings + r.openFindingsCount,
      });
    });

    const deptRankings = Array.from(deptMap.entries())
      .map(([dept, data]) => {
        const avg = Math.round((data.sum / data.count) * 10) / 10;
        let gr: 'A' | 'B' | 'C' | 'D' = 'D';
        if (avg >= 90) gr = 'A';
        else if (avg >= 80) gr = 'B';
        else if (avg >= 70) gr = 'C';
        return {
          dept,
          avgScore: avg,
          auditCount: data.count,
          openFindings: data.openFindings,
          grade: gr,
        };
      })
      .sort((a, b) => b.avgScore - a.avgScore);

    return {
      avgScore,
      gradeACount,
      totalFindings: totFind,
      openFindings: opnFind,
      avgPillars,
      deptRankings,
    };
  }, [records]);

  // Helper for Grade badges
  const renderGradeBadge = (grade: 'A' | 'B' | 'C' | 'D', size: 'sm' | 'md' | 'lg' = 'md') => {
    const meta = {
      A: { label: 'Grade A (Emas)', bg: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
      B: { label: 'Grade B (Perak)', bg: 'bg-blue-100 text-blue-800 border-blue-300' },
      C: { label: 'Grade C (Perunggu)', bg: 'bg-amber-100 text-amber-800 border-amber-300' },
      D: { label: 'Grade D (Koreksi)', bg: 'bg-rose-100 text-rose-800 border-rose-300' },
    }[grade];

    const sizeClass =
      size === 'sm'
        ? 'px-2 py-0.5 text-[10px]'
        : size === 'lg'
        ? 'px-3.5 py-1.5 text-sm font-black'
        : 'px-2.5 py-1 text-xs';

    return (
      <span className={`inline-flex items-center gap-1 font-bold rounded-lg border ${meta.bg} ${sizeClass}`}>
        <Award className="w-3.5 h-3.5" />
        <span>{meta.label}</span>
      </span>
    );
  };

  if (!canAccess5S) {
    return (
      <div className="p-8 text-center bg-white border border-rose-200 rounded-2xl shadow-sm">
        <ShieldCheck className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-[#0B2545]">
          Akses Terbatas (Khusus PIC 5S &amp; Admin HRGA)
        </h2>
        <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
          Menu Cross Audit PIC 5S hanya dapat diakses oleh Administrator HRGA atau karyawan yang telah ditunjuk sebagai PIC 5S melalui menu Kelola Karyawan.
        </p>
      </div>
    );
  }

  const handleStartAuditForPic = (picUser: User) => {
    setSelectedScheduleId('');
    setFormAuditedDept(picUser.department || effectiveDepts[0] || 'Departemen Automotive');
    setFormAuditeePicId(picUser.id);
    setFormAuditeePicName(picUser.name);
    setFormAuditeePicNik(picUser.nik);
    setFormAuditeePicPhone(picUser.phone || '');
    setFormAuditDate(new Date().toISOString().slice(0, 10));
    setActiveTab('new-audit');
    showToast(`Mempersiapkan formulir audit untuk PIC ${picUser.name}`, 'success');
  };

  const pendingScheduleCount = useMemo(
    () => schedules.filter((s) => s.status !== 'completed').length,
    [schedules]
  );

  const navItems: {
    id: typeof activeTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: string;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'new-audit', label: 'Audit', icon: ClipboardCheck },
    {
      id: 'schedules',
      label: 'Data Area',
      icon: CalendarCheck,
      badge: pendingScheduleCount > 0 ? pendingScheduleCount : undefined,
    },
    { id: 'pic5s', label: 'PIC 5S', icon: Users },
    {
      id: 'capa',
      label: 'CAPA',
      icon: AlertOctagon,
      badge: dashboardKpi.openFindings > 0 ? dashboardKpi.openFindings : undefined,
      badgeTone: 'bg-rose-500 text-white',
    },
    {
      id: 'records',
      label: 'Laporan',
      icon: FileSpreadsheet,
      badge: records.length > 0 ? records.length : undefined,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl text-white text-xs font-bold flex items-center space-x-2 transition-all animate-in fade-in slide-in-from-bottom-3 ${
            toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Workspace Container matching Reference Layout */}
      <div className="bg-[#F4F7FC] rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col lg:flex-row min-h-[680px]">
        {/* LEFT NAVY 5S MENU RAIL (Desktop) */}
        <aside className="hidden lg:flex w-52 shrink-0 bg-gradient-to-b from-[#062855] via-[#05234B] to-[#041A38] text-white flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            {/* Brand Title */}
            <div className="px-5 pt-6 pb-5 border-b border-white/10">
              <div className="text-base font-black tracking-tight leading-snug text-white">
                PT Seikou
                <br />
                Seat Cover
              </div>
              <div className="text-[11px] font-medium text-sky-200/80 mt-1">
                Program Cross Audit 5S
              </div>
            </div>

            {/* Vertical Nav Items */}
            <nav className="py-4 px-2.5 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      isActive
                        ? 'bg-[#0277D4] text-white shadow-sm'
                        : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                          item.badgeTone
                            ? item.badgeTone
                            : isActive
                            ? 'bg-white text-[#062855]'
                            : 'bg-white/15 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom 5S Tagline + Wave Illustration */}
          <div className="relative z-10 px-5 pb-8 pt-6">
            <p className="text-[11px] italic font-medium text-sky-100/90 leading-relaxed">
              5S Budaya Kerja untuk Lingkungan Kerja yang Lebih Baik
            </p>
          </div>
          <svg
            viewBox="0 0 220 90"
            className="absolute bottom-0 left-0 w-full h-16 pointer-events-none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 90V52C52 18 135 28 220 74V90H0Z" fill="#0277D4" fillOpacity="0.85" />
            <path d="M0 90V66C70 36 152 55 220 84V90H0Z" fill="#004C97" fillOpacity="0.7" />
          </svg>
        </aside>

        {/* MOBILE / TABLET NAVIGATION BAR */}
        <div className="lg:hidden bg-[#062855] text-white px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-black">PT Seikou Seat Cover</div>
              <div className="text-[10px] text-sky-200">Program Cross Audit PIC 5S</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('new-audit')}
              className="px-3 py-1.5 rounded-lg bg-[#0277D4] text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Audit Baru</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    isActive ? 'bg-[#0277D4] text-white' : 'bg-white/10 text-sky-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white/20">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT MAIN CONTENT WORKSPACE */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Header Bar */}
          <header className="px-4 sm:px-6 py-4 bg-white/80 backdrop-blur-xs border-b border-slate-200/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Left: Clipboard 5S SVG Icon + Title */}
            <div className="flex items-center gap-3.5">
              <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 48 48"
                  className="w-12 h-12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <rect x="6" y="7" width="28" height="36" rx="4" stroke="#062855" strokeWidth="3" fill="#FFFFFF" />
                  <rect x="14" y="3" width="12" height="7" rx="2.5" fill="#062855" />
                  <path
                    d="M14 25L18.5 29.5L27 20"
                    stroke="#062855"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="36" cy="36" r="10" fill="#062855" />
                  <text
                    x="36"
                    y="40"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10"
                    fontWeight="800"
                    fontFamily="sans-serif"
                  >
                    5S
                  </text>
                </svg>
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-[#062855] tracking-tight leading-tight">
                  Cross Audit PIC 5S
                </h1>
                <p className="text-xs sm:text-sm font-semibold text-slate-600">
                  PT Seikou Seat Cover
                </p>
              </div>
            </div>

            {/* Right: Periode Filter, Profile Chip, Quick Actions */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {/* Periode Audit Selector */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                <Calendar className="w-4 h-4 text-[#062855] shrink-0" />
                <div className="leading-tight">
                  <div className="text-[10px] font-semibold text-slate-500">Periode Audit</div>
                  <select
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                    aria-label="Filter Periode Audit"
                    className="text-xs font-bold text-[#062855] bg-transparent focus:outline-none cursor-pointer pr-1"
                  >
                    <option value="all">Semua Periode</option>
                    {availablePeriods.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* User Profile Chip */}
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                <div className="w-8 h-8 rounded-full bg-[#062855] text-white flex items-center justify-center shrink-0">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div className="leading-tight pr-1">
                  <div className="text-xs font-bold text-[#062855] whitespace-nowrap">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500 whitespace-nowrap">
                    {isAdmin ? 'Admin HRGA' : currentUser.position || currentUser.department || 'PIC 5S'}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#062855] border border-slate-200 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span className="hidden sm:inline">Ekspor Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('new-audit')}
                  className="px-3.5 py-2 rounded-xl bg-[#0277D4] hover:bg-[#0264B5] text-white text-xs font-bold transition-colors shadow-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Mulai Audit</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Tab Content Area */}
          <div className="p-4 sm:p-5 lg:p-6 flex-1 space-y-6">
            {/* =================================================================== */}
            {/* TAB 1: DASHBOARD & PERINGKAT 5S                                    */}
            {/* =================================================================== */}
            {activeTab === 'dashboard' && (
              <Audit5SDashboardView
                records={periodFilteredRecords}
                allSchedules={schedules}
                filteredSchedules={periodFilteredSchedules}
                onOpenRecordDetail={(rec) => setPreviewRecordDetail(rec)}
                onStartAuditFromSchedule={handleStartAuditFromSchedule}
                onNavigateTab={(tab, capaStatus) => {
                  if (tab === 'capa' && capaStatus) {
                    setCapaStatusFilter(capaStatus);
                    setCapaScopeFilter('all');
                  }
                  setActiveTab(tab);
                }}
              />
            )}

            {/* =================================================================== */}
            {/* TAB PIC 5S: DIREKTORI TIM PIC 5S                                   */}
            {/* =================================================================== */}
            {activeTab === 'pic5s' && (
              <Audit5SPicDirectoryView
                allUsers={allUsers}
                records={records}
                schedules={schedules}
                isAdmin={isAdmin}
                onStartAuditForPic={handleStartAuditForPic}
              />
            )}

      {/* =================================================================== */}
      {/* TAB 2: JADWAL CROSS AUDIT                                          */}
      {/* =================================================================== */}
      {activeTab === 'schedules' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-black text-sm text-slate-900">
                Matriks Jadwal Cross-Audit (Audit Silang Antar Departemen)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Auditor ditugaskan memeriksa departemen di luar divisinya sendiri demi objektivitas
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={schStatusFilter}
                onChange={(e) => setSchStatusFilter(e.target.value as unknown as typeof schStatusFilter)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Jadwal</option>
                <option value="scheduled">Belum Dilaksanakan</option>
                <option value="completed">Sudah Selesai</option>
              </select>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsAddScheduleModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-sky-300" />
                  <span>Tambah Jadwal</span>
                </button>
              )}
            </div>
          </div>

          {/* Schedules Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#002060] text-white border-b border-slate-900 font-bold uppercase text-[11px]">
                    <th className="py-3 px-3.5 text-center w-12 border-r border-slate-800">No</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Periode & Tanggal</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Departemen & Area Auditee</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">PIC Area 5S</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Auditor Silang (Cross)</th>
                    <th className="py-3 px-3.5 text-center border-r border-slate-800">Status</th>
                    <th className="py-3 px-3.5 text-right w-36">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedSchedules.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Tidak ada jadwal cross-audit pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedSchedules.map((sch, idx) => {
                      const globalIdx = (schCurrentPage - 1) * schPageSize + idx + 1;
                      const isDone = sch.status === 'completed';

                      return (
                        <tr key={sch.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3.5 text-center font-bold text-slate-400 border-r border-slate-100">
                            {globalIdx}
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="font-bold text-slate-900">{sch.period}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>{sch.auditDate}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="font-bold text-blue-900">{sch.auditedDept}</div>
                            <div className="text-[11px] text-slate-600 mt-0.5">{sch.auditedArea}</div>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="font-semibold text-slate-900">{sch.auditeePicName}</div>
                            <div className="text-[10px] text-slate-400">PIC 5S Area</div>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="font-bold text-[#0B2545]">{sch.auditorName}</div>
                            <div className="text-[11px] text-slate-500">Asal: {sch.auditorDept}</div>
                          </td>
                          <td className="py-3 px-3.5 text-center border-r border-slate-100">
                            {isDone ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  <Check className="w-3 h-3" />
                                  <span>Selesai</span>
                                </span>
                                {sch.scoreResult ? (
                                  <span className="block text-[11px] font-mono font-bold text-slate-700 mt-0.5">
                                    {sch.scoreResult}% ({sch.gradeResult})
                                  </span>
                                ) : null}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                <Clock className="w-3 h-3" />
                                <span>Terjadwal</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right">
                            {isDone ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const rec = records.find((r) => r.id === sch.completedAuditId);
                                  if (rec) setPreviewRecordDetail(rec);
                                  else setActiveTab('records');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-700 font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Lihat Hasil</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartAuditFromSchedule(sch)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shadow-xs"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Mulai Audit</span>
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
              currentPage={schCurrentPage}
              totalItems={filteredSchedules.length}
              pageSize={schPageSize}
              onPageChange={setSchCurrentPage}
              itemLabel="jadwal audit"
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: FORMULIR INSPEKSI CROSS-AUDIT DIGITAL                       */}
      {/* =================================================================== */}
      {activeTab === 'new-audit' && (
        <form onSubmit={handleSubmitAudit} className="space-y-6">
          {/* Header & Meta Identitas */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  <span>Lembar Penilaian Cross-Audit 5S Digital</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Isi kriteria penilaian 5 Pilar secara objektif ({checklistItems.length} poin). Unggah semua foto temuan di bagian akhir formulir.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openChecklistManager}
                    className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-amber-300" />
                    <span>Kelola / Tambah Poin 5S</span>
                  </button>
                )}

                {/* Live Score Badge */}
                <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div className="text-right">
                    <div className="text-[10px] text-slate-500 font-bold uppercase">Skor Realtime</div>
                    <div className="text-lg font-black font-mono text-[#0B2545]">
                      {liveCalculation.totalScore}%
                    </div>
                  </div>
                  {renderGradeBadge(liveCalculation.grade, 'sm')}
                </div>
              </div>
            </div>

            {/* Form Identity Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Departemen yang Diaudit (Auditee) *
                </label>
                <select
                  value={formAuditedDept}
                  onChange={(e) => setFormAuditedDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  required
                >
                  {effectiveDepts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Area / Lini Produksi Spesifik *
                </label>
                <input
                  type="text"
                  value={formAuditedArea}
                  onChange={(e) => setFormAuditedArea(e.target.value)}
                  placeholder="Contoh: Lini Sewing Line 1, Rak Kulit, Ruang Press"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  required
                />
              </div>

              {/* Auditee PIC Selection (PIC 5S Only) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">
                    Pilih Karyawan PIC 5S Area (Auditee) *
                  </label>
                  <span className="text-[10px] font-semibold flex items-center gap-1 bg-amber-100 text-amber-900 px-1.5 py-0.2 rounded">
                    <BellRing className="w-2.5 h-2.5 text-amber-700 animate-pulse" />
                    <span>Khusus PIC 5S</span>
                  </span>
                </div>
                <div className="space-y-1.5">
                  <select
                    value={formAuditeePicId}
                    onChange={(e) => {
                      const selId = e.target.value;
                      setFormAuditeePicId(selId);
                      const matched = pic5SEmployees.find((u) => u.id === selId);
                      if (matched) {
                        setFormAuditeePicName(matched.name);
                        setFormAuditeePicNik(matched.nik);
                        if (matched.phone) setFormAuditeePicPhone(matched.phone);
                        if (matched.department) setFormAuditedDept(matched.department);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none text-xs"
                  >
                    <option value="">
                      {pic5SEmployees.length > 0
                        ? `-- Pilih dari Daftar PIC 5S PT Seikou (${pic5SEmployees.length}) --`
                        : '-- Belum Ada Karyawan dengan Akses PIC 5S --'}
                    </option>
                    {pic5SEmployees.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (NIK: {u.nik}) • {u.department}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={formAuditeePicName}
                      onChange={(e) => setFormAuditeePicName(e.target.value)}
                      placeholder="Nama PIC 5S"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      value={formAuditeePicNik}
                      onChange={(e) => setFormAuditeePicNik(e.target.value)}
                      placeholder="NIK Karyawan"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                    />
                  </div>

                  <input
                    type="text"
                    value={formAuditeePicPhone}
                    onChange={(e) => setFormAuditeePicPhone(e.target.value)}
                    placeholder="No. WhatsApp PIC (Contoh: 0812xxxx)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  />

                  <p className="text-[10px] text-slate-500 leading-tight">
                    Hanya menampilkan karyawan yang sudah diberi hak akses PIC 5S oleh Admin HRGA.
                  </p>
                </div>
              </div>


              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Departemen Auditor Silang (Cross-Auditor) *
                </label>
                <select
                  value={formAuditorDept}
                  onChange={(e) => setFormAuditorDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  required
                >
                  {effectiveDepts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Auditor Silang *
                </label>
                <input
                  type="text"
                  value={formAuditorName}
                  onChange={(e) => setFormAuditorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tanggal & Jam Audit *
                </label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={formAuditDate}
                    onChange={(e) => setFormAuditDate(e.target.value)}
                    className="w-3/5 px-3 py-2 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    value={formAuditTime}
                    onChange={(e) => setFormAuditTime(e.target.value)}
                    className="w-2/5 px-2 py-2 rounded-xl border border-slate-200 font-medium text-center focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 5 Pillars Checklist Form */}
          <div className="space-y-4">
            {SEIKOU_5S_PILLARS.map((pilar) => {
              const items = checklistItems.filter((i) => i.pillar === pilar.id);
              const pilarScore = liveCalculation.pillarScores[pilar.id] || 0;

              return (
                <div
                  key={pilar.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                >
                  {/* Pillar Section Header */}
                  <div
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-white"
                    style={{ backgroundColor: pilar.color }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm uppercase tracking-wide">
                        {pilar.japanese} ({pilar.indonesian})
                      </span>
                      <span className="text-xs opacity-90">• {pilar.motto}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openAddChecklistPointModal(pilar.id)}
                          className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                          title={`Tambah poin audit baru pada pilar ${pilar.japanese}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Poin</span>
                        </button>
                      )}
                      <div className="flex items-center gap-2 font-mono font-black text-sm bg-black/20 px-3 py-1 rounded-lg">
                        <span>Nilai:</span>
                        <span>{pilarScore}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Checklist Items for this Pillar */}
                  <div className="divide-y divide-slate-100 p-2 sm:p-4 space-y-3">
                    {items.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Belum ada poin penilaian pada pilar {pilar.japanese}.
                        {isAdmin && ' Klik "+ Tambah Poin" di atas untuk menambahkan kriteria.'}
                      </div>
                    ) : (
                      items.map((item) => {
                        const sc = itemScores[item.id] || {
                          itemId: item.id,
                          pillar: item.pillar,
                          score: 4,
                          hasFinding: false,
                          status: 'closed',
                        };
                        const hasFinding = sc.hasFinding;

                        return (
                          <div
                            key={item.id}
                            className={`p-3.5 rounded-xl border transition-all ${
                              hasFinding
                                ? 'bg-rose-50/40 border-rose-200'
                                : 'bg-slate-50/50 border-slate-200/80 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                              <div className="flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                                    {item.code}
                                  </span>
                                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                                    {item.title}
                                  </h4>
                                  {isAdmin && (
                                    <div className="inline-flex items-center gap-1 ml-1">
                                      <button
                                        type="button"
                                        onClick={() => openEditChecklistPointModal(item)}
                                        className="p-1 rounded-md text-slate-500 hover:text-[#0B2545] hover:bg-slate-200/80 transition-colors cursor-pointer"
                                        title={`Edit poin ${item.code}`}
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteChecklistPoint(item)}
                                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                        title={`Hapus poin ${item.code}`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                                  {item.question}
                                </p>
                                {item.standardCriteria && (
                                  <div className="mt-1 text-[11px] text-slate-500 italic">
                                    Standar Penilaian: {item.standardCriteria}
                                  </div>
                                )}
                              </div>

                            {/* Score Selector (1 - 5) */}
                            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((val) => {
                                  const isSelected = sc.score === val;
                                  return (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() => handleScoreChange(item.id, val)}
                                      className={`w-8 h-8 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center ${
                                        isSelected
                                          ? val <= 2
                                            ? 'bg-rose-600 text-white shadow-xs'
                                            : val === 3
                                            ? 'bg-amber-500 text-white shadow-xs'
                                            : 'bg-emerald-600 text-white shadow-xs'
                                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                      }`}
                                      title={`Beri Nilai ${val}`}
                                    >
                                      {val}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="text-[10px] text-slate-500 font-medium">
                                {sc.score === 5
                                  ? 'Sangat Baik (Sempurna)'
                                  : sc.score === 4
                                  ? 'Baik (Sesuai Standar)'
                                  : sc.score === 3
                                  ? 'Cukup (Ada Catatan)'
                                  : sc.score === 2
                                  ? 'Kurang (Temuan Minor)'
                                  : 'Sangat Buruk (Temuan Kritis)'}
                              </div>
                            </div>
                          </div>

                          {/* Finding Sub-form if score <= 3 or manually toggled */}
                          {hasFinding && (
                            <div className="mt-3.5 pt-3 border-t border-rose-200/80 bg-white p-3.5 rounded-xl border border-rose-200 space-y-3 animate-in fade-in duration-150">
                              <div className="flex items-center justify-between text-xs font-bold text-rose-700">
                                <span className="flex items-center gap-1.5">
                                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                                  <span>Catatan Temuan Ketidaksesuaian (CAPA)</span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <label className="text-[11px] text-slate-500">Tingkat Keparahan:</label>
                                  <select
                                    value={sc.findingSeverity || 'minor'}
                                    onChange={(e) =>
                                      handleFindingDetailChange(
                                        item.id,
                                        'findingSeverity',
                                        e.target.value as 'minor' | 'mayor' | 'kritis'
                                      )
                                    }
                                    className="px-2 py-1 rounded-md border border-slate-200 text-[11px] font-bold text-slate-800"
                                  >
                                    <option value="minor">Minor</option>
                                    <option value="mayor">Mayor</option>
                                    <option value="kritis">Kritis (K3 / Bahaya)</option>
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1">
                                    Deskripsi Temuan / Kondisi Aktual di Lapangan *
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={sc.findingDescription || ''}
                                    onChange={(e) =>
                                      handleFindingDetailChange(
                                        item.id,
                                        'findingDescription',
                                        e.target.value
                                      )
                                    }
                                    placeholder="Jelaskan barang apa yang tidak rapi, lokasi spesifik, atau potensi bahaya..."
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
                                    required={hasFinding}
                                  />
                                </div>

                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1">
                                    Rekomendasi Tindakan Perbaikan yang Disepakati *
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={sc.correctiveAction || ''}
                                    onChange={(e) =>
                                      handleFindingDetailChange(
                                        item.id,
                                        'correctiveAction',
                                        e.target.value
                                      )
                                    }
                                    placeholder="Tindakan yang harus dilakukan oleh PIC area..."
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
                                    required={hasFinding}
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs items-end">
                                <div>
                                  <label className="block font-semibold text-slate-700 mb-1">
                                    Target Tanggal Selesai (Due Date) *
                                  </label>
                                  <input
                                    type="date"
                                    value={sc.actionTargetDate || ''}
                                    onChange={(e) =>
                                      handleFindingDetailChange(
                                        item.id,
                                        'actionTargetDate',
                                        e.target.value
                                      )
                                    }
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200"
                                    required={hasFinding}
                                  />
                                </div>
                                <div className="text-[11px] text-slate-500 italic">
                                  Foto bukti temuan dapat diunggah sekaligus pada bagian akhir formulir audit.
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* End-of-Form Multi Finding Photo Upload + Captions */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#0277D4]" />
                  <span>Dokumentasi Foto Temuan 5S (Upload di Akhir Audit)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unggah beberapa foto temuan sekaligus beserta keterangan temuan masing-masing (opsional jika tidak ada temuan visual).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B2545] border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors">
                  <ImagePlus className="w-4 h-4 text-[#0277D4]" />
                  <span>{isCompressingBatchPhotos ? 'Memproses Foto...' : 'Pilih Banyak Foto Sekaligus'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleBatchFindingPhotosUpload}
                    disabled={isCompressingBatchPhotos}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleAddFindingPhotoSlot}
                  className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4 text-sky-300" />
                  <span>Tambah Slot Foto</span>
                </button>
              </div>
            </div>

            {formFindingPhotos.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 text-center space-y-2">
                <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-600">
                  Belum ada foto temuan yang dilampirkan.
                </p>
                <p className="text-[11px] text-slate-500">
                  Klik &ldquo;Pilih Banyak Foto Sekaligus&rdquo; atau &ldquo;Tambah Slot Foto&rdquo; di kanan atas untuk mengunggah dokumentasi temuan dan keterangannya.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {formFindingPhotos.map((fp, idx) => (
                  <div
                    key={fp.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3 relative"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#0B2545]">
                        Foto Temuan #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          value={fp.pillar || ''}
                          onChange={(e) =>
                            handleUpdateFindingPhoto(fp.id, {
                              pillar: (e.target.value || undefined) as Pillar5S | undefined,
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
                          aria-label={`Pilar terkait Foto Temuan ${idx + 1}`}
                        >
                          <option value="">Umum / Lintas Pilar</option>
                          {SEIKOU_5S_PILLARS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.japanese} ({p.indonesian})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveFindingPhoto(fp.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                          title="Hapus Foto Temuan Ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <FileUploadField
                      label="File / Foto Bukti Temuan *"
                      value={fp.photoUrl}
                      onChange={(url) => handleUpdateFindingPhoto(fp.id, { photoUrl: url })}
                    />

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Keterangan Temuan *
                      </label>
                      <textarea
                        rows={2}
                        value={fp.caption}
                        onChange={(e) =>
                          handleUpdateFindingPhoto(fp.id, { caption: e.target.value })
                        }
                        placeholder="Jelaskan kondisi temuan, lokasi spesifik, atau perbaikan yang diperlukan..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes & Digital Signatures */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-black text-slate-900">
              Catatan Akhir & Pengesahan Digital Cross-Audit
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Umum / Rekomendasi Auditor Silang
              </label>
              <textarea
                rows={3}
                value={formOverallNotes}
                onChange={(e) => setFormOverallNotes(e.target.value)}
                placeholder="Catatan umum mengenai kedisiplinan 5S, respon tim, atau apresiasi kebersihan area..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
              {/* Auditor Signature */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Tanda Tangan Auditor Silang ({formAuditorName})</span>
                  {auditorSignature && <span className="text-[11px] text-emerald-600 font-bold">✓ Terisi</span>}
                </div>
                <SignatureParafPad
                  value={auditorSignature}
                  onChange={setAuditorSignature}
                  label="Paraf / Tanda Tangan Auditor Silang"
                />
              </div>

              {/* Auditee PIC Signature */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Tanda Tangan PIC Area ({formAuditeePicName || 'Auditee'})</span>
                  {auditeeSignature && <span className="text-[11px] text-emerald-600 font-bold">✓ Terisi</span>}
                </div>
                <SignatureParafPad
                  value={auditeeSignature}
                  onChange={setAuditeeSignature}
                  label="Paraf / Tanda Tangan PIC Area (Auditee)"
                />
              </div>
            </div>

            {/* Submit Bar */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmittingAudit}
                className="px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black shadow-md transition-all cursor-pointer flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{isSubmittingAudit ? 'Menyimpan...' : 'Simpan & Publikasikan Hasil Audit'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* =================================================================== */}
      {/* TAB 4: TINDAKAN KOREKTIF (CAPA / TEMUAN)                            */}
      {/* =================================================================== */}
      {activeTab === 'capa' && (
        <div className="space-y-4">
          {/* Quick Scope Filter Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCapaScopeFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  capaScopeFilter === 'all'
                    ? 'bg-[#0B2545] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>Semua Temuan Pabrik</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
                  {allFindings.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCapaScopeFilter('mine')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  capaScopeFilter === 'mine'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                <BellRing className="w-3.5 h-3.5 text-amber-800" />
                <span>Tugas Perbaikan Saya</span>
                {myFindingsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-600 text-white font-mono font-black animate-pulse">
                    {myFindingsCount}
                  </span>
                )}
              </button>
            </div>

            <div className="text-xs text-slate-500 hidden sm:block">
              {capaScopeFilter === 'mine'
                ? `Menampilkan ${filteredFindings.length} temuan perbaikan yang ditugaskan kepada Anda (${currentUser.name})`
                : `Total ${allFindings.length} temuan ketidaksesuaian lintas departemen`}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={capaSearchQuery}
                onChange={(e) => setCapaSearchQuery(e.target.value)}
                placeholder="Cari temuan, area, PIC, atau tindakan perbaikan..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={capaStatusFilter}
                onChange={(e) => setCapaStatusFilter(e.target.value as unknown as typeof capaStatusFilter)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Status Temuan</option>
                <option value="open">Open (Belum Dikerjakan)</option>
                <option value="in_progress">In Progress (Sedang Diperbaiki)</option>
                <option value="closed">Closed (Selesai & Terverifikasi)</option>
              </select>

              <select
                value={capaDeptFilter}
                onChange={(e) => setCapaDeptFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Departemen</option>
                {effectiveDepts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>


          {/* Findings Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#002060] text-white border-b border-slate-900 font-bold uppercase text-[11px]">
                    <th className="py-3 px-3.5 text-center w-12 border-r border-slate-800">No</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Area & Tanggal</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Pilar & Kriteria</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Uraian Temuan (Before)</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Tindakan Perbaikan (After)</th>
                    <th className="py-3 px-3.5 text-center border-r border-slate-800">Severity</th>
                    <th className="py-3 px-3.5 text-center border-r border-slate-800">Status</th>
                    <th className="py-3 px-3.5 text-right w-28">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedFindings.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Tidak ada temuan ketidaksesuaian pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedFindings.map(({ record, finding, checklistItem }, idx) => {
                      const globalIdx = (capaCurrentPage - 1) * capaPageSize + idx + 1;
                      const isClosed = finding.status === 'closed';

                      return (
                        <tr key={`${record.id}-${finding.itemId}`} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3.5 text-center font-bold text-slate-400 border-r border-slate-100">
                            {globalIdx}
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{record.auditedArea}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{record.auditedDept}</div>
                            <div className="text-[10px] text-blue-950 bg-blue-50/80 px-1.5 py-0.5 rounded border border-blue-200/60 mt-1 inline-flex items-center gap-1">
                              <span className="text-slate-500">PIC:</span>
                              <span className="font-bold text-[#0B2545]">{record.auditeePicName}</span>
                              {record.auditeePicNik && <span className="font-mono text-slate-500">({record.auditeePicNik})</span>}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">{record.date}</div>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <span className="font-mono font-bold text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-800 mr-1">
                              {checklistItem.code}
                            </span>
                            <span className="font-semibold text-slate-800">{checklistItem.title}</span>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100 max-w-xs">
                            <p className="text-slate-800 font-medium leading-relaxed">
                              {finding.findingDescription || '-'}
                            </p>
                            {finding.findingPhotoUrl && (
                              <a
                                href={finding.findingPhotoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline mt-1 mr-2"
                              >
                                <Camera className="w-3 h-3" />
                                <span>Lihat Foto Temuan</span>
                              </a>
                            )}
                            {record.findingPhotos && record.findingPhotos.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setPreviewRecordDetail(record)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0277D4] hover:underline mt-1 cursor-pointer"
                              >
                                <Camera className="w-3 h-3" />
                                <span>Lihat {record.findingPhotos.length} Foto Temuan</span>
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100 max-w-xs">
                            <p className="text-slate-700 leading-relaxed">
                              {finding.correctiveAction || 'Belum diisi'}
                            </p>
                            {finding.actionTargetDate && (
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                Target: {finding.actionTargetDate}
                              </div>
                            )}
                            {finding.afterPhotoUrl && (
                              <a
                                href={finding.afterPhotoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline mt-1"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Foto Bukti Perbaikan (After)</span>
                              </a>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-center border-r border-slate-100">
                            {finding.findingSeverity === 'kritis' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                Kritis
                              </span>
                            ) : finding.findingSeverity === 'mayor' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                Mayor
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                                Minor
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-center border-r border-slate-100">
                            {isClosed ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <Check className="w-3 h-3" />
                                <span>Closed</span>
                              </span>
                            ) : finding.status === 'in_progress' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                <Clock className="w-3 h-3" />
                                <span>In Progress</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Open</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {(() => {
                                const resolvedPhone =
                                  record.auditeePicPhone ||
                                  allUsers.find(
                                    (u) =>
                                      (record.auditeePicNik && u.nik === record.auditeePicNik) ||
                                      u.name.trim().toLowerCase() === record.auditeePicName.trim().toLowerCase()
                                  )?.phone;

                                if (!resolvedPhone) return null;
                                const cleanPhone = resolvedPhone.replace(/^0/, '62').replace(/[^0-9]/g, '');

                                return (
                                  <a
                                    href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                                      `Halo Rekan ${record.auditeePicName}, mohon ditindaklanjuti temuan Cross Audit 5S (${checklistItem.code} - ${checklistItem.title}) di area ${record.auditedArea}. Target perbaikan: ${finding.actionTargetDate || 'segera'}. Terima kasih.`
                                    )}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors inline-flex items-center"
                                    title={`Kirim Pengingat WhatsApp ke ${record.auditeePicName} (${cleanPhone})`}
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </a>
                                );
                              })()}

                              <button
                                type="button"
                                onClick={() => openUpdateCapaModal(record, finding)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0B2545] hover:bg-slate-800 text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                              >
                                <span>Update CAPA</span>
                              </button>
                            </div>
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControl
              currentPage={capaCurrentPage}
              totalItems={filteredFindings.length}
              pageSize={capaPageSize}
              onPageChange={setCapaCurrentPage}
              itemLabel="temuan audit"
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: RIWAYAT & CETAK LAPORAN 5S                                  */}
      {/* =================================================================== */}
      {activeTab === 'records' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recordSearchQuery}
                onChange={(e) => setRecordSearchQuery(e.target.value)}
                placeholder="Cari No. Dokumen, area, auditor, atau PIC..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={recordDeptFilter}
                onChange={(e) => setRecordDeptFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Departemen</option>
                {effectiveDepts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={recordGradeFilter}
                onChange={(e) => setRecordGradeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700"
              >
                <option value="all">Semua Predikat Grade</option>
                <option value="A">Grade A (&ge; 90%)</option>
                <option value="B">Grade B (80 - 89%)</option>
                <option value="C">Grade C (70 - 79%)</option>
                <option value="D">Grade D (&lt; 70%)</option>
              </select>
            </div>
          </div>

          {/* Records Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#002060] text-white border-b border-slate-900 font-bold uppercase text-[11px]">
                    <th className="py-3 px-3.5 text-center w-12 border-r border-slate-800">No</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">No. Dokumen & Tanggal</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Departemen & Area</th>
                    <th className="py-3 px-3.5 border-r border-slate-800">Auditor Silang & PIC</th>
                    <th className="py-3 px-3.5 text-center border-r border-slate-800">Skor Total</th>
                    <th className="py-3 px-3.5 text-center border-r border-slate-800">Grade</th>
                    <th className="py-3 px-3.5 text-center border-r border-slate-800">Temuan</th>
                    <th className="py-3 px-3.5 text-right w-36">Aksi Laporan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Belum ada arsip riwayat cross-audit pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((rec, idx) => {
                      const globalIdx = (recordCurrentPage - 1) * recordPageSize + idx + 1;

                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3.5 text-center font-bold text-slate-400 border-r border-slate-100">
                            {globalIdx}
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="font-mono font-bold text-slate-900">{rec.auditNumber}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {rec.date} • {rec.time || 'WIB'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="font-bold text-blue-900">{rec.auditedDept}</div>
                            <div className="text-[11px] text-slate-600 mt-0.5">{rec.auditedArea}</div>
                          </td>
                          <td className="py-3 px-3.5 border-r border-slate-100">
                            <div className="text-slate-900 font-semibold">
                              Auditor: <strong>{rec.auditorName}</strong> ({rec.auditorDept})
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              PIC: {rec.auditeePicName}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-center border-r border-slate-100">
                            <span className="font-mono font-black text-sm text-[#0B2545]">
                              {rec.totalScore}%
                            </span>
                          </td>
                          <td className="py-3 px-3.5 text-center border-r border-slate-100">
                            {renderGradeBadge(rec.grade, 'sm')}
                          </td>
                          <td className="py-3 px-3.5 text-center border-r border-slate-100">
                            {rec.totalFindingsCount > 0 ? (
                              <span className="text-[11px] font-bold text-rose-700 block">
                                {rec.openFindingsCount} Open / {rec.totalFindingsCount} Total
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-emerald-700 block">Nihil Temuan</span>
                            )}
                            {rec.findingPhotos && rec.findingPhotos.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0277D4] mt-0.5">
                                <Camera className="w-3 h-3" />
                                <span>{rec.findingPhotos.length} Foto</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewRecordDetail(rec)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-700 transition-colors cursor-pointer"
                                title="Lihat Detail Lembar Audit"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintRecordTarget(rec)}
                                className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                                title="Cetak Lembar Audit Resmi (Papan 5S)"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControl
              currentPage={recordCurrentPage}
              totalItems={filteredRecords.length}
              pageSize={recordPageSize}
              onPageChange={setRecordCurrentPage}
              itemLabel="riwayat audit"
            />
          </div>
        </div>
      )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MODAL: TAMBAH JADWAL AUDIT BARU                                     */}
      {/* =================================================================== */}
      {isAddScheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-sky-300" />
                  <span>Jadwalkan Cross-Audit 5S Silang</span>
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">PT Seikou Seat Cover</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddScheduleModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSchedule} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Periode Pelaksanaan *</label>
                <input
                  type="text"
                  value={newSchPeriod}
                  onChange={(e) => setNewSchPeriod(e.target.value)}
                  placeholder="Contoh: Minggu 3 - November 2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Tanggal Audit *</label>
                <input
                  type="date"
                  value={newSchDate}
                  onChange={(e) => setNewSchDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  required
                />
              </div>

              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
                <div className="text-[11px] font-bold text-blue-900 uppercase">
                  Konsep Cross-Audit (Audit Silang Antar Departemen)
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Departemen Asal Auditor Silang *
                  </label>
                  <select
                    value={newSchAuditorDept}
                    onChange={(e) => setNewSchAuditorDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium"
                    required
                  >
                    {effectiveDepts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Auditor *</label>
                  <input
                    type="text"
                    value={newSchAuditorName}
                    onChange={(e) => setNewSchAuditorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Departemen Tujuan yang Diaudit (Auditee) *
                  </label>
                  <select
                    value={newSchAuditedDept}
                    onChange={(e) => setNewSchAuditedDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium"
                    required
                  >
                    {effectiveDepts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Lini / Area Spesifik yang Diperiksa *
                  </label>
                  <input
                    type="text"
                    value={newSchAuditedArea}
                    onChange={(e) => setNewSchAuditedArea(e.target.value)}
                    placeholder="Contoh: Lini Sewing Automotive Line 1 & Line 2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700">
                    Nama PIC 5S Area Auditee *
                  </label>
                  <select
                    value={newSchAuditeePicId}
                    onChange={(e) => {
                      const selId = e.target.value;
                      setNewSchAuditeePicId(selId);
                      const matched = pic5SEmployees.find((u) => u.id === selId);
                      if (matched) {
                        setNewSchAuditeePic(matched.name);
                        setNewSchAuditeePicNik(matched.nik);
                        setNewSchAuditeePicPhone(matched.phone || '');
                        if (matched.department) setNewSchAuditedDept(matched.department);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="">
                      {pic5SEmployees.length > 0
                        ? `-- Pilih dari Daftar PIC 5S (${pic5SEmployees.length}) --`
                        : '-- Belum Ada PIC 5S Terdaftar --'}
                    </option>
                    {pic5SEmployees.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (NIK: {u.nik}) • {u.department}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newSchAuditeePic}
                    onChange={(e) => setNewSchAuditeePic(e.target.value)}
                    placeholder="Nama PIC 5S area yang diaudit"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium bg-white"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddScheduleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white font-black"
                >
                  Simpan Jadwal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: UPDATE CAPA / TINDAKAN PERBAIKAN                             */}
      {/* =================================================================== */}
      {editingFindingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <AlertOctagon className="w-5 h-5 text-amber-400" />
                  <span>Update Tindak Lanjut Temuan (CAPA)</span>
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  {editingFindingTarget.record.auditedArea} • {editingFindingTarget.record.auditNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingFindingTarget(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                <div className="text-[11px] font-bold text-rose-800 uppercase">Uraian Temuan Awal:</div>
                <p className="text-slate-800 mt-1 font-medium">
                  {editingFindingTarget.finding.findingDescription || '-'}
                </p>
                {editingFindingTarget.finding.findingPhotoUrl && (
                  <a
                    href={editingFindingTarget.finding.findingPhotoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline mt-1.5"
                  >
                    <Camera className="w-3 h-3" />
                    <span>Lihat Foto Before</span>
                  </a>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tindakan Perbaikan yang Telah Dilakukan (Action Taken) *
                </label>
                <textarea
                  rows={3}
                  value={capaActionInput}
                  onChange={(e) => setCapaActionInput(e.target.value)}
                  placeholder="Jelaskan tindakan pembersihan, penataan, atau perbaikan yang sudah diselesaikan..."
                  className="w-full p-3 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                  required
                />
              </div>

              <div>
                <FileUploadField
                  label="Foto Bukti Perbaikan Setelah Selesai (After)"
                  value={capaAfterPhoto}
                  onChange={setCapaAfterPhoto}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Status Penyelesaian *</label>
                <select
                  value={capaNewStatus}
                  onChange={(e) => setCapaNewStatus(e.target.value as unknown as typeof capaNewStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
                >
                  <option value="open">Open (Belum Selesai)</option>
                  <option value="in_progress">In Progress (Sedang Dikerjakan)</option>
                  <option value="closed">Closed (Tuntas & Diverifikasi Auditor)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingFindingTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveCapaUpdate}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: DETAIL AUDIT RECORD VIEW                                     */}
      {/* =================================================================== */}
      {previewRecordDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-400" />
                  <span>Lembar Hasil Audit: {previewRecordDetail.auditNumber}</span>
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  {previewRecordDetail.auditedDept} • {previewRecordDetail.auditedArea}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecordDetail(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Summary Header */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-center">
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Skor Total</div>
                  <div className="text-2xl font-black font-mono text-[#0B2545] mt-0.5">
                    {previewRecordDetail.totalScore}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Grade Predikat</div>
                  <div className="mt-1">{renderGradeBadge(previewRecordDetail.grade, 'sm')}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Auditor Silang</div>
                  <div className="font-bold text-slate-800 mt-1">{previewRecordDetail.auditorName}</div>
                  <div className="text-[10px] text-slate-500">{previewRecordDetail.auditorDept}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">PIC Area Auditee</div>
                  <div className="font-bold text-slate-800 mt-1">{previewRecordDetail.auditeePicName}</div>
                  <div className="text-[10px] text-slate-500">{previewRecordDetail.auditedDept}</div>
                </div>
              </div>

              {/* 5 Pillars Breakdown */}
              <div className="grid grid-cols-5 gap-2 text-center">
                {SEIKOU_5S_PILLARS.map((p) => (
                  <div key={p.id} className="p-2.5 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">{p.indonesian}</div>
                    <div className="text-sm font-black font-mono text-slate-900 mt-0.5">
                      {previewRecordDetail.pillarScores[p.id]}%
                    </div>
                  </div>
                ))}
              </div>

              {/* Notes */}
              {previewRecordDetail.overallNotes && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                  <span className="font-bold text-blue-950 block">Catatan Auditor:</span>
                  <p className="text-slate-800 mt-1 leading-relaxed">{previewRecordDetail.overallNotes}</p>
                </div>
              )}

              {/* Documentation Photos Gallery */}
              {previewRecordDetail.findingPhotos && previewRecordDetail.findingPhotos.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-[#0277D4]" />
                    <span>Dokumentasi Foto Temuan ({previewRecordDetail.findingPhotos.length} Foto)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {previewRecordDetail.findingPhotos.map((fp, fIdx) => {
                      const pillarMeta = fp.pillar
                        ? SEIKOU_5S_PILLARS.find((p) => p.id === fp.pillar)
                        : null;
                      return (
                        <div
                          key={fp.id || fIdx}
                          className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => openMediaInNewTab(fp.photoUrl)}
                            className="block w-full relative group bg-slate-200 cursor-pointer text-left"
                          >
                            <img
                              src={resolveMediaDisplayUrl(fp.photoUrl)}
                              alt={fp.caption || `Foto Temuan ${fIdx + 1}`}
                              className="w-full h-40 object-cover"
                            />
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold flex items-center gap-1 opacity-90 group-hover:opacity-100">
                              <ExternalLink className="w-3 h-3" />
                              <span>Buka</span>
                            </span>
                          </button>
                          <div className="p-2.5 space-y-1 flex-1">
                            {pillarMeta && (
                              <span
                                className="inline-block px-2 py-0.5 rounded text-[10px] font-bold text-white"
                                style={{ backgroundColor: pillarMeta.color }}
                              >
                                {pillarMeta.japanese} ({pillarMeta.indonesian})
                              </span>
                            )}
                            <p className="text-xs text-slate-800 font-medium leading-relaxed">
                              {fp.caption || '-'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div className="text-center p-3 border border-slate-200 rounded-xl">
                  <div className="text-[10px] text-slate-400 uppercase font-bold mb-1">
                    Auditor Silang: {previewRecordDetail.auditorName}
                  </div>
                  {previewRecordDetail.auditorSignatureUrl ? (
                    <img
                      src={previewRecordDetail.auditorSignatureUrl}
                      alt="Paraf Auditor"
                      className="h-16 mx-auto object-contain"
                    />
                  ) : (
                    <span className="text-slate-400 italic">Terverifikasi digital</span>
                  )}
                </div>

                <div className="text-center p-3 border border-slate-200 rounded-xl">
                  <div className="text-[10px] text-slate-400 uppercase font-bold mb-1">
                    PIC Area Auditee: {previewRecordDetail.auditeePicName}
                  </div>
                  {previewRecordDetail.auditeeSignatureUrl ? (
                    <img
                      src={previewRecordDetail.auditeeSignatureUrl}
                      alt="Paraf PIC Auditee"
                      className="h-16 mx-auto object-contain"
                    />
                  ) : (
                    <span className="text-slate-400 italic">Terverifikasi digital</span>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setPrintRecordTarget(previewRecordDetail)}
                className="px-3.5 py-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Lembar Resmi</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewRecordDetail(null)}
                className="px-4 py-2 rounded-xl bg-[#0B2545] text-white font-bold text-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL / PRINT VIEW: LEMBAR AUDIT RESMI SIAP CETAK (PAPAN 5S)        */}
      {/* =================================================================== */}
      {printRecordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 p-6 sm:p-8 space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Top Toolbar (Non-print) */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="text-xs text-slate-500 font-bold">
                Tampilan Lembar Siap Cetak untuk Papan Kontrol 5S
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-[#0B2545] text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Lembar Ini</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintRecordTarget(null)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Sheet */}
            <div className="border-2 border-slate-800 p-6 rounded-xl space-y-5 text-slate-900">
              {/* Header Company */}
              <div className="flex items-center justify-between border-b-2 border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-black tracking-tight uppercase">
                    PT SEIKOU SEAT COVER
                  </h2>
                  <div className="text-xs font-bold text-slate-700">
                    KABUPATEN BANDUNG — JAWA BARAT
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Sistem Manajemen Mutu &amp; Budaya 5S (Ringkas, Rapi, Resik, Rawat, Rajin)
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-black text-sm bg-slate-900 text-white px-3 py-1 rounded">
                    {printRecordTarget.auditNumber}
                  </div>
                  <div className="text-[11px] text-slate-600 font-semibold mt-1">
                    Tanggal: {printRecordTarget.date} ({printRecordTarget.time || 'WIB'})
                  </div>
                </div>
              </div>

              {/* Identity Matrix */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div>
                  <div>
                    Departemen Auditee:{' '}
                    <strong className="text-blue-900">{printRecordTarget.auditedDept}</strong>
                  </div>
                  <div className="mt-1">
                    Area / Lini Produksi:{' '}
                    <strong className="text-slate-900">{printRecordTarget.auditedArea}</strong>
                  </div>
                  <div className="mt-1">
                    PIC 5S Area: <strong>{printRecordTarget.auditeePicName}</strong>
                  </div>
                </div>
                <div>
                  <div>
                    Departemen Auditor Silang:{' '}
                    <strong>{printRecordTarget.auditorDept}</strong>
                  </div>
                  <div className="mt-1">
                    Auditor Silang: <strong>{printRecordTarget.auditorName}</strong>
                  </div>
                  <div className="mt-1">
                    Total Temuan: <strong>{printRecordTarget.totalFindingsCount} catatan</strong>
                  </div>
                </div>
              </div>

              {/* Score Summary Box */}
              <div className="grid grid-cols-6 gap-2 text-center text-xs">
                <div className="p-2 border border-slate-300 rounded bg-slate-50 font-bold">
                  <div>Seiri (Ringkas)</div>
                  <div className="text-base font-black font-mono mt-0.5">
                    {printRecordTarget.pillarScores.seiri}%
                  </div>
                </div>
                <div className="p-2 border border-slate-300 rounded bg-slate-50 font-bold">
                  <div>Seiton (Rapi)</div>
                  <div className="text-base font-black font-mono mt-0.5">
                    {printRecordTarget.pillarScores.seiton}%
                  </div>
                </div>
                <div className="p-2 border border-slate-300 rounded bg-slate-50 font-bold">
                  <div>Seiso (Resik)</div>
                  <div className="text-base font-black font-mono mt-0.5">
                    {printRecordTarget.pillarScores.seiso}%
                  </div>
                </div>
                <div className="p-2 border border-slate-300 rounded bg-slate-50 font-bold">
                  <div>Seiketsu (Rawat)</div>
                  <div className="text-base font-black font-mono mt-0.5">
                    {printRecordTarget.pillarScores.seiketsu}%
                  </div>
                </div>
                <div className="p-2 border border-slate-300 rounded bg-slate-50 font-bold">
                  <div>Shitsuke (Rajin)</div>
                  <div className="text-base font-black font-mono mt-0.5">
                    {printRecordTarget.pillarScores.shitsuke}%
                  </div>
                </div>
                <div className="p-2 border-2 border-blue-900 rounded bg-blue-50 font-black text-[#0B2545]">
                  <div>SKOR AKHIR</div>
                  <div className="text-xl font-black font-mono mt-0.5">
                    {printRecordTarget.totalScore}%
                  </div>
                  <div className="text-[10px] mt-0.5">Grade {printRecordTarget.grade}</div>
                </div>
              </div>

              {/* Findings List */}
              {printRecordTarget.totalFindingsCount > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-800">
                    Daftar Temuan Ketidaksesuaian &amp; Target Perbaikan (CAPA)
                  </div>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-100 font-bold text-slate-700">
                        <tr>
                          <th className="p-2">Pilar</th>
                          <th className="p-2">Uraian Temuan</th>
                          <th className="p-2">Tindakan Perbaikan</th>
                          <th className="p-2 text-center">Due Date</th>
                          <th className="p-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {printRecordTarget.scores
                          .filter((s) => s.hasFinding)
                          .map((sc, fIdx) => (
                            <tr key={fIdx}>
                              <td className="p-2 font-bold uppercase">{sc.pillar}</td>
                              <td className="p-2 max-w-xs">{sc.findingDescription || '-'}</td>
                              <td className="p-2 max-w-xs">{sc.correctiveAction || '-'}</td>
                              <td className="p-2 text-center font-mono">{sc.actionTargetDate || '-'}</td>
                              <td className="p-2 text-center font-bold">
                                {sc.status === 'closed' ? 'Closed' : 'Open'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Printable Finding Photos Grid */}
              {printRecordTarget.findingPhotos && printRecordTarget.findingPhotos.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Dokumentasi Foto Temuan Lapangan ({printRecordTarget.findingPhotos.length} Foto)
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {printRecordTarget.findingPhotos.map((fp, idx) => (
                      <div key={fp.id || idx} className="border border-slate-300 rounded-lg p-2 space-y-1.5">
                        <img
                          src={resolveMediaDisplayUrl(fp.photoUrl)}
                          alt={fp.caption || `Temuan ${idx + 1}`}
                          className="w-full h-36 object-cover rounded border border-slate-200"
                        />
                        <div className="text-[11px] text-slate-800 leading-snug">
                          <strong className="uppercase">{fp.pillar ? `${fp.pillar}: ` : `Foto #${idx + 1}: `}</strong>
                          {fp.caption || '-'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-12 pt-6 text-xs text-center">
                <div>
                  <div className="font-bold text-slate-700">Auditor Silang (Pemeriksa)</div>
                  <div className="h-20 flex items-center justify-center my-1">
                    {printRecordTarget.auditorSignatureUrl ? (
                      <img
                        src={printRecordTarget.auditorSignatureUrl}
                        alt="Paraf"
                        className="h-16 object-contain"
                      />
                    ) : (
                      <span className="text-slate-400 italic font-mono">(Tervalidasi Digital)</span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 border-t border-slate-300 pt-1 inline-block min-w-[160px]">
                    {printRecordTarget.auditorName}
                  </div>
                  <div className="text-[10px] text-slate-500">{printRecordTarget.auditorDept}</div>
                </div>

                <div>
                  <div className="font-bold text-slate-700">PIC Area 5S (Auditee)</div>
                  <div className="h-20 flex items-center justify-center my-1">
                    {printRecordTarget.auditeeSignatureUrl ? (
                      <img
                        src={printRecordTarget.auditeeSignatureUrl}
                        alt="Paraf"
                        className="h-16 object-contain"
                      />
                    ) : (
                      <span className="text-slate-400 italic font-mono">(Tervalidasi Digital)</span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 border-t border-slate-300 pt-1 inline-block min-w-[160px]">
                    {printRecordTarget.auditeePicName}
                  </div>
                  <div className="text-[10px] text-slate-500">{printRecordTarget.auditedDept}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Automatic Notification Confirmation Modal */}
      {submittedAuditNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center space-x-3">
                <div className="p-3 rounded-2xl bg-amber-500/15 text-amber-800 border border-amber-300">
                  <BellRing className="w-6 h-6 animate-bounce" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Tersimpan &amp; Terdistribusi
                    </span>
                  </div>
                  <h3 className="text-base font-black text-slate-900 mt-1">
                    Notifikasi Otomatis Terkirim ke Karyawan
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmittedAuditNotice(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Nomor Cross-Audit:</span>
                <span className="font-mono font-bold text-slate-900">{submittedAuditNotice.record.auditNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Area yang Diaudit:</span>
                <span className="font-bold text-slate-900">{submittedAuditNotice.record.auditedArea}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Karyawan PIC Dituju:</span>
                <span className="font-bold text-[#0B2545]">
                  {submittedAuditNotice.picName} {submittedAuditNotice.picNik ? `(NIK: ${submittedAuditNotice.picNik})` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Jumlah Temuan Perbaikan:</span>
                <span className="font-black text-rose-600 font-mono">
                  {submittedAuditNotice.findingsCount} Catatan Perbaikan
                </span>
              </div>
              {submittedAuditNotice.earliestDueDate && (
                <div className="flex items-center justify-between border-t border-amber-200 pt-1.5">
                  <span className="text-amber-900 font-bold">Batas Target Perbaikan:</span>
                  <span className="font-bold text-amber-950">{submittedAuditNotice.earliestDueDate}</span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 mt-3 leading-relaxed">
              🔔 Instruksi perbaikan telah otomatis masuk ke lonceng notifikasi &amp; banner dashboard karyawan yang bersangkutan untuk segera diperbaiki dan diunggah bukti foto After.
            </p>

            <div className="mt-5 space-y-2">
              {submittedAuditNotice.picPhone && (
                <a
                  href={`https://wa.me/${submittedAuditNotice.picPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                    `Halo Rekan ${submittedAuditNotice.picName}, kami telah menyelesaikan Cross Audit 5S (${submittedAuditNotice.record.auditNumber}) di area ${submittedAuditNotice.record.auditedArea}. Terdapat ${submittedAuditNotice.findingsCount} catatan temuan yang perlu diperbaiki dengan target ${submittedAuditNotice.earliestDueDate || 'segera'}. Mohon dicek di aplikasi HRGA & unggah foto After setelah selesai.`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Kirim Pemberitahuan WhatsApp ke {submittedAuditNotice.picName}</span>
                </a>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedAuditNotice(null);
                    setActiveTab('capa');
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer text-center"
                >
                  Lihat Daftar Tindakan Korektif (CAPA)
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedAuditNotice(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* =================================================================== */}
      {/* MODAL: KELOLA & EDIT POIN AUDIT 5S (KHUSUS ADMIN HRGA)              */}
      {/* =================================================================== */}
      {isAdmin && isChecklistModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-amber-400" />
                  <span>
                    {checklistModalMode === 'form'
                      ? editingChecklistId
                        ? `Edit Poin Audit 5S (${chkCode})`
                        : 'Tambah Poin Audit 5S Baru'
                      : `Kelola Daftar Poin Audit 5S (${checklistItems.length} Poin)`}
                  </span>
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  Perubahan otomatis tersimpan ke database dan berlaku untuk seluruh PIC 5S.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsChecklistModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checklistModalMode === 'list' ? (
              <>
                <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openAddChecklistPointModal('seiri')}
                    className="px-3.5 py-2 rounded-xl bg-[#0277D4] hover:bg-[#0264B5] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Poin Baru</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetChecklistToDefault}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Standar Awal (15 Poin)</span>
                  </button>
                </div>

                <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
                  {SEIKOU_5S_PILLARS.map((pilar) => {
                    const items = checklistItems.filter((it) => it.pillar === pilar.id);
                    return (
                      <div key={pilar.id} className="border border-slate-200 rounded-2xl overflow-hidden">
                        <div
                          className="px-4 py-2.5 flex items-center justify-between text-white font-bold"
                          style={{ backgroundColor: pilar.color }}
                        >
                          <span>
                            {pilar.japanese} ({pilar.indonesian}) — {items.length} Poin
                          </span>
                          <button
                            type="button"
                            onClick={() => openAddChecklistPointModal(pilar.id)}
                            className="px-2 py-0.5 rounded-md bg-white/20 hover:bg-white/30 text-white text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Tambah</span>
                          </button>
                        </div>

                        <div className="divide-y divide-slate-100 bg-white">
                          {items.length === 0 ? (
                            <div className="p-3 text-slate-400 text-center">Belum ada poin di pilar ini.</div>
                          ) : (
                            items.map((item) => (
                              <div key={item.id} className="p-3 flex items-start justify-between gap-3">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                                      {item.code}
                                    </span>
                                    <span className="font-bold text-slate-900">{item.title}</span>
                                  </div>
                                  <p className="text-slate-600 mt-1">{item.question}</p>
                                  {item.standardCriteria && (
                                    <p className="text-[11px] text-slate-400 italic mt-0.5">
                                      Standar: {item.standardCriteria}
                                    </p>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditChecklistPointModal(item)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteChecklistPoint(item)}
                                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 cursor-pointer transition-colors"
                                    title="Hapus Poin"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsChecklistModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#0B2545] text-white font-bold text-xs cursor-pointer"
                  >
                    Selesai
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleSaveChecklistPoint} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Pilar 5S *</label>
                    <select
                      value={chkPillar}
                      onChange={(e) => {
                        const nextPillar = e.target.value as Pillar5S;
                        setChkPillar(nextPillar);
                        if (!editingChecklistId) {
                          setChkCode(suggestNextCodeForPillar(nextPillar));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    >
                      {SEIKOU_5S_PILLARS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.japanese} ({p.indonesian})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Kode Poin *</label>
                    <input
                      type="text"
                      value={chkCode}
                      onChange={(e) => setChkCode(e.target.value)}
                      placeholder="Contoh: S1.4"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Judul Kriteria Poin *</label>
                  <input
                    type="text"
                    value={chkTitle}
                    onChange={(e) => setChkTitle(e.target.value)}
                    placeholder="Contoh: Kerapian Penyimpanan Jig & Pola"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pertanyaan Audit Lapangan *</label>
                  <textarea
                    rows={3}
                    value={chkQuestion}
                    onChange={(e) => setChkQuestion(e.target.value)}
                    placeholder="Tuliskan pertanyaan pemeriksaan yang jelas untuk auditor silang..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Standar Penilaian (Panduan Skor 5)
                  </label>
                  <textarea
                    rows={2}
                    value={chkCriteria}
                    onChange={(e) => setChkCriteria(e.target.value)}
                    placeholder="Kriteria kondisi ideal yang memperoleh skor sempurna (5)..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setChecklistModalMode('list')}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    &larr; Kembali ke Daftar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingChecklist}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSavingChecklist ? 'Menyimpan...' : 'Simpan Poin Audit'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

