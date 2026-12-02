import React, { useState, useEffect, useRef } from 'react';
import { User } from '../types';
import { isDriverUser } from '../utils/userUtils';
import { verifyPassword } from '../utils/security';
import {
  ShieldAlert,
  KeyRound,
  Eye,
  EyeOff,
  Trash2,
  X,
  AlertCircle,
  Lock,
} from 'lucide-react';

interface PasswordConfirmDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  currentUser: User;
  entityCategory: string; // e.g., "Armada Kendaraan", "Data Departemen", "Absensi Harian Driver"
  itemTitle: string; // e.g., "Toyota Avanza 1.5 G (D 1284 SKO)"
  warningDetails?: string;
}

export const PasswordConfirmDeleteModal: React.FC<PasswordConfirmDeleteModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  currentUser,
  entityCategory,
  itemTitle,
  warningDetails,
}) => {
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPasswordInput('');
      setShowPassword(false);
      setErrorMsg(null);
      setIsSubmitting(false);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const isDriverRestricted = isDriverUser(currentUser) && currentUser.role !== 'admin';

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isDriverRestricted) {
      setErrorMsg('Akses Ditolak: Akun Driver tidak diizinkan menggunakan fitur hapus data.');
      return;
    }

    const trimmed = passwordInput.trim();
    if (!trimmed) {
      setErrorMsg('Harap masukkan kata sandi akun Anda terlebih dahulu untuk konfirmasi.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Check locally using salted SHA-256 verification
      let isPasswordValid = verifyPassword(
        trimmed,
        currentUser.password,
        currentUser.nik
      );

      // Also verify & log via backend endpoint if reachable
      try {
        const res = await fetch('/api/auth/verify-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            password: trimmed,
            itemTitle: `[${entityCategory}] ${itemTitle}`,
          }),
        });
        if (res.status === 429 || res.status === 401 || res.status === 403) {
          const payload = await res.json().catch(() => ({}));
          if (res.status === 429 || !isPasswordValid) {
            setErrorMsg(
              payload.message ||
                'Kata sandi salah! Konfirmasi penghapusan data ditolak.'
            );
            setIsSubmitting(false);
            return;
          }
        } else if (res.ok) {
          const payload = await res.json().catch(() => ({}));
          if (payload.verified === true) {
            isPasswordValid = true;
          }
        }
      } catch {
        // Fallback cleanly to hashed local verification if offline
      }

      if (!isPasswordValid) {
        setErrorMsg('Kata sandi yang Anda masukkan salah! Penghapusan dibatalkan.');
        setIsSubmitting(false);
        return;
      }

      await onConfirm();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menghapus data.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-md bg-white border border-rose-200 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Security Header */}
        <div className="px-6 py-4 bg-rose-700 text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xl bg-white/15">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold tracking-tight">
                Konfirmasi Penghapusan Data
              </h3>
              <p className="text-[11px] text-rose-100">
                Wajib verifikasi ulang menggunakan kata sandi akun
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-xl text-rose-100 hover:text-white hover:bg-white/15 cursor-pointer transition-colors"
            title="Tutup & Batalkan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Target Item Summary */}
          <div className="p-3.5 rounded-2xl bg-rose-50/80 border border-rose-200 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
              {entityCategory} yang Akan Dihapus:
            </div>
            <div className="text-sm font-extrabold text-slate-900 break-words">
              {itemTitle}
            </div>
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {warningDetails ||
                'Tindakan penghapusan ini bersifat permanen dan akan langsung disinkronkan ke database Google Sheets & Google Drive PT Seikou Seat Cover.'}
            </p>
          </div>

          {/* Acting User Info */}
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px]">
            <span className="text-slate-500 flex items-center space-x-1.5">
              <Lock className="w-3.5 h-3.5 text-[#0B2545]" />
              <span>Otorisasi Akun:</span>
            </span>
            <span className="font-bold text-[#0B2545]">
              {currentUser.name} ({currentUser.nik})
            </span>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-100/80 border border-rose-300 text-rose-800 font-semibold flex items-start space-x-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isDriverRestricted ? (
            <div className="p-3.5 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 font-bold flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <span>
                Akses Ditolak: Sesuai kebijakan HRGA, akun Driver tidak dapat menggunakan fungsi hapus di seluruh aplikasi.
              </span>
            </div>
          ) : (
            /* Password Input */
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Masukkan Kata Sandi Akun Anda untuk Konfirmasi Hapus*
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  ref={inputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Ketik kata sandi akun Anda..."
                  required
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 focus:bg-white border border-slate-300 focus:border-rose-600 focus:ring-2 focus:ring-rose-100 rounded-xl text-xs font-semibold text-slate-900 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title={showPassword ? 'Sembunyikan Kata Sandi' : 'Lihat Kata Sandi'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {isDriverRestricted ? 'Tutup' : 'Batal'}
            </button>
            {!isDriverRestricted && (
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Memverifikasi...' : 'Konfirmasi & Hapus'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
