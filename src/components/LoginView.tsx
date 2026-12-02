import React, { useState, useEffect } from 'react';
import { User } from '../types';
import {
  Lock,
  AlertCircle,
  ArrowRight,
  KeyRound,
  IdCard,
  Eye,
  EyeOff,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { SeikouLogo } from './SeikouLogo';
import { PWAInstallButton } from './PWAInstallButton';
import {
  verifyPassword,
  ensureUserPasswordHashed,
  getLoginLockoutStatus,
  recordLoginFailure,
  clearLoginFailures,
} from '../utils/security';
import { getStoredUsers } from '../utils/storage';
import {
  subscribeGasConfig,
  upsertRecord,
  ClientGasConfig,
} from '../services/googleSheetsClient';

interface LoginViewProps {
  allUsers: User[];
  onLogin: (user: User, serverToken?: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ allUsers, onLogin }) => {
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);
  const [gasConfig, setGasConfig] = useState<ClientGasConfig | null>(null);

  useEffect(() => {
    const unsub = subscribeGasConfig((cfg) => setGasConfig(cfg));
    return () => unsub();
  }, []);

  const starterAdmin = allUsers.find((u) => u.nik.toUpperCase() === 'ADM001');
  const showStarterSetupGuide = Boolean(
    starterAdmin &&
      verifyPassword('admin123', starterAdmin.password, starterAdmin.nik)
  );

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  // Real-time remote unlock: if Admin HRGA resets password or clicks "Buka Kunci", clear lockout immediately
  useEffect(() => {
    const cleanNik = nik.trim().toUpperCase();
    if (!cleanNik) return;
    const targetUser = allUsers.find((u) => u.nik.toUpperCase() === cleanNik);
    if (!targetUser?.passwordResetEpoch) return;
    const status = getLoginLockoutStatus(cleanNik, targetUser.passwordResetEpoch);
    if (!status.locked && lockoutSeconds > 0) {
      setLockoutSeconds(0);
      setError(null);
    }
  }, [allUsers, nik, lockoutSeconds]);

  const findLocalVerifiedUser = (trimmedNik: string, rawPassword: string): User | undefined => {
    const mergedMap = new Map<string, User>();
    getStoredUsers().forEach((u) => {
      if (u?.nik) mergedMap.set(u.nik.toUpperCase(), u);
    });
    allUsers.forEach((u) => {
      if (u?.nik) mergedMap.set(u.nik.toUpperCase(), u);
    });
    const candidate = mergedMap.get(trimmedNik);
    if (candidate && verifyPassword(rawPassword, candidate.password, candidate.nik)) {
      return candidate;
    }
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedNik = nik.trim().toUpperCase();
    if (!trimmedNik || !password) {
      setError('NIK dan Kata Sandi wajib diisi.');
      return;
    }

    const targetAccount = allUsers.find((u) => u.nik.toUpperCase() === trimmedNik);
    const clientLock = getLoginLockoutStatus(trimmedNik, targetAccount?.passwordResetEpoch);
    if (clientLock.locked) {
      setLockoutSeconds(clientLock.remainingSeconds);
      setError(
        `Terlalu banyak percobaan salah. Akun ${trimmedNik} dikunci sementara selama ${clientLock.remainingSeconds} detik demi keamanan.`
      );
      return;
    }

    setIsLoading(true);
    try {
      // 1. Primary path: Server-side verification with rate limiting & HMAC session token
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nik: trimmedNik, password }),
        });

        if (res.status === 429) {
          const data = await res.json().catch(() => ({}));
          const secs = Number(data.remainingSeconds) || 120;
          setLockoutSeconds(secs);
          setError(
            data.message ||
              `Terlalu banyak percobaan salah. Silakan tunggu ${secs} detik sebelum mencoba kembali.`
          );
          setIsLoading(false);
          return;
        }

        if (res.status === 401 || res.status === 403) {
          // Before rejecting 401, verify whether this account still exists in local browser state
          if (res.status === 401) {
            const localMatched = findLocalVerifiedUser(trimmedNik, password);
            if (localMatched) {
              if (!localMatched.isActive) {
                setError('Akun ini telah dinonaktifkan oleh Administrator HRGA.');
                setIsLoading(false);
                return;
              }
              const hashedLocal = ensureUserPasswordHashed(localMatched);
              await upsertRecord('users', hashedLocal.id, hashedLocal).catch(() => {});
              clearLoginFailures(trimmedNik);
              onLogin(hashedLocal);
              setIsLoading(false);
              return;
            }
          }

          const data = await res.json().catch(() => ({}));
          const localFail = recordLoginFailure(trimmedNik);
          if (localFail.locked) {
            setLockoutSeconds(localFail.remainingSeconds);
          }
          setError(
            data.message ||
              'NIK atau Kata Sandi salah. Harap hubungi HRGA jika lupa kata sandi.'
          );
          setIsLoading(false);
          return;
        }

        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            user?: User;
            token?: string;
          };
          if (data.ok && data.user) {
            clearLoginFailures(trimmedNik);
            const liveMatch =
              allUsers.find((u) => u.id === data.user?.id) || data.user;
            onLogin(ensureUserPasswordHashed(liveMatch), data.token);
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback cleanly to encrypted client verification if server endpoint is unreachable
      }

      // 2. Resilient fallback against hashed database user state
      const matched = findLocalVerifiedUser(trimmedNik, password);

      if (!matched) {
        const fail = recordLoginFailure(trimmedNik);
        if (fail.locked) {
          setLockoutSeconds(fail.remainingSeconds);
          setError(
            `Terlalu banyak percobaan salah (5x). Login dikunci sementara selama ${fail.remainingSeconds} detik.`
          );
        } else {
          setError(
            `NIK atau Kata Sandi salah (sisa percobaan sebelum kunci sementara: ${fail.attemptsLeft}x).`
          );
        }
        setIsLoading(false);
        return;
      }

      if (!matched.isActive) {
        setError('Akun ini telah dinonaktifkan oleh Administrator HRGA.');
        setIsLoading(false);
        return;
      }

      clearLoginFailures(trimmedNik);
      onLogin(ensureUserPasswordHashed(matched));
    } finally {
      setIsLoading(false);
    }
  };

  const handleUseStarterAdmin = () => {
    setNik('ADM001');
    setPassword('admin123');
    setError(null);
    setLockoutSeconds(0);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F4F7FB] via-white to-blue-50/50 flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans">
      <div className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] opacity-40 pointer-events-none" />
      <div className="absolute -top-32 -right-32 w-96 h-96 bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-sky-300/15 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Company Header with Official Seikou Logo */}
        <div className="text-center mb-6 flex flex-col items-center">
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-md shadow-slate-200/50 mb-3 flex items-center justify-center">
            <SeikouLogo size="lg" variant="light" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight mt-1">
            PT SEIKOU SEAT COVER
          </h1>
          <p className="text-xs uppercase tracking-widest text-blue-700 font-bold mt-1">
            Human Resources &amp; General Affairs Portal
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Sistem Layanan Mandiri Karyawan &amp; Fasilitas Pabrik · Kab. Bandung
          </p>
          <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Proteksi Enkripsi SHA-256 &amp; Google Sheets Database</span>
          </div>
        </div>

        {/* Login Box */}
        <div className="bg-white border border-slate-200/90 rounded-3xl shadow-xl shadow-[#0B2545]/5 p-6 sm:p-8">
          <div className="mb-5 pb-3.5 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#0B2545] flex items-center space-x-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>Masuk Portal HRGA</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Gunakan Nomor Induk Karyawan (NIK) dan Kata Sandi resmi perusahaan Anda.
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start space-x-2.5 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <span>{error}</span>
                {lockoutSeconds > 0 && (
                  <div className="mt-1 font-mono font-bold text-rose-800 tabular-nums">
                    Buka kunci otomatis dalam: {lockoutSeconds} detik
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* NIK Input */}
            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1.5 uppercase tracking-wider">
                Nomor Induk Karyawan (NIK)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <IdCard className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={nik}
                  onChange={(e) => setNik(e.target.value)}
                  placeholder="Masukkan NIK Anda"
                  required
                  autoComplete="username"
                  disabled={lockoutSeconds > 0}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 rounded-xl text-slate-800 placeholder-slate-400 text-sm font-mono transition-all outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-bold text-[#0B2545] mb-1.5 uppercase tracking-wider">
                Kata Sandi
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  required
                  autoComplete="current-password"
                  disabled={lockoutSeconds > 0}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 rounded-xl text-slate-800 placeholder-slate-400 text-sm transition-all outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  title={showPassword ? 'Sembunyikan Kata Sandi' : 'Lihat Kata Sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading || lockoutSeconds > 0}
              className="w-full mt-2 py-3 px-4 rounded-xl font-bold text-sm text-white bg-[#0B2545] hover:bg-[#071930] shadow-md shadow-[#0B2545]/20 hover:shadow-lg transition-all cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>
                {lockoutSeconds > 0
                  ? `Terkunci Sementara (${lockoutSeconds}d)`
                  : isLoading
                  ? 'Memverifikasi Enkripsi...'
                  : 'Masuk ke Portal'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {showStarterSetupGuide && (
            <div className="mt-4 p-3.5 rounded-2xl bg-blue-50/90 border border-blue-200 text-xs text-slate-700 space-y-2">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#0B2545]">
                    {gasConfig?.webAppUrl
                      ? 'Akses Admin HRGA Bawaan Tersedia'
                      : 'Akses Awal Admin (Google Sheets Belum Terhubung)'}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    {gasConfig?.webAppUrl
                      ? 'Akun Administrator awal masih menggunakan sandi standar. Klik Isi Otomatis untuk masuk sebagai Admin HRGA, lalu segera ubah kata sandi Anda di menu.'
                      : 'Database baru hanya memuat akun awal. Masuk dulu dengan Admin awal untuk menghubungkan Google Sheets atau mendaftarkan NIK Anda di menu Kelola Karyawan.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 bg-white/90 border border-blue-100 rounded-xl px-3 py-2">
                <div className="font-mono text-[11px] text-slate-700">
                  NIK: <span className="font-bold text-[#0B2545]">ADM001</span> · Sandi:{' '}
                  <span className="font-bold text-[#0B2545]">admin123</span>
                </div>
                <button
                  type="button"
                  onClick={handleUseStarterAdmin}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] transition-colors cursor-pointer shrink-0"
                >
                  Isi Otomatis
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100">
            <PWAInstallButton variant="login" />
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-5 text-xs text-slate-400">
          © {new Date().getFullYear()} PT Seikou Seat Cover · Kab. Bandung, Jawa Barat. Seluruh hak cipta dilindungi.
        </div>
      </div>
    </div>
  );
};
