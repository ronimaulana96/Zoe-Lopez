import type { 
  Vehicle, 
  VehicleDocumentRecord, 
  MaintenanceScheduleItem, 
  VehicleDailyInspection, 
  VehicleReminderNotification,
  User
} from '../types/index.ts';

/**
 * Returns current YYYY-MM-DD in Asia/Jakarta (WIB, UTC+7) consistently across server & browser.
 */
export function getTodayWibDateString(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date()); // YYYY-MM-DD
}

/**
 * Parses a YYYY-MM-DD or ISO date string into UTC midnight timestamp for exact calendar-day math in WIB.
 */
function parseCalendarDateToUtcMs(dateStr: string): number | null {
  const clean = dateStr.trim();
  const ymdMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    return Date.UTC(year, month, day);
  }
  const parsed = new Date(clean);
  if (isNaN(parsed.getTime())) return null;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const wibStr = formatter.format(parsed);
  const parts = wibStr.split('-');
  return Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
}

/**
 * Calculates days remaining until target date in WIB (Asia/Jakarta).
 * Positive = days left.
 * 0 = due today (Hari H).
 * Negative = overdue days.
 */
export function calculateDaysRemaining(targetDateStr?: string): number {
  if (!targetDateStr) return 999;
  const targetMs = parseCalendarDateToUtcMs(targetDateStr);
  if (targetMs === null) return 999;

  const todayWibStr = getTodayWibDateString();
  const todayMs = parseCalendarDateToUtcMs(todayWibStr) || Date.now();

  const diffMs = targetMs - todayMs;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Computes the next reminder date (YYYY-MM-DD) for a document based on [30, 14, 7, 3, 0] milestones.
 */
export function computeDocumentReminderInfo(expiryDate?: string): {
  milestoneLabel: string;
  milestoneKey: string;
  nextReminderDate: string;
} {
  if (!expiryDate) {
    return {
      milestoneLabel: 'Belum Diatur',
      milestoneKey: 'unverified',
      nextReminderDate: '',
    };
  }

  const targetMs = parseCalendarDateToUtcMs(expiryDate);
  if (targetMs === null) {
    return {
      milestoneLabel: 'Belum Diatur',
      milestoneKey: 'unverified',
      nextReminderDate: '',
    };
  }

  const days = calculateDaysRemaining(expiryDate);
  const todayWib = getTodayWibDateString();

  const shiftDays = (offsetDays: number) => {
    const dt = new Date(targetMs - offsetDays * 86400000);
    return dt.toISOString().split('T')[0];
  };

  if (days < 0) {
    return {
      milestoneLabel: `Pengingat Harian Terlambat (H+${Math.abs(days)})`,
      milestoneKey: `overdue_${todayWib}`,
      nextReminderDate: todayWib,
    };
  }
  if (days === 0) {
    return {
      milestoneLabel: 'Hari Jatuh Tempo (H-0)',
      milestoneKey: 'H0',
      nextReminderDate: todayWib,
    };
  }
  if (days <= 3) {
    return {
      milestoneLabel: 'Pengingat H-3 Jatuh Tempo',
      milestoneKey: 'H3',
      nextReminderDate: shiftDays(0),
    };
  }
  if (days <= 7) {
    return {
      milestoneLabel: 'Pengingat H-7 Jatuh Tempo',
      milestoneKey: 'H7',
      nextReminderDate: shiftDays(3),
    };
  }
  if (days <= 14) {
    return {
      milestoneLabel: 'Pengingat H-14 Jatuh Tempo',
      milestoneKey: 'H14',
      nextReminderDate: shiftDays(7),
    };
  }
  if (days <= 30) {
    return {
      milestoneLabel: 'Pengingat H-30 Jatuh Tempo',
      milestoneKey: 'H30',
      nextReminderDate: shiftDays(14),
    };
  }

  return {
    milestoneLabel: 'Terjadwal H-30',
    milestoneKey: 'SAFE',
    nextReminderDate: shiftDays(30),
  };
}

/**
 * Evaluates document status and color according to standard guidelines:
 * - Hijau: masih aman (> 30 hari)
 * - Kuning: akan jatuh tempo dalam 30 hari (8 - 30 hari)
 * - Oranye: akan jatuh tempo dalam 7 hari (1 - 7 hari)
 * - Merah: sudah jatuh tempo (hari H) atau terlambat (< 0 hari)
 * - Abu-abu: data belum diisi atau perlu diverifikasi
 */
export function evaluateDocumentStatus(doc?: VehicleDocumentRecord): {
  status: VehicleDocumentRecord['status'];
  color: 'hijau' | 'kuning' | 'oranye' | 'merah' | 'abu';
  label: string;
  badgeClass: string;
  daysRemaining: number;
  milestoneLabel: string;
  nextReminderDate: string;
} {
  if (!doc || !doc.expiryDate || doc.status === 'unverified') {
    return {
      status: 'unverified',
      color: 'abu',
      label: 'Belum Diisi / Perlu Verifikasi',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      daysRemaining: 999,
      milestoneLabel: 'Perlu Verifikasi Data',
      nextReminderDate: '',
    };
  }

  const days = calculateDaysRemaining(doc.expiryDate);
  const reminderInfo = computeDocumentReminderInfo(doc.expiryDate);

  if (days < 0) {
    return {
      status: 'overdue',
      color: 'merah',
      label: `Terlambat ${Math.abs(days)} Hari`,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 font-bold animate-pulse',
      daysRemaining: days,
      milestoneLabel: reminderInfo.milestoneLabel,
      nextReminderDate: reminderInfo.nextReminderDate,
    };
  }

  if (days === 0) {
    return {
      status: 'overdue',
      color: 'merah',
      label: 'Jatuh Tempo Hari Ini!',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-400 font-bold animate-pulse',
      daysRemaining: 0,
      milestoneLabel: reminderInfo.milestoneLabel,
      nextReminderDate: reminderInfo.nextReminderDate,
    };
  }

  if (days <= 7) {
    return {
      status: 'due_soon_7',
      color: 'oranye',
      label: `Jatuh Tempo dlm ${days} Hari`,
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-300 font-bold',
      daysRemaining: days,
      milestoneLabel: reminderInfo.milestoneLabel,
      nextReminderDate: reminderInfo.nextReminderDate,
    };
  }

  if (days <= 30) {
    return {
      status: 'due_soon_30',
      color: 'kuning',
      label: `Jatuh Tempo dlm ${days} Hari`,
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold',
      daysRemaining: days,
      milestoneLabel: reminderInfo.milestoneLabel,
      nextReminderDate: reminderInfo.nextReminderDate,
    };
  }

  return {
    status: 'safe',
    color: 'hijau',
    label: `Aman (${days} Hari Lagi)`,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-medium',
    daysRemaining: days,
    milestoneLabel: reminderInfo.milestoneLabel,
    nextReminderDate: reminderInfo.nextReminderDate,
  };
}

/**
 * Evaluates maintenance schedule based on DUAL TRIGGERS:
 * Target date AND Target odometer KM (whichever comes first).
 */
export function evaluateMaintenanceStatus(
  item: MaintenanceScheduleItem,
  currentKm: number = 0
): {
  status: MaintenanceScheduleItem['status'];
  color: 'hijau' | 'kuning' | 'oranye' | 'merah' | 'abu';
  label: string;
  badgeClass: string;
  triggeredBy: 'km' | 'date' | 'both' | 'none';
  daysLeft: number;
  kmLeft: number;
} {
  if (!item.nextDueDate && !item.nextDueKm) {
    return {
      status: 'terjadwal',
      color: 'abu',
      label: 'Data Interval Belum Diisi',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      triggeredBy: 'none',
      daysLeft: 999,
      kmLeft: 99999,
    };
  }

  const daysLeft = item.nextDueDate ? calculateDaysRemaining(item.nextDueDate) : 999;
  const kmLeft = item.nextDueKm > 0 ? item.nextDueKm - currentKm : 99999;

  if (item.status === 'sedang_dikerjakan') {
    return {
      status: 'sedang_dikerjakan',
      color: 'oranye',
      label: 'Sedang Dikerjakan di Bengkel',
      badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300 font-semibold',
      triggeredBy: 'none',
      daysLeft,
      kmLeft,
    };
  }

  if (item.status === 'selesai' && kmLeft > 1000 && daysLeft > 30) {
    return {
      status: 'selesai',
      color: 'hijau',
      label: `Selesai Diservis (Sisa ${kmLeft.toLocaleString('id-ID')} KM)`,
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-medium',
      triggeredBy: 'none',
      daysLeft,
      kmLeft,
    };
  }

  const isKmOverdue = item.nextDueKm > 0 && kmLeft <= 0;
  const isDateOverdue = Boolean(item.nextDueDate) && daysLeft <= 0;

  if (isKmOverdue && isDateOverdue) {
    return {
      status: 'terlambat',
      color: 'merah',
      label: `Terlambat (Lewat ${Math.abs(kmLeft).toLocaleString('id-ID')} KM & ${Math.abs(daysLeft)} Hari)`,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 font-bold animate-pulse',
      triggeredBy: 'both',
      daysLeft,
      kmLeft,
    };
  }

  if (isKmOverdue) {
    return {
      status: 'terlambat',
      color: 'merah',
      label: `Waktunya Servis! (KM Tercapai: +${Math.abs(kmLeft).toLocaleString('id-ID')} KM)`,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 font-bold animate-pulse',
      triggeredBy: 'km',
      daysLeft,
      kmLeft,
    };
  }

  if (isDateOverdue) {
    return {
      status: 'terlambat',
      color: 'merah',
      label: daysLeft === 0 ? 'Jadwal Servis Hari Ini!' : `Terlambat (${Math.abs(daysLeft)} Hari Lalu)`,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 font-bold animate-pulse',
      triggeredBy: 'date',
      daysLeft,
      kmLeft,
    };
  }

  // Urgent threshold (<= 7 days OR <= 500 KM — whichever comes first)
  if ((item.nextDueKm > 0 && kmLeft <= 500) || (item.nextDueDate && daysLeft <= 7)) {
    const byKm = item.nextDueKm > 0 && kmLeft <= 500;
    const reason = byKm ? `Sisa ${kmLeft.toLocaleString('id-ID')} KM` : `Sisa ${daysLeft} Hari`;
    return {
      status: 'segera_servis',
      color: 'oranye',
      label: `Segera Servis (${reason})`,
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-300 font-bold',
      triggeredBy: byKm ? 'km' : 'date',
      daysLeft,
      kmLeft,
    };
  }

  // Warning threshold (<= 30 days OR <= 1,000 KM — whichever comes first)
  if ((item.nextDueKm > 0 && kmLeft <= 1000) || (item.nextDueDate && daysLeft <= 30)) {
    const byKm = item.nextDueKm > 0 && kmLeft <= 1000;
    const reason = byKm ? `Sisa ${kmLeft.toLocaleString('id-ID')} KM` : `Sisa ${daysLeft} Hari`;
    return {
      status: 'segera_servis',
      color: 'kuning',
      label: `Mendekati Jadwal (${reason})`,
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold',
      triggeredBy: byKm ? 'km' : 'date',
      daysLeft,
      kmLeft,
    };
  }

  return {
    status: 'terjadwal',
    color: 'hijau',
    label: `Aman (Sisa ${kmLeft.toLocaleString('id-ID')} KM / ${daysLeft} Hari)`,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-medium',
    triggeredBy: 'none',
    daysLeft,
    kmLeft,
  };
}

/**
 * Checks whether a Driver user is authorized to view/inspect a specific vehicle.
 * Admin HRGA has full access to all vehicles.
 */
export function canUserAccessVehicle(user: User, vehicle: Vehicle): boolean {
  if (user.role === 'admin') return true;
  const userNameNorm = (user.name || '').trim().toLowerCase();
  const assignedNameNorm = (vehicle.assignedDriverName || '').trim().toLowerCase();

  if (vehicle.assignedDriverId && (vehicle.assignedDriverId === user.id || vehicle.assignedDriverId === user.nik)) {
    return true;
  }
  if (assignedNameNorm && userNameNorm && assignedNameNorm.includes(userNameNorm)) {
    return true;
  }
  return false;
}

/**
 * Generates deduplicated notifications for all vehicles, documents, maintenance schedules,
 * and inspection safety alerts.
 */
export function generateAllVehicleNotifications(
  vehicles: Vehicle[],
  inspections: VehicleDailyInspection[] = []
): VehicleReminderNotification[] {
  const notifications: VehicleReminderNotification[] = [];
  const seenKeys = new Set<string>();
  const todayWib = getTodayWibDateString();

  vehicles.forEach((veh) => {
    if (veh.status === 'Tidak Aktif') return;
    const currentKm = veh.currentOdometerKm || parseInt((veh.lastOdometer || '0').replace(/[^0-9]/g, '')) || 0;

    // 1. Document Expiry Reminders (H-30, H-14, H-7, H-3, H-0, and Daily Overdue)
    (veh.documents || []).forEach((doc) => {
      const evalDoc = evaluateDocumentStatus(doc);
      const reminderInfo = computeDocumentReminderInfo(doc.expiryDate);

      if (evalDoc.color === 'merah' || evalDoc.color === 'oranye' || evalDoc.color === 'kuning') {
        const key = `doc_${veh.id}_${doc.id}_${doc.expiryDate}_${reminderInfo.milestoneKey}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);

          let priority: VehicleReminderNotification['priority'] = 'info';
          if (evalDoc.color === 'merah') priority = 'kritis';
          else if (evalDoc.color === 'oranye') priority = 'segera';
          else if (evalDoc.color === 'kuning') priority = 'peringatan';

          notifications.push({
            id: key,
            vehicleId: veh.id,
            plateNumber: veh.plateNumber,
            vehicleName: veh.name,
            reminderCategory: 'document',
            reminderType: `${doc.title} (${reminderInfo.milestoneLabel})`,
            title: `${doc.title} — ${veh.plateNumber}`,
            description: evalDoc.daysRemaining < 0
              ? `[${reminderInfo.milestoneLabel}] Dokumen ${doc.title} telah kedaluwarsa sejak ${Math.abs(evalDoc.daysRemaining)} hari lalu (${formatDateWIB(doc.expiryDate)}). Pengingat aktif setiap hari hingga diperpanjang oleh Admin HRGA.`
              : evalDoc.daysRemaining === 0
              ? `[Hari Jatuh Tempo] Dokumen ${doc.title} jatuh tempo HARI INI (${formatDateWIB(doc.expiryDate)}). Wajib segera diperpanjang!`
              : `[${reminderInfo.milestoneLabel}] Dokumen ${doc.title} akan jatuh tempo dalam ${evalDoc.daysRemaining} hari (${formatDateWIB(doc.expiryDate)}).`,
            dueDate: doc.expiryDate,
            daysRemainingOrOverdue: evalDoc.daysRemaining,
            priority,
            colorCode: evalDoc.color,
            isResolved: false,
            createdAt: new Date().toISOString(),
          });
        }
      }
    });

    // 2. Periodic Maintenance Reminders (Dual Trigger: KM or Date whichever comes first)
    (veh.maintenanceSchedules || []).forEach((mnt) => {
      const evalMnt = evaluateMaintenanceStatus(mnt, currentKm);
      if (evalMnt.color === 'merah' || evalMnt.color === 'oranye' || evalMnt.color === 'kuning') {
        const periodTag = evalMnt.color === 'merah' ? `overdue_${todayWib}` : evalMnt.color;
        const key = `mnt_${veh.id}_${mnt.id}_${mnt.nextDueKm}_${mnt.nextDueDate}_${periodTag}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);

          let priority: VehicleReminderNotification['priority'] = 'info';
          if (evalMnt.color === 'merah') priority = 'kritis';
          else if (evalMnt.color === 'oranye') priority = 'segera';
          else if (evalMnt.color === 'kuning') priority = 'peringatan';

          notifications.push({
            id: key,
            vehicleId: veh.id,
            plateNumber: veh.plateNumber,
            vehicleName: veh.name,
            reminderCategory: 'maintenance',
            reminderType: mnt.title,
            title: `${mnt.title} — ${veh.plateNumber}`,
            description: evalMnt.triggeredBy === 'km' && evalMnt.kmLeft <= 0
              ? `Target kilometer servis tercapai lebih dulu! Odometer saat ini (${currentKm.toLocaleString('id-ID')} KM) melewati target (${mnt.nextDueKm.toLocaleString('id-ID')} KM) sejauh ${Math.abs(evalMnt.kmLeft).toLocaleString('id-ID')} KM. Bengkel: ${mnt.vendorName}.`
              : evalMnt.daysLeft <= 0
              ? `Jadwal tanggal servis telah jatuh tempo (${formatDateWIB(mnt.nextDueDate)}). Odometer saat ini: ${currentKm.toLocaleString('id-ID')} KM. Bengkel: ${mnt.vendorName}.`
              : `Mendekati jadwal ${mnt.title}: sisa ${evalMnt.kmLeft.toLocaleString('id-ID')} KM atau ${evalMnt.daysLeft} hari (mana yang tercapai lebih dulu). Bengkel: ${mnt.vendorName}.`,
            dueDate: mnt.nextDueDate,
            targetKm: mnt.nextDueKm,
            daysRemainingOrOverdue: evalMnt.daysLeft,
            kmRemainingOrOverdue: evalMnt.kmLeft,
            priority,
            colorCode: evalMnt.color,
            isResolved: false,
            createdAt: new Date().toISOString(),
          });
        }
      }
    });
  });

  // 3. Inspection Safety Hazard & Damage Reminders (P2H)
  inspections
    .filter((insp) => (insp.isSafetyHazard || insp.status === 'dilarang_digunakan' || insp.status === 'perlu_perbaikan') && !insp.resolvedAt)
    .forEach((insp) => {
      const key = `insp_${insp.id}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);

        const isHazard = insp.isSafetyHazard || insp.status === 'dilarang_digunakan';
        notifications.push({
          id: key,
          vehicleId: insp.vehicleId,
          plateNumber: insp.plateNumber,
          vehicleName: insp.vehicleName,
          reminderCategory: 'inspection_damage',
          reminderType: isHazard ? 'Bahaya Keselamatan (DILARANG JALAN)' : 'Temuan Kerusakan P2H Driver',
          title: isHazard ? `STOP OPERASI: ${insp.plateNumber}` : `Laporan Kerusakan: ${insp.plateNumber}`,
          description: `Driver ${insp.driverName} melaporkan: "${insp.damageNotes || 'Kerusakan komponen kendaraan'}". ${isHazard ? 'Kendaraan DILARANG DIGUNAKAN sampai dinyatakan aman oleh Admin HRGA / Teknisi.' : 'Perlu pemeriksaan teknisi lebih lanjut.'}`,
          dueDate: insp.inspectionDate,
          daysRemainingOrOverdue: 0,
          priority: isHazard ? 'kritis' : 'segera',
          colorCode: isHazard ? 'merah' : 'oranye',
          isResolved: false,
          createdAt: insp.createdAt,
        });
      }
    });

  const priorityWeight: Record<string, number> = { kritis: 1, segera: 2, peringatan: 3, info: 4 };
  return notifications.sort((a, b) => (priorityWeight[a.priority] || 5) - (priorityWeight[b.priority] || 5));
}

/**
 * Formats a clean date in Indonesian WIB format (Asia/Jakarta).
 */
export function formatDateWIB(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const clean = dateStr.trim();
    const ymdMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) {
      const d = new Date(Date.UTC(parseInt(ymdMatch[1], 10), parseInt(ymdMatch[2], 10) - 1, parseInt(ymdMatch[3], 10), 5, 0, 0));
      return d.toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    const d = new Date(clean);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Formats full datetime in Indonesian WIB format (Asia/Jakarta).
 */
export function formatDateTimeWIB(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const datePart = d.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${datePart}, ${timePart} WIB`;
  } catch {
    return dateStr;
  }
}

/**
 * Formats currency in Indonesian Rupiah.
 */
export function formatRupiahCurrency(amount?: number): string {
  if (amount === undefined || amount === null || isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Generates an official WhatsApp notification URL formatted with rich markdown.
 */
export function createWhatsAppNotificationUrl(
  notif: VehicleReminderNotification,
  targetPhone: string = '081234567890'
): string {
  const digits = targetPhone.replace(/[^0-9]/g, '');
  const cleanPhone = digits.length >= 9 ? digits.replace(/^0/, '62') : '6281234567890';
  const urgencyLabel = notif.priority === 'kritis' ? 'SANGAT MENDESAK (MERAH)' : notif.priority === 'segera' ? 'SEGERA TINDAK LANJUT (ORANYE)' : 'PERINGATAN (KUNING)';

  const message = [
    `*PENGINGAT OTOMATIS KENDARAAN — PT SEIKOU SEAT COVER*`,
    `Tingkat Urgensi: ${urgencyLabel}`,
    `----------------------------------------`,
    `*Unit Kendaraan:* ${notif.vehicleName}`,
    `*Nomor Polisi:* ${notif.plateNumber}`,
    `*Jenis Pengingat:* ${notif.reminderType}`,
    `*Jatuh Tempo / Target:* ${notif.dueDate ? formatDateWIB(notif.dueDate) : '-'} ${notif.targetKm ? `(${notif.targetKm.toLocaleString('id-ID')} KM)` : ''}`,
    `*Rincian:* ${notif.description}`,
    `----------------------------------------`,
    `Mohon PIC Driver atau Bagian HRGA segera menindaklanjuti pembaruan dokumen / jadwal servis bengkel resmi.`,
    `_Sistem Manajemen Kendaraan PT Seikou Seat Cover (WIB)_`,
  ].join('\n');

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Generates a pre-filled mailto URL for official email dispatch fallback.
 */
export function createEmailNotificationUrl(
  notif: VehicleReminderNotification,
  recipientEmail: string = 'hrga@seikouseatcover.co.id'
): string {
  const subject = `[PENGINGAT ARMADA ${notif.priority.toUpperCase()}] ${notif.plateNumber} - ${notif.reminderType}`;
  const body = [
    `Yth. Admin HRGA & PIC Armada PT Seikou Seat Cover,`,
    ``,
    `Sistem Pengingat Otomatis mendeteksi jadwal yang memerlukan tindak lanjut:`,
    `- Nama Kendaraan : ${notif.vehicleName}`,
    `- Nomor Polisi   : ${notif.plateNumber}`,
    `- Jenis Pengingat: ${notif.reminderType}`,
    `- Jatuh Tempo    : ${notif.dueDate ? formatDateWIB(notif.dueDate) : '-'}${notif.targetKm ? ` / Target ${notif.targetKm.toLocaleString('id-ID')} KM` : ''}`,
    `- Prioritas      : ${notif.priority.toUpperCase()}`,
    ``,
    `Keterangan Lengkap:`,
    `${notif.description}`,
    ``,
    `Salam,`,
    `Sistem Manajemen Armada PT Seikou Seat Cover`,
  ].join('\n');

  return `mailto:${recipientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
