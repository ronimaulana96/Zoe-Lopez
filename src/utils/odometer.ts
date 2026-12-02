import type { DriverTripTracking } from '../types/index.ts';

/**
 * Parses an odometer value (number or string like "45.120 KM" or "45120") into a positive integer KM.
 */
export function parseOdometerKm(value?: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  }
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const parsed = parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

/**
 * Formats an odometer value into Indonesian standard display, e.g. "45.120 KM".
 */
export function formatOdometerKm(value?: string | number | null): string {
  const km = parseOdometerKm(value);
  if (km === null) return '-';
  return `${km.toLocaleString('id-ID')} KM`;
}

/**
 * Formats raw input digits with Indonesian thousands separator while typing (e.g. "45120" -> "45.120").
 */
export function formatOdometerInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('id-ID');
}

/**
 * Extracts recorded start odometer KM from DriverTripTracking (supports legacy startLocation.odometerKm).
 */
export function getStartOdometerKm(tracking?: DriverTripTracking): number | null {
  if (!tracking) return null;
  if (typeof tracking.startOdometerKm === 'number' && tracking.startOdometerKm > 0) {
    return tracking.startOdometerKm;
  }
  return parseOdometerKm(tracking.startLocation?.odometerKm);
}

/**
 * Extracts recorded end odometer KM from DriverTripTracking (supports legacy completeLocation.odometerKm).
 */
export function getEndOdometerKm(tracking?: DriverTripTracking): number | null {
  if (!tracking) return null;
  if (typeof tracking.endOdometerKm === 'number' && tracking.endOdometerKm > 0) {
    return tracking.endOdometerKm;
  }
  return parseOdometerKm(tracking.completeLocation?.odometerKm);
}

/**
 * Calculates total distance traveled in KM between start and end odometer.
 */
export function getTripDistanceKm(tracking?: DriverTripTracking): number | null {
  if (!tracking) return null;
  if (typeof tracking.totalDistanceKm === 'number' && tracking.totalDistanceKm >= 0) {
    return tracking.totalDistanceKm;
  }
  const startKm = getStartOdometerKm(tracking);
  const endKm = getEndOdometerKm(tracking);
  if (startKm !== null && endKm !== null && endKm >= startKm) {
    return endKm - startKm;
  }
  return null;
}

/**
 * Validates mandatory start odometer input before starting a trip.
 */
export function validateStartOdometer(
  rawInput: string
): { valid: true; km: number; formatted: string } | { valid: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Kilometer Awal wajib diisi sesuai angka speedometer kendaraan sebelum memulai perjalanan!',
    };
  }

  const km = parseOdometerKm(trimmed);
  if (km === null || km <= 0) {
    return {
      valid: false,
      error: 'Masukkan angka Kilometer Awal yang valid (lebih dari 0 KM).',
    };
  }

  if (km > 9999999) {
    return {
      valid: false,
      error: 'Angka Kilometer Awal melebihi batas wajar speedometer kendaraan.',
    };
  }

  return {
    valid: true,
    km,
    formatted: formatOdometerKm(km),
  };
}

/**
 * Validates mandatory end odometer input before completing a trip, ensuring endKm >= startKm.
 */
export function validateEndOdometer(
  rawInput: string,
  startKm?: number | null
): { valid: true; km: number; formatted: string; distanceKm?: number } | { valid: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Kilometer Akhir wajib diisi sesuai angka speedometer kendaraan sebelum mengakhiri perjalanan!',
    };
  }

  const km = parseOdometerKm(trimmed);
  if (km === null || km <= 0) {
    return {
      valid: false,
      error: 'Masukkan angka Kilometer Akhir yang valid (lebih dari 0 KM).',
    };
  }

  if (km > 9999999) {
    return {
      valid: false,
      error: 'Angka Kilometer Akhir melebihi batas wajar speedometer kendaraan.',
    };
  }

  if (startKm !== null && startKm !== undefined && km < startKm) {
    return {
      valid: false,
      error: `Kilometer Akhir (${km.toLocaleString('id-ID')} KM) tidak boleh lebih kecil dari Kilometer Awal (${startKm.toLocaleString('id-ID')} KM)!`,
    };
  }

  return {
    valid: true,
    km,
    formatted: formatOdometerKm(km),
    distanceKm: startKm !== null && startKm !== undefined ? km - startKm : undefined,
  };
}

/**
 * Validates mandatory odometer input when a driver logs fuel filling (BBM).
 */
export function validateFuelOdometer(
  rawInput: string
): { valid: true; km: number; formatted: string } | { valid: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Kilometer kendaraan pada saat pengisian bahan bakar wajib diisi sesuai layar speedometer!',
    };
  }

  const km = parseOdometerKm(trimmed);
  if (km === null || km <= 0) {
    return {
      valid: false,
      error: 'Masukkan angka Kilometer saat pengisian BBM yang valid (lebih dari 0 KM).',
    };
  }

  if (km > 9999999) {
    return {
      valid: false,
      error: 'Angka Kilometer melebihi batas wajar speedometer kendaraan.',
    };
  }

  return {
    valid: true,
    km,
    formatted: formatOdometerKm(km),
  };
}

