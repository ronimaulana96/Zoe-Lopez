import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import {
  ALL_COLLECTIONS,
  getDbAllSnapshot,
  getDbCollection,
  getDbDoc,
  getDbSetting,
  saveDbSetting,
  upsertDbRecord,
  deleteDbRecord,
  replaceDbCollection,
  getGasConfig,
  saveGasConfig,
  testGasConnection,
  pushAllToGas,
  pullAllFromGas,
  startInitialGasPull,
  isInitialGasPullPending,
  waitForInitialGasPull,
  backupToGoogleDrive,
  uploadFileToGoogleDrive,
  downloadFileFromGoogleDrive,
  stripUndefined,
} from './src/server/sheetDriveDb.ts';
import {
  generateAllVehicleNotifications,
  formatDateTimeWIB,
} from './src/utils/vehicleReminderEngine.ts';
import {
  verifyPassword,
  ensureUserPasswordHashed,
  isHashedPassword,
  encryptForAdminVault,
  MAX_FAILED_LOGIN_ATTEMPTS,
  LOGIN_LOCKOUT_DURATION_MS,
} from './src/utils/security.ts';
import type {
  Vehicle,
  VehicleDailyInspection,
  VehicleReminderNotification,
  VehicleAuditLog,
  User,
} from './src/types/index.ts';
import { INITIAL_USERS } from './src/constants/initialData.ts';
import { registerAndroidApkRoutes } from './src/server/androidApkBuilder.ts';

dotenv.config();

const SERVER_SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function issueServerSessionToken(user: User): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ sub: user.id, nik: user.nik, role: user.role, exp })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

interface ServerRateLimitRecord {
  count: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

const serverAuthRateLimits = new Map<string, ServerRateLimitRecord>();

function getClientIp(req: express.Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown-ip';
}

function checkServerAuthLockout(bucketKey: string): {
  locked: boolean;
  remainingSeconds: number;
} {
  const entry = serverAuthRateLimits.get(bucketKey);
  if (!entry) return { locked: false, remainingSeconds: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      remainingSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  if (now - entry.lastAttemptAt > 15 * 60 * 1000) {
    serverAuthRateLimits.delete(bucketKey);
  }
  return { locked: false, remainingSeconds: 0 };
}

function recordServerAuthFailure(bucketKey: string): {
  locked: boolean;
  remainingSeconds: number;
  attemptsLeft: number;
} {
  const now = Date.now();
  const prev = serverAuthRateLimits.get(bucketKey);
  const baseCount =
    prev && now - prev.lastAttemptAt <= 15 * 60 * 1000 && prev.lockedUntil <= now
      ? prev.count
      : 0;
  const nextCount = baseCount + 1;
  const shouldLock = nextCount >= MAX_FAILED_LOGIN_ATTEMPTS;
  const lockedUntil = shouldLock ? now + LOGIN_LOCKOUT_DURATION_MS : 0;

  serverAuthRateLimits.set(bucketKey, {
    count: shouldLock ? 0 : nextCount,
    lockedUntil,
    lastAttemptAt: now,
  });

  return {
    locked: shouldLock,
    remainingSeconds: shouldLock ? Math.ceil(LOGIN_LOCKOUT_DURATION_MS / 1000) : 0,
    attemptsLeft: Math.max(0, MAX_FAILED_LOGIN_ATTEMPTS - nextCount),
  };
}

function clearServerAuthFailures(bucketKey: string): void {
  serverAuthRateLimits.delete(bucketKey);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VEHICLES_COL = 'vehicles';
const INSPECTIONS_COL = 'vehicle_inspections';
const NOTIFICATIONS_COL = 'vehicle_notifications';
const AUDIT_LOGS_COL = 'vehicle_audit_logs';
const USERS_COL = 'users';

function isWhatsAppGatewayConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_API_URL &&
      process.env.WHATSAPP_API_URL.trim() !== '' &&
      process.env.WHATSAPP_API_TOKEN &&
      process.env.WHATSAPP_API_TOKEN.trim() !== ''
  );
}

function isEmailGatewayConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY &&
      process.env.RESEND_API_KEY.trim() !== '' &&
      process.env.RESEND_API_KEY !== 'MY_RESEND_API_KEY'
  );
}

interface SchedulerState {
  schedulerActive: boolean;
  intervalMinutes: number;
  lastScanIso: string | null;
  lastScanWib: string | null;
  activeRemindersCount: number;
  totalSyncedCount: number;
  externalSentCount: number;
  lastError: string | null;
}

const schedulerState: SchedulerState = {
  schedulerActive: true,
  intervalMinutes: 10,
  lastScanIso: null,
  lastScanWib: null,
  activeRemindersCount: 0,
  totalSyncedCount: 0,
  externalSentCount: 0,
  lastError: null,
};

async function dispatchExternalWhatsApp(
  notif: VehicleReminderNotification,
  targetPhone?: string
): Promise<{ ok: boolean; detail: string }> {
  const apiUrl = process.env.WHATSAPP_API_URL?.trim();
  const apiToken = process.env.WHATSAPP_API_TOKEN?.trim();
  const phone = (targetPhone || process.env.WHATSAPP_ADMIN_PHONE || '').trim();

  if (!apiUrl || !apiToken) {
    return {
      ok: false,
      detail: 'WHATSAPP_API_URL atau WHATSAPP_API_TOKEN belum dikonfigurasi pada environment server.',
    };
  }
  if (!phone) {
    return {
      ok: false,
      detail: 'Nomor tujuan WhatsApp (WHATSAPP_ADMIN_PHONE) belum diatur.',
    };
  }

  const textBody = [
    `*PENGINGAT OTOMATIS ARMADA — PT SEIKOU SEAT COVER*`,
    `Prioritas: ${notif.priority.toUpperCase()}`,
    `Kendaraan: ${notif.vehicleName} (${notif.plateNumber})`,
    `Jenis: ${notif.reminderType}`,
    `Rincian: ${notif.description}`,
  ].join('\n');

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      to: phone,
      message: textBody,
    }),
  });

  if (!response.ok) {
    return {
      ok: false,
      detail: `Gateway WhatsApp merespons HTTP ${response.status}`,
    };
  }
  return { ok: true, detail: `Terkirim ke WhatsApp (${phone})` };
}

async function dispatchExternalEmail(
  notif: VehicleReminderNotification,
  targetEmail?: string
): Promise<{ ok: boolean; detail: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.NOTIFICATION_EMAIL_FROM?.trim() || 'noreply@seikouseatcover.co.id';
  const toEmail = (targetEmail || process.env.NOTIFICATION_EMAIL_ADMIN || '').trim();

  if (!resendKey) {
    return {
      ok: false,
      detail: 'RESEND_API_KEY belum dikonfigurasi pada environment server.',
    };
  }
  if (!toEmail) {
    return {
      ok: false,
      detail: 'Alamat email tujuan (NOTIFICATION_EMAIL_ADMIN) belum diatur.',
    };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: `[PENGINGAT ARMADA ${notif.priority.toUpperCase()}] ${notif.plateNumber} — ${notif.reminderType}`,
      text: `${notif.title}\n\nKendaraan: ${notif.vehicleName} (${notif.plateNumber})\nJenis Pengingat: ${notif.reminderType}\nJatuh Tempo: ${notif.dueDate || '-'}\n\n${notif.description}\n\nSistem Manajemen Kendaraan PT Seikou Seat Cover (WIB)`,
    }),
  });

  if (!response.ok) {
    return {
      ok: false,
      detail: `Layanan Email Resend merespons HTTP ${response.status}`,
    };
  }
  return { ok: true, detail: `Email resmi terkirim ke ${toEmail}` };
}

/**
 * Background Scheduler Scan:
 * Evaluates all vehicles & daily inspections in Google Sheets & Drive DB using WIB date math,
 * deduplicates reminders by (vehicle + item + target + milestone/day), preserves Admin resolutions,
 * and persists active notifications even when no user has the web app open.
 */
async function runBackendReminderScan(): Promise<SchedulerState> {
  try {
    const vehicles = getDbCollection<Vehicle>(VEHICLES_COL);
    const inspections = getDbCollection<VehicleDailyInspection>(INSPECTIONS_COL);
    const existingNotifs = getDbCollection<
      VehicleReminderNotification & { dispatchedExternalAt?: string }
    >(NOTIFICATIONS_COL);

    const existingMap = new Map<string, VehicleReminderNotification & { dispatchedExternalAt?: string }>();
    existingNotifs.forEach((n) => {
      if (n?.id) existingMap.set(n.id, n);
    });

    const computed = generateAllVehicleNotifications(vehicles, inspections);
    let activeCount = 0;

    for (const notif of computed) {
      const prev = existingMap.get(notif.id);
      const isAlreadyResolved = Boolean(prev?.isResolved);

      const mergedRecord: VehicleReminderNotification & {
        dispatchedExternalAt?: string;
        resolvedAt?: string;
        resolvedBy?: string;
      } = {
        ...notif,
        isResolved: isAlreadyResolved,
        createdAt: prev?.createdAt || notif.createdAt,
        resolvedAt: prev?.resolvedAt,
        resolvedBy: prev?.resolvedBy,
        dispatchedExternalAt: prev?.dispatchedExternalAt,
      };

      if (!isAlreadyResolved) {
        activeCount++;

        // Optional external auto-dispatch (strictly deduplicated per unique notification ID)
        if (!mergedRecord.dispatchedExternalAt && (isWhatsAppGatewayConfigured() || isEmailGatewayConfigured())) {
          let sentAny = false;
          if (isWhatsAppGatewayConfigured()) {
            const waRes = await dispatchExternalWhatsApp(mergedRecord).catch(() => ({ ok: false, detail: '' }));
            if (waRes.ok) sentAny = true;
          }
          if (isEmailGatewayConfigured()) {
            const emRes = await dispatchExternalEmail(mergedRecord).catch(() => ({ ok: false, detail: '' }));
            if (emRes.ok) sentAny = true;
          }
          if (sentAny) {
            mergedRecord.dispatchedExternalAt = new Date().toISOString();
            schedulerState.externalSentCount += 1;
          }
        }
      }

      await upsertDbRecord(NOTIFICATIONS_COL, notif.id, stripUndefined(mergedRecord), false);
    }

    const nowIso = new Date().toISOString();
    schedulerState.lastScanIso = nowIso;
    schedulerState.lastScanWib = formatDateTimeWIB(nowIso);
    schedulerState.activeRemindersCount = activeCount;
    schedulerState.totalSyncedCount = computed.length;
    schedulerState.lastError = null;
  } catch (err) {
    schedulerState.lastError = err instanceof Error ? err.message : 'Unknown scheduler error';
    console.error('[VehicleReminderScheduler] Scan error:', err);
  }

  return schedulerState;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');

  // HTTP Security Hardening Headers (compatible with Cloud Run & iframe preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), geolocation=(self), microphone=(), payment=(), usb=()'
    );
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  // Fast Cloud Run Health Probe Endpoint
  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok', port: PORT });
  });

  // =========================================================================
  // 0. GOOGLE SHEETS & GOOGLE DRIVE (APPS SCRIPT) DATABASE API ENDPOINTS
  // =========================================================================
  app.get('/api/db/all', async (_req, res) => {
    await waitForInitialGasPull(9000);
    res.json({
      ok: true,
      initialSyncPending: isInitialGasPullPending(),
      ...getDbAllSnapshot(),
    });
  });

  app.get('/api/db/collection/:col', (req, res) => {
    const col = String(req.params.col || '');
    if (!ALL_COLLECTIONS.includes(col as any)) {
      res.status(400).json({ ok: false, message: `Koleksi "${col}" tidak dikenal.` });
      return;
    }
    res.json({ ok: true, collection: col, items: getDbCollection(col) });
  });

  app.post('/api/db/collection/:col/upsert', async (req, res) => {
    try {
      const col = String(req.params.col || '');
      if (!ALL_COLLECTIONS.includes(col as any)) {
        res.status(400).json({ ok: false, message: `Koleksi "${col}" tidak dikenal.` });
        return;
      }
      const { id, item } = (req.body || {}) as { id?: string; item?: any };
      const resolvedId = String(id || item?.id || item?.key || '');
      if (!resolvedId || !item) {
        res.status(400).json({ ok: false, message: 'id dan item wajib diisi.' });
        return;
      }
      const result = await upsertDbRecord(col, resolvedId, item, true);
      res.json({ ok: true, ...result, gasConfig: getGasConfig() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menyimpan data.',
      });
    }
  });

  app.post('/api/db/collection/:col/replace', async (req, res) => {
    try {
      const col = String(req.params.col || '');
      if (!ALL_COLLECTIONS.includes(col as any)) {
        res.status(400).json({ ok: false, message: `Koleksi "${col}" tidak dikenal.` });
        return;
      }
      const { items } = (req.body || {}) as { items?: any[] };
      if (!Array.isArray(items)) {
        res.status(400).json({ ok: false, message: 'items harus berupa array.' });
        return;
      }
      const result = await replaceDbCollection(col, items, true);
      res.json({ ok: true, count: items.length, ...result, gasConfig: getGasConfig() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal memperbarui koleksi.',
      });
    }
  });

  app.delete('/api/db/collection/:col/:id', async (req, res) => {
    try {
      const col = String(req.params.col || '');
      const id = String(req.params.id || '');
      if (!ALL_COLLECTIONS.includes(col as any)) {
        res.status(400).json({ ok: false, message: `Koleksi "${col}" tidak dikenal.` });
        return;
      }
      const result = await deleteDbRecord(col, id, true);
      res.json({ ok: true, deletedId: id, ...result, gasConfig: getGasConfig() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menghapus data.',
      });
    }
  });

  app.get('/api/db/settings/:key', (req, res) => {
    const key = String(req.params.key || '');
    res.json({ ok: true, key, value: getDbSetting(key) });
  });

  app.post('/api/db/settings/:key', async (req, res) => {
    try {
      const key = String(req.params.key || '');
      const value = req.body?.value !== undefined ? req.body.value : req.body;
      const result = await saveDbSetting(key, value, true);
      res.json({ ok: true, key, ...result, gasConfig: getGasConfig() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    }
  });

  app.get('/api/gas/config', (_req, res) => {
    res.json({ ok: true, config: getGasConfig() });
  });

  app.post('/api/gas/config', (req, res) => {
    const saved = saveGasConfig(req.body || {});
    res.json({ ok: true, config: saved });
  });

  app.post('/api/gas/test', async (req, res) => {
    const override = req.body && Object.keys(req.body).length > 0 ? req.body : undefined;
    if (override) saveGasConfig(override);
    const result = await testGasConnection(override);
    res.status(result.ok ? 200 : 400).json({ ...result, config: getGasConfig() });
  });

  app.post('/api/gas/push-all', async (_req, res) => {
    const result = await pushAllToGas();
    res.status(result.ok ? 200 : 400).json({ ...result, config: getGasConfig() });
  });

  app.post('/api/gas/pull', async (_req, res) => {
    const result = await pullAllFromGas({ forceOverwrite: true });
    res.status(result.ok ? 200 : 400).json({ ...result, config: getGasConfig() });
  });

  app.post('/api/gas/backup-drive', async (_req, res) => {
    const result = await backupToGoogleDrive();
    res.status(result.ok ? 200 : 400).json({ ...result, config: getGasConfig() });
  });

  app.post('/api/gas/upload-file', async (req, res) => {
    const { fileName, base64Data, subfolder } = (req.body || {}) as {
      fileName?: string;
      base64Data?: string;
      subfolder?: string;
    };
    const result = await uploadFileToGoogleDrive(
      fileName || 'lampiran_seikou',
      base64Data || '',
      subfolder || 'Media_Photos'
    );
    res.status(result.ok ? 200 : 400).json(result);
  });

  // 0b. Local Persistent Media Upload & Google Drive Sync + Streaming Proxy
  const MEDIA_UPLOAD_DIR = path.join(process.cwd(), 'data', 'media');
  const MEDIA_DRIVE_MAP_PATH = path.join(process.cwd(), 'data', 'media-drive-map.json');
  const ALLOWED_MEDIA_EXT_BY_MIME: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/x-m4v': 'm4v',
    'video/ogg': 'ogg',
    'video/3gpp': '3gp',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
  };
  const MIME_BY_EXT: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    ogg: 'video/ogg',
    '3gp': 'video/3gpp',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    pdf: 'application/pdf',
  };
  const ALLOWED_MEDIA_EXTS = new Set(Object.keys(MIME_BY_EXT));

  let mediaDriveMapCache: Record<string, string> | null = null;
  const loadMediaDriveMap = (): Record<string, string> => {
    if (mediaDriveMapCache) return mediaDriveMapCache;
    try {
      if (fs.existsSync(MEDIA_DRIVE_MAP_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(MEDIA_DRIVE_MAP_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          mediaDriveMapCache = parsed as Record<string, string>;
          return mediaDriveMapCache;
        }
      }
    } catch {
      // Ignore corrupt map and recreate
    }
    mediaDriveMapCache = {};
    return mediaDriveMapCache;
  };
  const saveMediaDriveMap = (nextMap: Record<string, string>): void => {
    mediaDriveMapCache = nextMap;
    try {
      fs.mkdirSync(path.dirname(MEDIA_DRIVE_MAP_PATH), { recursive: true });
      fs.writeFileSync(MEDIA_DRIVE_MAP_PATH, JSON.stringify(nextMap, null, 2), 'utf8');
    } catch {
      // Non-fatal
    }
  };

  app.post(
    '/api/media/upload',
    express.raw({
      type: ['video/*', 'image/*', 'application/pdf', 'application/octet-stream'],
      limit: '36mb',
    }),
    async (req, res) => {
      try {
        const rawHeaderName = String(req.headers['x-file-name'] || 'lampiran');
        let decodedName = rawHeaderName;
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          // ignore malformed URI sequence
        }
        const contentType = String(req.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase();

        const buf = Buffer.isBuffer(req.body) ? req.body : null;
        if (!buf || buf.length === 0) {
          res.status(400).json({ ok: false, message: 'File media kosong atau format tidak didukung.' });
          return;
        }
        if (buf.length > 35 * 1024 * 1024) {
          res.status(413).json({ ok: false, message: 'Ukuran file maksimal 35 MB.' });
          return;
        }

        const originalExt = path.extname(decodedName).replace('.', '').toLowerCase();
        const ext =
          ALLOWED_MEDIA_EXT_BY_MIME[contentType] ||
          (ALLOWED_MEDIA_EXTS.has(originalExt) ? originalExt : '');
        if (!ext) {
          res.status(400).json({
            ok: false,
            message: 'Format file tidak didukung. Gunakan MP4, WebM, MOV, JPG, PNG, atau PDF.',
          });
          return;
        }

        const baseSlug =
          path
            .basename(decodedName, path.extname(decodedName))
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 40) || 'media';
        const safeFileName = `${baseSlug}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;

        fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(MEDIA_UPLOAD_DIR, safeFileName), buf);

        const resolvedMime =
          (contentType && contentType !== 'application/octet-stream' ? contentType : MIME_BY_EXT[ext]) ||
          'application/octet-stream';
        const subfolder =
          ext === 'pdf'
            ? 'Media_Docs'
            : resolvedMime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'ogg', '3gp'].includes(ext)
            ? 'Media_Videos'
            : 'Media_Photos';

        const gasCfg = getGasConfig();
        let driveSynced = false;
        let driveFileId: string | undefined;
        let driveUrl: string | undefined;
        let driveMessage: string | undefined;

        if (gasCfg.webAppUrl && buf.length <= 25 * 1024 * 1024) {
          try {
            const dataUri = `data:${resolvedMime};base64,${buf.toString('base64')}`;
            const driveRes = await uploadFileToGoogleDrive(safeFileName, dataUri, subfolder);
            if (driveRes.ok && driveRes.fileId) {
              driveSynced = true;
              driveFileId = driveRes.fileId;
              driveUrl = driveRes.webViewLink || driveRes.url;
              const map = loadMediaDriveMap();
              map[safeFileName] = driveRes.fileId;
              saveMediaDriveMap(map);
            } else {
              driveMessage = driveRes.message || 'Gagal sinkronisasi ke Google Drive.';
            }
          } catch (driveErr) {
            driveMessage =
              driveErr instanceof Error ? driveErr.message : 'Gagal menghubungi Google Drive.';
          }
        } else if (!gasCfg.webAppUrl) {
          driveMessage = 'Apps Script Google Drive belum terhubung.';
        } else {
          driveMessage = 'Ukuran file melebihi batas upload Apps Script (25 MB).';
        }

        const persistentUrl = driveFileId
          ? `/api/media/files/${encodeURIComponent(safeFileName)}?driveId=${encodeURIComponent(driveFileId)}`
          : `/api/media/files/${encodeURIComponent(safeFileName)}`;

        res.json({
          ok: true,
          fileName: safeFileName,
          url: persistentUrl,
          size: buf.length,
          driveSynced,
          driveFileId,
          driveUrl,
          driveMessage,
        });
      } catch (err) {
        res.status(500).json({
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal menyimpan file media di server.',
        });
      }
    }
  );

  app.get('/api/media/files/:filename', async (req, res) => {
    const requested = path.basename(String(req.params.filename || ''));
    const ext = path.extname(requested).replace('.', '').toLowerCase();
    if (!requested || requested.includes('..') || !ALLOWED_MEDIA_EXTS.has(ext)) {
      res.status(400).json({ ok: false, message: 'Nama file media tidak valid.' });
      return;
    }
    const targetPath = path.join(MEDIA_UPLOAD_DIR, requested);

    if (!fs.existsSync(targetPath)) {
      const map = loadMediaDriveMap();
      const queryDriveId = String(req.query.driveId || '').trim();
      const driveId = queryDriveId || map[requested] || '';
      if (/^[a-zA-Z0-9_-]{10,120}$/.test(driveId)) {
        const dl = await downloadFileFromGoogleDrive(driveId);
        if (dl.ok && dl.buffer) {
          fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
          fs.writeFileSync(targetPath, dl.buffer);
          if (map[requested] !== driveId) {
            map[requested] = driveId;
            saveMediaDriveMap(map);
          }
        }
      }
    }

    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ ok: false, message: 'File media tidak ditemukan di server maupun Google Drive.' });
      return;
    }

    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (MIME_BY_EXT[ext]) {
      res.type(MIME_BY_EXT[ext]);
    }
    res.sendFile(targetPath);
  });

  app.get('/api/media/drive/:fileId', async (req, res) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
      res.status(400).json({ ok: false, message: 'ID file Google Drive tidak valid.' });
      return;
    }

    // 1. Check if already cached under an uploaded filename in mediaDriveMap
    const map = loadMediaDriveMap();
    for (const [fname, mappedId] of Object.entries(map)) {
      if (mappedId === fileId) {
        const mappedPath = path.join(MEDIA_UPLOAD_DIR, path.basename(fname));
        if (fs.existsSync(mappedPath)) {
          const ext = path.extname(fname).replace('.', '').toLowerCase();
          res.setHeader('Cache-Control', 'public, max-age=86400');
          if (MIME_BY_EXT[ext]) res.type(MIME_BY_EXT[ext]);
          res.sendFile(mappedPath);
          return;
        }
      }
    }

    // 2. Check if already cached as drive_<fileId>.*
    for (const ext of ALLOWED_MEDIA_EXTS) {
      const candidate = path.join(MEDIA_UPLOAD_DIR, `drive_${fileId}.${ext}`);
      if (fs.existsSync(candidate)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
        if (MIME_BY_EXT[ext]) res.type(MIME_BY_EXT[ext]);
        res.sendFile(candidate);
        return;
      }
    }
    const binCandidate = path.join(MEDIA_UPLOAD_DIR, `drive_${fileId}.bin`);
    if (fs.existsSync(binCandidate)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(binCandidate);
      return;
    }

    // 3. Download once from Google Drive, cache to disk, then stream via sendFile (supports Range!)
    const dl = await downloadFileFromGoogleDrive(fileId);
    if (!dl.ok || !dl.buffer) {
      res.status(404).json({
        ok: false,
        message: dl.message || 'File belum dapat diambil dari Google Drive.',
      });
      return;
    }

    const cleanMime = (dl.contentType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const ext = ALLOWED_MEDIA_EXT_BY_MIME[cleanMime] || 'bin';
    const cachedFileName = `drive_${fileId}.${ext}`;
    const cachedPath = path.join(MEDIA_UPLOAD_DIR, cachedFileName);

    fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(cachedPath, dl.buffer);

    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (MIME_BY_EXT[ext]) {
      res.type(MIME_BY_EXT[ext]);
    } else if (cleanMime) {
      res.type(cleanMime);
    }
    res.sendFile(cachedPath);
  });

  // 1. Get Backend Reminder Scheduler & Gateway Status
  app.get('/api/scheduler/status', (_req, res) => {
    res.json({
      ...schedulerState,
      whatsappGatewayConfigured: isWhatsAppGatewayConfigured(),
      emailGatewayConfigured: isEmailGatewayConfigured(),
    });
  });

  // 2. Trigger Immediate Backend Reminder Scan
  app.post('/api/scheduler/run', async (_req, res) => {
    const state = await runBackendReminderScan();
    res.json({
      ...state,
      whatsappGatewayConfigured: isWhatsAppGatewayConfigured(),
      emailGatewayConfigured: isEmailGatewayConfigured(),
    });
  });

  // 3. Official External Notification Dispatch Endpoint (No fake success claims!)
  app.post('/api/notifications/dispatch', async (req, res) => {
    try {
      const { notif, channel, targetRecipient } = req.body as {
        notif?: VehicleReminderNotification;
        channel?: 'whatsapp' | 'email';
        targetRecipient?: string;
      };

      if (!notif || !channel) {
        res.status(400).json({ dispatched: false, configured: false, message: 'Parameter notifikasi tidak lengkap.' });
        return;
      }

      if (channel === 'whatsapp') {
        if (!isWhatsAppGatewayConfigured()) {
          res.status(200).json({
            dispatched: false,
            configured: false,
            message:
              'Gateway API WhatsApp otomatis belum dikonfigurasi di server (.env: WHATSAPP_API_URL & WHATSAPP_API_TOKEN). Gunakan tombol Kirim WA Manual untuk membuka WhatsApp resmi dengan pesan terformat.',
          });
          return;
        }
        const result = await dispatchExternalWhatsApp(notif, targetRecipient);
        res.status(result.ok ? 200 : 502).json({
          dispatched: result.ok,
          configured: true,
          message: result.detail,
        });
        return;
      }

      if (channel === 'email') {
        if (!isEmailGatewayConfigured()) {
          res.status(200).json({
            dispatched: false,
            configured: false,
            message:
              'Layanan pengiriman Email otomatis belum dikonfigurasi di server (.env: RESEND_API_KEY). Gunakan tombol Kirim Email Manual (mailto) untuk mengirim via klien email resmi.',
          });
          return;
        }
        const result = await dispatchExternalEmail(notif, targetRecipient);
        res.status(result.ok ? 200 : 502).json({
          dispatched: result.ok,
          configured: true,
          message: result.detail,
        });
        return;
      }

      res.status(400).json({ dispatched: false, configured: false, message: 'Channel tidak dikenali.' });
    } catch (err) {
      res.status(500).json({
        dispatched: false,
        configured: false,
        message: err instanceof Error ? err.message : 'Gagal memproses pengiriman notifikasi.',
      });
    }
  });

  // 4. Server-Side RBAC Verification & Security Audit Endpoint
  app.post('/api/rbac/check', async (req, res) => {
    try {
      const { userId, action, actionLabel, vehicleId, plateNumber } = req.body as {
        userId?: string;
        action?: string;
        actionLabel?: string;
        vehicleId?: string;
        plateNumber?: string;
      };

      if (!userId || !action) {
        res.status(400).json({ allowed: false, message: 'Identitas pengguna atau jenis aksi tidak valid.' });
        return;
      }

      const userData =
        getDbDoc<User>(USERS_COL, userId) ||
        INITIAL_USERS.find((u) => u.id === userId);
      if (!userData) {
        res.status(403).json({ allowed: false, message: 'Akun pengguna tidak terdaftar di database.' });
        return;
      }

      const adminOnlyActions = new Set([
        'manage_vehicle',
        'delete_vehicle',
        'renew_document',
        'add_document',
        'delete_maintenance',
        'complete_maintenance',
        'edit_maintenance_interval',
        'approve_inspection',
      ]);

      if (adminOnlyActions.has(action) && userData.role !== 'admin') {
        const securityLog: VehicleAuditLog = {
          id: `log-sec-${Date.now()}`,
          vehicleId: vehicleId || 'system',
          plateNumber: plateNumber || 'SISTEM-RBAC',
          actionType: 'status_berubah',
          title: `Percobaan Akses Ditolak (RBAC): ${actionLabel || action}`,
          description: `Pengguna ${userData.name} (${userData.nik}, Peran: ${userData.role}) mencoba mengakses fungsi khusus Admin HRGA ("${actionLabel || action}"). Akses diblokir otomatis oleh server.`,
          userName: userData.name,
          userNik: userData.nik,
          userRole: userData.role,
          timestamp: new Date().toISOString(),
        };

        await upsertDbRecord(AUDIT_LOGS_COL, securityLog.id, stripUndefined(securityLog)).catch(
          console.error
        );

        res.status(403).json({
          allowed: false,
          auditLog: securityLog,
          message: `AKSES DITOLAK (403): Akun ${userData.name} (${userData.position}) berstatus Driver/Karyawan dan dilarang melakukan "${actionLabel || action}". Percobaan ini telah dicatat ke Audit Trail HRGA.`,
        });
        return;
      }

      res.json({ allowed: true, role: userData.role });
    } catch (err) {
      res.status(500).json({
        allowed: false,
        message: err instanceof Error ? err.message : 'Gagal memverifikasi hak akses.',
      });
    }
  });

  // 4b. Server-Side Login Verification with Salted SHA-256, Rate Limiting & HMAC Token
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { nik, password } = req.body as { nik?: string; password?: string };
      const cleanNik = (nik || '').trim().toUpperCase();
      if (!cleanNik || !password) {
        res.status(400).json({ ok: false, message: 'NIK dan kata sandi wajib diisi.' });
        return;
      }

      const clientIp = getClientIp(req);
      const bucketKey = `login:${clientIp}:${cleanNik}`;
      const lockCheck = checkServerAuthLockout(bucketKey);
      if (lockCheck.locked) {
        res.status(429).json({
          ok: false,
          locked: true,
          remainingSeconds: lockCheck.remainingSeconds,
          message: `Terlalu banyak percobaan salah. Akun ${cleanNik} dikunci sementara selama ${lockCheck.remainingSeconds} detik demi keamanan.`,
        });
        return;
      }

      const dbUsers = getDbCollection<User>(USERS_COL);
      let matchedUser = dbUsers.find(
        (u) => u && (u.nik || '').trim().toUpperCase() === cleanNik
      );

      if (!matchedUser && dbUsers.length === 0) {
        matchedUser = INITIAL_USERS.find((u) => u.nik.toUpperCase() === cleanNik);
      }

      if (!matchedUser || !verifyPassword(password, matchedUser.password, matchedUser.nik)) {
        const failState = recordServerAuthFailure(bucketKey);
        if (failState.locked) {
          const bruteLog: VehicleAuditLog = {
            id: `log-bruteforce-${Date.now()}`,
            vehicleId: 'system-auth',
            plateNumber: 'PROTEKSI-LOGIN',
            actionType: 'status_berubah',
            title: `Peringatan Keamanan: Kunci Sementara Login (${cleanNik})`,
            description: `Terdeteksi ${MAX_FAILED_LOGIN_ATTEMPTS}x percobaan kata sandi salah berturut-turut untuk NIK "${cleanNik}" dari IP ${clientIp}. Login dikunci sementara selama 2 menit.`,
            userName: matchedUser?.name || cleanNik,
            userNik: cleanNik,
            userRole: matchedUser?.role || 'karyawan',
            timestamp: new Date().toISOString(),
          };
          await upsertDbRecord(AUDIT_LOGS_COL, bruteLog.id, stripUndefined(bruteLog)).catch(
            console.error
          );
          res.status(429).json({
            ok: false,
            locked: true,
            remainingSeconds: failState.remainingSeconds,
            message: `Terlalu banyak percobaan salah (${MAX_FAILED_LOGIN_ATTEMPTS}x). Akses login untuk NIK ${cleanNik} dikunci sementara selama ${failState.remainingSeconds} detik.`,
          });
          return;
        }

        res.status(401).json({
          ok: false,
          attemptsLeft: failState.attemptsLeft,
          message: `NIK atau Kata Sandi salah (sisa percobaan sebelum kunci sementara: ${failState.attemptsLeft}x).`,
        });
        return;
      }

      if (!matchedUser.isActive) {
        res.status(403).json({
          ok: false,
          message: 'Akun ini telah dinonaktifkan oleh Administrator HRGA.',
        });
        return;
      }

      clearServerAuthFailures(bucketKey);

      let updatedUser = ensureUserPasswordHashed(matchedUser);
      const needsHashUpgrade = !isHashedPassword(matchedUser.password);
      const needsVaultSync =
        matchedUser.role !== 'admin' && !matchedUser.adminVaultCipher;

      if (needsVaultSync) {
        updatedUser = {
          ...updatedUser,
          adminVaultCipher: encryptForAdminVault(password, matchedUser.nik),
        };
      }

      if (needsHashUpgrade || needsVaultSync) {
        await upsertDbRecord(USERS_COL, updatedUser.id, stripUndefined(updatedUser)).catch(
          console.error
        );
      }

      const token = issueServerSessionToken(updatedUser);
      res.json({ ok: true, user: updatedUser, token });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal memverifikasi login.',
      });
    }
  });

  // 4c. Admin Monitor for Driver Failed Login Attempts & Active Lockouts
  app.get('/api/auth/login-monitors', (_req, res) => {
    const now = Date.now();
    const byNik = new Map<
      string,
      {
        nik: string;
        failedAttempts: number;
        locked: boolean;
        remainingSeconds: number;
        lastAttemptAt: number;
      }
    >();

    for (const [key, rec] of serverAuthRateLimits.entries()) {
      if (!key.startsWith('login:')) continue;
      if (now - rec.lastAttemptAt > 15 * 60 * 1000 && rec.lockedUntil <= now) {
        serverAuthRateLimits.delete(key);
        continue;
      }
      const parts = key.split(':');
      const targetNik = (parts[parts.length - 1] || '').toUpperCase();
      if (!targetNik) continue;

      const isLocked = rec.lockedUntil > now;
      const remSecs = isLocked ? Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)) : 0;
      const attempts = isLocked ? MAX_FAILED_LOGIN_ATTEMPTS : rec.count;
      if (attempts <= 0 && !isLocked) continue;

      const existing = byNik.get(targetNik);
      if (
        !existing ||
        (isLocked && !existing.locked) ||
        remSecs > existing.remainingSeconds ||
        attempts > existing.failedAttempts
      ) {
        byNik.set(targetNik, {
          nik: targetNik,
          failedAttempts: attempts,
          locked: isLocked,
          remainingSeconds: remSecs,
          lastAttemptAt: rec.lastAttemptAt,
        });
      }
    }

    res.json({ monitors: Array.from(byNik.values()) });
  });

  // 4d. Instant Admin Unlock for Locked / Struggling Driver Accounts
  app.post('/api/auth/unlock', (req, res) => {
    const { nik, userId } = req.body as { nik?: string; userId?: string };
    const cleanNik = (nik || '').trim().toUpperCase();
    let cleared = 0;

    for (const key of Array.from(serverAuthRateLimits.keys())) {
      if (
        (cleanNik && key.toUpperCase().endsWith(`:${cleanNik}`)) ||
        (userId && key.endsWith(`:${userId}`))
      ) {
        serverAuthRateLimits.delete(key);
        cleared++;
      }
    }

    res.json({ ok: true, cleared });
  });

  // 5. Server-Side Password Verification for Protected Delete Actions
  app.post('/api/auth/verify-password', async (req, res) => {
    try {
      const { userId, password, itemTitle } = req.body as {
        userId?: string;
        password?: string;
        itemTitle?: string;
      };

      if (!userId || !password) {
        res.status(400).json({ verified: false, message: 'Kata sandi wajib diisi untuk konfirmasi penghapusan.' });
        return;
      }

      const clientIp = getClientIp(req);
      const bucketKey = `delverify:${clientIp}:${userId}`;
      const lockCheck = checkServerAuthLockout(bucketKey);
      if (lockCheck.locked) {
        res.status(429).json({
          verified: false,
          message: `Terlalu banyak percobaan kata sandi salah. Silakan tunggu ${lockCheck.remainingSeconds} detik.`,
        });
        return;
      }

      const userData =
        getDbDoc<User>(USERS_COL, userId) ||
        INITIAL_USERS.find((u) => u.id === userId);
      if (!userData) {
        res.status(403).json({ verified: false, message: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      const posLower = (userData.position || '').toLowerCase();
      const isDriverAccount =
        Boolean(userData.isDriver) ||
        posLower.includes('driver') ||
        posLower.includes('supir') ||
        posLower.includes('pengemudi');

      if (userData.role !== 'admin' && isDriverAccount) {
        res.status(403).json({
          verified: false,
          message: 'Akses Ditolak: Akun Driver tidak diizinkan menggunakan fungsi hapus data.',
        });
        return;
      }

      if (!verifyPassword(password.trim(), userData.password, userData.nik)) {
        const failState = recordServerAuthFailure(bucketKey);
        res.status(failState.locked ? 429 : 401).json({
          verified: false,
          message: failState.locked
            ? `Terlalu banyak percobaan salah! Verifikasi hapus dikunci selama ${failState.remainingSeconds} detik.`
            : 'Kata sandi salah! Penghapusan data dibatalkan demi keamanan.',
        });
        return;
      }

      clearServerAuthFailures(bucketKey);

      if (itemTitle) {
        const delLog: VehicleAuditLog = {
          id: `log-delauth-${Date.now()}`,
          vehicleId: 'system-delete',
          plateNumber: 'KONFIRMASI-HAPUS',
          actionType: 'hapus_data',
          title: `Otorisasi Penghapusan Data: ${itemTitle}`,
          description: `Penghapusan "${itemTitle}" diotorisasi dengan konfirmasi kata sandi terenkripsi oleh ${userData.name} (${userData.nik}).`,
          userName: userData.name,
          userNik: userData.nik,
          userRole: userData.role,
          timestamp: new Date().toISOString(),
        };
        await upsertDbRecord(AUDIT_LOGS_COL, delLog.id, stripUndefined(delLog)).catch(console.error);
      }

      res.json({ verified: true });
    } catch (err) {
      res.status(500).json({
        verified: false,
        message: err instanceof Error ? err.message : 'Gagal memverifikasi kata sandi.',
      });
    }
  });

  // 5. Android .APK Packaging, Digital Asset Links & Manifest Routes
  registerAndroidApkRoutes(app, __dirname);

  // Determine Production vs Dev Mode reliably on Cloud Run & AI Studio Preview
  const distPath = path.join(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isDevCommand =
    process.env.npm_lifecycle_event === 'dev' ||
    (process.env.NODE_ENV === 'development' && process.env.npm_lifecycle_event !== 'start');
  const isProduction = process.env.NODE_ENV === 'production' || (!isDevCommand && hasBuiltDist);
  const server = http.createServer(app);

  // Mount Vite Dev Middleware or Production Static Assets
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/.well-known/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[PT Seikou Seat Cover] Server (${isProduction ? 'PRODUCTION' : 'DEV'}) listening on http://0.0.0.0:${PORT}`
    );

    // Immediate non-blocking pull from Google Sheets on boot so cold-starts never stick to old disk snapshots
    startInitialGasPull();

    // Periodic pull from Google Sheets every 3 minutes when auto-sync is active
    setInterval(() => {
      const cfg = getGasConfig();
      if (cfg.webAppUrl && cfg.autoSyncEnabled) {
        pullAllFromGas().catch(console.error);
      }
    }, 3 * 60 * 1000);

    // Start Active Background Scheduler AFTER initial GAS pull & port binding
    const INTERVAL_MS = schedulerState.intervalMinutes * 60 * 1000;
    setTimeout(async () => {
      await waitForInitialGasPull(15000);
      await runBackendReminderScan().catch(console.error);
    }, 3000);
    setInterval(() => {
      runBackendReminderScan().catch(console.error);
    }, INTERVAL_MS);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Express server:', err);
  process.exit(1);
});
