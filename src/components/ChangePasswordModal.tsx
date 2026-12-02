import React, { useState } from 'react';
import { User } from '../types';
import { KeyRound, CheckCircle2, AlertCircle, X, Eye, EyeOff } from 'lucide-react';
import { verifyPassword, hashPassword, isWeakDefaultPassword } from '../utils/security';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onPasswordChanged: (newHashedPassword: string, plainNewPassword?: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onPasswordChanged,
}) => {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!verifyPassword(oldPassword, currentUser.password, currentUser.nik)) {
      setError('Kata sandi lama yang Anda masukkan tidak sesuai.');
      return;
    }

    if (newPassword.length < 6) {
      setError('Demi keamanan, kata sandi baru minimal harus 6 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    if (newPassword === oldPassword) {
      setError('Kata sandi baru tidak boleh sama dengan kata sandi lama.');
      return;
    }

    const hashedCandidate = hashPassword(newPassword, currentUser.nik);
    if (isWeakDefaultPassword(hashedCandidate, currentUser.nik)) {
      setError(
        'Kata sandi terlalu umum atau sama dengan NIK/sandi bawaan. Gunakan kombinasi huruf dan angka yang unik.'
      );
      return;
    }

    onPasswordChanged(hashedCandidate, newPassword);
    setSuccess(true);

    setTimeout(() => {
      setSuccess(false);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-[#0B2545] border border-blue-200">
              <KeyRound className="w-4 h-4 text-blue-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0B2545]">Ubah Kata Sandi</h2>
              <p className="text-[11px] text-slate-500">
                Akun: <span className="font-mono text-[#0B2545] font-bold">{currentUser.nik}</span> ({currentUser.name})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-start space-x-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium flex items-center space-x-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Kata sandi berhasil diperbarui dan disinkronkan ke sistem!</span>
            </div>
          )}

          {/* Old Password */}
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Kata Sandi Saat Ini
            </label>
            <div className="relative">
              <input
                type={showOld ? 'text' : 'password'}
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
                placeholder="Masukkan kata sandi lama"
                className="w-full px-3 py-2 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 text-xs font-mono font-medium"
              />
              <button
                type="button"
                onClick={() => setShowOld(!showOld)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Kata Sandi Baru
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                placeholder="Minimal 6 karakter (huruf & angka)"
                className="w-full px-3 py-2 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 text-xs font-mono font-medium"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              Konfirmasi Kata Sandi Baru
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="Ulangi kata sandi baru"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-blue-100 text-xs font-mono font-medium"
            />
          </div>

          <p className="text-[11px] text-slate-500 pt-1">
            * Perubahan kata sandi Anda akan langsung tersinkronisasi ke basis data HRGA dan berlaku untuk login berikutnya.
          </p>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={success}
              className="px-5 py-2 rounded-xl font-bold text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-blue-950/20 transition-all cursor-pointer disabled:opacity-50"
            >
              Simpan Kata Sandi
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
