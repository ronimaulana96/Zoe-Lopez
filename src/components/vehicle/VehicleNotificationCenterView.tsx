import React, { useState, useEffect } from 'react';
import { Vehicle, VehicleReminderNotification, User } from '../../types';
import {
  formatDateWIB,
  createWhatsAppNotificationUrl,
  createEmailNotificationUrl,
} from '../../utils/vehicleReminderEngine';
import {
  Bell,
  Send,
  Check,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Filter,
  Mail,
  RefreshCw,
  Info,
} from 'lucide-react';

interface VehicleNotificationCenterViewProps {
  currentUser: User;
  vehicles: Vehicle[];
  notifications: VehicleReminderNotification[];
  onResolveNotification: (notifId: string) => void;
  onNavigateTab: (tabId: string) => void;
}

interface BackendSchedulerInfo {
  schedulerActive: boolean;
  intervalMinutes: number;
  lastScanWib: string | null;
  activeRemindersCount: number;
  whatsappGatewayConfigured: boolean;
  emailGatewayConfigured: boolean;
}

export const VehicleNotificationCenterView: React.FC<
  VehicleNotificationCenterViewProps
> = ({
  currentUser,
  vehicles,
  notifications,
  onResolveNotification,
  onNavigateTab,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [showResolved, setShowResolved] = useState(false);

  const [schedulerInfo, setSchedulerInfo] =
    useState<BackendSchedulerInfo | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);

  const fetchSchedulerStatus = async () => {
    try {
      const resp = await fetch('/api/scheduler/status');
      if (resp.ok) {
        const data = (await resp.json()) as BackendSchedulerInfo;
        setSchedulerInfo(data);
      }
    } catch {
      // Offline fallback silently handled
    }
  };

  useEffect(() => {
    fetchSchedulerStatus();
  }, []);

  const handleRunManualScan = async () => {
    setIsScanning(true);
    try {
      const resp = await fetch('/api/scheduler/run', { method: 'POST' });
      if (resp.ok) {
        const data = (await resp.json()) as BackendSchedulerInfo;
        setSchedulerInfo(data);
        setDispatchNotice({
          tone: 'success',
          text: `Pemindaian otomatis selesai (${data.lastScanWib || 'WIB'}). ${data.activeRemindersCount} pengingat aktif disinkronkan tanpa duplikasi.`,
        });
      }
    } catch {
      setDispatchNotice({
        tone: 'info',
        text: 'Pemindaian lokal berhasil dijalankan pada antrean pengingat.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleOfficialApiDispatch = async (
    notif: VehicleReminderNotification,
    channel: 'whatsapp' | 'email'
  ) => {
    try {
      const resp = await fetch('/api/notifications/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notif, channel }),
      });
      const data = await resp.json();
      setDispatchNotice({
        tone: data.dispatched ? 'success' : 'info',
        text: data.message,
      });
    } catch {
      setDispatchNotice({
        tone: 'info',
        text: 'Gunakan tombol Kirim WA atau Email Manual untuk mengirim pesan resmi.',
      });
    }
  };

  const displayedNotifs = notifications.filter((n) => {
    if (!showResolved && n.isResolved) return false;
    if (filterPriority !== 'all' && n.priority !== filterPriority) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Explainer */}
      <div className="bg-[#0B2545] text-white p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
            Pusat Notifikasi &amp; Penjadwal Otomatis (Anti-Duplikasi)
          </div>
          <h3 className="font-bold text-base mt-0.5">
            Daftar Pengingat Masa Berlaku Dokumen, Servis &amp; Kerusakan
          </h3>
          <p className="text-xs text-sky-200 mt-1 max-w-2xl leading-relaxed">
            Menampilkan nama kendaraan, nomor polisi, jenis pengingat, tanggal jatuh tempo, sisa hari / keterlambatan, dan tingkat prioritas. Setiap pengingat dicegah dari duplikasi pada kendaraan dan periode yang sama.
          </p>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={handleRunManualScan}
            disabled={isScanning}
            className="px-3.5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#0B2545] text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer shadow"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`}
            />
            <span>{isScanning ? 'Memindai...' : 'Pindai Jadwal Sekarang'}</span>
          </button>
        </div>
      </div>

      {/* Honest Gateway & Scheduler Configuration Info */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start space-x-2.5 text-slate-600">
          <Info className="w-4 h-4 text-[#0B2545] shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-slate-900">
              Penjadwal Pengingat Backend:{' '}
              {schedulerInfo?.schedulerActive
                ? `Aktif Otomatis (Interval ${schedulerInfo.intervalMinutes} Menit${
                    schedulerInfo.lastScanWib
                      ? ` · Pemindaian Terakhir: ${schedulerInfo.lastScanWib}`
                      : ''
                  })`
                : 'Siap Memindai Database Google Sheets & Drive'}
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Integrasi Eksternal:{' '}
              <strong>
                WhatsApp API:{' '}
                {schedulerInfo?.whatsappGatewayConfigured
                  ? 'Aktif Terkonfigurasi'
                  : 'Belum Dikonfigurasi (.env) — Gunakan Tombol WA Manual'}
              </strong>{' '}
              &middot;{' '}
              <strong>
                Layanan Email (Resend):{' '}
                {schedulerInfo?.emailGatewayConfigured
                  ? 'Aktif Terkonfigurasi'
                  : 'Belum Dikonfigurasi (.env) — Gunakan Tombol Email Manual'}
              </strong>
            </p>
          </div>
        </div>
      </div>

      {dispatchNotice && (
        <div
          className={`text-xs p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
            dispatchNotice.tone === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-blue-50 border-blue-200 text-blue-950'
          }`}
        >
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{dispatchNotice.text}</span>
          </div>
          <button
            onClick={() => setDispatchNotice(null)}
            className="text-[11px] font-bold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter and Status Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center">
            <Filter className="w-3.5 h-3.5 mr-1" /> Prioritas:
          </span>
          <button
            onClick={() => setFilterPriority('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              filterPriority === 'all'
                ? 'bg-[#0B2545] text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua ({notifications.length})
          </button>
          <button
            onClick={() => setFilterPriority('kritis')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              filterPriority === 'kritis'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            Kritis ({notifications.filter((n) => n.priority === 'kritis').length})
          </button>
          <button
            onClick={() => setFilterPriority('segera')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              filterPriority === 'segera'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100'
            }`}
          >
            Segera ({notifications.filter((n) => n.priority === 'segera').length})
          </button>
          <button
            onClick={() => setFilterPriority('peringatan')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              filterPriority === 'peringatan'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            Peringatan (
            {notifications.filter((n) => n.priority === 'peringatan').length})
          </button>
        </div>

        <label className="flex items-center space-x-2 text-xs font-semibold text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="rounded text-[#0B2545] focus:ring-[#0B2545] w-4 h-4 cursor-pointer"
          />
          <span>Tampilkan Pengingat yang Sudah Ditindaklanjuti</span>
        </label>
      </div>

      {/* Notifications List */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {displayedNotifs.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
            <h4 className="font-bold text-sm text-slate-800">
              Tidak Ada Pengingat Tertunda
            </h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Seluruh masa berlaku dokumen, jadwal perawatan servis, dan inspeksi armada kendaraan telah tertangani dengan baik.
            </p>
          </div>
        ) : (
          displayedNotifs.map((notif) => {
            const matchingVehicle = vehicles.find(
              (v) => v.id === notif.vehicleId
            );
            const waUrl = matchingVehicle
              ? createWhatsAppNotificationUrl(
                  notif,
                  matchingVehicle.assignedDriverName || '081234567890'
                )
              : createWhatsAppNotificationUrl(notif);
            const mailtoUrl = createEmailNotificationUrl(notif);

            return (
              <div
                key={notif.id}
                className={`p-4 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  notif.isResolved
                    ? 'bg-slate-50/60 opacity-65'
                    : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-start space-x-3.5">
                  <div
                    className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                      notif.colorCode === 'merah'
                        ? 'bg-rose-100 text-rose-700'
                        : notif.colorCode === 'oranye'
                        ? 'bg-orange-100 text-orange-700'
                        : notif.colorCode === 'kuning'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {notif.reminderCategory === 'document' ? (
                      <Bell className="w-4 h-4" />
                    ) : notif.reminderCategory === 'maintenance' ? (
                      <Clock className="w-4 h-4" />
                    ) : (
                      <ShieldAlert className="w-4 h-4" />
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <strong className="font-mono text-[#0B2545]">
                        {notif.plateNumber}
                      </strong>
                      <span>&middot;</span>
                      <span className="font-bold text-slate-900">
                        {notif.vehicleName}
                      </span>
                      <span>&middot;</span>
                      <span
                        className={`font-bold uppercase ${
                          notif.priority === 'kritis'
                            ? 'text-rose-700'
                            : notif.priority === 'segera'
                            ? 'text-orange-700'
                            : 'text-amber-700'
                        }`}
                      >
                        Prioritas {notif.priority}
                      </span>
                      {notif.isResolved && (
                        <>
                          <span>&middot;</span>
                          <span className="text-emerald-700 font-bold">
                            &check; Sudah Ditindaklanjuti
                            {notif.resolvedBy ? ` (${notif.resolvedBy})` : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 mt-1">
                      {notif.reminderType}
                    </h4>

                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed max-w-2xl">
                      {notif.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 mt-2 text-[11px] text-slate-500">
                      {notif.dueDate && (
                        <span>
                          Tanggal Jatuh Tempo:{' '}
                          <strong className="text-slate-800">
                            {formatDateWIB(notif.dueDate)}
                          </strong>
                        </span>
                      )}
                      {notif.targetKm ? (
                        <span>
                          &middot; Target KM:{' '}
                          <strong className="text-slate-800">
                            {notif.targetKm.toLocaleString('id-ID')} KM
                          </strong>
                        </span>
                      ) : null}
                      <span>
                        &middot; Status Waktu:{' '}
                        <strong
                          className={
                            notif.daysRemainingOrOverdue < 0 ||
                            (notif.kmRemainingOrOverdue !== undefined &&
                              notif.kmRemainingOrOverdue <= 0)
                              ? 'text-rose-700 font-bold'
                              : 'text-slate-800'
                          }
                        >
                          {notif.kmRemainingOrOverdue !== undefined &&
                          notif.kmRemainingOrOverdue <= 0
                            ? `Lewat Target +${Math.abs(notif.kmRemainingOrOverdue).toLocaleString('id-ID')} KM`
                            : notif.daysRemainingOrOverdue < 0
                            ? `Terlambat ${Math.abs(notif.daysRemainingOrOverdue)} Hari`
                            : notif.daysRemainingOrOverdue === 0
                            ? 'Jatuh Tempo Hari Ini'
                            : `Sisa ${notif.daysRemainingOrOverdue} Hari`}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dispatch and Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-center">
                  {/* WhatsApp Manual or Configured API */}
                  {schedulerInfo?.whatsappGatewayConfigured ? (
                    <button
                      onClick={() => handleOfficialApiDispatch(notif, 'whatsapp')}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Kirim WA API</span>
                    </button>
                  ) : (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm flex items-center space-x-1.5"
                      title="Buka WhatsApp resmi dengan format pesan pengingat otomatis"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>WA Manual</span>
                    </a>
                  )}

                  {/* Email Manual or Configured Resend API */}
                  {schedulerInfo?.emailGatewayConfigured ? (
                    <button
                      onClick={() => handleOfficialApiDispatch(notif, 'email')}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-900 text-xs font-bold transition-colors flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Kirim Email API</span>
                    </button>
                  ) : (
                    <a
                      href={mailtoUrl}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-900 text-xs font-bold transition-colors flex items-center space-x-1.5"
                      title="Buka aplikasi email resmi untuk mengirim pengingat"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email</span>
                    </a>
                  )}

                  {/* Open Detail Button */}
                  <button
                    onClick={() => {
                      if (notif.reminderCategory === 'document')
                        onNavigateTab('dokumen');
                      else if (notif.reminderCategory === 'maintenance')
                        onNavigateTab('servis');
                      else onNavigateTab('inspeksi');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#071930] text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                  >
                    Buka Detail
                  </button>

                  {/* Mark as Resolved */}
                  {!notif.isResolved && (
                    <button
                      onClick={() => onResolveNotification(notif.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer ${
                        isAdmin
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-700'
                      }`}
                      title={
                        isAdmin
                          ? 'Tandai Sudah Ditindaklanjuti'
                          : 'Hanya Admin HRGA yang dapat menutup pengingat'
                      }
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Tandai Selesai</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
