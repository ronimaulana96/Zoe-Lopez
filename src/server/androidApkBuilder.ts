import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import type express from 'express';
import {
  getDbDoc,
  getDbSetting,
  saveDbSetting,
  upsertDbRecord,
} from './sheetDriveDb.ts';
import type { User, VehicleAuditLog } from '../types/index.ts';
import { INITIAL_USERS } from '../constants/initialData.ts';

const PWABUILDER_BASE = 'https://pwabuilder-cloudapk.azurewebsites.net';
const APK_CACHE_DIR = path.join(os.tmpdir(), 'seikou-hrga-apk');
const APK_FILE_PATH = path.join(APK_CACHE_DIR, 'Seikou-HRGA.apk');
const BUNDLE_ZIP_PATH = path.join(APK_CACHE_DIR, 'Seikou-HRGA-Bundle.zip');
const META_JSON_PATH = path.join(APK_CACHE_DIR, 'build-meta.json');

const USERS_COL = 'users';
const AUDIT_LOGS_COL = 'vehicle_audit_logs';

export interface AndroidApkMetadata {
  packageId: string;
  sha256Fingerprint: string;
  assetLinksJson: string;
  targetUrl: string;
  appVersion: string;
  updatedAt: string;
  updatedBy: string;
}

interface CachedBuildMeta {
  apkFileName: string;
  bundleFileName: string;
  apkSizeBytes: number;
  zipSizeBytes: number;
  packageId: string;
  appVersion: string;
  targetUrl: string;
  sha256Fingerprint: string;
  builtAt: string;
  builtBy: string;
}

let inMemoryAssetLinksJson: string | null = null;

export const OFFICIAL_WEB_MANIFEST = {
  id: '/',
  name: 'Portal HRGA PT Seikou Seat Cover',
  short_name: 'Seikou HRGA',
  description:
    'Aplikasi Layanan Mandiri HRGA, Absensi, Cek Harian Mobil & Monitoring GPS Driver PT Seikou Seat Cover.',
  theme_color: '#0B2545',
  background_color: '#0B2545',
  display: 'standalone',
  orientation: 'portrait-primary',
  start_url: '/',
  scope: '/',
  lang: 'id',
  categories: ['business', 'productivity'],
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

function normalizeHttpsOrigin(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function sanitizePackageId(rawPkg?: string): string {
  const cleaned = (rawPkg || 'id.co.seikou.hrga')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(cleaned)) {
    return 'id.co.seikou.hrga';
  }
  return cleaned;
}

async function probePublicUrl(origin: string): Promise<{
  reachable: boolean;
  isPrivateDevUrl: boolean;
  manifestOk: boolean;
  iconOk: boolean;
  manifestUrl: string;
  statusDetail: string;
}> {
  const isPrivateDevUrl = origin.includes('ais-dev-');

  let manifestOk = false;
  let manifestUrl = `${origin}/manifest.webmanifest`;
  let iconOk = false;
  let manifestStatus = 0;

  try {
    const mRes = await fetch(`${origin}/manifest.webmanifest`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    manifestStatus = mRes.status;
    if (mRes.status === 200) {
      const ct = (mRes.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('json') || ct.includes('manifest')) {
        manifestOk = true;
      }
    }
    if (!manifestOk) {
      const mRes2 = await fetch(`${origin}/manifest.json`, {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      if (mRes2.status === 200) {
        const ct2 = (mRes2.headers.get('content-type') || '').toLowerCase();
        if (ct2.includes('json') || ct2.includes('manifest')) {
          manifestOk = true;
          manifestUrl = `${origin}/manifest.json`;
        }
      }
    }
  } catch {
    manifestOk = false;
  }

  try {
    const iRes = await fetch(`${origin}/pwa-512x512.png`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    if (iRes.status === 200) {
      const ict = (iRes.headers.get('content-type') || '').toLowerCase();
      if (ict.includes('image/png')) {
        iconOk = true;
      }
    }
  } catch {
    iconOk = false;
  }

  const reachable = manifestOk && iconOk && !isPrivateDevUrl;
  let statusDetail = '';

  if (reachable) {
    statusDetail =
      'URL Publik aktif & terverifikasi! Manifest PWA dan Ikon Resmi PT Seikou siap di-compile menjadi file .APK.';
  } else if (isPrivateDevUrl) {
    statusDetail =
      'URL ini masih berupa URL Preview Pengembangan internal (ais-dev) yang terkunci login pengembang. Klik tombol "Deploy" di pojok kanan atas terlebih dahulu untuk mendapatkan URL Publik Cloud Run (.run.app) agar file APK dapat dibuka di semua HP Driver.';
  } else if (manifestStatus === 404 || manifestStatus === 302 || manifestStatus === 401 || manifestStatus === 403) {
    statusDetail = `URL "${origin}" belum dipublikasikan (Status HTTP ${manifestStatus}). Klik tombol "Deploy" / "Share" di pojok kanan atas untuk mengaktifkan URL Publik terlebih dahulu, lalu coba kembali.`;
  } else {
    statusDetail =
      'URL belum dapat dijangkau secara publik dari internet. Pastikan aplikasi sudah di-Deploy ke Cloud Run dan memiliki alamat HTTPS publik.';
  }

  return {
    reachable,
    isPrivateDevUrl,
    manifestOk,
    iconOk,
    manifestUrl,
    statusDetail,
  };
}

function readCachedBuildMeta(): CachedBuildMeta | null {
  try {
    if (!fs.existsSync(APK_FILE_PATH) || !fs.existsSync(META_JSON_PATH)) {
      return null;
    }
    const raw = fs.readFileSync(META_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw) as CachedBuildMeta;
    const stat = fs.statSync(APK_FILE_PATH);
    parsed.apkSizeBytes = stat.size;
    return parsed;
  } catch {
    return null;
  }
}

export function registerAndroidApkRoutes(
  app: express.Express,
  rootDir: string
): void {
  // 1. Official Web Manifest endpoint (/manifest.json & fallback) so external APK compilers always get 200 JSON
  app.get('/manifest.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(JSON.stringify(OFFICIAL_WEB_MANIFEST, null, 2));
  });

  // 2. Android Digital Asset Links (/.well-known/assetlinks.json) for Fullscreen TWA & Native GPS Delegation
  app.get('/.well-known/assetlinks.json', async (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');

    if (inMemoryAssetLinksJson) {
      res.status(200).send(inMemoryAssetLinksJson);
      return;
    }

    try {
      const data = getDbSetting<Partial<AndroidApkMetadata>>('androidApk');
      if (data?.assetLinksJson && data.assetLinksJson.trim().startsWith('[')) {
        inMemoryAssetLinksJson = data.assetLinksJson;
        res.status(200).send(data.assetLinksJson);
        return;
      }
    } catch {
      // Fall back to empty array cleanly
    }

    res.status(200).send('[]');
  });

  // 3. Status of current APK build & saved Digital Asset Links
  app.get('/api/android/status', async (_req, res) => {
    const cached = readCachedBuildMeta();
    let savedConfig: AndroidApkMetadata | null = null;
    try {
      const cfg = getDbSetting<AndroidApkMetadata>('androidApk');
      if (cfg) {
        savedConfig = cfg;
        if (cfg.assetLinksJson) {
          inMemoryAssetLinksJson = cfg.assetLinksJson;
        }
      }
    } catch {
      // Ignore transient read error
    }

    res.json({
      ok: true,
      hasReadyApk: Boolean(cached),
      cachedBuild: cached,
      savedConfig,
    });
  });

  // 4. Pre-check if target HTTPS URL is publicly reachable for APK compilation & Driver phones
  app.post('/api/android/check-url', async (req, res) => {
    const { targetUrl } = (req.body || {}) as { targetUrl?: string };
    const origin = normalizeHttpsOrigin(targetUrl || '');
    if (!origin) {
      res.status(400).json({
        reachable: false,
        statusDetail: 'Masukkan alamat URL HTTPS yang valid (contoh: https://nama-aplikasi.run.app).',
      });
      return;
    }

    const probe = await probePublicUrl(origin);
    res.json({
      ...probe,
      normalizedOrigin: origin,
    });
  });

  // 5. One-Click Official Signed Android .APK & .AAB Builder (Admin HRGA only)
  app.post('/api/android/build-apk', async (req, res) => {
    try {
      const {
        adminUserId,
        targetUrl,
        packageId: rawPackageId,
        appVersion: rawVersion,
        launcherName: rawLauncherName,
      } = (req.body || {}) as {
        adminUserId?: string;
        targetUrl?: string;
        packageId?: string;
        appVersion?: string;
        launcherName?: string;
      };

      if (!adminUserId) {
        res.status(403).json({ ok: false, message: 'Otorisasi Admin HRGA diperlukan.' });
        return;
      }

      const adminUser =
        getDbDoc<User>(USERS_COL, adminUserId) ||
        INITIAL_USERS.find((u) => u.id === adminUserId);

      if (!adminUser || adminUser.role !== 'admin') {
        res.status(403).json({
          ok: false,
          message: 'Akses Ditolak: Hanya Administrator HRGA yang dapat membuat paket instalasi .APK.',
        });
        return;
      }

      const origin = normalizeHttpsOrigin(targetUrl || '');
      if (!origin) {
        res.status(400).json({
          ok: false,
          message: 'Alamat URL publik HTTPS wajib diisi (contoh: https://seikou-hrga.run.app).',
        });
        return;
      }

      const probe = await probePublicUrl(origin);
      if (!probe.reachable) {
        res.status(422).json({
          ok: false,
          needsDeploy: true,
          probe,
          message: probe.statusDetail,
        });
        return;
      }

      const packageId = sanitizePackageId(rawPackageId);
      const appVersion = (rawVersion || '1.0.0').trim().replace(/[^0-9.]/g, '') || '1.0.0';
      const launcherName = (rawLauncherName || 'Seikou HRGA').trim().slice(0, 15) || 'Seikou HRGA';

      const payload = {
        additionalTrustedOrigins: [],
        appVersion,
        appVersionCode: 1,
        backgroundColor: '#0B2545',
        display: 'standalone',
        enableSiteSettingsShortcut: true,
        enableNotifications: true,
        includeSourceCode: false,
        fallbackType: 'customtabs',
        features: {
          locationDelegation: { enabled: true },
          playBilling: { enabled: false },
        },
        host: origin,
        iconUrl: `${origin}/pwa-512x512.png`,
        launcherName,
        name: 'Portal HRGA PT Seikou Seat Cover',
        maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
        navigationColor: '#0B2545',
        navigationColorDark: '#071930',
        navigationDividerColor: '#0B2545',
        navigationDividerColorDark: '#071930',
        orientation: 'portrait',
        packageId,
        pwaUrl: origin,
        shortcuts: [],
        signingMode: 'new',
        signing: {
          file: null,
          alias: 'seikou-hrga-key',
          fullName: 'HRGA PT Seikou Seat Cover',
          organization: 'PT Seikou Seat Cover',
          organizationalUnit: 'HR and General Affairs',
          countryCode: 'ID',
          keyPassword: 'SeikouHrgaKey2026!',
          storePassword: 'SeikouHrgaStore2026!',
        },
        splashScreenFadeOutDuration: 300,
        startUrl: '/',
        themeColor: '#0B2545',
        themeColorDark: '#071930',
        webManifestUrl: probe.manifestUrl,
      };

      const enqueueRes = await fetch(`${PWABUILDER_BASE}/enqueuePackageJob`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'platform-identifier': 'PWABuilder',
          'platform-identifier-version': '3.0.0',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      });

      if (!enqueueRes.ok) {
        const errTxt = await enqueueRes.text().catch(() => '');
        res.status(502).json({
          ok: false,
          message: `Layanan kompilasi Android mengembalikan status ${enqueueRes.status}. ${errTxt.slice(0, 180)}`,
        });
        return;
      }

      const { id: jobId, accessToken } = (await enqueueRes.json()) as {
        id: string;
        accessToken: string;
      };

      let jobCompleted = false;
      let failureReason = '';

      for (let attempt = 0; attempt < 36; attempt++) {
        await new Promise((r) => setTimeout(r, 2500));
        const pollRes = await fetch(
          `${PWABUILDER_BASE}/getPackageJob?id=${encodeURIComponent(jobId)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(12000),
          }
        );

        if (!pollRes.ok) continue;
        const jobData = (await pollRes.json()) as {
          status?: string;
          logs?: string[];
        };

        if (jobData.status === 'Completed') {
          jobCompleted = true;
          break;
        }
        if (jobData.status === 'Failed') {
          const tailLogs = (jobData.logs || []).slice(-4).join(' | ');
          failureReason = tailLogs || 'Proses kompilasi Gradle gagal.';
          break;
        }
      }

      if (!jobCompleted) {
        res.status(502).json({
          ok: false,
          message: failureReason
            ? `Gagal meng-compile APK: ${failureReason}`
            : 'Waktu tunggu kompilasi APK habis (timeout). Silakan klik tombol Buat APK sekali lagi.',
        });
        return;
      }

      const zipRes = await fetch(
        `${PWABUILDER_BASE}/downloadPackageZip?id=${encodeURIComponent(jobId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(30000),
        }
      );

      if (!zipRes.ok) {
        res.status(502).json({
          ok: false,
          message: `Gagal mengunduh hasil kompilasi APK (HTTP ${zipRes.status}).`,
        });
        return;
      }

      const zipBuffer = Buffer.from(await zipRes.arrayBuffer());
      const zip = new AdmZip(zipBuffer);
      const entries = zip.getEntries();

      const apkEntry =
        entries.find((e) => e.entryName.toLowerCase().endsWith('-signed.apk')) ||
        entries.find((e) => e.entryName.toLowerCase().endsWith('.apk'));

      if (!apkEntry) {
        res.status(502).json({
          ok: false,
          message: 'Arsip kompilasi berhasil dibuat namun tidak ditemukan file .apk di dalamnya.',
        });
        return;
      }

      const apkBuffer = apkEntry.getData();
      const assetLinksEntry = entries.find((e) =>
        e.entryName.toLowerCase().endsWith('assetlinks.json')
      );

      let assetLinksRaw = '[]';
      let sha256Fingerprint = '-';

      if (assetLinksEntry) {
        assetLinksRaw = assetLinksEntry.getData().toString('utf8').trim();
        try {
          const parsedAl = JSON.parse(assetLinksRaw) as Array<{
            target?: { sha256_cert_fingerprints?: string[] };
          }>;
          sha256Fingerprint =
            parsedAl?.[0]?.target?.sha256_cert_fingerprints?.[0] || '-';
        } catch {
          sha256Fingerprint = '-';
        }
      }

      fs.mkdirSync(APK_CACHE_DIR, { recursive: true });
      fs.writeFileSync(APK_FILE_PATH, apkBuffer);
      fs.writeFileSync(BUNDLE_ZIP_PATH, zipBuffer);

      const nowIso = new Date().toISOString();
      const apkFileName = `Seikou-HRGA-v${appVersion}.apk`;
      const bundleFileName = `Seikou-HRGA-v${appVersion}-PlayStore-Bundle.zip`;

      const buildMeta: CachedBuildMeta = {
        apkFileName,
        bundleFileName,
        apkSizeBytes: apkBuffer.length,
        zipSizeBytes: zipBuffer.length,
        packageId,
        appVersion,
        targetUrl: origin,
        sha256Fingerprint,
        builtAt: nowIso,
        builtBy: adminUser.name,
      };
      fs.writeFileSync(META_JSON_PATH, JSON.stringify(buildMeta, null, 2));

      // Persist Digital Asset Links to Google Sheets & Drive DB so /.well-known/assetlinks.json works immediately
      inMemoryAssetLinksJson = assetLinksRaw;
      const savedApkMeta: AndroidApkMetadata = {
        packageId,
        sha256Fingerprint,
        assetLinksJson: assetLinksRaw.slice(0, 9500),
        targetUrl: origin,
        appVersion,
        updatedAt: nowIso,
        updatedBy: `${adminUser.name} (${adminUser.nik})`,
      };
      await saveDbSetting('androidApk', savedApkMeta).catch(console.error);

      const apkAuditLog: VehicleAuditLog = {
        id: `log-apk-${Date.now()}`,
        vehicleId: 'system-android-apk',
        plateNumber: 'ANDROID-APK',
        actionType: 'status_berubah',
        title: `Pembuatan Paket Aplikasi Android Resmi (${apkFileName})`,
        description: `File instalasi Android ${apkFileName} (Package: ${packageId}, Target URL: ${origin}) berhasil di-compile & ditandatangani digital oleh ${adminUser.name} (${adminUser.nik}). Digital Asset Links SHA-256 otomatis diaktifkan.`,
        userName: adminUser.name,
        userNik: adminUser.nik,
        userRole: adminUser.role,
        timestamp: nowIso,
      };
      await upsertDbRecord(AUDIT_LOGS_COL, apkAuditLog.id, apkAuditLog).catch(console.error);

      res.json({
        ok: true,
        build: buildMeta,
        downloadApkUrl: '/api/android/download-apk',
        downloadBundleUrl: '/api/android/download-bundle',
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message:
          err instanceof Error
            ? `Terjadi kendala saat membuat APK: ${err.message}`
            : 'Gagal memproses pembuatan APK.',
      });
    }
  });

  // 6. Direct Download of Compiled Signed .APK File
  app.get('/api/android/download-apk', (_req, res) => {
    const meta = readCachedBuildMeta();
    if (!meta || !fs.existsSync(APK_FILE_PATH)) {
      res.status(404).json({
        ok: false,
        message: 'File .APK belum di-generate pada sesi server ini. Silakan klik tombol Buat File .APK terlebih dahulu.',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${meta.apkFileName}"`);
    res.sendFile(APK_FILE_PATH);
  });

  // 7. Direct Download of Full Play Store Bundle (.ZIP: .apk + .aab + keystore + assetlinks.json)
  app.get('/api/android/download-bundle', (_req, res) => {
    const meta = readCachedBuildMeta();
    if (!meta || !fs.existsSync(BUNDLE_ZIP_PATH)) {
      res.status(404).json({
        ok: false,
        message: 'Paket bundle Play Store belum tersedia. Silakan buat APK terlebih dahulu.',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${meta.bundleFileName}"`);
    res.sendFile(BUNDLE_ZIP_PATH);
  });

  // 8. Instant Capacitor Android Studio Project Generator (.ZIP) — works anytime (even before Cloud Run deploy!)
  app.get('/api/android/capacitor-project', (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url : '';
    const origin =
      normalizeHttpsOrigin(rawTarget) ||
      'https://GANTI-DENGAN-URL-DEPLOY-CLOUD-RUN-ANDA.run.app';

    const zip = new AdmZip();

    const capConfig = {
      appId: 'id.co.seikou.hrga',
      appName: 'Seikou HRGA',
      webDir: 'www',
      server: {
        url: origin,
        cleartext: false,
      },
      android: {
        allowMixedContent: false,
        backgroundColor: '#0B2545',
      },
    };

    const pkgJson = {
      name: 'seikou-hrga-android',
      version: '1.0.0',
      private: true,
      description: 'Proyek Aplikasi Android Resmi Portal HRGA PT Seikou Seat Cover',
      scripts: {
        'setup:android': 'npm install && npx cap add android && npx cap sync android',
        'open:android': 'npx cap open android',
      },
      dependencies: {
        '@capacitor/android': '^6.2.0',
        '@capacitor/core': '^6.2.0',
      },
      devDependencies: {
        '@capacitor/cli': '^6.2.0',
      },
    };

    const fallbackHtml = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Seikou HRGA</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#0B2545; color:#fff; font-family:system-ui,sans-serif; text-align:center; padding:24px; }
    .box { max-width:340px; }
    h2 { margin:0 0 8px; font-size:18px; }
    p { margin:0; font-size:13px; color:#bae6fd; line-height:1.5; }
  </style>
</head>
<body>
  <div class="box">
    <h2>PT Seikou Seat Cover</h2>
    <p>Menghubungkan ke server Portal HRGA... Pastikan koneksi internet HP aktif.</p>
  </div>
</body>
</html>`;

    const androidPermissionsXml = `<!-- Tambahkan baris izin berikut di dalam android/app/src/main/AndroidManifest.xml (sebelum tag <application>) -->
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.CAMERA" />
`;

    const readmeId = `======================================================================
PANDUAN MEMBUAT FILE .APK ANDROID — PORTAL HRGA PT SEIKOU SEAT COVER
======================================================================

Paket ini sudah dikonfigurasi khusus untuk:
- Nama Aplikasi : Seikou HRGA (Portal HRGA PT Seikou Seat Cover)
- Package ID    : id.co.seikou.hrga
- Server URL    : ${origin}

CARA PALING CEPAT (OTOMATIS DARI WEB PORTAL ADMIN — TANPA ANDROID STUDIO):
1. Klik tombol "Deploy" di pojok kanan atas halaman AI Studio untuk mendapatkan URL Publik (.run.app).
2. Buka menu "Aplikasi Android (.APK)" di Sidebar Admin HRGA.
3. Masukkan URL Publik tersebut lalu klik "Buat & Download File .APK Sekarang".
4. File Seikou-HRGA-v1.0.0.apk langsung terunduh otomatis dan siap dibagikan ke WhatsApp Driver!

----------------------------------------------------------------------
CARA ALTERNATIF (BUILD MANUAL OFFLINE DENGAN ANDROID STUDIO / CAPACITOR):
1. Pastikan komputer terpasang Node.js (v18+) dan Android Studio.
2. Ekstrak file ZIP ini ke folder komputer Anda.
3. Pastikan nilai "server.url" di dalam file capacitor.config.json sudah berisi URL Publik aplikasi Anda.
4. Buka Terminal / Command Prompt di folder tersebut, lalu jalankan:
     npm run setup:android
5. Tambahkan izin GPS & Kamera dari file android-permissions-snippet.xml ke:
     android/app/src/main/AndroidManifest.xml
6. Buka proyek di Android Studio dengan perintah:
     npm run open:android
7. Di Android Studio, klik menu: Build -> Build Bundle(s) / APK(s) -> Build APK(s).
8. File app-debug.apk / app-release.apk siap dikirim ke HP Android para Driver!
======================================================================
`;

    zip.addFile('capacitor.config.json', Buffer.from(JSON.stringify(capConfig, null, 2), 'utf8'));
    zip.addFile('package.json', Buffer.from(JSON.stringify(pkgJson, null, 2), 'utf8'));
    zip.addFile('www/index.html', Buffer.from(fallbackHtml, 'utf8'));
    zip.addFile('android-permissions-snippet.xml', Buffer.from(androidPermissionsXml, 'utf8'));
    zip.addFile('PANDUAN-BUILD-APK.txt', Buffer.from(readmeId, 'utf8'));

    const iconFiles = ['pwa-512x512.png', 'pwa-maskable-512x512.png', 'pwa-192x192.png'];
    for (const fileName of iconFiles) {
      const fullPath = path.join(rootDir, 'public', fileName);
      if (fs.existsSync(fullPath)) {
        zip.addFile(`icons/${fileName}`, fs.readFileSync(fullPath));
      }
    }

    const outBuf = zip.toBuffer();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Seikou-HRGA-Capacitor-Android.zip"'
    );
    res.send(outBuf);
  });
}
