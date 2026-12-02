import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  AlertTriangle,
  Globe,
  ShieldCheck,
  Copy,
  Check,
  RefreshCw,
  FileArchive,
  Code2,
  MapPin,
  Camera,
  Maximize2,
} from 'lucide-react';
import { User } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidApkCenterViewProps {
  currentUser: User;
}

interface BuildMeta {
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

interface SavedApkConfig {
  packageId: string;
  sha256Fingerprint: string;
  targetUrl: string;
  appVersion: string;
  updatedAt: string;
  updatedBy: string;
}

interface UrlProbeResult {
  reachable: boolean;
  isPrivateDevUrl: boolean;
  manifestOk: boolean;
  iconOk: boolean;
  normalizedOrigin?: string;
  statusDetail: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export const AndroidApkCenterView: React.FC<AndroidApkCenterViewProps> = ({
  currentUser,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const initialOrigin =
    typeof window !== 'undefined' && !window.location.origin.includes('ais-dev-')
      ? window.location.origin
      : '';

  const [targetUrl, setTargetUrl] = useState<string>(initialOrigin);
  const [launcherName, setLauncherName] = useState<string>('Seikou HRGA');
  const [packageId, setPackageId] = useState<string>('id.co.seikou.hrga');
  const [appVersion, setAppVersion] = useState<string>('1.0.0');

  const [cachedBuild, setCachedBuild] = useState<BuildMeta | null>(null);
  const [savedConfig, setSavedConfig] = useState<SavedApkConfig | null>(null);
  const [probeResult, setProbeResult] = useState<UrlProbeResult | null>(null);
  const [isCheckingUrl, setIsCheckingUrl] = useState<boolean>(false);
  const [isBuildingApk, setIsBuildingApk] = useState<boolean>(false);
  const [buildStepText, setBuildStepText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedWaText, setCopiedWaText] = useState<boolean>(false);

  const isCurrentOriginDevPreview =
    typeof window !== 'undefined' && window.location.origin.includes('ais-dev-');

  useEffect(() => {
    let active = true;
    fetch('/api/android/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.cachedBuild) {
          setCachedBuild(data.cachedBuild);
        }
        if (data.savedConfig) {
          setSavedConfig(data.savedConfig);
          if (!targetUrl && data.savedConfig.targetUrl) {
            setTargetUrl(data.savedConfig.targetUrl);
          }
          if (data.savedConfig.packageId) {
            setPackageId(data.savedConfig.packageId);
          }
          if (data.savedConfig.appVersion) {
            setAppVersion(data.savedConfig.appVersion);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCheckUrl = async (urlToTest?: string) => {
    const candidate = (urlToTest ?? targetUrl).trim();
    if (!candidate) {
      setErrorMessage(
        'Masukkan URL Publik aplikasi terlebih dahulu (contoh: https://nama-aplikasi.run.app).'
      );
      return null;
    }

    setErrorMessage(null);
    setIsCheckingUrl(true);
    try {
      const res = await fetch('/api/android/check-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: candidate }),
      });
      const data = (await res.json()) as UrlProbeResult;
      setProbeResult(data);
      if (data.normalizedOrigin) {
        setTargetUrl(data.normalizedOrigin);
      }
      return data;
    } catch {
      setErrorMessage('Gagal memeriksa keterjangkauan URL server.');
      return null;
    } finally {
      setIsCheckingUrl(false);
    }
  };

  const handleBuildApk = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const candidate = targetUrl.trim();
    if (!candidate) {
      setErrorMessage(
        'Alamat URL Publik aplikasi wajib diisi terlebih dahulu sebelum membuat file .APK.'
      );
      return;
    }

    setIsBuildingApk(true);
    setBuildStepText('1/3 Memverifikasi Manifest PWA & Ikon Resmi PT Seikou...');

    const stepTimer1 = setTimeout(() => {
      setBuildStepText(
        '2/3 Meng-compile paket Android (.APK) dengan delegasi GPS & Kamera...'
      );
    }, 5000);

    const stepTimer2 = setTimeout(() => {
      setBuildStepText(
        '3/3 Menandatangani sertifikat keamanan SHA-256 & mengaktifkan mode layar penuh...'
      );
    }, 15000);

    try {
      const res = await fetch('/api/android/build-apk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminUserId: currentUser.id,
          targetUrl: candidate,
          packageId,
          appVersion,
          launcherName,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.probe) {
          setProbeResult(data.probe);
        }
        setErrorMessage(
          data.message || 'Gagal membuat file .APK. Pastikan URL publik sudah aktif.'
        );
        return;
      }

      setCachedBuild(data.build);
      setSavedConfig({
        packageId: data.build.packageId,
        sha256Fingerprint: data.build.sha256Fingerprint,
        targetUrl: data.build.targetUrl,
        appVersion: data.build.appVersion,
        updatedAt: data.build.builtAt,
        updatedBy: data.build.builtBy,
      });

      // Trigger automatic APK download immediately on completion
      const a = document.createElement('a');
      a.href = data.downloadApkUrl || '/api/android/download-apk';
      a.download = data.build.apkFileName || 'Seikou-HRGA.apk';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Koneksi ke layanan pembuat APK terputus. Silakan coba kembali.'
      );
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setIsBuildingApk(false);
      setBuildStepText('');
    }
  };

  const handleCopyWhatsAppGuide = () => {
    const activeUrl =
      cachedBuild?.targetUrl ||
      savedConfig?.targetUrl ||
      (!isCurrentOriginDevPreview ? window.location.origin : targetUrl.trim()) ||
      '[LINK-APLIKASI]';

    const message = [
      '*APLIKASI ANDROID RESMI — PORTAL HRGA PT SEIKOU SEAT COVER*',
      '',
      'Kepada Rekan-Rekan Driver & Karyawan,',
      'Berikut panduan pemasangan aplikasi *Seikou HRGA* di HP Android:',
      '',
      '*CARA 1 (Pasang File .APK dari Grup WA):*',
      '1. Unduh file *Seikou-HRGA.apk* yang dikirimkan Admin HRGA di grup ini.',
      '2. Ketuk file tersebut lalu pilih *Instal / Pasang* (jika muncul konfirmasi keamanan Chrome/WhatsApp, pilih *Tetap Instal*).',
      '3. Buka ikon *Seikou HRGA* di menu HP dan login menggunakan *NIK & Kata Sandi* masing-masing.',
      '',
      '*CARA 2 (Pasang Langsung 1-Klik via Chrome Tanpa File APK):*',
      `1. Buka link resmi berikut di Google Chrome HP: ${activeUrl}`,
      '2. Ketuk tombol hijau *"Pasang Aplikasi di HP Android"* di halaman Login.',
      '',
      'Terima kasih — Admin HRGA PT Seikou Seat Cover.',
    ].join('\n');

    navigator.clipboard.writeText(message).then(() => {
      setCopiedWaText(true);
      setTimeout(() => setCopiedWaText(false), 2500);
    });
  };

  const capacitorDownloadHref = `/api/android/capacitor-project${
    targetUrl.trim() ? `?url=${encodeURIComponent(targetUrl.trim())}` : ''
  }`;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0B2545] rounded-2xl p-6 text-white border border-[#071930] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-4">
            <img
              src="/pwa-192x192.png"
              alt="Ikon Aplikasi Seikou HRGA"
              className="w-16 h-16 rounded-2xl border-2 border-sky-400/40 shadow-md shrink-0 bg-[#071930]"
            />
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Pusat Aplikasi Android &amp; Pembuatan File .APK
              </h1>
              <p className="text-xs sm:text-sm text-blue-200 mt-1 max-w-2xl leading-relaxed">
                Buat dan unduh file instalasi resmi{' '}
                <strong className="text-white">Seikou-HRGA.apk</strong> bertanda tangan digital
                untuk dibagikan ke grup WhatsApp Driver &amp; Karyawan, lengkap dengan dukungan GPS
                perjalanan real-time, kamera foto struk/odometer, dan tampilan layar penuh.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-sky-200">
                <span className="inline-flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Layar Penuh (Tanpa Bar Browser)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Delegasi Izin GPS Android Aktif</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Kamera Odometer &amp; BBM Siap Pakai</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyWhatsAppGuide}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {copiedWaText ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Panduan WA Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-sky-300" />
                  <span>Salin Pesan Panduan WA Driver</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Notice when opened inside private dev preview */}
      {isCurrentOriginDevPreview && !cachedBuild && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs leading-relaxed flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <div className="font-bold text-sm text-amber-950">
              Langkah Penting Sebelum Membuat File .APK (Wajib Agar HP Driver Bisa Membuka Aplikasi):
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-amber-900">
              <li>
                Saat ini Anda sedang membuka jendela <strong>Preview Pengembang</strong> yang hanya bisa diakses oleh akun Anda sendiri.
              </li>
              <li>
                Klik tombol <strong>Deploy</strong> (atau <strong>Share / Publish</strong>) di pojok kanan atas layar terlebih dahulu untuk menerbitkan <strong>Alamat URL Publik Cloud Run (<code>https://....run.app</code>)</strong>.
              </li>
              <li>
                Tempelkan alamat URL Publik tersebut pada kolom di bawah ini, lalu klik tombol{' '}
                <strong>Buat &amp; Download File .APK Sekarang</strong>. File{' '}
                <code>Seikou-HRGA-v1.0.0.apk</code> akan langsung terunduh otomatis!
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Ready APK Download Card (shown immediately after build or if cached in session) */}
      {cachedBuild && (
        <div className="bg-emerald-50/90 border-2 border-emerald-300 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm sm:text-base font-extrabold text-emerald-950">
                  File Instalasi {cachedBuild.apkFileName} Siap Diunduh!
                </div>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Ukuran APK: <strong>{formatBytes(cachedBuild.apkSizeBytes)}</strong> • Package ID:{' '}
                  <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded">
                    {cachedBuild.packageId}
                  </code>{' '}
                  • Target Server: <span className="underline">{cachedBuild.targetUrl}</span>
                </p>
                {cachedBuild.sha256Fingerprint && cachedBuild.sha256Fingerprint !== '-' && (
                  <p className="text-[11px] text-emerald-700 font-mono mt-1 break-all">
                    Sertifikat SHA-256 Terdaftar Otomatis: {cachedBuild.sha256Fingerprint}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="/api/android/download-apk"
                download={cachedBuild.apkFileName}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download {cachedBuild.apkFileName}</span>
              </a>

              <a
                href="/api/android/download-bundle"
                download={cachedBuild.bundleFileName}
                className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-100/60 text-emerald-900 border border-emerald-300 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                title="Berisi file .AAB untuk Google Play Store, Keystore, dan assetlinks.json"
              >
                <FileArchive className="w-4 h-4 text-emerald-700" />
                <span>Bundle Play Store (.ZIP)</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Main Grid: Left = 1-Click APK Compiler, Right = Direct Chrome Install & Capacitor Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Official Signed APK Generator */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6">
          <div className="pb-4 mb-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0B2545] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-600" />
                <span>Generator File .APK Android Otomatis (Signed TWA APK)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menghasilkan file <code>.apk</code> bertanda tangan digital resmi PT Seikou Seat
                Cover yang langsung terhubung real-time ke Database Google Sheets &amp; Google Drive.
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {probeResult && !errorMessage && (
            <div
              className={`mb-4 p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                probeResult.reachable
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {probeResult.reachable ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <span>{probeResult.statusDetail}</span>
            </div>
          )}

          <form onSubmit={handleBuildApk} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1.5 uppercase tracking-wider">
                Alamat URL Publik Aplikasi (HTTPS Cloud Run)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <input
                    type="url"
                    required
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://nama-aplikasi-anda.asia-northeast1.run.app"
                    disabled={isBuildingApk}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#0B2545] text-xs sm:text-sm font-mono text-slate-800 outline-none transition-colors"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleCheckUrl()}
                  disabled={isCheckingUrl || isBuildingApk}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0 flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUrl ? 'animate-spin' : ''}`} />
                  <span>{isCheckingUrl ? 'Mengecek...' : 'Cek Kesiapan URL'}</span>
                </button>
              </div>
              {!isCurrentOriginDevPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setTargetUrl(window.location.origin);
                    handleCheckUrl(window.location.origin);
                  }}
                  className="mt-1.5 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Gunakan alamat URL halaman saat ini ({window.location.origin})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                  Nama Ikon di HP Driver
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={launcherName}
                  onChange={(e) => setLauncherName(e.target.value)}
                  disabled={isBuildingApk}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-800 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                  Android Package ID
                </label>
                <input
                  type="text"
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                  disabled={isBuildingApk}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs sm:text-sm font-mono text-slate-800 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B2545] mb-1.5">
                  Versi APK
                </label>
                <input
                  type="text"
                  value={appVersion}
                  onChange={(e) => setAppVersion(e.target.value)}
                  disabled={isBuildingApk}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs sm:text-sm font-mono text-slate-800 outline-none"
                />
              </div>
            </div>

            {isBuildingApk && (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-center gap-3">
                <RefreshCw className="w-5 h-5 text-blue-600 animate-spin shrink-0" />
                <div>
                  <div className="font-bold">{buildStepText}</div>
                  <div className="text-[11px] text-blue-700 mt-0.5">
                    Proses kompilasi Android membutuhkan waktu sekitar 20–45 detik. Mohon jangan tutup halaman ini.
                  </div>
                </div>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={isBuildingApk}
                className="px-5 py-3 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-sky-300" />
                <span>
                  {isBuildingApk
                    ? 'Sedang Meng-compile File .APK...'
                    : 'Buat & Download File .APK Sekarang'}
                </span>
              </button>

              {savedConfig?.sha256Fingerprint && (
                <div className="text-[11px] text-emerald-700 flex items-center gap-1.5 font-medium">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Digital Asset Links (/.well-known/assetlinks.json) Aktif</span>
                </div>
              )}
            </div>
          </form>
        </div>

        {/* Right Column: Instant WebAPK Install & Offline Capacitor Project */}
        <div className="space-y-4">
          {/* Option B: Instant Chrome WebAPK without Unknown Sources warning */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0B2545]">
                  Install 1-Klik via Chrome HP
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tanpa peringatan &ldquo;Sumber Tidak Dikenal&rdquo;
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tombol <strong>&ldquo;Pasang Aplikasi di HP Android&rdquo;</strong> sudah otomatis
              muncul di halaman Login. Saat diklik di Chrome HP, Google Play Services langsung
              memasang aplikasi resmi <strong>Seikou HRGA</strong> ke menu utama HP.
            </p>
            {isInstalled ? (
              <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                Perangkat ini sudah menjalankan mode Aplikasi Terpasang.
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4" />
                <span>Pasang di Perangkat Ini Sekarang</span>
              </button>
            ) : (
              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                Buka URL Publik aplikasi di Chrome HP Android untuk melihat tombol pasang otomatis.
              </div>
            )}
          </div>

          {/* Option C: Capacitor Android Studio Project ZIP (works immediately offline too) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0B2545] flex items-center justify-center shrink-0">
                <Code2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0B2545]">
                  Proyek Android Studio (.ZIP)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Siap diunduh kapan saja (Capacitor Android)
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Ingin mem-build file <code>.apk</code> secara mandiri di komputer menggunakan Android
              Studio? Unduh proyek Capacitor resmi lengkap dengan ikon PT Seikou dan konfigurasi
              izin GPS &amp; kamera:
            </p>
            <a
              href={capacitorDownloadHref}
              download="Seikou-HRGA-Capacitor-Android.zip"
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B2545] border border-slate-200 text-xs font-bold transition-colors inline-flex items-center justify-center gap-2"
            >
              <FileArchive className="w-4 h-4 text-[#0B2545]" />
              <span>Download Proyek Android (.ZIP)</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
