import fs from 'node:fs';
import path from 'node:path';
import type {
  User,
  RequestItem,
  Vehicle,
  VehicleDailyInspection,
  VehicleAuditLog,
  VehicleReminderNotification,
  DriverAttendance,
  VehicleFuelLog,
  DriverSchedule,
  VehicleRepairRecord,
} from '../types/index.ts';
import {
  INITIAL_DEPARTMENTS,
  INITIAL_SHIFTS,
  INITIAL_SERVICES,
  INITIAL_MILK_OPTIONS,
} from '../types/index.ts';
import {
  INITIAL_USERS,
  INITIAL_REQUESTS,
  INITIAL_VEHICLES,
  INITIAL_INSPECTIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DRIVER_ATTENDANCES,
  INITIAL_FUEL_LOGS,
  INITIAL_DRIVER_SCHEDULES,
  INITIAL_VEHICLE_REPAIRS,
} from '../constants/initialData.ts';
import { ensureUserPasswordHashed } from '../utils/security.ts';

export const ALL_COLLECTIONS = [
  'users',
  'requests',
  'vehicles',
  'vehicle_inspections',
  'vehicle_audit_logs',
  'vehicle_notifications',
  'driver_attendances',
  'vehicle_fuel_logs',
  'driver_schedules',
  'vehicle_repairs',
  'inventory_items',
  'inventory_transactions',
  'audit_5s_records',
  'audit_5s_schedules',
  'audit_5s_notifications',
  'settings',
] as const;

export type CollectionName = (typeof ALL_COLLECTIONS)[number];

export interface GasConfig {
  webAppUrl: string;
  spreadsheetId: string;
  driveFolderId: string;
  apiToken: string;
  autoSyncEnabled: boolean;
  lastSyncedAt?: string;
  lastSyncStatus?: 'connected' | 'local_only' | 'error';
  lastSyncMessage?: string;
  spreadsheetUrl?: string;
  driveFolderUrl?: string;
}

interface PersistedDbFile {
  version: number;
  updatedAt: string;
  collections: Record<string, any[]>;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE_PATH = path.join(DATA_DIR, 'seikou-hrga-db.json');
const GAS_CONFIG_PATH = path.join(DATA_DIR, 'gas-config.json');

let dbState: PersistedDbFile | null = null;
let gasConfigState: GasConfig | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let activeGasWriteCount = 0;
let localWriteEpoch = 0;
let inflightPullPromise: Promise<{
  ok: boolean;
  message: string;
  spreadsheetUrl?: string;
  driveFolderUrl?: string;
  totalRecords: number;
}> | null = null;
let initialGasPullPromise: Promise<unknown> | null = null;
let initialGasPullPending = false;

export function stripUndefined<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(stripUndefined) as unknown as T;
  if (typeof obj === 'object' && obj.constructor === Object) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function buildSeedCollections(): Record<string, any[]> {
  const hashedUsers: User[] = INITIAL_USERS.map((u) => ensureUserPasswordHashed(u));
  const nowIso = new Date().toISOString();

  const settingsDocs = [
    { id: 'departments', key: 'departments', list: INITIAL_DEPARTMENTS, updatedAt: nowIso },
    { id: 'shifts', key: 'shifts', list: INITIAL_SHIFTS, updatedAt: nowIso },
    { id: 'services', key: 'services', list: INITIAL_SERVICES, updatedAt: nowIso },
    { id: 'milkOptions', key: 'milkOptions', list: INITIAL_MILK_OPTIONS, updatedAt: nowIso },
    {
      id: 'branding',
      key: 'branding',
      customLogoUrl: '',
      darkHeaderBg: 'transparent',
      updatedAt: nowIso,
      updatedBy: 'Sistem',
    },
  ];

  return {
    users: hashedUsers as any[],
    requests: [...INITIAL_REQUESTS] as RequestItem[],
    vehicles: [...INITIAL_VEHICLES] as Vehicle[],
    vehicle_inspections: [...INITIAL_INSPECTIONS] as VehicleDailyInspection[],
    vehicle_audit_logs: [...INITIAL_AUDIT_LOGS] as VehicleAuditLog[],
    vehicle_notifications: [] as VehicleReminderNotification[],
    driver_attendances: [...INITIAL_DRIVER_ATTENDANCES] as DriverAttendance[],
    vehicle_fuel_logs: [...INITIAL_FUEL_LOGS] as VehicleFuelLog[],
    driver_schedules: [...INITIAL_DRIVER_SCHEDULES] as DriverSchedule[],
    vehicle_repairs: [...INITIAL_VEHICLE_REPAIRS] as VehicleRepairRecord[],
    inventory_items: [],
    inventory_transactions: [],
    audit_5s_records: [],
    audit_5s_schedules: [],
    audit_5s_notifications: [],
    settings: settingsDocs,
  };
}

function ensureAtLeastOneActiveAdmin(usersList: any[]): {
  users: any[];
  restoredAdmin: User | null;
} {
  const arr = Array.isArray(usersList) ? [...usersList] : [];
  const hasActiveAdmin = arr.some(
    (u) => u && u.role === 'admin' && u.isActive !== false
  );
  if (hasActiveAdmin) {
    return { users: arr, restoredAdmin: null };
  }
  const seedAdmin =
    INITIAL_USERS.find((u) => u.role === 'admin') || INITIAL_USERS[0];
  const hashedAdmin = stripUndefined(ensureUserPasswordHashed({ ...seedAdmin, isActive: true }));
  const withoutSame = arr.filter(
    (u) =>
      u?.id !== hashedAdmin.id &&
      (u?.nik || '').trim().toUpperCase() !== hashedAdmin.nik.toUpperCase()
  );
  return {
    users: [hashedAdmin, ...withoutSame],
    restoredAdmin: hashedAdmin,
  };
}

function loadDbFromDisk(): PersistedDbFile {
  if (dbState) return dbState;
  ensureDataDir();
  const seeds = buildSeedCollections();

  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDbFile>;
      const cols = parsed.collections || {};
      const mergedCols: Record<string, any[]> = {};

      for (const col of ALL_COLLECTIONS) {
        if (Array.isArray(cols[col])) {
          mergedCols[col] = cols[col];
        } else {
          mergedCols[col] = seeds[col] || [];
        }
      }

      if (mergedCols.users.length === 0) mergedCols.users = seeds.users;
      const adminCheck = ensureAtLeastOneActiveAdmin(mergedCols.users);
      mergedCols.users = adminCheck.users;
      if (mergedCols.vehicles.length === 0) mergedCols.vehicles = seeds.vehicles;
      if (mergedCols.settings.length === 0) mergedCols.settings = seeds.settings;

      dbState = {
        version: parsed.version || 1,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
        collections: mergedCols,
      };
      if (adminCheck.restoredAdmin) {
        dbState.updatedAt = new Date().toISOString();
        persistDbToDisk();
        void dispatchGasPostBackground({
          action: 'upsert',
          collection: 'users',
          id: adminCheck.restoredAdmin.id,
          item: adminCheck.restoredAdmin,
        });
      }
      return dbState;
    }
  } catch (err) {
    console.warn('[SheetDriveDB] Gagal membaca database lokal, membuat seed baru:', err);
  }

  dbState = {
    version: 1,
    updatedAt: new Date().toISOString(),
    collections: seeds,
  };
  persistDbToDisk();
  return dbState;
}

function persistDbToDisk(): void {
  if (!dbState) return;
  ensureDataDir();
  const snapshot = JSON.stringify(dbState, null, 2);
  writeQueue = writeQueue
    .then(() => fs.promises.writeFile(DB_FILE_PATH, snapshot, 'utf8'))
    .catch((err) => {
      console.error('[SheetDriveDB] Gagal menulis file database:', err);
    });
}

const DEFAULT_FALLBACK_GAS_URL =
  'https://script.google.com/macros/s/AKfycbwxglrzuHpZLiOdlGUb6eIH0llCtmm4Rlv3nLlEIfK9z3dLo2wQt5nSTwjCvkb8MLW7Ww/exec';
const DEFAULT_FALLBACK_SS_ID = '1IC83d9-2eAxLKMJFDdnHUdB_wenXbvhlY8s9jYBpt64';
const DEFAULT_FALLBACK_FOLDER_ID = '1Kh33GIfriwIhEPzHkSOJojCNZmMIMNY3';

export function getGasConfig(): GasConfig {
  if (gasConfigState) return gasConfigState;
  ensureDataDir();

  const envUrl = (process.env.GOOGLE_APPS_SCRIPT_URL || '').trim();
  const envSsId = (process.env.GOOGLE_SPREADSHEET_ID || '').trim();
  const envFolderId = (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
  const envToken = (process.env.GOOGLE_APPS_SCRIPT_TOKEN || '').trim();

  const hasFileCfg = fs.existsSync(GAS_CONFIG_PATH);
  let fileCfg: Partial<GasConfig> = {};
  try {
    if (hasFileCfg) {
      fileCfg = JSON.parse(fs.readFileSync(GAS_CONFIG_PATH, 'utf8')) as Partial<GasConfig>;
    }
  } catch {
    fileCfg = {};
  }

  const webAppUrl = (
    fileCfg.webAppUrl !== undefined
      ? fileCfg.webAppUrl
      : envUrl || DEFAULT_FALLBACK_GAS_URL
  ).trim();
  const spreadsheetId = (
    fileCfg.spreadsheetId !== undefined
      ? fileCfg.spreadsheetId
      : envSsId || DEFAULT_FALLBACK_SS_ID
  ).trim();
  const driveFolderId = (
    fileCfg.driveFolderId !== undefined
      ? fileCfg.driveFolderId
      : envFolderId || DEFAULT_FALLBACK_FOLDER_ID
  ).trim();

  gasConfigState = {
    webAppUrl,
    spreadsheetId,
    driveFolderId,
    apiToken: (fileCfg.apiToken || envToken || '').trim(),
    autoSyncEnabled: fileCfg.autoSyncEnabled !== undefined ? fileCfg.autoSyncEnabled : true,
    lastSyncedAt: fileCfg.lastSyncedAt,
    lastSyncStatus: webAppUrl ? fileCfg.lastSyncStatus || 'connected' : 'local_only',
    lastSyncMessage:
      fileCfg.lastSyncMessage ||
      (webAppUrl
        ? 'URL Google Apps Script terkonfigurasi.'
        : 'Menunggu konfigurasi URL Google Apps Script (data tersimpan aman di server lokal).'),
    spreadsheetUrl:
      fileCfg.spreadsheetUrl ||
      (spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit` : undefined),
    driveFolderUrl:
      fileCfg.driveFolderUrl ||
      (driveFolderId ? `https://drive.google.com/drive/folders/${driveFolderId}` : undefined),
  };

  return gasConfigState;
}

export function saveGasConfig(partial: Partial<GasConfig>): GasConfig {
  const current = getGasConfig();
  const nextUrl =
    partial.webAppUrl !== undefined ? partial.webAppUrl.trim() : current.webAppUrl;
  const next: GasConfig = {
    ...current,
    ...partial,
    webAppUrl: nextUrl,
    spreadsheetId:
      partial.spreadsheetId !== undefined ? partial.spreadsheetId.trim() : current.spreadsheetId,
    driveFolderId:
      partial.driveFolderId !== undefined ? partial.driveFolderId.trim() : current.driveFolderId,
    apiToken:
      partial.apiToken !== undefined ? partial.apiToken.trim() : current.apiToken,
    lastSyncStatus: nextUrl
      ? partial.lastSyncStatus || current.lastSyncStatus || 'connected'
      : 'local_only',
  };

  gasConfigState = next;
  ensureDataDir();
  try {
    fs.writeFileSync(GAS_CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch (err) {
    console.error('[SheetDriveDB] Gagal menyimpan gas-config.json:', err);
  }
  return next;
}

function getRecordId(item: any): string {
  return String(item?.id || item?.key || '');
}

export function getDbCollection<T = any>(col: string): T[] {
  const db = loadDbFromDisk();
  const arr = db.collections[col];
  return Array.isArray(arr) ? (arr as T[]) : [];
}

export function getDbDoc<T = any>(col: string, id: string): T | null {
  const list = getDbCollection<any>(col);
  const found = list.find((item) => getRecordId(item) === id);
  return found ? (found as T) : null;
}

export function getDbAllSnapshot(): {
  collections: Record<string, any[]>;
  updatedAt: string;
  gasConfig: GasConfig;
} {
  const db = loadDbFromDisk();
  return {
    collections: db.collections,
    updatedAt: db.updatedAt,
    gasConfig: getGasConfig(),
  };
}

export function getDbSetting<T = any>(key: string): T | null {
  const settings = getDbCollection<any>('settings');
  const found = settings.find((s) => s.id === key || s.key === key);
  if (!found) return null;
  if ('value' in found && found.value !== undefined) {
    return found.value as T;
  }
  return found as T;
}

async function callGasGet(
  params: Record<string, string>,
  overrideCfg?: Partial<GasConfig>
): Promise<any> {
  const cfg = { ...getGasConfig(), ...overrideCfg };
  if (!cfg.webAppUrl) {
    throw new Error('URL Google Apps Script belum diatur.');
  }

  const targetUrl = new URL(cfg.webAppUrl);
  Object.entries(params).forEach(([k, v]) => targetUrl.searchParams.set(k, v));
  if (cfg.apiToken) {
    targetUrl.searchParams.set('token', cfg.apiToken);
  }

  const res = await fetch(targetUrl.toString(), {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });

  const text = await res.text();
  if (text.trim().startsWith('<')) {
    throw new Error(
      'Apps Script mengembalikan halaman HTML login Google. Pastikan saat Deploy Web App, "Who has access / Yang memiliki akses" diatur ke "Anyone / Siapa saja".'
    );
  }

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Respons Apps Script tidak valid (HTTP ${res.status}): ${text.slice(0, 160)}`);
  }

  if (!parsed || parsed.ok === false) {
    throw new Error(parsed?.error || 'Permintaan Google Apps Script gagal.');
  }

  return parsed;
}

async function callGasPost(
  body: Record<string, any>,
  overrideCfg?: Partial<GasConfig>,
  timeoutMs: number = 35000
): Promise<any> {
  const cfg = { ...getGasConfig(), ...overrideCfg };
  if (!cfg.webAppUrl) {
    throw new Error('URL Google Apps Script belum diatur.');
  }

  const payload = {
    ...body,
    ...(cfg.apiToken ? { token: cfg.apiToken } : {}),
  };

  const res = await fetch(cfg.webAppUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  if (text.trim().startsWith('<')) {
    throw new Error(
      'Apps Script mengembalikan halaman HTML login Google. Pastikan "Who has access" pada Web App diatur ke "Anyone / Siapa saja".'
    );
  }

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Respons Apps Script tidak valid (HTTP ${res.status}): ${text.slice(0, 160)}`);
  }

  if (!parsed || parsed.ok === false) {
    throw new Error(parsed?.error || 'Permintaan POST Google Apps Script gagal.');
  }

  return parsed;
}

function dispatchGasPostBackground(body: Record<string, any>): Promise<boolean> {
  const cfg = getGasConfig();
  if (!cfg.webAppUrl || !cfg.autoSyncEnabled) {
    return Promise.resolve(false);
  }

  activeGasWriteCount += 1;
  return callGasPost(body)
    .then((resp) => {
      saveGasConfig({
        lastSyncedAt: new Date().toISOString(),
        lastSyncStatus: 'connected',
        lastSyncMessage: 'Tersinkronisasi otomatis ke Google Sheets & Drive.',
        ...(resp?.spreadsheetUrl ? { spreadsheetUrl: resp.spreadsheetUrl } : {}),
        ...(resp?.driveFolderUrl ? { driveFolderUrl: resp.driveFolderUrl } : {}),
      });
      return true;
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi Apps Script.';
      console.warn('[SheetDriveDB] Background sync Apps Script gagal:', msg);
      saveGasConfig({
        lastSyncStatus: 'error',
        lastSyncMessage: msg,
      });
      return false;
    })
    .finally(() => {
      activeGasWriteCount = Math.max(0, activeGasWriteCount - 1);
    });
}

export async function upsertDbRecord(
  col: string,
  id: string,
  item: any,
  syncToGas: boolean = true
): Promise<{ item: any; gasSynced: boolean }> {
  const db = loadDbFromDisk();
  if (!Array.isArray(db.collections[col])) {
    db.collections[col] = [];
  }

  const cleaned = stripUndefined({ ...item, id: item?.id || id });
  const list = db.collections[col];
  const idx = list.findIndex((existing) => getRecordId(existing) === id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...cleaned };
  } else {
    list.unshift(cleaned);
  }

  localWriteEpoch += 1;
  db.updatedAt = new Date().toISOString();
  persistDbToDisk();

  let gasSynced = false;
  if (syncToGas) {
    gasSynced = await dispatchGasPostBackground({
      action: 'upsert',
      collection: col,
      id,
      item: list[idx >= 0 ? idx : 0],
    });
  }

  return { item: list[idx >= 0 ? idx : 0], gasSynced };
}

export async function deleteDbRecord(
  col: string,
  id: string,
  syncToGas: boolean = true
): Promise<{ gasSynced: boolean }> {
  const db = loadDbFromDisk();
  if (Array.isArray(db.collections[col])) {
    if (col === 'users') {
      const target = db.collections.users.find((u) => getRecordId(u) === id);
      const remainingAdmins = db.collections.users.filter(
        (u) => getRecordId(u) !== id && u?.role === 'admin' && u?.isActive !== false
      );
      if (target?.role === 'admin' && remainingAdmins.length === 0) {
        throw new Error('Tidak dapat menghapus satu-satunya akun Admin HRGA yang aktif.');
      }
    }
    db.collections[col] = db.collections[col].filter(
      (existing) => getRecordId(existing) !== id
    );
    localWriteEpoch += 1;
    db.updatedAt = new Date().toISOString();
    persistDbToDisk();
  }

  let gasSynced = false;
  if (syncToGas) {
    gasSynced = await dispatchGasPostBackground({
      action: 'delete',
      collection: col,
      id,
    });
  }

  return { gasSynced };
}

export async function replaceDbCollection(
  col: string,
  items: any[],
  syncToGas: boolean = true
): Promise<{ gasSynced: boolean }> {
  const db = loadDbFromDisk();
  let cleanedItems = items.map((item) => stripUndefined(item));
  if (col === 'users') {
    cleanedItems = ensureAtLeastOneActiveAdmin(cleanedItems).users;
  }
  db.collections[col] = cleanedItems;
  localWriteEpoch += 1;
  db.updatedAt = new Date().toISOString();
  persistDbToDisk();

  let gasSynced = false;
  if (syncToGas) {
    gasSynced = await dispatchGasPostBackground({
      action: 'replaceCollection',
      collection: col,
      items: db.collections[col],
    });
  }

  return { gasSynced };
}

export async function saveDbSetting(
  key: string,
  value: any,
  syncToGas: boolean = true
): Promise<{ gasSynced: boolean }> {
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? { id: key, key, ...value, updatedAt: new Date().toISOString() }
      : { id: key, key, value, updatedAt: new Date().toISOString() };

  const res = await upsertDbRecord('settings', key, record, false);
  let gasSynced = false;
  if (syncToGas) {
    gasSynced = await dispatchGasPostBackground({
      action: 'upsert',
      collection: 'settings',
      id: key,
      item: res.item,
    });
  }
  return { gasSynced };
}

export async function testGasConnection(overrideCfg?: Partial<GasConfig>): Promise<{
  ok: boolean;
  message: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  counts?: Record<string, number>;
}> {
  try {
    const resp = await callGasGet({ action: 'ping' }, overrideCfg);
    const nowIso = new Date().toISOString();
    saveGasConfig({
      ...(overrideCfg || {}),
      lastSyncedAt: nowIso,
      lastSyncStatus: 'connected',
      lastSyncMessage: resp.message || 'Terhubung ke Google Sheets & Google Drive.',
      spreadsheetUrl: resp.spreadsheetUrl,
      driveFolderUrl: resp.driveFolderUrl,
      ...(resp.spreadsheetId && !overrideCfg?.spreadsheetId
        ? { spreadsheetId: resp.spreadsheetId }
        : {}),
      ...(resp.driveFolderId && !overrideCfg?.driveFolderId
        ? { driveFolderId: resp.driveFolderId }
        : {}),
    });

    return {
      ok: true,
      message: resp.message || 'Berhasil terhubung ke Google Sheets & Google Drive!',
      spreadsheetId: resp.spreadsheetId,
      spreadsheetUrl: resp.spreadsheetUrl,
      driveFolderId: resp.driveFolderId,
      driveFolderUrl: resp.driveFolderUrl,
      counts: resp.counts,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.';
    saveGasConfig({
      lastSyncStatus: 'error',
      lastSyncMessage: msg,
    });
    return {
      ok: false,
      message: msg,
    };
  }
}

export async function pushAllToGas(): Promise<{
  ok: boolean;
  message: string;
  spreadsheetUrl?: string;
  driveFolderUrl?: string;
}> {
  const cfg = getGasConfig();
  if (!cfg.webAppUrl) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script belum diisi.',
    };
  }

  try {
    const db = loadDbFromDisk();
    const resp = await callGasPost({
      action: 'pushAll',
      collections: db.collections,
    });

    const nowIso = new Date().toISOString();
    saveGasConfig({
      lastSyncedAt: nowIso,
      lastSyncStatus: 'connected',
      lastSyncMessage: `Semua data (${resp.syncedCollections || ALL_COLLECTIONS.length} sheet) berhasil dikirim ke Google Sheets.`,
      spreadsheetUrl: resp.spreadsheetUrl,
      driveFolderUrl: resp.driveFolderUrl,
    });

    return {
      ok: true,
      message: `Berhasil mengirim ${resp.syncedCollections || ALL_COLLECTIONS.length} tabel database ke Google Sheets & Google Drive!`,
      spreadsheetUrl: resp.spreadsheetUrl,
      driveFolderUrl: resp.driveFolderUrl,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal mengirim data ke Google Sheets.';
    saveGasConfig({
      lastSyncStatus: 'error',
      lastSyncMessage: msg,
    });
    return { ok: false, message: msg };
  }
}

export async function pullAllFromGas(options?: {
  forceOverwrite?: boolean;
}): Promise<{
  ok: boolean;
  message: string;
  spreadsheetUrl?: string;
  driveFolderUrl?: string;
  totalRecords: number;
}> {
  if (inflightPullPromise) {
    return inflightPullPromise;
  }

  const run = async () => {
    const cfg = getGasConfig();
    if (!cfg.webAppUrl) {
      return {
        ok: false,
        message: 'URL Web App Google Apps Script belum diisi.',
        totalRecords: 0,
      };
    }

    if (!options?.forceOverwrite && activeGasWriteCount > 0) {
      return {
        ok: true,
        message: 'Sinkronisasi tulis sedang berlangsung, melewati tarik berkala.',
        totalRecords: 0,
      };
    }

    const epochAtStart = localWriteEpoch;

    try {
      const resp = await callGasGet({ action: 'getAll' });
      const remoteCols = (resp.collections || {}) as Record<string, any[]>;
      const db = loadDbFromDisk();

      // Jangan timpa perubahan lokal yang baru saja terjadi selama proses GET berlangsung
      if (!options?.forceOverwrite && (activeGasWriteCount > 0 || localWriteEpoch !== epochAtStart)) {
        const nowIso = new Date().toISOString();
        saveGasConfig({
          lastSyncedAt: nowIso,
          lastSyncStatus: 'connected',
          lastSyncMessage: 'Tersinkronisasi otomatis ke Google Sheets & Drive.',
          spreadsheetUrl: resp.spreadsheetUrl,
          driveFolderUrl: resp.driveFolderUrl,
        });
        return {
          ok: true,
          message: 'Data lokal terbaru dipertahankan saat sinkronisasi.',
          spreadsheetUrl: resp.spreadsheetUrl,
          driveFolderUrl: resp.driveFolderUrl,
          totalRecords: 0,
        };
      }

      let totalRecords = 0;
      for (const col of ALL_COLLECTIONS) {
        const remoteArr = remoteCols[col];
        if (Array.isArray(remoteArr) && remoteArr.length > 0) {
          db.collections[col] = remoteArr;
          totalRecords += remoteArr.length;
        }
      }

      const adminPullCheck = ensureAtLeastOneActiveAdmin(db.collections.users || []);
      db.collections.users = adminPullCheck.users;
      if (adminPullCheck.restoredAdmin) {
        void dispatchGasPostBackground({
          action: 'upsert',
          collection: 'users',
          id: adminPullCheck.restoredAdmin.id,
          item: adminPullCheck.restoredAdmin,
        });
      }

      db.updatedAt = new Date().toISOString();
      persistDbToDisk();

      saveGasConfig({
        lastSyncedAt: db.updatedAt,
        lastSyncStatus: 'connected',
        lastSyncMessage: `Berhasil menarik ${totalRecords} baris data terbaru dari Google Sheets.`,
        spreadsheetUrl: resp.spreadsheetUrl,
        driveFolderUrl: resp.driveFolderUrl,
      });

      return {
        ok: true,
        message: `Sinkronisasi berhasil: ${totalRecords} data dimuat dari Google Sheets.`,
        spreadsheetUrl: resp.spreadsheetUrl,
        driveFolderUrl: resp.driveFolderUrl,
        totalRecords,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.';
      saveGasConfig({
        lastSyncStatus: 'error',
        lastSyncMessage: msg,
      });
      return { ok: false, message: msg, totalRecords: 0 };
    }
  };

  inflightPullPromise = run().finally(() => {
    inflightPullPromise = null;
  });

  return inflightPullPromise;
}

export function startInitialGasPull(): void {
  const cfg = getGasConfig();
  if (!cfg.webAppUrl) return;
  if (!initialGasPullPromise) {
    initialGasPullPending = true;
    initialGasPullPromise = pullAllFromGas({ forceOverwrite: true })
      .catch((err) => {
        console.warn('[SheetDriveDB] Initial GAS pull failed:', err);
      })
      .finally(() => {
        initialGasPullPending = false;
      });
  }
}

export function isInitialGasPullPending(): boolean {
  return initialGasPullPending;
}

export async function waitForInitialGasPull(maxWaitMs: number = 9000): Promise<void> {
  if (!initialGasPullPromise) return;
  await Promise.race([
    initialGasPullPromise,
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

export async function backupToGoogleDrive(): Promise<{
  ok: boolean;
  message: string;
  fileName?: string;
  fileUrl?: string;
  driveFolderUrl?: string;
}> {
  const cfg = getGasConfig();
  if (!cfg.webAppUrl) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script belum diisi.',
    };
  }

  try {
    const db = loadDbFromDisk();
    const resp = await callGasPost({
      action: 'backupDrive',
      snapshot: {
        app: 'Portal HRGA PT Seikou Seat Cover',
        exportedAt: new Date().toISOString(),
        collections: db.collections,
      },
    });

    saveGasConfig({
      lastSyncedAt: new Date().toISOString(),
      lastSyncStatus: 'connected',
      lastSyncMessage: `Snapshot backup ${resp.fileName || ''} tersimpan di Google Drive.`,
      ...(resp.driveFolderUrl ? { driveFolderUrl: resp.driveFolderUrl } : {}),
    });

    return {
      ok: true,
      message: `Backup snapshot berhasil disimpan di Google Drive (${resp.fileName || 'JSON'}).`,
      fileName: resp.fileName,
      fileUrl: resp.fileUrl,
      driveFolderUrl: resp.driveFolderUrl,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal membuat backup ke Google Drive.';
    return { ok: false, message: msg };
  }
}

export async function uploadFileToGoogleDrive(
  fileName: string,
  base64Data: string,
  subfolder: string = 'Media_Photos'
): Promise<{
  ok: boolean;
  fileId?: string;
  url?: string;
  webViewLink?: string;
  message: string;
}> {
  const cfg = getGasConfig();
  if (!cfg.webAppUrl) {
    return {
      ok: false,
      message: 'URL Google Apps Script belum terhubung, file disimpan di server lokal.',
    };
  }

  try {
    const resp = await callGasPost(
      {
        action: 'uploadFile',
        fileName,
        base64Data,
        subfolder,
      },
      undefined,
      90000
    );
    return {
      ok: true,
      fileId: resp.fileId,
      url: resp.url,
      webViewLink: resp.webViewLink,
      message: 'File berhasil diunggah dan disinkronkan ke Google Drive.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal mengunggah file ke Google Drive.',
    };
  }
}

export async function downloadFileFromGoogleDrive(fileId: string): Promise<{
  ok: boolean;
  buffer?: Buffer;
  contentType?: string;
  message?: string;
}> {
  const cleanId = String(fileId || '').trim();
  if (!/^[a-zA-Z0-9_-]{10,120}$/.test(cleanId)) {
    return { ok: false, message: 'ID file Google Drive tidak valid.' };
  }

  const tryFetchBinary = async (url: string): Promise<{ buffer: Buffer; contentType: string } | null> => {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SeikouPortal/1.0)',
        },
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) return null;
      const cType = (res.headers.get('content-type') || 'application/octet-stream').toLowerCase();

      if (cType.includes('text/html')) {
        const html = await res.text();
        const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i) || html.match(/confirm=([0-9A-Za-z_-]+)/);
        const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);
        if (confirmMatch?.[1]) {
          const confirmedUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(cleanId)}&export=download&confirm=${encodeURIComponent(confirmMatch[1])}${uuidMatch?.[1] ? `&uuid=${encodeURIComponent(uuidMatch[1])}` : ''}`;
          const res2 = await fetch(confirmedUrl, {
            redirect: 'follow',
            headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SeikouPortal/1.0)' },
            signal: AbortSignal.timeout(45000),
          });
          if (res2.ok) {
            const cType2 = (res2.headers.get('content-type') || 'application/octet-stream').toLowerCase();
            if (!cType2.includes('text/html')) {
              const arr = await res2.arrayBuffer();
              return { buffer: Buffer.from(arr), contentType: cType2 };
            }
          }
        }
        return null;
      }

      const arr = await res.arrayBuffer();
      if (arr.byteLength === 0) return null;
      return { buffer: Buffer.from(arr), contentType: cType };
    } catch {
      return null;
    }
  };

  // 1. Direct Google Drive usercontent download (works for videos, PDFs, & images)
  const direct1 = await tryFetchBinary(
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(cleanId)}&export=download&confirm=t`
  );
  if (direct1) {
    return { ok: true, buffer: direct1.buffer, contentType: direct1.contentType };
  }

  // 2. Classic uc?export=download
  const direct2 = await tryFetchBinary(
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(cleanId)}&confirm=t`
  );
  if (direct2) {
    return { ok: true, buffer: direct2.buffer, contentType: direct2.contentType };
  }

  // 3. Google Apps Script fallback (if domain restricts public link sharing)
  const cfg = getGasConfig();
  if (cfg.webAppUrl) {
    try {
      const gasResp = await callGasGet({ action: 'getFileBase64', fileId: cleanId });
      if (gasResp?.ok && typeof gasResp?.base64 === 'string') {
        return {
          ok: true,
          buffer: Buffer.from(gasResp.base64, 'base64'),
          contentType: String(gasResp.mimeType || 'application/octet-stream'),
        };
      }
    } catch {
      // Ignore if GAS script doesn't yet implement getFileBase64
    }
  }

  // 4. High-res Googleusercontent fallback for image files
  const imgFallback = await tryFetchBinary(
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(cleanId)}=w1600`
  );
  if (imgFallback && imgFallback.contentType.startsWith('image/')) {
    return { ok: true, buffer: imgFallback.buffer, contentType: imgFallback.contentType };
  }

  return {
    ok: false,
    message: 'File belum dapat diunduh dari Google Drive. Pastikan akses file Drive diizinkan.',
  };
}

