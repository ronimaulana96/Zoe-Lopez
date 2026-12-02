import React, { useState } from 'react';
import { User, RequestCategory } from '../types';
import { 
  LayoutDashboard, 
  Users, 
  CalendarDays, 
  PlusCircle, 
  Palmtree, 
  Milk, 
  Paperclip, 
  Car, 
  Pill, 
  Clock, 
  ShieldAlert, 
  History, 
  Lock,
  SlidersHorizontal,
  Sparkles,
  Layers,
  PanelLeftClose,
  Radio,
  BellRing,
  UserCheck,
  Fuel,
  CalendarClock,
  Wrench,
  ClipboardCheck,
  ChevronDown,
  Smartphone,
  Package,
  Award,
  DollarSign,
  Flame,
} from 'lucide-react';
import { ServiceDefinition, INITIAL_SERVICES } from '../types';
import { isDriverUser, hasCrossAudit5SAccess, hasAparHydrantAccess } from '../utils/userUtils';

interface SidebarProps {
  currentUser: User;
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenNewRequest: (category?: RequestCategory) => void;
  pendingCount: number;
  pendingRepairCount?: number;
  services?: ServiceDefinition[];
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  currentTab,
  onSelectTab,
  onOpenNewRequest,
  pendingCount,
  pendingRepairCount = 0,
  services,
  onToggleCollapse,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isDriver = isDriverUser(currentUser);
  const canAccess5S = hasCrossAudit5SAccess(currentUser);
  const canAccessAparHydrant = hasAparHydrantAccess(currentUser);
  const effectiveServices = services && services.length > 0 ? services : INITIAL_SERVICES;

  const [isFleetMenuOpen, setIsFleetMenuOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('seikou_fleet_submenu_open');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleFleetMenu = () => {
    setIsFleetMenuOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('seikou_fleet_submenu_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const mainNavItems = [
    {
      id: 'dashboard',
      label: 'Dashboard Statistik',
      icon: LayoutDashboard,
      countLabel: null as string | null,
    },
    {
      id: 'requests',
      label: isAdmin ? 'Semua Pengajuan' : 'Pengajuan Saya',
      icon: History,
      countLabel: isAdmin && pendingCount > 0 ? `${pendingCount} Baru` : null,
    },
    ...(canAccess5S
      ? [
          {
            id: 'cross-audit-5s',
            label: 'Cross Audit PIC 5S',
            icon: Award,
            countLabel: '5R Pabrik',
          },
        ]
      : []),
    ...(canAccessAparHydrant
      ? [
          {
            id: 'apar-hydrant',
            label: 'APAR & Hydrant',
            icon: Flame,
            countLabel: 'P2K3 E-Form',
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'inventory-stock',
            label: 'Input - Output Barang',
            icon: Package,
            countLabel: null as string | null,
          },
        ]
      : []),
  ];

  const fleetNavItems = [
    {
      id: 'vehicles',
      label: 'Jadwal & Armada Mobil',
      icon: CalendarDays,
      countLabel: null as string | null,
    },
    {
      id: 'vehicle-management',
      label: 'Pengingat Otomatis Kendaraan',
      icon: BellRing,
      countLabel: null as string | null,
    },
    ...(isAdmin
      ? [
          {
            id: 'biaya-operasional',
            label: 'Rekap Biaya Operasional',
            icon: DollarSign,
            countLabel: 'Pajak & BBM',
          },
        ]
      : []),
    ...(isAdmin || isDriver
      ? [
          {
            id: 'driver-schedule',
            label: isAdmin ? 'Atur Jadwal Harian Driver' : 'Jadwal Tugas Harian Driver',
            icon: CalendarClock,
            countLabel: null as string | null,
          },
          {
            id: 'penggunaan-mobil',
            label: 'Riwayat Perjalanan Driver',
            icon: Car,
            countLabel: null as string | null,
          },
          {
            id: 'vehicle-daily-check',
            label: 'Cek & Perawatan Harian Mobil',
            icon: ClipboardCheck,
            countLabel: null as string | null,
          },
          {
            id: 'vehicle-repairs',
            label: 'Riwayat Perbaikan Mobil',
            icon: Wrench,
            countLabel: isAdmin && pendingRepairCount > 0 ? `${pendingRepairCount} Cek` : null,
          },
          {
            id: 'driver-fuel',
            label: 'Pengisian BBM',
            icon: Fuel,
            countLabel: null as string | null,
          },
          {
            id: 'driver-attendance',
            label: 'Laporan Kehadiran Driver',
            icon: UserCheck,
            countLabel: null as string | null,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'driver-monitoring',
            label: 'Monitoring Driver Realtime',
            icon: Radio,
            countLabel: null as string | null,
          },
        ]
      : []),
  ];

  const activeFleetItem = fleetNavItems.find((item) => item.id === currentTab);
  const isAnyFleetTabActive = Boolean(activeFleetItem);

  const getServiceIcon = (iconName: string, id: string) => {
    switch (id) {
      case 'cuti': return Palmtree;
      case 'susu': return Milk;
      case 'atk': return Paperclip;
      case 'kendaraan': return Car;
      case 'obat': return Pill;
      case 'lembur': return Clock;
      default:
        if (iconName === 'Sparkles') return Sparkles;
        return Layers;
    }
  };

  const getServiceColor = (id: string) => {
    switch (id) {
      case 'cuti': return 'text-amber-400 bg-amber-500/10';
      case 'susu': return 'text-sky-400 bg-sky-500/10';
      case 'atk': return 'text-emerald-400 bg-emerald-500/10';
      case 'kendaraan': return 'text-indigo-400 bg-indigo-500/10';
      case 'obat': return 'text-rose-400 bg-rose-500/10';
      case 'lembur': return 'text-purple-400 bg-purple-500/10';
      default: return 'text-cyan-400 bg-cyan-500/10';
    }
  };

  return (
    <aside className="no-print w-64 bg-white border-r border-slate-200/90 p-4 flex flex-col justify-between shrink-0 min-h-[calc(100vh-4rem)] shadow-sm">
      <div className="space-y-6">
        
        {/* Primary Navigation */}
        <div>
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Menu Utama
            </span>
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="p-1 rounded-lg text-slate-400 hover:text-[#0B2545] hover:bg-slate-100 transition-colors cursor-pointer"
                title="Sembunyikan Panel Samping (Biar Lebih Luas)"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>
          <nav className="space-y-1">
            {mainNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'text-slate-700 hover:text-[#0B2545] hover:bg-slate-100/80 border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-300' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.countLabel && (
                    <span className={`text-[10px] font-semibold ${isActive ? 'text-amber-300' : 'text-amber-700'}`}>
                      {item.countLabel}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Single Collapsible Group Button for All Fleet & Driver Menus */}
            <div className="pt-0.5">
              <button
                type="button"
                onClick={handleToggleFleetMenu}
                aria-expanded={isFleetMenuOpen}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                  isAnyFleetTabActive && !isFleetMenuOpen
                    ? 'bg-[#0B2545] text-white border-[#0B2545] shadow-sm'
                    : isFleetMenuOpen
                    ? 'bg-slate-100/90 text-[#0B2545] border-slate-200/90'
                    : 'text-slate-700 hover:text-[#0B2545] hover:bg-slate-100/80 border-transparent'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0 text-left">
                  <Car
                    className={`w-4 h-4 shrink-0 ${
                      isAnyFleetTabActive && !isFleetMenuOpen
                        ? 'text-sky-300'
                        : isFleetMenuOpen
                        ? 'text-[#0B2545]'
                        : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate">Menu Mobil & Driver</div>
                    {!isFleetMenuOpen && activeFleetItem && (
                      <div className="text-[10px] font-normal text-sky-200 truncate">
                        {activeFleetItem.label}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                  {isAdmin && pendingRepairCount > 0 && (
                    <span
                      className={`text-[10px] font-bold ${
                        isAnyFleetTabActive && !isFleetMenuOpen ? 'text-rose-300' : 'text-rose-600'
                      }`}
                    >
                      {pendingRepairCount} Cek
                    </span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isFleetMenuOpen ? 'rotate-180' : ''
                    } ${
                      isAnyFleetTabActive && !isFleetMenuOpen ? 'text-sky-200' : 'text-slate-400'
                    }`}
                  />
                </div>
              </button>

              {isFleetMenuOpen && (
                <div className="mt-1.5 p-1.5 rounded-xl bg-slate-50/90 border border-slate-200/80 space-y-0.5">
                  {fleetNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTab(item.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[11px] font-medium transition-all cursor-pointer text-left ${
                          isActive
                            ? 'bg-[#0B2545] text-white font-semibold shadow-sm'
                            : 'text-slate-600 hover:text-[#0B2545] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center space-x-2 min-w-0">
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-sky-300' : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                        {item.countLabel && (
                          <span
                            className={`text-[10px] font-bold shrink-0 ml-1.5 ${
                              isActive ? 'text-rose-200' : 'text-rose-600'
                            }`}
                          >
                            {item.countLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Admin-only Management Menus */}
            {isAdmin && (
              <>
                <button
                  onClick={() => onSelectTab('employees')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    currentTab === 'employees'
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'text-slate-700 hover:text-[#0B2545] hover:bg-slate-100/80 border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Users className={`w-4 h-4 shrink-0 ${currentTab === 'employees' ? 'text-sky-300' : 'text-slate-400'}`} />
                    <span>Kelola Karyawan</span>
                  </div>
                </button>

                <button
                  onClick={() => onSelectTab('master')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    currentTab === 'master'
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'text-slate-700 hover:text-[#0B2545] hover:bg-slate-100/80 border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <SlidersHorizontal className={`w-4 h-4 shrink-0 ${currentTab === 'master' ? 'text-sky-300' : 'text-slate-400'}`} />
                    <span>Master Data & Layanan</span>
                  </div>
                </button>

                <button
                  onClick={() => onSelectTab('android-apk')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    currentTab === 'android-apk'
                      ? 'bg-[#0B2545] text-white shadow-sm'
                      : 'text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100/80 border border-emerald-200/80'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Smartphone className={`w-4 h-4 shrink-0 ${currentTab === 'android-apk' ? 'text-emerald-300' : 'text-emerald-600'}`} />
                    <span>Aplikasi Android (.APK)</span>
                  </div>
                </button>
              </>
            )}
          </nav>
        </div>

        {/* Quick Launchpad Buttons */}
        <div>
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Formulir Layanan
            </span>
            <span className="text-[10px] text-blue-900 font-semibold">{effectiveServices.length} Layanan</span>
          </div>
          <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
            {effectiveServices
              .filter(q => isAdmin || (currentUser.allowedServices || ['cuti', 'susu', 'atk', 'kendaraan', 'obat', 'lembur']).includes(q.id))
              .map((q) => {
                const Icon = getServiceIcon(q.iconName, q.id);
                const colorClass = getServiceColor(q.id);
                return (
                  <button
                    key={q.id}
                    onClick={() => onOpenNewRequest(q.id)}
                    className="w-full group flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:text-[#0B2545] hover:bg-blue-50/60 transition-all cursor-pointer border border-transparent hover:border-blue-100"
                  >
                    <div className="flex items-center space-x-2.5 truncate mr-1">
                      <div className={`p-1 rounded-lg shrink-0 ${colorClass}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="truncate">
                        {q.label}
                      </span>
                    </div>
                    <PlusCircle className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-900 shrink-0 transition-colors" />
                  </button>
                );
              })}
          </div>
        </div>

        {/* Security / Role Notice Banner */}
        <div className={`p-3 rounded-xl border text-xs ${
          isAdmin 
            ? 'bg-amber-50/70 border-amber-200 text-amber-900' 
            : 'bg-slate-50 border-slate-200 text-slate-700'
        }`}>
          <div className="flex items-start space-x-2">
            {isAdmin ? (
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold text-[11px] mb-0.5 text-slate-900">
                {isAdmin ? 'Akses Penuh HRGA' : 'Hak Akses Terbatas'}
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                {isAdmin 
                  ? 'Anda memiliki wewenang persetujuan & pendaftaran akun karyawan baru.' 
                  : 'Karyawan hanya dapat mengajukan permohonan. Persetujuan & data karyawan dipegang oleh Admin.'}
              </p>
            </div>
          </div>
        </div>

      </div>

      {/* Footer Info */}
      <div className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
        <div className="flex justify-between">
          <span className="font-semibold text-slate-700">PT Seikou Seat Cover</span>
          <span className="font-mono text-slate-400">v2.4</span>
        </div>
        <div className="text-[10px] text-slate-400">
          Kawasan Industri, Kab. Bandung
        </div>
      </div>
    </aside>
  );
};
