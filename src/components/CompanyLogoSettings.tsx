import React, { useState, useEffect, useRef } from 'react';
import { User } from '../types';
import {
  Upload,
  Image as ImageIcon,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle,
  X,
  Link as LinkIcon,
} from 'lucide-react';
import {
  useCompanyBranding,
  saveCompanyBranding,
  processLogoImageFile,
} from '../utils/companyBranding';
import { SeikouLogo } from './SeikouLogo';

interface CompanyLogoSettingsPanelProps {
  currentUser: User;
  onSaved?: (message: string) => void;
  compact?: boolean;
}

export const CompanyLogoSettingsPanel: React.FC<CompanyLogoSettingsPanelProps> = ({
  currentUser,
  onSaved,
  compact = false,
}) => {
  const branding = useCompanyBranding();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draftLogoUrl, setDraftLogoUrl] = useState<string>(branding.customLogoUrl);
  const [draftDarkBg, setDraftDarkBg] = useState<'transparent' | 'white'>(
    branding.darkHeaderBg
  );
  const [urlInput, setUrlInput] = useState<string>(
    branding.customLogoUrl.startsWith('http') ? branding.customLogoUrl : ''
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraftLogoUrl(branding.customLogoUrl);
    setDraftDarkBg(branding.darkHeaderBg);
    setUrlInput(
      branding.customLogoUrl.startsWith('http') ? branding.customLogoUrl : ''
    );
  }, [branding.customLogoUrl, branding.darkHeaderBg]);

  const isAdmin = currentUser.role === 'admin';

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs text-slate-600">
        Hanya Admin HRGA yang memiliki akses untuk mengubah logo perusahaan.
      </div>
    );
  }

  const handleFilePicked = async (file?: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsProcessingFile(true);
    try {
      const processedDataUrl = await processLogoImageFile(file);
      setDraftLogoUrl(processedDataUrl);
      setUrlInput('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memproses file gambar logo.'
      );
    } finally {
      setIsProcessingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!trimmed) {
      setErrorMsg('Masukkan tautan URL gambar terlebih dahulu.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
      setErrorMsg('URL gambar harus diawali dengan https:// atau http://');
      return;
    }
    setDraftLogoUrl(trimmed);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      await saveCompanyBranding({
        customLogoUrl: draftLogoUrl,
        darkHeaderBg: draftDarkBg,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.name,
      });
      const msg = draftLogoUrl
        ? 'Logo perusahaan berhasil diperbarui dan disinkronkan ke seluruh layar.'
        : 'Logo perusahaan dikembalikan ke logo bawaan sistem.';
      setSuccessMsg(msg);
      onSaved?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal menyimpan ke server: ${err.message}`
          : 'Gagal menyimpan pengaturan logo.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDraftLogoUrl('');
    setDraftDarkBg('transparent');
    setUrlInput('');
    setIsSaving(true);
    try {
      await saveCompanyBranding({
        customLogoUrl: '',
        darkHeaderBg: 'transparent',
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.name,
      });
      const msg = 'Logo berhasil dikembalikan ke logo bawaan Seikou.';
      setSuccessMsg(msg);
      onSaved?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal mereset logo: ${err.message}`
          : 'Gagal mereset logo.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const hasUnsavedChanges =
    draftLogoUrl !== branding.customLogoUrl ||
    draftDarkBg !== branding.darkHeaderBg;

  return (
    <div
      className={
        compact
          ? 'space-y-5'
          : 'bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-6'
      }
    >
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-[#0B2545] flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-sky-600" />
              <span>Pengaturan Logo Perusahaan</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah file logo milik Anda (PNG transparan, SVG, WEBP, atau JPG). Perubahan langsung diterapkan pada Header Atas, Halaman Login, dan Slip Cetak PDF.
            </p>
          </div>
          {branding.updatedAt && (
            <div className="text-[11px] text-slate-400 tabular-nums shrink-0">
              Diperbarui oleh {branding.updatedBy || 'Admin HRGA'} ·{' '}
              {new Date(branding.updatedAt).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Upload & Options */}
        <div className="lg:col-span-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              1. Pilih File Logo dari Perangkat Anda
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/svg+xml,image/webp,image/jpeg"
              onChange={(e) => handleFilePicked(e.target.files?.[0])}
              className="hidden"
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilePicked(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-sky-500 bg-sky-50/70'
                  : 'border-slate-300 hover:border-[#0B2545] bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 mx-auto flex items-center justify-center text-[#0B2545] mb-2.5">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-800">
                {isProcessingFile
                  ? 'Memproses gambar logo...'
                  : 'Klik untuk pilih gambar logo, atau tarik file ke sini'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Mendukung PNG (latar transparan disarankan), SVG, WEBP, atau JPG
              </p>
            </div>
          </div>

          {/* Optional Direct Image URL */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Atau Gunakan Tautan URL Gambar (Opsional)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://contoh.com/logo-perusahaan.png"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545]"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyUrl}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Terapkan URL
              </button>
            </div>
          </div>

          {/* Dark Header Background Mode */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              2. Tampilan Logo pada Header Gelap (#0B2545)
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setDraftDarkBg('transparent')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  draftDarkBg === 'transparent'
                    ? 'bg-white text-[#0B2545] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Transparan (Menyatu)
              </button>
              <button
                type="button"
                onClick={() => setDraftDarkBg('white')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  draftDarkBg === 'white'
                    ? 'bg-white text-[#0B2545] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kotak Latar Putih
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Pilih <strong>Kotak Latar Putih</strong> bila logo Anda bertuliskan warna gelap/hitam agar tetap terbaca jelas di header biru tua.
            </p>
          </div>
        </div>

        {/* Right Column: Side-by-Side Live Preview */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Pratinjau Langsung (Live Preview)
            </span>
            <span className="text-[11px] text-slate-500">
              {draftLogoUrl ? 'Logo Kustom Anda' : 'Logo Bawaan Sistem'}
            </span>
          </div>

          {/* Preview 1: Dark Header (#0B2545) */}
          <div className="rounded-2xl overflow-hidden border border-slate-200">
            <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 flex items-center justify-between">
              <span>Header Navigasi Atas</span>
              <span className="font-mono text-[10px] text-slate-400">#0B2545</span>
            </div>
            <div className="bg-[#0B2545] px-5 py-4 flex items-center gap-3 min-h-[76px]">
              <SeikouLogo
                size="md"
                variant="dark"
                overrideLogoUrl={draftLogoUrl}
                overrideDarkHeaderBg={draftDarkBg}
              />
              <div className="border-l border-blue-800/70 pl-3 hidden sm:block">
                <div className="text-xs font-bold text-white tracking-tight">
                  PT SEIKOU SEAT COVER
                </div>
                <div className="text-[10px] text-blue-200/80">
                  Portal Layanan Mandiri Karyawan
                </div>
              </div>
            </div>
          </div>

          {/* Preview 2: Light / Login & Print Slip */}
          <div className="rounded-2xl overflow-hidden border border-slate-200">
            <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 flex items-center justify-between">
              <span>Halaman Login & Cetak Slip PDF</span>
              <span className="font-mono text-[10px] text-slate-400">#FFFFFF</span>
            </div>
            <div className="bg-white px-5 py-4 flex items-center justify-center min-h-[76px]">
              <SeikouLogo
                size="lg"
                variant="light"
                overrideLogoUrl={draftLogoUrl}
                overrideDarkHeaderBg={draftDarkBg}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleResetDefault}
          disabled={isSaving || (!branding.customLogoUrl && !draftLogoUrl)}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Kembalikan Logo Bawaan</span>
        </button>

        <div className="flex items-center gap-2.5 ml-auto">
          {hasUnsavedChanges && (
            <span className="text-[11px] text-amber-700 font-medium">
              Belum disimpan
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isProcessingFile}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#071930] disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center gap-2 shadow-sm whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Logo Perusahaan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface CompanyLogoModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
}

export const CompanyLogoModal: React.FC<CompanyLogoModalProps> = ({
  isOpen,
  onClose,
  currentUser,
}) => {
  if (!isOpen || currentUser.role !== 'admin') return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-[#0B2545] flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-sky-600" />
              <span>Ganti Logo Perusahaan</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah file logo milik Anda untuk menggantikan logo di Header, Halaman Login, dan Slip Cetak.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <CompanyLogoSettingsPanel currentUser={currentUser} compact />
      </div>
    </div>
  );
};
