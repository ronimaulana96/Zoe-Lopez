import React, { useState, useEffect, useMemo } from 'react';
import {
  FileSpreadsheet,
  FolderOpen,
  Link2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UploadCloud,
  DownloadCloud,
  HardDrive,
  Copy,
  Check,
  Download,
  Code2,
  ExternalLink,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import {
  ClientGasConfig,
  subscribeGasConfig,
  fetchGasConfig,
  saveGasConfigRemote,
  testGasConnectionRemote,
  pushAllToGasRemote,
  pullAllFromGasRemote,
  backupToGoogleDriveRemote,
} from '../services/googleSheetsClient';
import { generateGoogleAppsScriptCode } from '../utils/googleAppsScriptTemplate';

interface GoogleSheetsDriveSettingsProps {
  onSaved?: (msg: string) => void;
}

export const GoogleSheetsDriveSettings: React.FC<GoogleSheetsDriveSettingsProps> = ({
  onSaved,
}) => {
  const [config, setConfig] = useState<ClientGasConfig>({
    webAppUrl: '',
    spreadsheetId: '',
    driveFolderId: '',
    apiToken: '',
    autoSyncEnabled: true,
    lastSyncStatus: 'local_only',
  });

  const [webAppUrl, setWebAppUrl] = useState('');
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [driveFolderId, setDriveFolderId] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);

  const [isTesting, setIsTesting] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [sheetCounts, setSheetCounts] = useState<Record<string, number> | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  useEffect(() => {
    const unsub = subscribeGasConfig((cfg) => {
      setConfig(cfg);
      setWebAppUrl((prev) => (prev === '' && cfg.webAppUrl ? cfg.webAppUrl : prev || cfg.webAppUrl));
      setSpreadsheetId((prev) =>
        prev === '' && cfg.spreadsheetId ? cfg.spreadsheetId : prev || cfg.spreadsheetId
      );
      setDriveFolderId((prev) =>
        prev === '' && cfg.driveFolderId ? cfg.driveFolderId : prev || cfg.driveFolderId
      );
      setApiToken((prev) => (prev === '' && cfg.apiToken ? cfg.apiToken : prev || cfg.apiToken));
      setAutoSyncEnabled(cfg.autoSyncEnabled);
    });
    void fetchGasConfig().catch(() => {});
    return unsub;
  }, []);

  const generatedCode = useMemo(
    () =>
      generateGoogleAppsScriptCode({
        spreadsheetId,
        driveFolderId,
        apiToken,
      }),
    [spreadsheetId, driveFolderId, apiToken]
  );

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedUrl = webAppUrl.trim();
    const payload = {
      webAppUrl: trimmedUrl,
      spreadsheetId: spreadsheetId.trim(),
      driveFolderId: driveFolderId.trim(),
      apiToken: apiToken.trim(),
      autoSyncEnabled,
    };

    if (!trimmedUrl) {
      await saveGasConfigRemote(payload);
      setFeedback({
        type: 'info',
        message:
          'Pengaturan disimpan dalam mode Server Lokal. Isi URL Web App Google Apps Script untuk menghubungkan ke Google Sheets & Drive.',
      });
      return;
    }

    setIsTesting(true);
    try {
      const res = await testGasConnectionRemote(payload);
      if (res.ok) {
        if (res.spreadsheetId && !spreadsheetId) setSpreadsheetId(res.spreadsheetId);
        if (res.driveFolderId && !driveFolderId) setDriveFolderId(res.driveFolderId);
        if (res.counts) setSheetCounts(res.counts);
        setFeedback({ type: 'success', message: res.message });
        onSaved?.('Koneksi Google Sheets & Google Drive berhasil diverifikasi!');
      } else {
        setFeedback({ type: 'error', message: res.message });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menguji koneksi Apps Script.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handlePushAll = async () => {
    setFeedback(null);
    setIsPushing(true);
    try {
      await saveGasConfigRemote({
        webAppUrl: webAppUrl.trim(),
        spreadsheetId: spreadsheetId.trim(),
        driveFolderId: driveFolderId.trim(),
        apiToken: apiToken.trim(),
        autoSyncEnabled,
      });
      const res = await pushAllToGasRemote();
      setFeedback({ type: res.ok ? 'success' : 'error', message: res.message });
      if (res.ok) onSaved?.(res.message);
    } finally {
      setIsPushing(false);
    }
  };

  const handlePullAll = async () => {
    setFeedback(null);
    setIsPulling(true);
    try {
      const res = await pullAllFromGasRemote();
      setFeedback({ type: res.ok ? 'success' : 'error', message: res.message });
      if (res.ok) onSaved?.(res.message);
    } finally {
      setIsPulling(false);
    }
  };

  const handleBackupDrive = async () => {
    setFeedback(null);
    setIsBackingUp(true);
    try {
      const res = await backupToGoogleDriveRemote();
      setFeedback({ type: res.ok ? 'success' : 'error', message: res.message });
      if (res.ok) onSaved?.(res.message);
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setFeedback({
        type: 'error',
        message: 'Tidak bisa menyalin otomatis. Silakan buka pratinjau kode lalu salin manual.',
      });
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([generatedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isConnected = Boolean(config.webAppUrl) && config.lastSyncStatus === 'connected';
  const hasError = Boolean(config.webAppUrl) && config.lastSyncStatus === 'error';

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={`rounded-3xl p-5 border shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isConnected
            ? 'bg-emerald-50/70 border-emerald-200'
            : hasError
            ? 'bg-rose-50/70 border-rose-200'
            : 'bg-sky-50/70 border-sky-200'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`p-3 rounded-2xl shrink-0 ${
              isConnected
                ? 'bg-emerald-600 text-white'
                : hasError
                ? 'bg-rose-600 text-white'
                : 'bg-[#0B2545] text-white'
            }`}
          >
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2545]">
                Database Google Sheets &amp; Google Drive (Apps Script)
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                  isConnected
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : hasError
                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                    : 'bg-white text-sky-800 border-sky-200'
                }`}
              >
                {isConnected
                  ? 'Terhubung Google Sheets & Drive'
                  : hasError
                  ? 'Koneksi Perlu Dicek'
                  : 'Server Lokal + Siap Hubungkan Apps Script'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {config.lastSyncMessage ||
                'Seluruh 16 tabel database aplikasi (karyawan, pengajuan, armada, P2H, stok gudang, audit 5S, foto bukti) tersimpan bebas kuota di Google Sheets & Google Drive milik perusahaan Anda.'}
            </p>
            {config.lastSyncedAt && (
              <p className="text-[11px] text-slate-500 mt-1">
                Sinkronisasi terakhir:{' '}
                <span className="font-semibold text-slate-700">
                  {new Date(config.lastSyncedAt).toLocaleString('id-ID', {
                    timeZone: 'Asia/Jakarta',
                  })}{' '}
                  WIB
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {config.spreadsheetUrl && (
            <a
              href={config.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold shadow-2xs transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Buka Google Sheet</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {config.driveFolderUrl && (
            <a
              href={config.driveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-[#0B2545] border border-blue-200 text-xs font-bold shadow-2xs transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-amber-500" />
              <span>Buka Folder Drive</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-sky-50 border-sky-200 text-sky-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Apps Script Connection Form & Sync Actions */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#0B2545] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-600" />
              <span>Konfigurasi Koneksi Google Apps Script Web App</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Tempelkan URL Deployment Web App dari Google Apps Script Anda untuk mengaktifkan sinkronisasi langsung ke Google Sheets &amp; Google Drive.
            </p>
          </div>

          <form onSubmit={handleSaveAndTest} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                URL Web App Google Apps Script (.../exec)
              </label>
              <input
                type="url"
                value={webAppUrl}
                onChange={(e) => setWebAppUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-mono outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Spreadsheet ID (Opsional)
                </label>
                <input
                  type="text"
                  value={spreadsheetId}
                  onChange={(e) => setSpreadsheetId(e.target.value)}
                  placeholder="Kosongkan untuk buat otomatis"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-mono outline-none focus:bg-white focus:border-[#0B2545]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Folder ID Google Drive (Opsional)
                </label>
                <input
                  type="text"
                  value={driveFolderId}
                  onChange={(e) => setDriveFolderId(e.target.value)}
                  placeholder="Kosongkan untuk buat otomatis"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-mono outline-none focus:bg-white focus:border-[#0B2545]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                  <span>API Token Rahasia (Opsional)</span>
                </label>
                <input
                  type="text"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="Contoh: seikou-hrga-2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs font-mono outline-none focus:bg-white focus:border-[#0B2545]"
                />
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={autoSyncEnabled}
                  onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-[#0B2545]"
                />
                <span>Sinkronisasi Otomatis Real-Time</span>
              </label>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={isTesting}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isTesting ? 'animate-spin' : ''}`} />
                <span>{isTesting ? 'Menguji Koneksi...' : 'Simpan & Tes Koneksi'}</span>
              </button>

              <button
                type="button"
                onClick={handlePushAll}
                disabled={isPushing || !webAppUrl.trim()}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                <UploadCloud className="w-4 h-4" />
                <span>{isPushing ? 'Mengirim Data...' : 'Push Semua Data ke Sheets'}</span>
              </button>

              <button
                type="button"
                onClick={handlePullAll}
                disabled={isPulling || !webAppUrl.trim()}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#0B2545] bg-sky-50 hover:bg-sky-100 border border-sky-200 cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                <DownloadCloud className="w-4 h-4" />
                <span>{isPulling ? 'Menarik Data...' : 'Tarik Data dari Sheets'}</span>
              </button>

              <button
                type="button"
                onClick={handleBackupDrive}
                disabled={isBackingUp || !webAppUrl.trim()}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                <HardDrive className="w-4 h-4" />
                <span>{isBackingUp ? 'Membackup...' : 'Backup JSON ke Drive'}</span>
              </button>
            </div>
          </form>

          {sheetCounts && (
            <div className="pt-4 border-t border-slate-100">
              <div className="text-xs font-bold text-[#0B2545] mb-2">
                Ringkasan Tabel Sheet Terdeteksi:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(sheetCounts).map(([name, count]) => (
                  <div
                    key={name}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px]"
                  >
                    <span className="truncate font-mono text-slate-600 mr-1">{name}</span>
                    <span className="font-bold text-[#0B2545]">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Setup Guide & Auto-Generated Code.gs */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B2545] flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-600" />
              <span>Skrip Google Apps Script (Code.gs)</span>
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
              Siap Pakai
            </span>
          </div>

          <ol className="space-y-2 text-xs text-slate-600 list-decimal pl-4 leading-relaxed">
            <li>
              Buka{' '}
              <a
                href="https://script.google.com/home/start"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-700 font-bold underline"
              >
                script.google.com
              </a>{' '}
              menggunakan akun Google perusahaan/admin, lalu klik <strong>Project Baru</strong>.
            </li>
            <li>
              Salin kode <strong>Code.gs</strong> di bawah dan tempel menggantikan seluruh isi editor, lalu tekan <strong>Simpan (Ctrl+S)</strong>.
            </li>
            <li>
              Klik <strong>Terapkan (Deploy) &rarr; Deployment Baru &rarr; Aplikasi Web</strong>.
              Atur <em>Jalankan sebagai</em> = <strong>Saya (Me)</strong> dan <em>Yang memiliki akses</em> = <strong>Siapa saja (Anyone)</strong>.
            </li>
            <li>
              Salin <strong>URL Aplikasi Web (.../exec)</strong> lalu tempel di formulir sebelah kiri dan klik <strong>Simpan &amp; Tes Koneksi</strong>, kemudian klik <strong>Push Semua Data ke Sheets</strong>.
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              {copiedCode ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>Kode Code.gs Disalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Salin Kode Code.gs</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadCode}
              className="py-2.5 px-3.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Download .gs</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCodePreview((prev) => !prev)}
            className="w-full py-2 text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50/70 rounded-xl border border-blue-100 cursor-pointer"
          >
            {showCodePreview ? 'Sembunyikan Pratinjau Kode Code.gs' : 'Lihat Pratinjau Kode Code.gs'}
          </button>

          {showCodePreview && (
            <pre className="p-3 rounded-2xl bg-slate-900 text-slate-100 text-[10px] font-mono overflow-x-auto max-h-72 leading-relaxed">
              {generatedCode}
            </pre>
          )}

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Foto ukuran besar (bukti servis, inspeksi P2H, struk BBM, foto 5S, logo) otomatis diunggah ke folder <strong>Media_Photos</strong> di Google Drive agar Google Sheets tetap ringan.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
