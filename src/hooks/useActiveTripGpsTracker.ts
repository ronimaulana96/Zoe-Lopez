import { useEffect, useRef } from 'react';
import {
  DriverTripTracking,
  LiveTelemetryPing,
  RequestItem,
  User,
  Vehicle,
} from '../types';
import { findActiveDriverTrip, isDriverUser } from '../utils/userUtils';
import {
  calculateBearing,
  calculateDistanceKm,
  fetchAddressHint,
} from '../utils/geolocation';

interface UseActiveTripGpsTrackerParams {
  currentUser: User | null;
  allRequests: RequestItem[];
  onUpdateTripTracking: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void>;
}

/**
 * Global background real-time GPS & street-address streamer for active driver trips.
 * Mounted once at App root so tracking continues seamlessly across ALL menus
 * (Dashboard, Jadwal Harian, Riwayat Perjalanan, BBM, Absensi) while the app is open.
 */
export function useActiveTripGpsTracker({
  currentUser,
  allRequests,
  onUpdateTripTracking,
}: UseActiveTripGpsTrackerParams): void {
  const activeTrip =
    currentUser && isDriverUser(currentUser)
      ? findActiveDriverTrip(allRequests, currentUser)
      : null;

  const activeTripRef = useRef<RequestItem | null>(activeTrip);
  activeTripRef.current = activeTrip;

  const onUpdateRef = useRef(onUpdateTripTracking);
  onUpdateRef.current = onUpdateTripTracking;

  const lastSentAtRef = useRef<number>(0);
  const lastGeocodedRef = useRef<{
    lat: number;
    lng: number;
    address: string;
    at: number;
  } | null>(null);
  const isSendingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!activeTrip || !navigator.geolocation) return;

    let isCancelled = false;
    let watchId: number | null = null;
    let wakeLockSentinel: any = null;

    // Request Screen Wake Lock so the driver's phone screen & GPS stay active while driving
    const acquireWakeLock = async () => {
      try {
        const navAny = navigator as any;
        if (
          navAny.wakeLock &&
          typeof navAny.wakeLock.request === 'function' &&
          document.visibilityState === 'visible'
        ) {
          wakeLockSentinel = await navAny.wakeLock.request('screen');
        }
      } catch {
        // Ignore if Wake Lock is unsupported or disallowed by browser policy
      }
    };

    acquireWakeLock();

    const getDeviceBatteryPercent = async (): Promise<number | undefined> => {
      try {
        const navAny = navigator as any;
        if (typeof navAny.getBattery === 'function') {
          const bat = await navAny.getBattery();
          if (bat && typeof bat.level === 'number') {
            return Math.round(bat.level * 100);
          }
        }
      } catch {
        // Ignore if Battery API unavailable
      }
      return undefined;
    };

    const processPosition = async (
      position: GeolocationPosition,
      forceSend = false
    ) => {
      if (isCancelled || isSendingRef.current) return;
      const nowMs = Date.now();
      if (!forceSend && nowMs - lastSentAtRef.current < 10000) return;

      const trip = activeTripRef.current;
      if (!trip || trip.details.type !== 'kendaraan') return;
      const kData = trip.details.data;
      const prevTracking = kData.tripTracking;
      if (!prevTracking || prevTracking.status !== 'in_progress') return;

      isSendingRef.current = true;
      lastSentAtRef.current = nowMs;

      try {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracy = Math.round(position.coords.accuracy || 10);
        const nowIso = new Date().toISOString();

        const prevLoc = prevTracking.currentLocation;
        let speedKmh: number | undefined =
          position.coords.speed !== null &&
          position.coords.speed !== undefined &&
          !isNaN(position.coords.speed) &&
          position.coords.speed >= 0
            ? Math.round(position.coords.speed * 3.6)
            : undefined;

        let headingDeg: number | undefined =
          position.coords.heading !== null &&
          position.coords.heading !== undefined &&
          !isNaN(position.coords.heading)
            ? Math.round(position.coords.heading)
            : undefined;

        // Calculate speed & bearing from delta movement when mobile browser omits speed/heading
        if (prevLoc && prevLoc.timestamp) {
          const movedKm = calculateDistanceKm(
            prevLoc.latitude,
            prevLoc.longitude,
            lat,
            lng
          );
          const elapsedHours =
            (nowMs - new Date(prevLoc.timestamp).getTime()) / 3600000;

          if (movedKm >= 0.015) {
            if (headingDeg === undefined) {
              headingDeg = calculateBearing(
                prevLoc.latitude,
                prevLoc.longitude,
                lat,
                lng
              );
            }
            if (speedKmh === undefined && elapsedHours > 0) {
              const estSpeed = Math.round(movedKm / elapsedHours);
              speedKmh = Math.min(140, Math.max(0, estSpeed));
            }
          } else {
            if (speedKmh === undefined) speedKmh = 0;
            if (headingDeg === undefined) headingDeg = prevLoc.headingDeg ?? 0;
          }
        } else {
          if (speedKmh === undefined) speedKmh = 0;
          if (headingDeg === undefined) headingDeg = 0;
        }

        // Resolve live street address when moved >= 35 meters or every 45s if address not cached yet
        let addressHint =
          lastGeocodedRef.current?.address ||
          prevLoc?.addressHint ||
          prevTracking.startLocation?.addressHint;

        const distFromLastGeocodeMeters = lastGeocodedRef.current
          ? calculateDistanceKm(
              lastGeocodedRef.current.lat,
              lastGeocodedRef.current.lng,
              lat,
              lng
            ) * 1000
          : Infinity;

        const shouldReverseGeocode =
          !lastGeocodedRef.current ||
          (distFromLastGeocodeMeters >= 35 &&
            nowMs - lastGeocodedRef.current.at >= 15000) ||
          nowMs - lastGeocodedRef.current.at >= 60000;

        if (shouldReverseGeocode) {
          const resolvedAddress = await fetchAddressHint(lat, lng);
          if (resolvedAddress) {
            addressHint = resolvedAddress;
            lastGeocodedRef.current = {
              lat,
              lng,
              address: resolvedAddress,
              at: nowMs,
            };
          }
        }

        const batteryLevel = await getDeviceBatteryPercent();

        const ping: LiveTelemetryPing = {
          latitude: lat,
          longitude: lng,
          speedKmh,
          headingDeg,
          accuracy,
          altitude: position.coords.altitude
            ? Math.round(position.coords.altitude)
            : undefined,
          timestamp: nowIso,
          ...(batteryLevel !== undefined ? { batteryLevel } : {}),
          movementStatus: speedKmh && speedKmh >= 4 ? 'moving' : 'idle',
          addressHint,
          trafficStatus:
            speedKmh && speedKmh >= 45
              ? 'Lancar'
              : speedKmh && speedKmh >= 10
              ? 'Padat Merayap'
              : 'Berhenti / Pelan',
        };

        const prevHistory = prevTracking.routeHistory || [];
        const lastHist = prevHistory[prevHistory.length - 1];
        const movedFromLastHistMeters = lastHist
          ? calculateDistanceKm(
              lastHist.latitude,
              lastHist.longitude,
              lat,
              lng
            ) * 1000
          : Infinity;

        const nextRouteHistory =
          movedFromLastHistMeters >= 15 || prevHistory.length === 0
            ? [...prevHistory.slice(-59), ping]
            : [...prevHistory.slice(0, -1), ping];

        if (!isCancelled) {
          await onUpdateRef.current(
            trip.id,
            {
              ...prevTracking,
              status: 'in_progress',
              currentLocation: ping,
              lastPingAt: nowIso,
              routeHistory: nextRouteHistory,
            },
            kData.vehicleId,
            'Sedang Digunakan'
          );
        }
      } catch (err) {
        console.warn('Live GPS ping update skipped:', err);
      } finally {
        isSendingRef.current = false;
      }
    };

    const pollOnce = (force = false) => {
      if (!navigator.geolocation || isCancelled) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          processPosition(pos, force);
        },
        () => {
          // Fallback to fused network/Wi-Fi/cell location if satellite lock times out
          navigator.geolocation.getCurrentPosition(
            (posFallback) => {
              processPosition(posFallback, force);
            },
            () => {
              // Silent ignore if permission denied
            },
            {
              enableHighAccuracy: false,
              maximumAge: 15000,
              timeout: 6000,
            }
          );
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 8000,
        }
      );
    };

    // 1. Immediate ping when active trip tracker mounts
    pollOnce(true);

    // 2. Continuous OS GPS watcher
    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          processPosition(pos, false);
        },
        () => {
          // Handled by periodic poll fallback below
        },
        {
          enableHighAccuracy: true,
          maximumAge: 4000,
          timeout: 12000,
        }
      );
    } catch {
      // Ignore if watchPosition throws synchronously
    }

    // 3. Periodic 14-second heartbeat poll so mobile browsers never stall
    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pollOnce(false);
      }
    }, 14000);

    // 4. Instant refresh & WakeLock re-acquisition when driver returns to browser tab
    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        acquireWakeLock();
        pollOnce(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);

    return () => {
      isCancelled = true;
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('online', handleVisibilityOrOnline);
      if (wakeLockSentinel && typeof wakeLockSentinel.release === 'function') {
        wakeLockSentinel.release().catch(() => {});
      }
    };
  }, [activeTrip?.id]);
}
