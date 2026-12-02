export interface ClientGasConfig {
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

type CollectionListener = (items: any[]) => void;
type SettingListener = (value: any) => void;
type GasConfigListener = (cfg: ClientGasConfig) => void;

const collectionListeners = new Map<string, Set<CollectionListener>>();
const settingListeners = new Map<string, Set<SettingListener>>();
const gasConfigListeners = new Set<GasConfigListener>();

const collectionsCache = new Map<string, any[]>();
let currentGasConfig: ClientGasConfig = {
  webAppUrl: '',
  spreadsheetId: '',
  driveFolderId: '',
  apiToken: '',
  autoSyncEnabled: true,
  lastSyncStatus: 'local_only',
  lastSyncMessage: 'Menunggu sinkronisasi server...',
};

let inflightFetchAll: Promise<void> | null = null;
let hasFetchedAllOnce = false;
let pollTimer: number | null = null;
let broadcastChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel('seikou_sheets_sync_v1');
      broadcastChannel.onmessage = (event) => {
        const msg = event?.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'collection_updated' && typeof msg.col === 'string' && Array.isArray(msg.items)) {
          collectionsCache.set(msg.col, msg.items);
          notifyCollectionListeners(msg.col, msg.items);
          if (msg.col === 'settings') {
            notifyAllSettingsFromArray(msg.items);
          }
        } else if (msg.type === 'full_refresh') {
          void refreshAllFromServer(true);
        } else if (msg.type === 'gas_config_updated' && msg.gasConfig) {
          currentGasConfig = msg.gasConfig;
          notifyGasConfigListeners();
        }
      };
    } catch {
      return null;
    }
  }
  return broadcastChannel;
}

function getRecordId(item: any): string {
  return String(item?.id || item?.key || '');
}

function notifyCollectionListeners(col: string, items: any[]): void {
  const listeners = collectionListeners.get(col);
  if (!listeners) return;
  listeners.forEach((fn) => {
    try {
      fn([...items]);
    } catch (e) {
      console.error(`[GoogleSheetsClient] Listener error on ${col}:`, e);
    }
  });
}

function extractSettingValue(entry: any): any {
  if (!entry) return null;
  if ('value' in entry && entry.value !== undefined) return entry.value;
  return entry;
}

function notifyAllSettingsFromArray(settingsList: any[]): void {
  settingListeners.forEach((listeners, key) => {
    const found = settingsList.find((s) => s?.id === key || s?.key === key);
    if (!found) return;
    const val = extractSettingValue(found);
    listeners.forEach((fn) => {
      try {
        fn(val);
      } catch (e) {
        console.error(`[GoogleSheetsClient] Setting listener error on ${key}:`, e);
      }
    });
  });
}

function notifyGasConfigListeners(): void {
  gasConfigListeners.forEach((fn) => {
    try {
      fn({ ...currentGasConfig });
    } catch {
      // Ignore
    }
  });
}

export async function refreshAllFromServer(force: boolean = false): Promise<void> {
  if (inflightFetchAll && !force) return inflightFetchAll;

  inflightFetchAll = (async () => {
    try {
      const res = await fetch('/api/db/all', { cache: 'no-store' });
      if (!res.ok) return;
      const payload = (await res.json()) as {
        ok?: boolean;
        initialSyncPending?: boolean;
        collections?: Record<string, any[]>;
        gasConfig?: ClientGasConfig;
      };
      if (!payload?.ok || !payload.collections) return;

      hasFetchedAllOnce = true;
      Object.entries(payload.collections).forEach(([col, items]) => {
        if (Array.isArray(items)) {
          collectionsCache.set(col, items);
          notifyCollectionListeners(col, items);
        }
      });

      if (Array.isArray(payload.collections.settings)) {
        notifyAllSettingsFromArray(payload.collections.settings);
      }

      if (payload.gasConfig) {
        currentGasConfig = payload.gasConfig;
        notifyGasConfigListeners();
      }

      if (payload.initialSyncPending && typeof window !== 'undefined') {
        window.setTimeout(() => {
          void refreshAllFromServer(true);
        }, 3000);
      }
    } catch {
      // Offline or server restarting — keep cached data silently
    } finally {
      inflightFetchAll = null;
    }
  })();

  return inflightFetchAll;
}

function ensurePollingStarted(): void {
  getChannel();
  if (!hasFetchedAllOnce) {
    void refreshAllFromServer();
  }
  if (pollTimer === null && typeof window !== 'undefined') {
    pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshAllFromServer();
      }
    }, 18000);
  }
}

export function subscribeCollection<T = any>(
  col: string,
  onUpdate: (items: T[]) => void,
  options?: {
    fallbackItems?: () => T[];
  }
): () => void {
  let set = collectionListeners.get(col);
  if (!set) {
    set = new Set();
    collectionListeners.set(col, set);
  }
  set.add(onUpdate as CollectionListener);

  const cached = collectionsCache.get(col);
  if (cached && cached.length > 0) {
    onUpdate([...cached] as T[]);
  } else if (options?.fallbackItems) {
    const fb = options.fallbackItems();
    if (fb.length > 0) {
      onUpdate(fb);
    }
  }

  ensurePollingStarted();

  return () => {
    const currentSet = collectionListeners.get(col);
    if (currentSet) {
      currentSet.delete(onUpdate as CollectionListener);
    }
  };
}

export function subscribeSetting<T = any>(
  key: string,
  onUpdate: (value: T) => void
): () => void {
  let set = settingListeners.get(key);
  if (!set) {
    set = new Set();
    settingListeners.set(key, set);
  }
  set.add(onUpdate as SettingListener);

  const settingsArr = collectionsCache.get('settings') || [];
  const existing = settingsArr.find((s) => s?.id === key || s?.key === key);
  if (existing) {
    onUpdate(extractSettingValue(existing) as T);
  }

  ensurePollingStarted();

  return () => {
    const currentSet = settingListeners.get(key);
    if (currentSet) {
      currentSet.delete(onUpdate as SettingListener);
    }
  };
}

export function subscribeGasConfig(onUpdate: (cfg: ClientGasConfig) => void): () => void {
  gasConfigListeners.add(onUpdate);
  onUpdate({ ...currentGasConfig });
  ensurePollingStarted();
  return () => {
    gasConfigListeners.delete(onUpdate);
  };
}

export async function upsertRecord<T extends Record<string, any>>(
  col: string,
  id: string,
  item: T
): Promise<void> {
  const existingList = collectionsCache.get(col) || [];
  const nextItem = { ...item, id: item.id || id };
  const idx = existingList.findIndex((r) => getRecordId(r) === id);
  const nextList =
    idx >= 0
      ? existingList.map((r, i) => (i === idx ? { ...r, ...nextItem } : r))
      : [nextItem, ...existingList];

  collectionsCache.set(col, nextList);
  notifyCollectionListeners(col, nextList);
  getChannel()?.postMessage({ type: 'collection_updated', col, items: nextList });

  try {
    const res = await fetch(`/api/db/collection/${encodeURIComponent(col)}/upsert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, item: nextItem }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.message || `HTTP ${res.status}`);
    }
    if (payload?.gasConfig) {
      currentGasConfig = payload.gasConfig;
      notifyGasConfigListeners();
      getChannel()?.postMessage({ type: 'gas_config_updated', gasConfig: payload.gasConfig });
    }
  } catch (err) {
    console.warn(`[GoogleSheetsClient] Gagal sinkron upsert ${col}/${id}:`, err);
  }
}

export async function deleteRecord(col: string, id: string): Promise<void> {
  const existingList = collectionsCache.get(col) || [];
  const nextList = existingList.filter((r) => getRecordId(r) !== id);

  collectionsCache.set(col, nextList);
  notifyCollectionListeners(col, nextList);
  getChannel()?.postMessage({ type: 'collection_updated', col, items: nextList });

  try {
    const res = await fetch(
      `/api/db/collection/${encodeURIComponent(col)}/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    const payload = await res.json().catch(() => ({}));
    if (res.ok && payload?.gasConfig) {
      currentGasConfig = payload.gasConfig;
      notifyGasConfigListeners();
      getChannel()?.postMessage({ type: 'gas_config_updated', gasConfig: payload.gasConfig });
    }
  } catch (err) {
    console.warn(`[GoogleSheetsClient] Gagal sinkron delete ${col}/${id}:`, err);
  }
}

export async function replaceCollection<T extends Record<string, any>>(
  col: string,
  items: T[]
): Promise<void> {
  collectionsCache.set(col, [...items]);
  notifyCollectionListeners(col, items);
  getChannel()?.postMessage({ type: 'collection_updated', col, items });

  try {
    const res = await fetch(`/api/db/collection/${encodeURIComponent(col)}/replace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok && payload?.gasConfig) {
      currentGasConfig = payload.gasConfig;
      notifyGasConfigListeners();
      getChannel()?.postMessage({ type: 'gas_config_updated', gasConfig: payload.gasConfig });
    }
  } catch (err) {
    console.warn(`[GoogleSheetsClient] Gagal sinkron replace ${col}:`, err);
  }
}

export async function saveSetting(key: string, value: any): Promise<void> {
  const settingsArr = collectionsCache.get('settings') || [];
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? { id: key, key, ...value, updatedAt: new Date().toISOString() }
      : { id: key, key, value, updatedAt: new Date().toISOString() };

  const idx = settingsArr.findIndex((s) => s?.id === key || s?.key === key);
  const nextSettings =
    idx >= 0
      ? settingsArr.map((s, i) => (i === idx ? record : s))
      : [record, ...settingsArr];

  collectionsCache.set('settings', nextSettings);
  notifyAllSettingsFromArray(nextSettings);
  getChannel()?.postMessage({
    type: 'collection_updated',
    col: 'settings',
    items: nextSettings,
  });

  try {
    const res = await fetch(`/api/db/settings/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.message || `HTTP ${res.status}`);
    }
    if (payload?.gasConfig) {
      currentGasConfig = payload.gasConfig;
      notifyGasConfigListeners();
      getChannel()?.postMessage({ type: 'gas_config_updated', gasConfig: payload.gasConfig });
    }
  } catch (err) {
    console.warn(`[GoogleSheetsClient] Gagal menyimpan setting ${key}:`, err);
    throw err;
  }
}

export async function fetchGasConfig(): Promise<ClientGasConfig> {
  const res = await fetch('/api/gas/config', { cache: 'no-store' });
  const data = await res.json();
  if (data?.config) {
    currentGasConfig = data.config;
    notifyGasConfigListeners();
  }
  return currentGasConfig;
}

export async function saveGasConfigRemote(
  partial: Partial<ClientGasConfig>
): Promise<ClientGasConfig> {
  const res = await fetch('/api/gas/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial),
  });
  const data = await res.json();
  if (data?.config) {
    currentGasConfig = data.config;
    notifyGasConfigListeners();
  }
  return currentGasConfig;
}

export async function testGasConnectionRemote(
  overrideCfg?: Partial<ClientGasConfig>
): Promise<{
  ok: boolean;
  message: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  counts?: Record<string, number>;
  config?: ClientGasConfig;
}> {
  const res = await fetch('/api/gas/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(overrideCfg || {}),
  });
  const data = await res.json();
  if (data?.config) {
    currentGasConfig = data.config;
    notifyGasConfigListeners();
  }
  return data;
}

export async function pushAllToGasRemote(): Promise<{
  ok: boolean;
  message: string;
  spreadsheetUrl?: string;
  driveFolderUrl?: string;
  config?: ClientGasConfig;
}> {
  const res = await fetch('/api/gas/push-all', { method: 'POST' });
  const data = await res.json();
  if (data?.config) {
    currentGasConfig = data.config;
    notifyGasConfigListeners();
  }
  return data;
}

export async function pullAllFromGasRemote(): Promise<{
  ok: boolean;
  message: string;
  spreadsheetUrl?: string;
  driveFolderUrl?: string;
  totalRecords?: number;
  config?: ClientGasConfig;
}> {
  const res = await fetch('/api/gas/pull', { method: 'POST' });
  const data = await res.json();
  if (data?.config) {
    currentGasConfig = data.config;
    notifyGasConfigListeners();
  }
  if (data?.ok) {
    await refreshAllFromServer(true);
    getChannel()?.postMessage({ type: 'full_refresh' });
  }
  return data;
}

export async function backupToGoogleDriveRemote(): Promise<{
  ok: boolean;
  message: string;
  fileName?: string;
  fileUrl?: string;
  driveFolderUrl?: string;
  config?: ClientGasConfig;
}> {
  const res = await fetch('/api/gas/backup-drive', { method: 'POST' });
  const data = await res.json();
  if (data?.config) {
    currentGasConfig = data.config;
    notifyGasConfigListeners();
  }
  return data;
}
