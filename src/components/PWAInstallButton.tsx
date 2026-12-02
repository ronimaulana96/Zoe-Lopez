import React, { useState, useEffect } from 'react';
import { Download, Smartphone, CheckCircle2, X, Share2, MoreVertical } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'login';
  onOpenApkCenter?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'navbar',
  onOpenApkCenter,
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [hasServerApk, setHasServerApk] = useState(false);
  const [apkFileName, setApkFileName] = useState('Seikou-HRGA.apk');

  useEffect(() => {
    let active = true;
    fetch('/api/android/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.hasReadyApk && data.cachedBuild?.apkFileName) {
          setHasServerApk(true);
          setApkFileName(data.cachedBuild.apkFileName);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (isInstalled) {
    return null;
  }

  const handleInstallAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (onOpenApkCenter && variant === 'navbar' && !isIOS) {
      onOpenApkCenter();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {variant === 'navbar' ? (
        <button
          type="button"
          onClick={handleInstallAction}
          className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/40 rounded-xl transition-colors cursor-pointer shadow-sm"
          title="Pasang Aplikasi Android / Download APK"
        >
          <Smartphone className="w-3.5 h-3.5 text-emerald-100" />
          <span className="hidden md:inline">
            {isInstallable ? 'Install Aplikasi' : 'Aplikasi Android'}
          </span>
        </button>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleInstallAction}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <Smartphone className="w-4 h-4 text-emerald-700" />
            <span>
              {isInstallable
                ? 'Pasang Aplikasi Seikou HRGA di HP Ini (1-Klik)'
                : isIOS
                ? 'Pasang Aplikasi di Layar Utama iPhone / iPad'
                : 'Pasang Aplikasi di HP Android'}
            </span>
          </button>

          {hasServerApk && (
            <a
              href="/api/android/download-apk"
              download={apkFileName}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download File {apkFileName}</span>
            </a>
          )}
        </div>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 text-left">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#0B2545] flex items-center justify-center text-sky-300 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0B2545]">
                    Pasang Aplikasi Seikou HRGA di HP
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tampil layar penuh &amp; ikon muncul di menu utama HP
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-3 text-xs text-slate-700 leading-relaxed">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="font-semibold text-[#0B2545] flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Langkah Pasang di Safari iPhone / iPad:</span>
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>
                      Ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah browser Safari.
                    </li>
                    <li>
                      Geser ke bawah lalu pilih{' '}
                      <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                    </li>
                    <li>
                      Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas.
                    </li>
                  </ol>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-xs text-slate-700 leading-relaxed">
                {hasServerApk && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>File Instalasi .APK Resmi Tersedia!</span>
                    </div>
                    <p className="text-emerald-800">
                      Unduh langsung file <strong>{apkFileName}</strong> lalu buka di HP Android Anda:
                    </p>
                    <a
                      href="/api/android/download-apk"
                      download={apkFileName}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download {apkFileName}</span>
                    </a>
                  </div>
                )}

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="font-bold text-[#0B2545] flex items-center gap-1.5">
                    <MoreVertical className="w-3.5 h-3.5 text-blue-600" />
                    <span>Cara Pasang Langsung via Google Chrome Android:</span>
                  </p>
                  <ol className="list-decimal pl-4 space-y-1.5">
                    <li>
                      Buka alamat publik aplikasi ini langsung menggunakan{' '}
                      <strong>Google Chrome</strong> di HP Android{isInIframe ? ' (di luar jendela preview)' : ''}.
                    </li>
                    <li>
                      Ketuk ikon <strong>Titik Tiga (⋮)</strong> di pojok kanan atas Chrome.
                    </li>
                    <li>
                      Pilih <strong>Instal aplikasi (Install app)</strong> atau{' '}
                      <strong>Tambahkan ke layar utama</strong>.
                    </li>
                  </ol>
                  <p className="text-[11px] text-slate-500 pt-1">
                    Khusus Admin HRGA: Untuk men-generate file <strong>.APK</strong> siap kirim ke WhatsApp Driver, masuk sebagai Admin lalu buka menu <strong>Aplikasi Android (.APK)</strong> di panel kiri.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-xl bg-[#0B2545] hover:bg-[#071930] py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              Mengerti &amp; Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
};
