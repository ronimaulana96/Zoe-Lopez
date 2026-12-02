import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User, Audit5SNotification } from '../types';
import { 
  User as UserIcon, 
  LogOut, 
  ShieldCheck, 
  Clock, 
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  ImagePlus,
  Bell,
  AlertTriangle,
  CheckCheck,
  ChevronRight,
  Sparkles,
  ExternalLink,
  X
} from 'lucide-react';
import { SeikouLogo } from './SeikouLogo';
import { CompanyLogoModal } from './CompanyLogoSettings';
import { PWAInstallButton } from './PWAInstallButton';
import {
  subscribe5SNotifications,
  mark5SNotificationReadInDb,
  markAll5SNotificationsReadInDb
} from '../services/audit5SSync';

interface NavbarProps {
  currentUser: User;
  onLogout: () => void;
  onOpenChangePassword: () => void;
  onOpenApkCenter?: () => void;
  onNavigateTo5S?: (initialSubTab?: 'dashboard' | 'schedules' | 'new-audit' | 'capa' | 'records') => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ 
  currentUser, 
  onLogout, 
  onOpenChangePassword,
  onOpenApkCenter,
  onNavigateTo5S,
  isSidebarOpen = true,
  onToggleSidebar
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isLogoModalOpen, setIsLogoModalOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<Audit5SNotification[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState<boolean>(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Subscribe to real-time 5S notifications
  useEffect(() => {
    const unsub = subscribe5SNotifications((data) => {
      setNotifications(data);
    });
    return () => unsub();
  }, []);

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    if (isNotifOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isNotifOpen]);


  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }) + ' • ' + now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const isAdmin = currentUser.role === 'admin';

  const userNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (isAdmin) return true;
      const matchUserId = Boolean(n.recipientUserId && n.recipientUserId === currentUser.id);
      const matchNik = Boolean(n.recipientNik && n.recipientNik.trim() === currentUser.nik.trim());
      const matchName = Boolean(
        n.recipientName && (
          n.recipientName.trim().toLowerCase() === currentUser.name.trim().toLowerCase() ||
          n.recipientName.toLowerCase().includes(currentUser.name.toLowerCase()) ||
          currentUser.name.toLowerCase().includes(n.recipientName.toLowerCase())
        )
      );
      return matchUserId || matchNik || matchName;
    });
  }, [notifications, isAdmin, currentUser]);

  const unreadCount = useMemo(() => {
    return userNotifications.filter((n) => !n.isRead).length;
  }, [userNotifications]);

  const handleOpenNotification = async (notif: Audit5SNotification) => {
    if (!notif.isRead) {
      await mark5SNotificationReadInDb(notif.id);
    }
    setIsNotifOpen(false);
    if (onNavigateTo5S) {
      onNavigateTo5S('capa');
    }
  };

  const handleMarkAllRead = async () => {
    await markAll5SNotificationsReadInDb(isAdmin ? undefined : currentUser.nik);
  };


  return (
    <>
    <header className="no-print bg-[#0B2545] border-b border-[#071930] sticky top-0 z-40 shadow-md shadow-slate-900/10">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        
        {/* Left: Sidebar Toggle Button & Brand Logo */}
        <div className="flex items-center space-x-3">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className={`p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 border ${
                isSidebarOpen
                  ? 'bg-blue-900/40 text-blue-200 hover:text-white hover:bg-blue-800/60 border-blue-800/80'
                  : 'bg-white text-[#0B2545] border-white shadow-sm hover:bg-blue-50'
              }`}
              title={isSidebarOpen ? "Sembunyikan Panel Samping (Tampilan Lebih Luas)" : "Tampilkan Panel Samping"}
              aria-label="Toggle Menu Samping"
            >
              {isSidebarOpen ? (
                <PanelLeftClose className="w-5 h-5 text-sky-300" />
              ) : (
                <PanelLeftOpen className="w-5 h-5 text-[#0B2545]" />
              )}
            </button>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={() => setIsLogoModalOpen(true)}
              className="group relative rounded-xl px-1.5 py-1 -mx-1.5 hover:bg-white/10 transition-colors cursor-pointer flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
              title="Klik untuk mengganti logo perusahaan"
            >
              <SeikouLogo size="md" variant="dark" className="shrink-0" />
              <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute -bottom-1.5 right-0 px-1.5 py-0.5 rounded-md bg-sky-500 text-[9px] font-bold text-white shadow-sm flex items-center gap-0.5 pointer-events-none whitespace-nowrap">
                <ImagePlus className="w-2.5 h-2.5" />
                <span>Ganti Logo</span>
              </span>
            </button>
          ) : (
            <SeikouLogo size="md" variant="dark" className="shrink-0" />
          )}
          <div className="hidden sm:block border-l border-blue-800/70 pl-3">
            <div className="flex items-center space-x-2">
              <span className="text-xs sm:text-sm font-bold text-white tracking-tight">
                PT SEIKOU SEAT COVER
              </span>
              <span className="px-2 py-0.5 text-[9px] font-semibold bg-sky-400/20 text-sky-200 border border-sky-400/30 rounded-full uppercase tracking-wider">
                HRGA System
              </span>
            </div>
            <p className="text-[10px] text-blue-200/80">
              Portal Layanan Mandiri Karyawan • Kab. Bandung, Jawa Barat
            </p>
          </div>
        </div>

        {/* Center Clock & Google Sheets Database Status */}
        <div className="hidden lg:flex items-center space-x-3">
          {isAdmin && (
            <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-xs text-emerald-200 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Google Sheets &amp; Drive DB</span>
            </div>
          )}
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-blue-900/50 border border-blue-800/60 text-xs text-blue-100">
            <Clock className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
            <span>{currentTime}</span>
          </div>
        </div>

        {/* Right Actions: Install App / APK, Change Password, Profile, & Logout */}
        <div className="flex items-center space-x-2.5">
          <PWAInstallButton
            variant="navbar"
            onOpenApkCenter={isAdmin ? onOpenApkCenter : undefined}
          />
          
          {/* 5S Notification Bell Hub */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotifOpen((prev) => !prev)}
              className={`relative p-2 rounded-xl transition-all cursor-pointer border flex items-center justify-center ${
                unreadCount > 0
                  ? 'bg-rose-500/20 text-rose-200 border-rose-400/50 hover:bg-rose-500/30'
                  : 'bg-blue-900/60 text-blue-200 border-blue-700/60 hover:bg-blue-800 hover:text-white'
              }`}
              title={
                unreadCount > 0
                  ? `${unreadCount} Pemberitahuan Tindakan Perbaikan 5S Belum Dibaca`
                  : 'Pemberitahuan Perbaikan 5S'
              }
              aria-label="Pemberitahuan 5S"
            >
              <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'animate-bounce text-rose-300' : ''}`} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white font-extrabold text-[10px] flex items-center justify-center shadow-md shadow-rose-900/40 border-2 border-[#0B2545] animate-pulse">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notification Popover Menu */}
            {isNotifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200/90 text-slate-800 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                {/* Popover Header */}
                <div className="px-4 py-3 bg-[#0B2545] text-white flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="p-1.5 bg-blue-800/80 rounded-lg text-sky-300">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight">
                        Pemberitahuan Perbaikan 5S
                      </div>
                      <div className="text-[10px] text-blue-200/80">
                        {unreadCount > 0
                          ? `${unreadCount} instruksi perbaikan menunggu tindakan Anda`
                          : 'Semua instruksi telah dibaca'}
                      </div>
                    </div>
                  </div>
                  {userNotifications.length > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-sky-200 hover:text-white hover:underline flex items-center space-x-1 cursor-pointer transition-colors"
                      title="Tandai semua pesan sebagai dibaca"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Tandai Dibaca</span>
                    </button>
                  )}
                </div>

                {/* Notification List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 p-1">
                  {userNotifications.length === 0 ? (
                    <div className="py-8 px-4 text-center">
                      <div className="w-10 h-10 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-semibold text-slate-700">
                        Tidak Ada Pemberitahuan Perbaikan
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Area kerja Anda tertib &amp; memenuhi standar 5S PT Seikou Seat Cover.
                      </p>
                    </div>
                  ) : (
                    userNotifications.map((notif) => {
                      const isTargetDirectly =
                        notif.recipientNik === currentUser.nik ||
                        notif.recipientUserId === currentUser.id;

                      return (
                        <div
                          key={notif.id}
                          onClick={() => handleOpenNotification(notif)}
                          className={`p-3 rounded-xl transition-all cursor-pointer relative text-left hover:bg-slate-50 ${
                            !notif.isRead
                              ? 'bg-amber-50/70 border-l-4 border-l-amber-500'
                              : 'bg-white opacity-85'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <div className="flex items-center space-x-1.5 flex-1 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-tight uppercase ${
                                  !notif.isRead
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {notif.auditNumber}
                              </span>
                              <span className="text-[10px] text-slate-500 truncate">
                                {notif.auditedArea}
                              </span>
                            </div>
                            {!notif.isRead && (
                              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 mt-1" />
                            )}
                          </div>

                          <div className="text-xs font-bold text-slate-800 leading-snug">
                            {notif.title}
                          </div>

                          <p className="text-[11px] text-slate-600 line-clamp-2 mt-1">
                            {notif.message}
                          </p>

                          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                            <div>
                              <span>Auditor: </span>
                              <span className="font-semibold text-slate-700">
                                {notif.auditorName}
                              </span>
                            </div>
                            {notif.earliestDueDate && (
                              <span className="font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                Target: {notif.earliestDueDate}
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            {onNavigateTo5S ? (
                              <span className="text-[10px] text-blue-600 font-semibold flex items-center space-x-0.5 hover:underline">
                                <span>Perbaiki Sekarang & Unggah Foto After</span>
                                <ChevronRight className="w-3 h-3" />
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500 font-medium">
                                Hubungi PIC 5S departemen untuk tindak lanjut
                              </span>
                            )}
                            {notif.recipientPhone && (
                              <a
                                href={`https://wa.me/${notif.recipientPhone.replace(/^0/, '62').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                                  `Halo Rekan ${notif.recipientName}, ada catatan audit 5S (${notif.auditNumber}) di ${notif.auditedArea} yang membutuhkan tindakan korektif.`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-[10px] text-emerald-700 hover:text-emerald-800 font-bold bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded transition-colors inline-flex items-center gap-1"
                                title="Kirim/Hubungi via WhatsApp"
                              >
                                <span>WhatsApp PIC</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Popover Footer */}
                {onNavigateTo5S && (
                  <div className="p-2.5 bg-slate-50 border-t border-slate-200/80 text-center">
                    <button
                      onClick={() => {
                        setIsNotifOpen(false);
                        onNavigateTo5S('capa');
                      }}
                      className="w-full py-1.5 text-xs font-bold text-[#0B2545] hover:text-blue-900 bg-white hover:bg-slate-100 border border-slate-300/80 rounded-xl transition-colors cursor-pointer shadow-sm"
                    >
                      Buka Halaman Lengkap Tindakan Korektif (CAPA)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Change Password Button */}
          <button
            onClick={onOpenChangePassword}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900/70 hover:bg-blue-800 border border-blue-700/60 rounded-xl transition-colors cursor-pointer shadow-sm"
            title="Ubah Kata Sandi Akun Anda"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden md:inline">Ubah Password</span>
          </button>


          {/* User Profile Pill */}
          <div className="flex items-center space-x-2.5 bg-[#071930] border border-blue-800/80 px-3 py-1.5 rounded-xl text-white shadow-sm">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
              isAdmin 
                ? 'bg-gradient-to-tr from-amber-500 to-orange-600 text-white shadow-sm' 
                : 'bg-gradient-to-tr from-sky-500 to-blue-600 text-white shadow-sm'
            }`}>
              {currentUser.name.charAt(0)}
            </div>
            <div className="text-left hidden sm:block">
              <div className="flex items-center space-x-1.5">
                <span className="text-xs font-bold text-white leading-tight">
                  {currentUser.name}
                </span>
                {isAdmin ? (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40 rounded flex items-center space-x-0.5">
                    <ShieldCheck className="w-2.5 h-2.5" />
                    <span>ADMIN</span>
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold bg-blue-900 text-blue-200 border border-blue-700 rounded flex items-center space-x-0.5">
                    <UserIcon className="w-2.5 h-2.5" />
                    <span>KARYAWAN</span>
                  </span>
                )}
              </div>
              <div className="text-[10px] text-blue-200/80 flex items-center space-x-1">
                <span className="font-mono text-white font-medium">{currentUser.nik}</span>
                <span>•</span>
                <span className="truncate max-w-[130px]">{currentUser.department.split('/')[0]}</span>
              </div>
            </div>
          </div>

          {/* Logout Button */}
          <button
            onClick={onLogout}
            className="p-2 text-blue-200 hover:text-white hover:bg-rose-500/20 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-rose-400/30"
            title="Keluar dari Akun"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

      </div>
    </header>

    {isAdmin && (
      <CompanyLogoModal
        isOpen={isLogoModalOpen}
        onClose={() => setIsLogoModalOpen(false)}
        currentUser={currentUser}
      />
    )}
    </>
  );
};
