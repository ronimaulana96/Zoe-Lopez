import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { X, Camera, RefreshCw, AlertCircle, Zap, ZapOff, CheckCircle2 } from 'lucide-react';
import { playSuccessScanBeep } from '../utils/soundEffects';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (decodedText: string) => void;
  title?: string;
  subtitle?: string;
  mode?: 'in' | 'out' | 'lookup';
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected,
  title = 'Pemindai Barcode / QR Kamera',
  subtitle = 'Arahkan kamera ke barcode atau QR Code pada kemasan barang',
  mode = 'in',
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerElementId = 'html5-qr-reader-container';

  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState<string>('');
  const [lastScanned, setLastScanned] = useState<{ code: string; time: number } | null>(null);
  const [hasTorch, setHasTorch] = useState<boolean>(false);
  const [isTorchOn, setIsTorchOn] = useState<boolean>(false);
  const isCooldownRef = useRef<boolean>(false);

  // Stop scanner safely
  const stopScanner = useCallback(async () => {
    if (scannerRef.current && isScanning) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Ignore stop errors
      }
      setIsScanning(false);
    }
  }, [isScanning]);

  // Handle successful detection with sound and debounce
  const handleScanSuccess = useCallback(
    (decodedText: string) => {
      const trimmed = decodedText.trim();
      if (!trimmed || isCooldownRef.current) return;

      isCooldownRef.current = true;
      setLastScanned({ code: trimmed, time: Date.now() });
      playSuccessScanBeep();

      onDetected(trimmed);

      // 1.5s cooldown before next auto scan to prevent accidental duplicates
      setTimeout(() => {
        isCooldownRef.current = false;
      }, 1500);
    },
    [onDetected]
  );

  // Start scanner with specific camera
  const startScannerWithCamera = useCallback(
    async (cameraId: string) => {
      try {
        setErrorMessage(null);
        await stopScanner();

        const html5QrCode = new Html5Qrcode(readerElementId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.DATA_MATRIX,
          ],
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        const config = {
          fps: 15,
          qrbox: { width: 280, height: 160 },
          aspectRatio: 1.333,
        };

        await html5QrCode.start(
          cameraId,
          config,
          (decodedText) => {
            handleScanSuccess(decodedText);
          },
          () => {
            // QR frame parse misses - ignore
          }
        );

        setIsScanning(true);

        // Check if torch/flashlight is supported
        try {
          const capabilities = html5QrCode.getRunningTrackCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          if (capabilities && 'torch' in capabilities) {
            setHasTorch(true);
          }
        } catch {
          setHasTorch(false);
        }
      } catch (err: unknown) {
        console.warn('Failed to start camera:', err);
        setErrorMessage(
          (err as Error).message ||
            'Tidak dapat mengakses kamera. Pastikan izin kamera telah diberikan di browser.'
        );
        setIsScanning(false);
      }
    },
    [handleScanSuccess, stopScanner]
  );

  // Initialize camera list on open
  useEffect(() => {
    if (!isOpen) {
      stopScanner();
      return;
    }

    let isMounted = true;

    Html5Qrcode.getCameras()
      .then((devices) => {
        if (!isMounted) return;
        if (devices && devices.length > 0) {
          const formatted = devices.map((d) => ({
            id: d.id,
            label: d.label || `Kamera ${d.id.substring(0, 5)}...`,
          }));
          setCameras(formatted);

          // Prefer back/environment camera
          const backCam = formatted.find(
            (c) =>
              c.label.toLowerCase().includes('back') ||
              c.label.toLowerCase().includes('belakang') ||
              c.label.toLowerCase().includes('rear') ||
              c.label.toLowerCase().includes('environment')
          );
          const chosenId = backCam ? backCam.id : formatted[formatted.length - 1].id;
          setSelectedCameraId(chosenId);
          startScannerWithCamera(chosenId);
        } else {
          setErrorMessage('Tidak ada kamera terdeteksi pada perangkat ini.');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn('Camera error:', err);
        setErrorMessage('Gagal mendeteksi kamera. Silakan periksa izin kamera atau gunakan input manual.');
      });

    return () => {
      isMounted = false;
      stopScanner();
    };
  }, [isOpen, startScannerWithCamera, stopScanner]);

  const toggleTorch = async () => {
    if (!scannerRef.current || !hasTorch) return;
    try {
      const nextTorch = !isTorchOn;
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setIsTorchOn(nextTorch);
    } catch {
      // Ignore
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length <= 1) return;
    const currentIndex = cameras.findIndex((c) => c.id === selectedCameraId);
    const nextIndex = (currentIndex + 1) % cameras.length;
    const nextCamera = cameras[nextIndex];
    setSelectedCameraId(nextCamera.id);
    startScannerWithCamera(nextCamera.id);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleScanSuccess(manualCode.trim());
    setManualCode('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh] text-white animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center space-x-2.5">
            <div
              className={`p-2 rounded-xl ${
                mode === 'in'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : mode === 'out'
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-blue-500/20 text-sky-400'
              }`}
            >
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                {title}
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    mode === 'in'
                      ? 'bg-emerald-500/30 text-emerald-300'
                      : mode === 'out'
                      ? 'bg-rose-500/30 text-rose-300'
                      : 'bg-blue-500/30 text-blue-300'
                  }`}
                >
                  {mode === 'in' ? 'Barang Masuk (IN)' : mode === 'out' ? 'Barang Keluar (OUT)' : 'Cek Stok'}
                </span>
              </h3>
              <p className="text-xs text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder Video Container */}
        <div className="p-4 flex flex-col items-center justify-center bg-black relative min-h-[300px]">
          <div
            id={readerElementId}
            className="w-full max-w-sm overflow-hidden rounded-xl bg-slate-950 flex items-center justify-center border border-slate-800 shadow-inner"
          />

          {/* Scanner Overlay Guide */}
          <div className="pointer-events-none absolute inset-x-8 inset-y-8 flex flex-col items-center justify-center">
            <div className="w-64 h-36 border-2 border-dashed border-sky-400/80 rounded-xl relative shadow-[0_0_20px_rgba(56,189,248,0.25)] flex items-center justify-center">
              {/* Corner Accents */}
              <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-sky-400 -mt-1 -ml-1 rounded-tl" />
              <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-sky-400 -mt-1 -mr-1 rounded-tr" />
              <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-sky-400 -mb-1 -ml-1 rounded-bl" />
              <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-sky-400 -mb-1 -mr-1 rounded-br" />

              {/* Animated scan laser bar */}
              <div className="w-full h-0.5 bg-sky-400/90 shadow-[0_0_8px_#38bdf8] animate-pulse" />
            </div>
            <p className="text-[11px] font-medium text-slate-300 bg-slate-900/80 px-2.5 py-1 rounded-full mt-3 backdrop-blur-sm border border-slate-700">
              Posisikan Barcode atau QR Code di dalam kotak
            </p>
          </div>

          {/* Controls Overlay */}
          <div className="absolute bottom-6 right-6 flex items-center gap-2">
            {hasTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2.5 rounded-full shadow-lg backdrop-blur-md transition-all cursor-pointer ${
                  isTorchOn
                    ? 'bg-amber-400 text-slate-950 shadow-amber-400/30'
                    : 'bg-slate-900/80 text-white border border-slate-700 hover:bg-slate-800'
                }`}
                title="Nyalakan Lampu Flash"
              >
                {isTorchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
              </button>
            )}

            {cameras.length > 1 && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="p-2.5 rounded-full bg-slate-900/80 text-white border border-slate-700 hover:bg-slate-800 shadow-lg backdrop-blur-md transition-all cursor-pointer"
                title="Ganti Kamera Depan / Belakang"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Status / Last Scanned Toast */}
        {lastScanned && (
          <div className="bg-emerald-950/80 border-t border-b border-emerald-800/80 px-4 py-2 flex items-center justify-between text-emerald-300 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Barcode Terdeteksi: <strong className="font-mono text-white">{lastScanned.code}</strong>
              </span>
            </div>
            <span className="text-[10px] text-emerald-400 font-medium">Berhasil di-scan</span>
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div className="bg-rose-950/80 border-t border-b border-rose-800 px-4 py-2.5 flex items-start gap-2 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p className="leading-snug">{errorMessage}</p>
          </div>
        )}

        {/* Footer: Manual Input Fallback & USB Scanner Info */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 space-y-3">
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Ketik kode SKU / Barcode manual..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0"
            >
              Input
            </button>
          </form>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
            <span>💡 <strong>Tips Otomatis:</strong> Anda juga bisa menembak barcode langsung menggunakan Barcode Scanner USB / Bluetooth fisik.</span>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white underline cursor-pointer ml-2"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
