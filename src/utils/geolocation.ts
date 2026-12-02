import { TripLocationLog } from '../types';

// Default Factory GPS Coordinates (PT SEIKOU SEAT COVER - Jl. Kopo Katapang KM. 11,2 No. 90, Cilampeni, Kec. Katapang, Kab. Bandung, Jawa Barat 40971)
export const DEFAULT_FACTORY_COORDINATES = {
  latitude: -6.989468,
  longitude: 107.556894,
  addressHint:
    'PT Seikou Seat Cover, Jl. Kopo Katapang KM. 11,2 No. 90, Cilampeni, Katapang, Kab. Bandung 40971',
};

// Destination Sample Coordinates (Bandung Raya / Karawang Area)
export const DEFAULT_DESTINATION_COORDINATES = {
  latitude: -6.321854,
  longitude: 107.319521,
  addressHint:
    'Pabrik Mitra Perakitan OEM, Kawasan Industri KIIC, Karawang Timur',
};

/**
 * Attempts reverse geocoding using OpenStreetMap Nominatim with a fast timeout.
 * Falls back gracefully to coordinate description if offline or rate-limited.
 */
export async function fetchAddressHint(lat: number, lng: number): Promise<string> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17&addressdetails=1`,
      {
        signal: controller.signal,
        headers: {
          'Accept-Language': 'id,en',
        },
      }
    );
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data && data.display_name) {
        const parts = data.display_name
          .split(',')
          .slice(0, 4)
          .map((s: string) => s.trim())
          .filter(Boolean);
        if (parts.length > 0) {
          return parts.join(', ');
        }
      }
    }
  } catch {
    // Graceful fallback if offline or request aborted
  }

  return `Koordinat GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function getBrowserPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Captures real-time GPS coordinates via HTML5 Geolocation API silently.
 * Tries high-accuracy GPS first, then falls back to network/fused location
 * before falling back to factory coordinates if permission is denied.
 */
export async function captureCurrentGpsPosition(
  user: { name: string; nik?: string },
  extras?: {
    odometerKm?: string;
    note?: string;
    forceFallback?: boolean;
    isDestination?: boolean;
  }
): Promise<TripLocationLog> {
  const timestamp = new Date().toISOString();

  const fallbackCoords = extras?.isDestination
    ? DEFAULT_DESTINATION_COORDINATES
    : DEFAULT_FACTORY_COORDINATES;

  if (extras?.forceFallback || !navigator.geolocation) {
    const mapsUrl = `https://www.google.com/maps?q=${fallbackCoords.latitude},${fallbackCoords.longitude}`;
    return {
      latitude: fallbackCoords.latitude,
      longitude: fallbackCoords.longitude,
      accuracy: 12,
      timestamp,
      capturedBy: user.name,
      capturedByNik: user.nik,
      mapsUrl,
      addressHint: fallbackCoords.addressHint,
      odometerKm: extras?.odometerKm,
      note: extras?.note,
    };
  }

  try {
    let position: GeolocationPosition;
    try {
      position = await getBrowserPositionOnce({
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 5000,
      });
    } catch {
      // Retry with fast network/fused positioning if satellite lock timed out indoors/in-cabin
      position = await getBrowserPositionOnce({
        enableHighAccuracy: false,
        timeout: 4500,
        maximumAge: 30000,
      });
    }

    const latitude = Number(position.coords.latitude.toFixed(6));
    const longitude = Number(position.coords.longitude.toFixed(6));
    const accuracy = Math.round(position.coords.accuracy || 10);
    const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
    const addressHint = await fetchAddressHint(latitude, longitude);

    return {
      latitude,
      longitude,
      accuracy,
      timestamp,
      capturedBy: user.name,
      capturedByNik: user.nik,
      mapsUrl,
      addressHint,
      odometerKm: extras?.odometerKm,
      note: extras?.note,
    };
  } catch {
    const mapsUrl = `https://www.google.com/maps?q=${fallbackCoords.latitude},${fallbackCoords.longitude}`;
    return {
      latitude: fallbackCoords.latitude,
      longitude: fallbackCoords.longitude,
      accuracy: 15,
      timestamp,
      capturedBy: user.name,
      capturedByNik: user.nik,
      mapsUrl,
      addressHint: `${fallbackCoords.addressHint} (Izin GPS Browser Belum Aktif)`,
      odometerKm: extras?.odometerKm,
      note: extras?.note,
    };
  }
}

/**
 * Route waypoints from PT Seikou Seat Cover (Kab. Bandung) to Karawang Timur OEM
 */
export const HIGHWAY_ROUTE_BANDUNG_KARAWANG = [
  { lat: -6.989468, lng: 107.556894, label: 'Pabrik PT Seikou Seat Cover (Jl. Kopo Katapang KM 11.2, Cilampeni)' },
  { lat: -6.964120, lng: 107.545100, label: 'Gerbang Tol Soreang - Soroja' },
  { lat: -6.938800, lng: 107.567400, label: 'Tol Pasir Koja KM 135' },
  { lat: -6.892300, lng: 107.534200, label: 'Tol Padaleunyi KM 125 (Cimahi/Padalarang)' },
  { lat: -6.839500, lng: 107.491200, label: 'Tol Cipularang KM 116 (Padalarang Barat)' },
  { lat: -6.742000, lng: 107.408000, label: 'Tol Cipularang KM 99 (Darangdan)' },
  { lat: -6.654200, lng: 107.436100, label: 'Rest Area KM 88 Tol Cipularang' },
  { lat: -6.521800, lng: 107.441000, label: 'Simpang Susun Dawuan - Cikampek' },
  { lat: -6.378900, lng: 107.348200, label: 'Exit Tol Karawang Timur KM 54' },
  { lat: -6.321854, lng: 107.319521, label: 'Kawasan Industri KIIC Karawang (Mitra OEM)' },
];

/**
 * Calculate distance in kilometers using Haversine formula
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculate bearing/heading angle in degrees (0-360)
 */
export function calculateBearing(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const y =
    Math.sin((lon2 - lon1) * (Math.PI / 180)) *
    Math.cos(lat2 * (Math.PI / 180));
  const x =
    Math.cos(lat1 * (Math.PI / 180)) * Math.sin(lat2 * (Math.PI / 180)) -
    Math.sin(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.cos((lon2 - lon1) * (Math.PI / 180));
  const theta = Math.atan2(y, x);
  return Math.round(((theta * 180) / Math.PI + 360) % 360);
}

export function formatCompassDirection(deg?: number): string {
  if (deg === undefined || deg === null || isNaN(deg)) return 'Utara';
  const normalized = ((deg % 360) + 360) % 360;
  const dirs = [
    'Utara',
    'Timur Laut',
    'Timur',
    'Tenggara',
    'Selatan',
    'Barat Daya',
    'Barat',
    'Barat Laut',
  ];
  return dirs[Math.round(normalized / 45) % 8];
}

/**
 * Generates an interpolated waypoint along the route
 */
export function getRouteWaypointAtPercent(percent: number) {
  const points = HIGHWAY_ROUTE_BANDUNG_KARAWANG;
  const clamped = Math.max(0, Math.min(100, percent));
  const indexFloat = (clamped / 100) * (points.length - 1);
  const baseIndex = Math.floor(indexFloat);
  const nextIndex = Math.min(points.length - 1, baseIndex + 1);
  const fraction = indexFloat - baseIndex;

  const p1 = points[baseIndex];
  const p2 = points[nextIndex];

  const lat = p1.lat + (p2.lat - p1.lat) * fraction;
  const lng = p1.lng + (p2.lng - p1.lng) * fraction;
  const heading = calculateBearing(p1.lat, p1.lng, p2.lat, p2.lng);

  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    headingDeg: heading,
    label: fraction > 0.5 ? p2.label : p1.label,
  };
}
