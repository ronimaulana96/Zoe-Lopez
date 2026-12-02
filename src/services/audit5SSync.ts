import {
  subscribeCollection,
  upsertRecord,
  deleteRecord,
  subscribeSetting,
  saveSetting,
} from './googleSheetsClient';
import {
  Audit5SRecord,
  Audit5SSchedule,
  Audit5SNotification,
  Audit5SChecklistItem,
  DEFAULT_5S_CHECKLIST,
} from '../types';


const AUDIT_5S_COL = 'audit_5s_records';
const AUDIT_5S_SCH_COL = 'audit_5s_schedules';
const AUDIT_5S_CHECKLIST_KEY = 'audit_5s_checklist';

const LOCAL_STORAGE_RECORDS_KEY = 'seikou_5s_audit_records';
const LOCAL_STORAGE_SCH_KEY = 'seikou_5s_audit_schedules';
const LOCAL_STORAGE_CHECKLIST_KEY = 'seikou_5s_checklist_v1';

// Initial Mock Seed Data for PT Seikou Seat Cover
export const INITIAL_5S_SCHEDULES: Audit5SSchedule[] = [
  {
    id: 'sch-5s-001',
    period: 'Minggu 2 - November 2026',
    auditDate: '2026-11-12',
    auditorId: 'u-qa-01',
    auditorName: 'Rian Hidayat (QA/MTC)',
    auditorDept: 'Departemen QA/MTC',
    auditedDept: 'Departemen Automotive',
    auditedArea: 'Lini Sewing Automotive Line 1 & Line 2',
    auditeePicName: 'Budi Santoso',
    status: 'scheduled',
    createdAt: '2026-11-01T08:00:00Z',
  },
  {
    id: 'sch-5s-002',
    period: 'Minggu 2 - November 2026',
    auditDate: '2026-11-13',
    auditorId: 'u-wh-01',
    auditorName: 'Dedi Kurniawan (PPIC/WH)',
    auditorDept: 'Departemen PPIC/WH',
    auditedDept: 'Departemen Non Automotive',
    auditedArea: 'Area Mesin Cutting & Press Pola',
    auditeePicName: 'Siti Rahmawati',
    status: 'scheduled',
    createdAt: '2026-11-01T08:00:00Z',
  },
  {
    id: 'sch-5s-003',
    period: 'Minggu 1 - November 2026',
    auditDate: '2026-11-04',
    auditorId: 'u-auto-01',
    auditorName: 'Ahmad Fauzi (Automotive)',
    auditorDept: 'Departemen Automotive',
    auditedDept: 'Departemen PPIC/WH',
    auditedArea: 'Gudang Kulit Sintetis & Busa Roll',
    auditeePicName: 'Hendra Saputra',
    status: 'completed',
    completedAuditId: 'audit-5s-202611-001',
    scoreResult: 91.5,
    gradeResult: 'A',
    createdAt: '2026-10-28T08:00:00Z',
  },
  {
    id: 'sch-5s-004',
    period: 'Minggu 1 - November 2026',
    auditDate: '2026-11-05',
    auditorId: 'u-hrga-01',
    auditorName: 'Roni Maulana (HRGA)',
    auditorDept: 'Departemen HRGA',
    auditedDept: 'Departemen QA/MTC',
    auditedArea: 'Workshop MTC & Ruang Kalibrasi QA',
    auditeePicName: 'Agus Triono',
    status: 'completed',
    completedAuditId: 'audit-5s-202611-002',
    scoreResult: 84.0,
    gradeResult: 'B',
    createdAt: '2026-10-28T08:00:00Z',
  },
];

export const INITIAL_5S_RECORDS: Audit5SRecord[] = [
  {
    id: 'audit-5s-202611-001',
    auditNumber: '5S-SEIKOU-202611-001',
    scheduleId: 'sch-5s-003',
    date: '2026-11-04',
    time: '09:30 WIB',
    auditorId: 'u-auto-01',
    auditorName: 'Ahmad Fauzi',
    auditorNik: '2021008',
    auditorDept: 'Departemen Automotive',
    auditedDept: 'Departemen PPIC/WH',
    auditedArea: 'Gudang Kulit Sintetis & Busa Roll',
    auditeePicName: 'Hendra Saputra',
    auditeePicNik: '2020015',
    scores: DEFAULT_5S_CHECKLIST.map((item, idx) => {
      const isFinding = item.code === 'S2.3' || item.code === 'S3.1';
      return {
        itemId: item.id,
        pillar: item.pillar,
        score: isFinding ? 3 : idx % 2 === 0 ? 5 : 4,
        notes: isFinding ? 'Perlu penataan ulang identitas palet' : 'Sudah rapi dan bersih sesuai standar.',
        hasFinding: isFinding,
        findingDescription:
          item.code === 'S2.3'
            ? 'Penumpukan roll kulit sintetis belum diberi label nomor Lot dan melebihi batas tinggi pallet.'
            : item.code === 'S3.1'
            ? 'Terdapat ceceran debu dan potongan plastik wrapping di belakang rak penyimpanan busa.'
            : undefined,
        findingSeverity: item.code === 'S2.3' ? 'mayor' : 'minor',
        correctiveAction:
          item.code === 'S2.3'
            ? 'Pasang kartu identitas lot FIFO dan rapikan batas tinggi tumpukan maksimal 3 roll.'
            : item.code === 'S3.1'
            ? 'Pembersihan total lorong rak gudang dan jadwalkan sapu rutin tiap akhir shift.'
            : undefined,
        actionTargetDate: '2026-11-08',
        status: item.code === 'S2.3' ? 'in_progress' : 'closed',
        closedAt: item.code === 'S3.1' ? '2026-11-06T10:00:00Z' : undefined,
        closedBy: item.code === 'S3.1' ? 'Ahmad Fauzi' : undefined,
      };
    }),
    pillarScores: {
      seiri: 93.3,
      seiton: 86.7,
      seiso: 90.0,
      seiketsu: 93.3,
      shitsuke: 94.0,
    },
    totalScore: 91.5,
    grade: 'A',
    totalFindingsCount: 2,
    openFindingsCount: 1,
    overallNotes:
      'Penerapan 5S di Gudang Bahan Baku sangat baik. Kebersihan area lintasan forklift terpelihara. Catatan perbaikan hanya pada penataan label FIFO.',
    createdAt: '2026-11-04T10:45:00Z',
  },
  {
    id: 'audit-5s-202611-002',
    auditNumber: '5S-SEIKOU-202611-002',
    scheduleId: 'sch-5s-004',
    date: '2026-11-05',
    time: '14:15 WIB',
    auditorId: 'u-hrga-01',
    auditorName: 'Roni Maulana',
    auditorNik: '2019001',
    auditorDept: 'Departemen HRGA',
    auditedDept: 'Departemen QA/MTC',
    auditedArea: 'Workshop MTC & Ruang Kalibrasi QA',
    auditeePicName: 'Agus Triono',
    auditeePicNik: '2020042',
    scores: DEFAULT_5S_CHECKLIST.map((item, idx) => {
      const isFinding = item.code === 'S2.2' || item.code === 'S4.3';
      return {
        itemId: item.id,
        pillar: item.pillar,
        score: isFinding ? 2 : idx % 3 === 0 ? 5 : 4,
        notes: isFinding ? 'Perkakas dan kabel perlu perbaikan' : 'Kondisi baik.',
        hasFinding: isFinding,
        findingDescription:
          item.code === 'S2.2'
            ? 'Kunci pas dan obeng di workshop maintenance belum dikembalikan ke papan bay shadow board.'
            : item.code === 'S4.3'
            ? 'Kabel ekstensi gerinda melintang di lantai tanpa pelindung ducting/rubber protector.'
            : undefined,
        findingSeverity: item.code === 'S4.3' ? 'kritis' : 'minor',
        correctiveAction:
          item.code === 'S2.2'
            ? 'Disiplin pengembalian tools 5S sebelum selesai shift.'
            : item.code === 'S4.3'
            ? 'Pasang kabel protektor lantai dan gantung kabel yang tidak digunakan.'
            : undefined,
        actionTargetDate: '2026-11-09',
        status: 'open',
      };
    }),
    pillarScores: {
      seiri: 88.0,
      seiton: 78.5,
      seiso: 86.0,
      seiketsu: 80.0,
      shitsuke: 87.5,
    },
    totalScore: 84.0,
    grade: 'B',
    totalFindingsCount: 2,
    openFindingsCount: 2,
    overallNotes:
      'Perhatian khusus pada keselamatan K3 kabel listrik di workshop maintenance. Disiplin penempatan perkakas perlu ditingkatkan.',
    createdAt: '2026-11-05T15:30:00Z',
  },
];

// Helper to get cached localStorage records
export function getLocal5SRecords(): Audit5SRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_RECORDS_KEY);
    if (!raw) return INITIAL_5S_RECORDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_5S_RECORDS;
  } catch {
    return INITIAL_5S_RECORDS;
  }
}

export function saveLocal5SRecords(records: Audit5SRecord[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota errors
  }
}

export function getLocal5SSchedules(): Audit5SSchedule[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_SCH_KEY);
    if (!raw) return INITIAL_5S_SCHEDULES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_5S_SCHEDULES;
  } catch {
    return INITIAL_5S_SCHEDULES;
  }
}

export function saveLocal5SSchedules(schedules: Audit5SSchedule[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_SCH_KEY, JSON.stringify(schedules));
  } catch {
    // Ignore quota errors
  }
}

// Subscribe to Google Sheets & Drive DB with localStorage fallback
export function subscribe5SRecords(
  onUpdate: (records: Audit5SRecord[]) => void
): () => void {
  return subscribeCollection<Audit5SRecord>(
    AUDIT_5S_COL,
    (list) => {
      if (list.length > 0) {
        const sorted = [...list].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        saveLocal5SRecords(sorted);
        onUpdate(sorted);
      } else {
        onUpdate(getLocal5SRecords());
      }
    },
    { fallbackItems: () => getLocal5SRecords() }
  );
}

export function subscribe5SSchedules(
  onUpdate: (schedules: Audit5SSchedule[]) => void
): () => void {
  return subscribeCollection<Audit5SSchedule>(
    AUDIT_5S_SCH_COL,
    (list) => {
      if (list.length > 0) {
        const sorted = [...list].sort(
          (a, b) => new Date(b.auditDate).getTime() - new Date(a.auditDate).getTime()
        );
        saveLocal5SSchedules(sorted);
        onUpdate(sorted);
      } else {
        onUpdate(getLocal5SSchedules());
      }
    },
    { fallbackItems: () => getLocal5SSchedules() }
  );
}

// Save Audit 5S Record
export async function save5SRecordToDb(record: Audit5SRecord): Promise<void> {
  const current = getLocal5SRecords();
  const next = [record, ...current.filter((r) => r.id !== record.id)];
  saveLocal5SRecords(next);
  await upsertRecord(AUDIT_5S_COL, record.id, record);
}

// Save or Update Schedule
export async function save5SScheduleToDb(schedule: Audit5SSchedule): Promise<void> {
  const current = getLocal5SSchedules();
  const next = [schedule, ...current.filter((s) => s.id !== schedule.id)];
  saveLocal5SSchedules(next);
  await upsertRecord(AUDIT_5S_SCH_COL, schedule.id, schedule);
}

// Delete Record
export async function delete5SRecordFromDb(recordId: string): Promise<void> {
  const current = getLocal5SRecords();
  const next = current.filter((r) => r.id !== recordId);
  saveLocal5SRecords(next);
  await deleteRecord(AUDIT_5S_COL, recordId);
}

// =========================================================================
// 5S AUTOMATIC NOTIFICATIONS FOR PIC / AUDITEE
// =========================================================================
const AUDIT_5S_NOTIF_COL = 'audit_5s_notifications';
const LOCAL_STORAGE_NOTIFS_KEY = 'seikou_5s_audit_notifications';

export const INITIAL_5S_NOTIFICATIONS: Audit5SNotification[] = [
  {
    id: 'notif-5s-demo-01',
    auditId: 'audit-5s-202611-002',
    auditNumber: '5S-SEIKOU-202611-002',
    recipientNik: '2020042',
    recipientName: 'Agus Triono',
    recipientPhone: '081234567890',
    auditorName: 'Roni Maulana (HRGA)',
    auditedDept: 'Departemen QA/MTC',
    auditedArea: 'Workshop MTC & Ruang Kalibrasi QA',
    type: 'action_required',
    title: 'Tindakan Korektif 5S: Workshop MTC & Ruang Kalibrasi QA',
    message: 'Terdapat 2 temuan ketidaksesuaian 5S (Kunci pas berserakan & kabel listrik melintang) yang perlu segera diperbaiki dan diunggah bukti foto After.',
    findingsCount: 2,
    earliestDueDate: '2026-11-09',
    isRead: false,
    createdAt: '2026-11-05T15:30:00Z',
  },
  {
    id: 'notif-5s-demo-02',
    auditId: 'audit-5s-202611-001',
    auditNumber: '5S-SEIKOU-202611-001',
    recipientNik: '2020015',
    recipientName: 'Hendra Saputra',
    recipientPhone: '081398765432',
    auditorName: 'Ahmad Fauzi (Automotive)',
    auditedDept: 'Departemen PPIC/WH',
    auditedArea: 'Gudang Kulit Sintetis & Busa Roll',
    type: 'action_required',
    title: 'Tindakan Korektif 5S: Gudang Kulit Sintetis',
    message: 'Terdapat 1 temuan penataan roll kulit sintetis tanpa label lot FIFO. Mohon lengkapi identitas lot.',
    findingsCount: 1,
    earliestDueDate: '2026-11-08',
    isRead: false,
    createdAt: '2026-11-04T10:45:00Z',
  },
];

export function getLocal5SNotifications(): Audit5SNotification[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_NOTIFS_KEY);
    if (!raw) return INITIAL_5S_NOTIFICATIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_5S_NOTIFICATIONS;
  } catch {
    return INITIAL_5S_NOTIFICATIONS;
  }
}

export function saveLocal5SNotifications(notifications: Audit5SNotification[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_NOTIFS_KEY, JSON.stringify(notifications));
  } catch {
    // Ignore quota errors
  }
}

export function subscribe5SNotifications(
  onUpdate: (notifications: Audit5SNotification[]) => void
): () => void {
  return subscribeCollection<Audit5SNotification>(
    AUDIT_5S_NOTIF_COL,
    (list) => {
      if (list.length > 0) {
        const sorted = [...list].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        saveLocal5SNotifications(sorted);
        onUpdate(sorted);
      } else {
        onUpdate(getLocal5SNotifications());
      }
    },
    { fallbackItems: () => getLocal5SNotifications() }
  );
}

export async function save5SNotificationToDb(notification: Audit5SNotification): Promise<void> {
  const current = getLocal5SNotifications();
  const next = [notification, ...current.filter((n) => n.id !== notification.id)];
  saveLocal5SNotifications(next);
  await upsertRecord(AUDIT_5S_NOTIF_COL, notification.id, notification);
}

export async function mark5SNotificationReadInDb(notificationId: string): Promise<void> {
  const current = getLocal5SNotifications();
  const updated = current.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n));
  saveLocal5SNotifications(updated);
  const target = updated.find((n) => n.id === notificationId);
  if (target) {
    await upsertRecord(AUDIT_5S_NOTIF_COL, notificationId, target);
  }
}

export async function markAll5SNotificationsReadInDb(userIdOrNik?: string): Promise<void> {
  const current = getLocal5SNotifications();
  const updated = current.map((n) => {
    if (!userIdOrNik) return { ...n, isRead: true };
    if (
      n.recipientUserId === userIdOrNik ||
      n.recipientNik === userIdOrNik ||
      n.recipientName.toLowerCase().includes(userIdOrNik.toLowerCase())
    ) {
      return { ...n, isRead: true };
    }
    return n;
  });
  saveLocal5SNotifications(updated);

  for (const item of updated) {
    if (item.isRead) {
      await upsertRecord(AUDIT_5S_NOTIF_COL, item.id, item).catch(() => {});
    }
  }
}

// Generate & dispatch notification when an audit has findings targeted to a specific employee
export async function create5SNotificationForAuditee(
  record: Audit5SRecord,
  targetUser?: { id?: string; nik?: string; name: string; phone?: string }
): Promise<Audit5SNotification | null> {
  const openFindings = record.scores.filter(
    (s) => s.hasFinding && (s.status === 'open' || s.status === 'in_progress')
  );

  if (openFindings.length === 0) return null;

  // Find earliest due date
  const dueDates = openFindings
    .map((f) => f.actionTargetDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  const earliestDueDate = dueDates[0] || undefined;

  const notifId = `notif-5s-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const notification: Audit5SNotification = {
    id: notifId,
    auditId: record.id,
    auditNumber: record.auditNumber,
    recipientUserId: targetUser?.id || record.auditeePicId,
    recipientNik: targetUser?.nik || record.auditeePicNik,
    recipientName: targetUser?.name || record.auditeePicName,
    recipientPhone: targetUser?.phone || record.auditeePicPhone,
    auditorName: record.auditorName,
    auditedDept: record.auditedDept,
    auditedArea: record.auditedArea,
    type: 'action_required',
    title: `Perbaikan 5S: ${record.auditedArea}`,
    message: `Cross Audit ${record.auditNumber} menghasilkan ${openFindings.length} temuan ketidaksesuaian di ${record.auditedArea}. Harap segera laksanakan perbaikan dan unggah foto After.${earliestDueDate ? ` Target selesai: ${earliestDueDate}.` : ''}`,
    findingsCount: openFindings.length,
    earliestDueDate,
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  await save5SNotificationToDb(notification);
  return notification;
}

// =========================================================================
// 5S CUSTOMIZABLE CHECKLIST ITEMS (ADMIN EDITABLE / ADDABLE)
// =========================================================================
function isValidChecklistItem(item: unknown): item is Audit5SChecklistItem {
  if (!item || typeof item !== 'object') return false;
  const x = item as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.pillar === 'string' &&
    typeof x.code === 'string' &&
    typeof x.title === 'string' &&
    typeof x.question === 'string'
  );
}

export function getLocal5SChecklist(): Audit5SChecklistItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_CHECKLIST_KEY);
    if (!raw) return DEFAULT_5S_CHECKLIST;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isValidChecklistItem)) {
      return parsed;
    }
    return DEFAULT_5S_CHECKLIST;
  } catch {
    return DEFAULT_5S_CHECKLIST;
  }
}

export function saveLocal5SChecklist(items: Audit5SChecklistItem[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_CHECKLIST_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

export function subscribe5SChecklist(
  onUpdate: (items: Audit5SChecklistItem[]) => void
): () => void {
  onUpdate(getLocal5SChecklist());
  return subscribeSetting<unknown>(AUDIT_5S_CHECKLIST_KEY, (val) => {
    const rawItems = Array.isArray(val)
      ? val
      : val && typeof val === 'object' && Array.isArray((val as { items?: unknown }).items)
      ? (val as { items: unknown[] }).items
      : null;

    if (rawItems && rawItems.length > 0 && rawItems.every(isValidChecklistItem)) {
      saveLocal5SChecklist(rawItems);
      onUpdate(rawItems);
    }
  });
}

export async function save5SChecklistToDb(items: Audit5SChecklistItem[]): Promise<void> {
  saveLocal5SChecklist(items);
  await saveSetting(AUDIT_5S_CHECKLIST_KEY, { items });
}


