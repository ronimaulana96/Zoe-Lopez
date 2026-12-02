import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  User, 
  RequestItem, 
  Vehicle, 
  LiveTelemetryPing,
  DriverTripTracking
} from '../types';
import {
  DEFAULT_FACTORY_COORDINATES,
  DEFAULT_DESTINATION_COORDINATES,
  HIGHWAY_ROUTE_BANDUNG_KARAWANG,
  formatCompassDirection,
  getRouteWaypointAtPercent,
} from '../utils/geolocation';
import { formatOdometerKm, getEndOdometerKm, getStartOdometerKm } from '../utils/odometer';
import { 
  Car, 
  MapPin, 
  Navigation, 
  Phone, 
  MessageSquare, 
  ExternalLink, 
  Radio, 
  ShieldCheck, 
  RefreshCw, 
  Play, 
  Pause, 
  RotateCcw, 
  Clock, 
  Activity, 
  Compass, 
  Battery, 
  Zap, 
  CheckCircle2, 
  AlertTriangle, 
  Sliders, 
  Layers, 
  Search,
  Eye,
  Info
} from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface DriverMonitoringViewProps {
  currentUser: User;
  allRequests: RequestItem[];
  allVehicles: Vehicle[];
  allUsers: User[];
  onUpdateTripTracking: (
    requestId: string,
    tracking: DriverTripTracking,
    vehicleId?: string,
    newVehicleStatus?: Vehicle['status']
  ) => Promise<void>;
  onOpenRequestDetail: (request: RequestItem) => void;
  onNavigateToTab?: (tabId: string) => void;
}

export const DriverMonitoringView: React.FC<DriverMonitoringViewProps> = ({
  currentUser,
  allRequests,
  allVehicles,
  allUsers,
  onUpdateTripTracking,
  onOpenRequestDetail,
  onNavigateToTab,
}) => {
  // Map Container Ref
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  // States
  const [selectedTripId, setSelectedTripId] = useState<string | null>(() => {
    const active = allRequests.find(r => r.category === 'kendaraan' && r.details.type === 'kendaraan' && r.details.data.tripTracking?.status === 'in_progress');
    if (active) return active.id;
    const anyVeh = allRequests.find(r => r.category === 'kendaraan');
    return anyVeh?.id || null;
  });
  const [mapTileStyle, setMapTileStyle] = useState<'streets' | 'satellite'>('streets');
  const [autoFollow, setAutoFollow] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterFleet, setFilterFleet] = useState<'all' | 'in_progress' | 'ready'>('all');
  
  // Real-time Simulation Engine State (For live demonstration of vehicle movement)
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simPercent, setSimPercent] = useState<number>(35); // 35% on Tol Cipularang
  const [simSpeedMultiplier, setSimSpeedMultiplier] = useState<number>(1);
  const [lastHeartbeat, setLastHeartbeat] = useState<Date>(new Date());

  // Filter approved vehicle requests
  const vehicleRequests = useMemo(() => {
    return allRequests.filter((r) => {
      if (r.category !== 'kendaraan' || r.details.type !== 'kendaraan') return false;
      const isApproved = r.status === 'approved' || r.details.data.vehicleApprovalStatus === 'approved';
      return isApproved;
    });
  }, [allRequests]);

  // Active trips on the road
  const activeTrips = useMemo(() => {
    return vehicleRequests.filter((r) => {
      if (r.details.type !== 'kendaraan') return false;
      return r.details.data.tripTracking?.status === 'in_progress';
    });
  }, [vehicleRequests]);

  // Scheduled / ready trips
  const readyTrips = useMemo(() => {
    return vehicleRequests.filter((r) => {
      if (r.details.type !== 'kendaraan') return false;
      return !r.details.data.tripTracking || r.details.data.tripTracking.status === 'not_started';
    });
  }, [vehicleRequests]);

  // Currently focused trip
  const selectedTrip = useMemo(() => {
    return vehicleRequests.find((r) => r.id === selectedTripId) || activeTrips[0] || null;
  }, [vehicleRequests, selectedTripId, activeTrips]);

  // Keep references to prevent state-in-render loops during simulation
  const simPercentRef = useRef<number>(simPercent);
  simPercentRef.current = simPercent;

  const selectedTripRef = useRef<RequestItem | null>(selectedTrip);
  selectedTripRef.current = selectedTrip;

  const onUpdateTripTrackingRef = useRef(onUpdateTripTracking);
  onUpdateTripTrackingRef.current = onUpdateTripTracking;

  // Heartbeat timer for live ping freshness
  useEffect(() => {
    const interval = setInterval(() => {
      setLastHeartbeat(new Date());
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // =========================================================================
  // REAL-TIME ROAD SIMULATION LOOP (Advance vehicle coordinate along highway)
  // Safe: Calls onUpdateTripTracking outside of any setState updater / render
  // =========================================================================
  useEffect(() => {
    if (!isSimulating) return;

    const interval = setInterval(() => {
      const currentTrip = selectedTripRef.current;
      if (!currentTrip || currentTrip.details.type !== 'kendaraan') return;

      const current = simPercentRef.current;
      const next = current + (0.8 * simSpeedMultiplier);

      if (next >= 100) {
        setIsSimulating(false);
        setSimPercent(100);
        return;
      }

      setSimPercent(next);

      // Generate interpolated coordinate
      const wp = getRouteWaypointAtPercent(next);
      const randomSpeed = Math.floor(65 + Math.random() * 18); // 65-83 km/h
      const trafficStatus = randomSpeed > 55 ? 'Lancar' : 'Padat Merayap';

      const newPing: LiveTelemetryPing = {
        latitude: wp.latitude,
        longitude: wp.longitude,
        speedKmh: randomSpeed,
        headingDeg: wp.headingDeg,
        accuracy: 5 + Math.floor(Math.random() * 4),
        altitude: 400 + Math.floor(Math.random() * 50),
        timestamp: new Date().toISOString(),
        batteryLevel: Math.max(20, 92 - Math.floor(next / 2)),
        movementStatus: 'moving',
        addressHint: wp.label,
        trafficStatus,
        odometerKm: `45.${180 + Math.floor(next * 0.9)} KM`,
      };

      const existingTracking = currentTrip.details.data.tripTracking;
      const currentRoute = existingTracking?.routeHistory || [];
      
      const updatedTracking: DriverTripTracking = {
        ...existingTracking,
        status: 'in_progress',
        currentLocation: newPing,
        lastPingAt: newPing.timestamp,
        routeHistory: [...currentRoute.slice(-30), newPing],
      };

      // Safely update tracking in Firestore & LocalState asynchronously
      onUpdateTripTrackingRef.current(
        currentTrip.id,
        updatedTracking,
        currentTrip.details.data.vehicleId,
        'Sedang Digunakan'
      ).catch(console.error);
    }, 2500);

    return () => clearInterval(interval);
  }, [isSimulating, simSpeedMultiplier]);

  // =========================================================================
  // LEAFLET MAP INITIALIZATION & TILE CONFIGURATION
  // =========================================================================
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Center map on highway corridor Bandung - Karawang
    const map = L.map(mapContainerRef.current, {
      center: [-6.75, 107.45],
      zoom: 9,
      zoomControl: false,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    // Free open tile layer without API Key requirement
    const initialTileUrl = mapTileStyle === 'satellite'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    const tileLayer = L.tileLayer(initialTileUrl, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });
    tileLayer.addTo(map);

    const routeLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    routeLayerRef.current = routeLayer;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Switch Tile Style (Streets vs Satellite) without API key
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) {
        mapInstanceRef.current?.removeLayer(layer);
      }
    });

    const tileUrl = mapTileStyle === 'satellite'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

    const newTile = L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });
    newTile.addTo(mapInstanceRef.current);
  }, [mapTileStyle]);

  // =========================================================================
  // PLOT VEHICLES, FACTORY, DESTINATION & REAL-TIME ROUTE
  // =========================================================================
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current || !routeLayerRef.current) return;

    const markersLayer = markersLayerRef.current;
    const routeLayer = routeLayerRef.current;
    markersLayer.clearLayers();
    routeLayer.clearLayers();

    // 1. Draw Factory Landmark (PT Seikou Seat Cover, Kab. Bandung)
    const factoryIcon = L.divIcon({
      className: 'factory-marker',
      html: `
        <div class="relative flex items-center justify-center">
          <div class="w-10 h-10 rounded-2xl bg-[#0B2545] border-2 border-white shadow-xl flex items-center justify-center text-white font-bold">
            <svg class="w-5 h-5 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 21h18M3 7v14M21 7v14M6 11h3M6 15h3M15 11h3M15 15h3M9 3v4M15 3v4"/>
            </svg>
          </div>
          <span class="absolute -bottom-5 px-2 py-0.5 rounded-full bg-[#0B2545] text-white text-[9px] font-bold border border-blue-800 shadow-md whitespace-nowrap">
            Pabrik PT Seikou
          </span>
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    const factoryMarker = L.marker([DEFAULT_FACTORY_COORDINATES.latitude, DEFAULT_FACTORY_COORDINATES.longitude], {
      icon: factoryIcon,
    }).bindPopup(`
      <div class="text-xs p-1.5 font-sans min-w-[220px]">
        <div class="flex items-center gap-1.5 mb-1">
          <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
          <strong class="text-[#0B2545] font-bold text-[12px]">PT SEIKOU SEAT COVER</strong>
        </div>
        <p class="text-slate-500 text-[10px] leading-tight mb-1.5">Pusat Pabrik Manufaktur Cover Jok Mobil</p>
        <div class="text-slate-700 text-[10px] leading-snug font-medium bg-slate-50 p-1.5 rounded border border-slate-200 mb-1">
          Jl. Kopo Katapang KM. 11,2 No. 90, Cilampeni, Kec. Katapang, Kab. Bandung 40971
        </div>
        <div class="text-[9px] text-slate-500 font-mono">GPS: -6.989468, 107.556894</div>
      </div>
    `);
    markersLayer.addLayer(factoryMarker);

    // 2. Draw Destination Landmark (Karawang Timur KIIC OEM)
    const destIcon = L.divIcon({
      className: 'dest-marker',
      html: `
        <div class="relative flex items-center justify-center">
          <div class="w-9 h-9 rounded-2xl bg-rose-600 border-2 border-white shadow-xl flex items-center justify-center text-white font-bold">
            <svg class="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>
            </svg>
          </div>
          <span class="absolute -bottom-5 px-2 py-0.5 rounded-full bg-rose-700 text-white text-[9px] font-bold border border-rose-800 shadow-md whitespace-nowrap">
            Tujuan: Karawang KIIC
          </span>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    const destMarker = L.marker([DEFAULT_DESTINATION_COORDINATES.latitude, DEFAULT_DESTINATION_COORDINATES.longitude], {
      icon: destIcon,
    }).bindPopup(`
      <div class="text-xs p-1 font-sans">
        <strong class="text-rose-700 block font-bold">Pabrik Perakitan OEM Mitra</strong>
        <span class="text-slate-500 text-[10px]">Kawasan Industri KIIC Karawang Timur</span>
      </div>
    `);
    markersLayer.addLayer(destMarker);

    // 3. Draw Route Corridor Polyline (Highway Path)
    const routeLatLngs = HIGHWAY_ROUTE_BANDUNG_KARAWANG.map((p) => [p.lat, p.lng] as [number, number]);
    const routeLine = L.polyline(routeLatLngs, {
      color: '#0284c7',
      weight: 4,
      opacity: 0.65,
      dashArray: '8, 8',
      lineCap: 'round',
    });
    routeLayer.addLayer(routeLine);

    // 4. Plot Each Vehicle / Driver (Active on road)
    vehicleRequests.forEach((req) => {
      if (req.details.type !== 'kendaraan') return;
      const d = req.details.data;
      const tracking = d.tripTracking;
      const isSelected = req.id === selectedTripId;
      const isActive = tracking?.status === 'in_progress';

      // Determine vehicle coordinates
      let lat = DEFAULT_FACTORY_COORDINATES.latitude;
      let lng = DEFAULT_FACTORY_COORDINATES.longitude;
      let speed = 0;
      let heading = 0;

      if (isActive && tracking?.currentLocation) {
        lat = tracking.currentLocation.latitude;
        lng = tracking.currentLocation.longitude;
        speed = tracking.currentLocation.speedKmh || 0;
        heading = tracking.currentLocation.headingDeg || 0;
      } else if (tracking?.status === 'completed' && tracking?.completeLocation) {
        lat = tracking.completeLocation.latitude;
        lng = tracking.completeLocation.longitude;
      } else if (tracking?.startLocation) {
        lat = tracking.startLocation.latitude;
        lng = tracking.startLocation.longitude;
      }

      // Draw breadcrumb historical trail if exists
      if (isActive && tracking?.routeHistory && tracking.routeHistory.length > 1) {
        const historyLatLngs = tracking.routeHistory.map((h) => [h.latitude, h.longitude] as [number, number]);
        const trailLine = L.polyline(historyLatLngs, {
          color: '#10b981',
          weight: 5,
          opacity: 0.85,
        });
        routeLayer.addLayer(trailLine);
      }

      // Custom Car Radar Marker
      const carMarkerIcon = L.divIcon({
        className: 'car-radar-marker',
        html: `
          <div class="relative flex items-center justify-center group cursor-pointer">
            ${isActive ? `
              <div class="absolute w-12 h-12 rounded-full bg-emerald-500/30 animate-ping pointer-events-none"></div>
              <div class="absolute w-8 h-8 rounded-full bg-emerald-400/40 animate-pulse pointer-events-none"></div>
            ` : ''}
            <div 
              style="transform: rotate(${heading}deg)" 
              class="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold shadow-xl transition-all border-2 ${
                isSelected 
                  ? 'bg-emerald-600 border-white ring-4 ring-emerald-300' 
                  : isActive 
                  ? 'bg-[#0B2545] border-white' 
                  : 'bg-slate-700 border-slate-300'
              }"
            >
              <svg class="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>
                <circle cx="7" cy="17" r="2"/>
                <path d="M9 17h6"/>
                <circle cx="17" cy="17" r="2"/>
              </svg>
            </div>
            <div class="absolute -bottom-6 px-2 py-0.5 rounded-md bg-[#0B2545] text-white text-[9px] font-bold border border-blue-800 shadow-md whitespace-nowrap flex items-center space-x-1">
              <span>${d.plateNumber}</span>
              ${isActive ? `<span class="text-emerald-300">• ${speed} km/h</span>` : ''}
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const carMarker = L.marker([lat, lng], { icon: carMarkerIcon });

      carMarker.on('click', () => {
        setSelectedTripId(req.id);
      });

      carMarker.bindPopup(`
        <div class="p-1 font-sans text-xs space-y-1.5 min-w-[190px]">
          <div class="flex items-center justify-between border-b pb-1">
            <strong class="text-[#0B2545] font-bold">${d.vehicleName}</strong>
            <span class="font-mono text-[10px] bg-slate-100 px-1 py-0.2 rounded font-bold">${d.plateNumber}</span>
          </div>
          <div class="text-slate-600 text-[11px]">
            <div>Driver: <strong>${d.driverName || 'Driver Kantor'}</strong></div>
            <div>Tujuan: <strong>${d.destination}</strong></div>
            ${isActive ? `
              <div class="mt-1 pt-1 border-t text-emerald-700 font-bold flex items-center justify-between">
                <span>Kecepatan:</span>
                <span class="font-mono">${speed} KM/JAM</span>
              </div>
            ` : ''}
          </div>
        </div>
      `);

      markersLayer.addLayer(carMarker);
    });
  }, [vehicleRequests, selectedTripId, mapTileStyle]);

  // Automatically pan map smoothly as selected active vehicle streams new GPS pings
  const selectedLat =
    selectedTrip?.details.type === 'kendaraan'
      ? selectedTrip.details.data.tripTracking?.currentLocation?.latitude
      : undefined;
  const selectedLng =
    selectedTrip?.details.type === 'kendaraan'
      ? selectedTrip.details.data.tripTracking?.currentLocation?.longitude
      : undefined;

  useEffect(() => {
    if (
      !autoFollow ||
      !mapInstanceRef.current ||
      selectedLat === undefined ||
      selectedLng === undefined
    ) {
      return;
    }
    mapInstanceRef.current.panTo([selectedLat, selectedLng], {
      animate: true,
      duration: 0.8,
    });
  }, [autoFollow, selectedLat, selectedLng, selectedTrip?.id]);

  // Recenter map on selected vehicle
  const handleRecenterOnVehicle = () => {
    if (!mapInstanceRef.current || !selectedTrip || selectedTrip.details.type !== 'kendaraan') return;
    const tracking = selectedTrip.details.data.tripTracking;
    const lat = tracking?.currentLocation?.latitude ?? tracking?.startLocation?.latitude ?? DEFAULT_FACTORY_COORDINATES.latitude;
    const lng = tracking?.currentLocation?.longitude ?? tracking?.startLocation?.longitude ?? DEFAULT_FACTORY_COORDINATES.longitude;
    mapInstanceRef.current.flyTo([lat, lng], 14, { duration: 1.2 });
  };

  // Zoom to view entire corridor (Bandung - Karawang)
  const handleFitEntireCorridor = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([-6.65, 107.45], 9, { duration: 1 });
  };

  // Driver phone lookup
  const getDriverPhone = (driverName?: string) => {
    if (!driverName) return '0812-7788-9900';
    const found = allUsers.find((u) => u.name.toLowerCase().includes(driverName.toLowerCase()));
    return found?.phone || '0812-7788-9900';
  };

  const cleanPhoneNumber = (phone: string) => {
    return phone.replace(/[^0-9]/g, '');
  };

  // Filtered trips for list
  const filteredList = useMemo(() => {
    return vehicleRequests.filter((r) => {
      if (r.details.type !== 'kendaraan') return false;
      const d = r.details.data;
      const status = d.tripTracking?.status || 'not_started';

      if (filterFleet === 'in_progress' && status !== 'in_progress') return false;
      if (filterFleet === 'ready' && status !== 'not_started') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          d.driverName?.toLowerCase().includes(q) ||
          d.vehicleName.toLowerCase().includes(q) ||
          d.plateNumber.toLowerCase().includes(q) ||
          d.destination.toLowerCase().includes(q) ||
          r.userName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [vehicleRequests, filterFleet, searchQuery]);

  return (
    <div className="space-y-6">
      
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & TELEMETRY PULSE BAR                                      */}
      {/* ========================================================================= */}
      <div className="p-6 rounded-3xl bg-linear-to-r from-[#0B2545] via-[#113867] to-[#1a4a82] text-white shadow-lg relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none">
          <Navigation className="w-64 h-64 text-white" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>LIVE GPS RADAR AKTIF</span>
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-sky-200 border border-sky-400/30 flex items-center space-x-1">
                <Radio className="w-3.5 h-3.5 text-sky-300" />
                <span>Google Sheets &amp; Drive Live Sync</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Monitoring Driver & Armada Realtime
            </h1>
            <p className="text-xs text-blue-100/90 max-w-2xl leading-relaxed">
              Pelacakan posisi satelit GPS, kecepatan nyata di jalan raya, telemetri sensor, dan rute operasional mobil dinas PT Seikou Seat Cover secara langsung.
            </p>
          </div>

          {/* Quick Header Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setLastHeartbeat(new Date());
                handleRecenterOnVehicle();
              }}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all border border-white/20 flex items-center space-x-1.5 cursor-pointer backdrop-blur-xs"
              title="Perbarui Sinyal Satelit"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-300 animate-spin" />
              <span>Sinkron Satelit</span>
            </button>

            {onNavigateToTab && (
              <button
                onClick={() => onNavigateToTab('penggunaan-mobil')}
                className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-all shadow-md flex items-center space-x-1.5 cursor-pointer"
              >
                <Car className="w-3.5 h-3.5" />
                <span>Tugas Driver (Mulai/Selesai)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. STATISTIC KPI SUMMARY CARDS                                           */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* Active In Transit */}
        <div className="p-4 rounded-2xl bg-white border border-emerald-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Driver di Jalan</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-emerald-700">{activeTrips.length}</span>
            <span className="text-xs text-slate-500 font-semibold">Armada Bergerak</span>
          </div>
          <div className="text-[10px] text-emerald-700 mt-1 font-medium flex items-center space-x-1">
            <Activity className="w-3 h-3 text-emerald-600" />
            <span>Sinyal GPS Terkoneksi</span>
          </div>
        </div>

        {/* Ready at Factory */}
        <div className="p-4 rounded-2xl bg-white border border-blue-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Standby Pabrik</span>
            <Car className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-[#0B2545]">{readyTrips.length}</span>
            <span className="text-xs text-slate-500 font-semibold">Tugas Siap Jalan</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Parkiran Kab. Bandung</div>
        </div>

        {/* Current Speed */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Kecepatan Armada</span>
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-[#0B2545]">
              {selectedTrip?.details.type === 'kendaraan'
                ? selectedTrip.details.data.tripTracking?.currentLocation?.speedKmh ?? 0
                : 0}
            </span>
            <span className="text-xs text-slate-500 font-semibold">KM / JAM</span>
          </div>
          <div className="text-[10px] text-emerald-700 mt-1 font-semibold">
            {selectedTrip?.details.type === 'kendaraan' &&
            selectedTrip.details.data.tripTracking?.currentLocation?.trafficStatus
              ? `Status: ${selectedTrip.details.data.tripTracking.currentLocation.trafficStatus}`
              : 'Menunggu pergerakan GPS'}
          </div>
        </div>

        {/* Total Fleet Status */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Armada Pabrik</span>
            <ShieldCheck className="w-4 h-4 text-blue-700" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-black text-[#0B2545]">{allVehicles.length}</span>
            <span className="text-xs text-slate-500 font-semibold">Unit Kendaraan</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Toyota, Daihatsu & Isuzu</div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. MAIN LIVE RADAR MAP & CONTROL CONSOLE                                 */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* LEFT / CENTER: INTERACTIVE LEAFLET RADAR MAP (2 COLS) */}
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white border border-slate-200/90 rounded-3xl p-4 shadow-sm space-y-3">
            
            {/* Map Top Bar Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-xl bg-blue-50 text-blue-900 border border-blue-200">
                  <Compass className="w-4 h-4 text-blue-700" />
                </div>
                <div>
                  <h3 className="font-bold text-xs text-[#0B2545]">Peta Jalur Operasional Satelit</h3>
                  <p className="text-[10px] text-slate-500">
                    Koridor Bandung Raya - Tol Cipularang - Kawasan Industri KIIC Karawang
                  </p>
                </div>
              </div>

              {/* Map View & Layer Toggles */}
              <div className="flex items-center space-x-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMapTileStyle(mapTileStyle === 'streets' ? 'satellite' : 'streets')}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition-all cursor-pointer flex items-center space-x-1 ${
                    mapTileStyle === 'satellite'
                      ? 'bg-[#0B2545] text-white border-[#0B2545]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{mapTileStyle === 'satellite' ? 'Mode Citra Satelit' : 'Mode Peta Jalan'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoFollow((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition-all cursor-pointer ${
                    autoFollow
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Geser peta otomatis mengikuti pergerakan GPS mobil"
                >
                  {autoFollow ? 'Ikuti Otomatis: ON' : 'Ikuti Otomatis: OFF'}
                </button>

                <button
                  type="button"
                  onClick={handleRecenterOnVehicle}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-colors cursor-pointer"
                  title="Fokus ke Mobil Terpilih"
                >
                  Fokus Armada
                </button>

                <button
                  type="button"
                  onClick={handleFitEntireCorridor}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-colors cursor-pointer"
                  title="Lihat Seluruh Jalur Tol"
                >
                  Lihat Semua
                </button>
              </div>
            </div>

            {/* LEAFLET MAP CONTAINER */}
            <div className="relative w-full h-[440px] sm:h-[500px] rounded-2xl overflow-hidden border border-slate-200 shadow-inner z-0">
              <div ref={mapContainerRef} className="w-full h-full" />

              {/* Live Overlay Badge on Top Left of Map */}
              <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-md px-3 py-2 rounded-2xl shadow-lg border border-slate-200/80 text-xs space-y-1">
                {(() => {
                  const lastIso =
                    selectedTrip?.details.type === 'kendaraan'
                      ? selectedTrip.details.data.tripTracking?.lastPingAt ||
                        selectedTrip.details.data.tripTracking?.currentLocation?.timestamp
                      : undefined;
                  const ageSec = lastIso
                    ? Math.max(0, Math.floor((lastHeartbeat.getTime() - new Date(lastIso).getTime()) / 1000))
                    : null;
                  const isFresh = ageSec !== null && ageSec <= 45;
                  return (
                    <>
                      <div className="flex items-center space-x-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            isFresh ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'
                          }`}
                        />
                        <strong className="text-[#0B2545] text-[11px] font-bold">
                          {isFresh ? 'SINYAL GPS LIVE AKTIF' : 'MENUNGGU UPDATE HP DRIVER'}
                        </strong>
                      </div>
                      <div className="text-[10px] text-slate-600 font-mono">
                        {lastIso && ageSec !== null
                          ? ageSec < 60
                            ? `Ping GPS terakhir: ${ageSec} dtk lalu`
                            : `Ping GPS terakhir: ${Math.floor(ageSec / 60)} mnt lalu`
                          : 'Belum ada ping GPS masuk'}
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Map Legend Overlay on Bottom Left */}
              <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-md px-3 py-2 rounded-2xl shadow-lg border border-slate-200/80 text-[10px] space-y-1 hidden sm:block">
                <div className="font-bold text-slate-800 text-[11px] mb-1">Legenda Peta:</div>
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-[#0B2545] border border-white shrink-0" />
                  <span className="text-slate-600">Pusat Pabrik PT Seikou (Kab. Bandung)</span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-600 border border-white shrink-0" />
                  <span className="text-slate-600">Mobil Bergerak Aktif (Live GPS)</span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-rose-600 border border-white shrink-0" />
                  <span className="text-slate-600">Titik Tujuan (Kawasan Industri KIIC)</span>
                </div>
              </div>
            </div>

            {/* SIMULATOR CONTROLLER BAR (Allows Admin / Evaluator to simulate movement) */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center space-x-2.5">
                <div className="p-1.5 rounded-xl bg-amber-100 text-amber-800 border border-amber-200">
                  <Sliders className="w-4 h-4 text-amber-700" />
                </div>
                <div>
                  <div className="font-bold text-[#0B2545] flex items-center space-x-2">
                    <span>Simulator Pergerakan Jalan Raya (Demo Realtime)</span>
                    {isSimulating && (
                      <span className="px-2 py-0.2 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800 animate-pulse">
                        SIMULASI BERJALAN
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Gunakan fitur ini untuk mensimulasikan pergerakan mobil di jalan tol secara mulus pada browser.
                  </p>
                </div>
              </div>

              {/* Simulation Action Controls */}
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsSimulating(!isSimulating)}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-xs ${
                    isSimulating
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {isSimulating ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-white" />
                      <span>Jeda Simulasi</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Mulai Simulasi Gerak</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSimPercent(0);
                    const wp = getRouteWaypointAtPercent(0);
                    if (selectedTrip && selectedTrip.details.type === 'kendaraan') {
                      onUpdateTripTracking(
                        selectedTrip.id,
                        {
                          ...selectedTrip.details.data.tripTracking,
                          status: 'in_progress',
                          currentLocation: {
                            latitude: wp.latitude,
                            longitude: wp.longitude,
                            speedKmh: 0,
                            headingDeg: wp.headingDeg,
                            timestamp: new Date().toISOString(),
                            addressHint: wp.label,
                            movementStatus: 'idle',
                            trafficStatus: 'Lancar',
                          },
                        },
                        selectedTrip.details.data.vehicleId,
                        'Sedang Digunakan'
                      ).catch(console.error);
                    }
                  }}
                  className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  title="Kembalikan ke Titik Awal Pabrik"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <select
                  value={simSpeedMultiplier}
                  onChange={(e) => setSimSpeedMultiplier(Number(e.target.value))}
                  className="px-2 py-1.5 bg-white border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 outline-none cursor-pointer"
                >
                  <option value={1}>Kecepatan 1x</option>
                  <option value={2}>Kecepatan 2x</option>
                  <option value={4}>Kecepatan 4x</option>
                </select>
              </div>
            </div>

          </div>
        </div>

        {/* RIGHT: DRIVER TELEMETRY INSPECTOR & ACTIVE FLEET LIST (1 COL) */}
        <div className="space-y-4">
          
          {/* FOCUSED DRIVER TELEMETRY CARD */}
          {selectedTrip && selectedTrip.details.type === 'kendaraan' ? (() => {
            const d = selectedTrip.details.data;
            const tracking = d.tripTracking;
            const loc = tracking?.currentLocation;
            const driverPhone = getDriverPhone(d.driverName);
            const cleanPhone = cleanPhoneNumber(driverPhone);
            const waUrl = `https://wa.me/62${cleanPhone.replace(/^0/, '')}?text=Halo%20Pak%20${encodeURIComponent(d.driverName || 'Driver')}%2C%20bagaimana%20kondisi%20perjalanan%20dinas%20menuju%20${encodeURIComponent(d.destination)}%3F%20Harap%20tetap%20utamakan%20keselamatan%20kerja.`;

            return (
              <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-4">
                
                {/* Header */}
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Driver Terpantau Aktif
                    </span>
                    <h3 className="text-base font-extrabold text-[#0B2545] flex items-center space-x-1.5 mt-0.5">
                      <span>{d.driverName || 'Driver Kantor'}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                        {tracking?.status === 'in_progress' ? '🟢 Di Jalan' : 'Siap'}
                      </span>
                    </h3>
                    <div className="text-xs text-slate-500 font-medium mt-0.5">
                      Pemohon: {selectedTrip.userName} ({selectedTrip.userDepartment})
                    </div>
                  </div>

                  <button
                    onClick={() => onOpenRequestDetail(selectedTrip)}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                  >
                    Slip Surat Jalan
                  </button>
                </div>

                {/* Live Speedometer & Telemetry Dial */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0B2545] to-[#133E6E] text-white space-y-3 relative overflow-hidden shadow-md">
                  <div className="flex items-center justify-between border-b border-blue-900/60 pb-2">
                    <span className="text-[10px] font-bold text-sky-200 uppercase tracking-wider flex items-center space-x-1">
                      <Zap className="w-3 h-3 text-amber-400" />
                      <span>Telemetri Kecepatan GPS</span>
                    </span>
                    <span className="text-[10px] font-mono text-emerald-300 font-bold">
                      {loc?.trafficStatus || 'Lancar'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-3xl sm:text-4xl font-black tracking-tight text-white font-mono flex items-baseline space-x-1">
                        <span>{loc?.speedKmh ?? 0}</span>
                        <span className="text-xs font-bold text-sky-300 font-sans">KM / JAM</span>
                      </div>
                      <div className="text-[11px] text-blue-200/80 mt-1 font-mono">
                        Arah Hadap Kompas: {loc?.headingDeg ?? 0}° {formatCompassDirection(loc?.headingDeg)}
                      </div>
                    </div>

                    {/* Sensor Badge */}
                    <div className="text-right space-y-1">
                      {loc?.batteryLevel !== undefined && (
                        <div className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white/10 text-xs font-mono text-emerald-300">
                          <Battery className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{loc.batteryLevel}%</span>
                        </div>
                      )}
                      <div className="text-[10px] text-blue-200">
                        Akurasi: ±{loc?.accuracy ?? tracking?.startLocation?.accuracy ?? 10}m
                      </div>
                    </div>
                  </div>
                </div>

                {/* Location & Route Breakdown */}
                <div className="space-y-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="text-slate-500 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center space-x-1">
                        <MapPin className="w-3 h-3 text-rose-500" />
                        <span>Posisi Terkini di Jalan Raya:</span>
                      </span>
                      {loc?.timestamp && (
                        <span className="font-mono text-[10px] text-emerald-700 normal-case">
                          {new Date(loc.timestamp).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}{' '}
                          WIB
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-slate-800 text-[11px]">
                      {loc?.addressHint ||
                        tracking?.startLocation?.addressHint ||
                        'Menunggu pembaruan titik GPS perangkat driver...'}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-200/60">
                      <span>Lat: {loc?.latitude ?? tracking?.startLocation?.latitude ?? DEFAULT_FACTORY_COORDINATES.latitude}</span>
                      <span>Lng: {loc?.longitude ?? tracking?.startLocation?.longitude ?? DEFAULT_FACTORY_COORDINATES.longitude}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-400 font-medium block">Tujuan Dinas:</span>
                      <strong className="text-slate-800 text-[11px] block truncate mt-0.5">
                        {d.destination}
                      </strong>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] text-slate-400 font-medium block">Kendaraan & Plat:</span>
                      <strong className="text-slate-800 text-[11px] block truncate mt-0.5">
                        {d.vehicleName} ({d.plateNumber})
                      </strong>
                    </div>

                    <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <span className="text-[10px] text-emerald-700 font-semibold block">Kilometer Awal:</span>
                      <strong className="text-emerald-950 font-mono text-[11px] block mt-0.5">
                        {getStartOdometerKm(tracking) !== null ? formatOdometerKm(getStartOdometerKm(tracking)) : 'Belum Diisi'}
                      </strong>
                    </div>

                    <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200">
                      <span className="text-[10px] text-blue-700 font-semibold block">Kilometer Akhir:</span>
                      <strong className="text-blue-950 font-mono text-[11px] block mt-0.5">
                        {getEndOdometerKm(tracking) !== null ? formatOdometerKm(getEndOdometerKm(tracking)) : 'Dalam Perjalanan'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* DIRECT DRIVER COMMUNICATION ACTIONS */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="text-[11px] font-bold text-slate-600 mb-1">
                    Kontak Cepat & Komunikasi Lapangan:
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center space-x-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp Driver</span>
                    </a>

                    <a
                      href={`tel:${cleanPhone}`}
                      className="px-3 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white font-bold text-xs flex items-center justify-center space-x-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Telepon Driver</span>
                    </a>
                  </div>

                  <a
                    href={`https://www.google.com/maps?q=${loc?.latitude ?? DEFAULT_FACTORY_COORDINATES.latitude},${loc?.longitude ?? DEFAULT_FACTORY_COORDINATES.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center space-x-1.5 border border-slate-200 transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-700" />
                    <span>Buka Titik di Google Maps Satelit</span>
                  </a>
                </div>

              </div>
            );
          })() : (
            <div className="p-8 text-center rounded-3xl bg-white border border-slate-200 shadow-sm text-slate-500 space-y-2">
              <Car className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-xs font-bold text-slate-700">Pilih armada pada peta untuk melihat telemetri.</p>
            </div>
          )}

          {/* ALL FLEET LIST FILTER & SELECTOR */}
          <div className="p-4 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="font-bold text-xs text-[#0B2545] flex items-center space-x-1.5">
                <Car className="w-4 h-4 text-blue-700" />
                <span>Daftar Armada & Driver ({vehicleRequests.length})</span>
              </h4>

              {/* Status Filter Tabs */}
              <div className="flex items-center space-x-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => setFilterFleet('all')}
                  className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                    filterFleet === 'all' ? 'bg-[#0B2545] text-white' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFleet('in_progress')}
                  className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                    filterFleet === 'in_progress' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  Di Jalan ({activeTrips.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFleet('ready')}
                  className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                    filterFleet === 'ready' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  Standby
                </button>
              </div>
            </div>

            {/* Quick Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari driver, mobil, plat nomor..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:bg-white focus:border-blue-500 font-medium"
              />
            </div>

            {/* Fleet Cards List */}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {filteredList.map((req) => {
                if (req.details.type !== 'kendaraan') return null;
                const d = req.details.data;
                const tracking = d.tripTracking;
                const isSelected = req.id === selectedTripId;
                const isActive = tracking?.status === 'in_progress';

                return (
                  <div
                    key={req.id}
                    onClick={() => {
                      setSelectedTripId(req.id);
                      handleRecenterOnVehicle();
                    }}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between text-xs ${
                      isSelected
                        ? 'bg-blue-50/90 border-[#0B2545] shadow-xs ring-2 ring-blue-100'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 truncate mr-2">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-emerald-600 text-white animate-pulse' : 'bg-slate-100 text-slate-600'
                      }`}>
                        <Car className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <div className="font-bold text-[#0B2545] truncate flex items-center space-x-1.5">
                          <span>{d.vehicleName}</span>
                          <span className="font-mono text-[10px] text-slate-500 font-normal">
                            ({d.plateNumber})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          Driver: <strong className="text-slate-700">{d.driverName || 'Driver Kantor'}</strong> • {d.destination}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : tracking?.status === 'completed'
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : 'bg-blue-50 text-blue-800 border-blue-200'
                      }`}>
                        {isActive ? 'Di Jalan' : tracking?.status === 'completed' ? 'Selesai' : 'Siap'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

          </div>

        </div>

      </div>

    </div>
  );
};
