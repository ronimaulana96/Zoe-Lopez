import {
  subscribeCollection,
  upsertRecord,
  deleteRecord,
  saveSetting,
} from './googleSheetsClient';
import {
  HydrantCheckSheet,
  HydrantActivityItem,
  DEFAULT_HYDRANT_ACTIVITIES,
  AparUnit,
  AparInspectionRecord,
} from '../types';

const SETTINGS_COL = 'settings';
const HYDRANT_SHEET_PREFIX = 'hydrant_sheet:';
const HYDRANT_ACTIVITIES_KEY = 'hydrant_activities_master';
const APAR_UNIT_PREFIX = 'apar_unit:';
const APAR_CHECK_PREFIX = 'apar_check:';

const LS_HYDRANT_SHEETS = 'seikou_hydrant_sheets_v1';
const LS_HYDRANT_ACTIVITIES = 'seikou_hydrant_activities_v1';
const LS_APAR_UNITS = 'seikou_apar_units_v1';
const LS_APAR_CHECKS = 'seikou_apar_checks_v1';

export const INITIAL_HYDRANT_SHEETS: HydrantCheckSheet[] = [
  {
    id: 'hydrant-2026-11',
    month: '2026-11',
    petugasName: 'Ahmad',
    pemeriksaName: 'Yatno',
    departmentLabel: 'P2K3 - HRGA DEPT',
    activities: DEFAULT_HYDRANT_ACTIVITIES,
    entries: {},
    notes: '',
    createdAt: '2026-11-01T07:00:00Z',
    updatedAt: '2026-11-01T07:00:00Z',
  },
];

export const INITIAL_APAR_UNITS: AparUnit[] = [
  {
    id: 'apar-unit-01',
    code: 'APAR-01',
    location: 'Lini Sewing Automotive Line 1',
    areaDept: 'Departemen Automotive',
    mediaType: 'Powder (ABC)',
    capacityKg: 6,
    expiredDate: '2027-06-30',
    lastRefillDate: '2026-06-30',
    isActive: true,
  },
  {
    id: 'apar-unit-02',
    code: 'APAR-02',
    location: 'Gudang Kulit Sintetis & Busa Roll',
    areaDept: 'Departemen PPIC/WH',
    mediaType: 'Powder (ABC)',
    capacityKg: 9,
    expiredDate: '2027-06-30',
    lastRefillDate: '2026-06-30',
    isActive: true,
  },
  {
    id: 'apar-unit-03',
    code: 'APAR-03',
    location: 'Ruang Panel Listrik Utama & Server',
    areaDept: 'Departemen QA/MTC',
    mediaType: 'CO2',
    capacityKg: 5,
    expiredDate: '2027-08-15',
    lastRefillDate: '2026-08-15',
    isActive: true,
  },
  {
    id: 'apar-unit-04',
    code: 'APAR-04',
    location: 'Area Mesin Cutting & Press Pola',
    areaDept: 'Departemen Non Automotive',
    mediaType: 'Powder (ABC)',
    capacityKg: 6,
    expiredDate: '2027-06-30',
    lastRefillDate: '2026-06-30',
    isActive: true,
  },
  {
    id: 'apar-unit-05',
    code: 'APAR-05',
    location: 'Ruang Pompa Hydrant & Genset',
    areaDept: 'Departemen HRGA',
    mediaType: 'Foam',
    capacityKg: 9,
    expiredDate: '2027-05-20',
    lastRefillDate: '2026-05-20',
    isActive: true,
  },
  {
    id: 'apar-unit-06',
    code: 'APAR-06',
    location: 'Lobby Utama & Kantor HRGA',
    areaDept: 'Departemen HRGA',
    mediaType: 'Powder (ABC)',
    capacityKg: 3.5,
    expiredDate: '2027-06-30',
    lastRefillDate: '2026-06-30',
    isActive: true,
  },
];

function extractPayload<T>(entry: any): T | null {
  if (!entry || typeof entry !== 'object') return null;
  if ('value' in entry && entry.value !== undefined) return entry.value as T;
  return entry as T;
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota errors
  }
}

// ============================================================================
// HYDRANT ACTIVITIES MASTER
// ============================================================================

export function getLocalHydrantActivities(): HydrantActivityItem[] {
  const list = readLocal<HydrantActivityItem[]>(LS_HYDRANT_ACTIVITIES, DEFAULT_HYDRANT_ACTIVITIES);
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_HYDRANT_ACTIVITIES;
}

export function subscribeHydrantActivities(
  onUpdate: (items: HydrantActivityItem[]) => void
): () => void {
  onUpdate(getLocalHydrantActivities());
  return subscribeCollection<any>(SETTINGS_COL, (entries) => {
    const found = entries.find(
      (e) => e?.id === HYDRANT_ACTIVITIES_KEY || e?.key === HYDRANT_ACTIVITIES_KEY
    );
    if (found) {
      const payload = extractPayload<{ items?: HydrantActivityItem[] }>(found);
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.items)
        ? payload.items
        : null;
      if (list && list.length > 0) {
        writeLocal(LS_HYDRANT_ACTIVITIES, list);
        onUpdate(list);
      }
    }
  });
}

export async function saveHydrantActivitiesToDb(items: HydrantActivityItem[]): Promise<void> {
  const normalized = items.map((it, idx) => ({ ...it, no: idx + 1 }));
  writeLocal(LS_HYDRANT_ACTIVITIES, normalized);
  await saveSetting(HYDRANT_ACTIVITIES_KEY, { items: normalized });
}

// ============================================================================
// HYDRANT MONTHLY CHECK SHEETS
// ============================================================================

export function getLocalHydrantSheets(): HydrantCheckSheet[] {
  const list = readLocal<HydrantCheckSheet[]>(LS_HYDRANT_SHEETS, INITIAL_HYDRANT_SHEETS);
  return Array.isArray(list) && list.length > 0 ? list : INITIAL_HYDRANT_SHEETS;
}

export function subscribeHydrantSheets(
  onUpdate: (sheets: HydrantCheckSheet[]) => void
): () => void {
  onUpdate(getLocalHydrantSheets());
  return subscribeCollection<any>(SETTINGS_COL, (entries) => {
    const matched = entries
      .filter((e) => String(e?.id || e?.key || '').startsWith(HYDRANT_SHEET_PREFIX))
      .map((e) => extractPayload<HydrantCheckSheet>(e))
      .filter((s): s is HydrantCheckSheet => Boolean(s && s.id && s.month));

    if (matched.length > 0) {
      const sorted = [...matched].sort((a, b) => b.month.localeCompare(a.month));
      writeLocal(LS_HYDRANT_SHEETS, sorted);
      onUpdate(sorted);
    } else {
      onUpdate(getLocalHydrantSheets());
    }
  });
}

export async function saveHydrantSheetToDb(sheet: HydrantCheckSheet): Promise<void> {
  const updated: HydrantCheckSheet = {
    ...sheet,
    updatedAt: new Date().toISOString(),
  };
  const current = getLocalHydrantSheets();
  const next = [updated, ...current.filter((s) => s.id !== updated.id)].sort((a, b) =>
    b.month.localeCompare(a.month)
  );
  writeLocal(LS_HYDRANT_SHEETS, next);

  const settingId = `${HYDRANT_SHEET_PREFIX}${updated.id}`;
  await upsertRecord(SETTINGS_COL, settingId, {
    id: settingId,
    key: settingId,
    name: `Check Sheet Hydrant ${updated.month}`,
    category: 'hydrant_checksheet',
    date: updated.month,
    value: updated,
    updatedAt: updated.updatedAt,
  });
}

export async function deleteHydrantSheetFromDb(sheetId: string): Promise<void> {
  const current = getLocalHydrantSheets();
  const next = current.filter((s) => s.id !== sheetId);
  writeLocal(LS_HYDRANT_SHEETS, next);
  await deleteRecord(SETTINGS_COL, `${HYDRANT_SHEET_PREFIX}${sheetId}`);
}

// ============================================================================
// APAR UNITS MASTER
// ============================================================================

export function getLocalAparUnits(): AparUnit[] {
  const list = readLocal<AparUnit[]>(LS_APAR_UNITS, INITIAL_APAR_UNITS);
  return Array.isArray(list) && list.length > 0 ? list : INITIAL_APAR_UNITS;
}

export function subscribeAparUnits(onUpdate: (units: AparUnit[]) => void): () => void {
  onUpdate(getLocalAparUnits());
  return subscribeCollection<any>(SETTINGS_COL, (entries) => {
    const matched = entries
      .filter((e) => String(e?.id || e?.key || '').startsWith(APAR_UNIT_PREFIX))
      .map((e) => extractPayload<AparUnit>(e))
      .filter((u): u is AparUnit => Boolean(u && u.id && u.code));

    if (matched.length > 0) {
      const sorted = [...matched].sort((a, b) => a.code.localeCompare(b.code));
      writeLocal(LS_APAR_UNITS, sorted);
      onUpdate(sorted);
    } else {
      onUpdate(getLocalAparUnits());
    }
  });
}

export async function saveAparUnitToDb(unit: AparUnit): Promise<void> {
  const current = getLocalAparUnits();
  const next = [unit, ...current.filter((u) => u.id !== unit.id)].sort((a, b) =>
    a.code.localeCompare(b.code)
  );
  writeLocal(LS_APAR_UNITS, next);

  const settingId = `${APAR_UNIT_PREFIX}${unit.id}`;
  await upsertRecord(SETTINGS_COL, settingId, {
    id: settingId,
    key: settingId,
    name: `${unit.code} - ${unit.location}`,
    category: 'apar_unit',
    value: unit,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteAparUnitFromDb(unitId: string): Promise<void> {
  const current = getLocalAparUnits();
  const next = current.filter((u) => u.id !== unitId);
  writeLocal(LS_APAR_UNITS, next);
  await deleteRecord(SETTINGS_COL, `${APAR_UNIT_PREFIX}${unitId}`);
}

// ============================================================================
// APAR INSPECTION E-FORM RECORDS
// ============================================================================

export function getLocalAparChecks(): AparInspectionRecord[] {
  const list = readLocal<AparInspectionRecord[]>(LS_APAR_CHECKS, []);
  return Array.isArray(list) ? list : [];
}

export function subscribeAparChecks(
  onUpdate: (records: AparInspectionRecord[]) => void
): () => void {
  onUpdate(getLocalAparChecks());
  return subscribeCollection<any>(SETTINGS_COL, (entries) => {
    const matched = entries
      .filter((e) => String(e?.id || e?.key || '').startsWith(APAR_CHECK_PREFIX))
      .map((e) => extractPayload<AparInspectionRecord>(e))
      .filter((r): r is AparInspectionRecord => Boolean(r && r.id && r.unitId));

    if (matched.length > 0) {
      const sorted = [...matched].sort(
        (a, b) => new Date(b.inspectionDate).getTime() - new Date(a.inspectionDate).getTime()
      );
      writeLocal(LS_APAR_CHECKS, sorted);
      onUpdate(sorted);
    } else {
      onUpdate(getLocalAparChecks());
    }
  });
}

export async function saveAparCheckToDb(record: AparInspectionRecord): Promise<void> {
  const updated: AparInspectionRecord = {
    ...record,
    updatedAt: new Date().toISOString(),
  };
  const current = getLocalAparChecks();
  const next = [updated, ...current.filter((r) => r.id !== updated.id)].sort(
    (a, b) => new Date(b.inspectionDate).getTime() - new Date(a.inspectionDate).getTime()
  );
  writeLocal(LS_APAR_CHECKS, next);

  const settingId = `${APAR_CHECK_PREFIX}${updated.id}`;
  await upsertRecord(SETTINGS_COL, settingId, {
    id: settingId,
    key: settingId,
    name: `Inspeksi ${updated.unitCode} (${updated.month})`,
    category: 'apar_inspection',
    date: updated.inspectionDate,
    value: updated,
    updatedAt: updated.updatedAt,
  });
}

export async function deleteAparCheckFromDb(recordId: string): Promise<void> {
  const current = getLocalAparChecks();
  const next = current.filter((r) => r.id !== recordId);
  writeLocal(LS_APAR_CHECKS, next);
  await deleteRecord(SETTINGS_COL, `${APAR_CHECK_PREFIX}${recordId}`);
}
