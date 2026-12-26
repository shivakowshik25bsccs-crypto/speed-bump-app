import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Loader2, Search, X } from 'lucide-react';
import { HAZARD_META, type Hazard, type HazardType } from '../types';
import { DEFAULT_CENTER, formatDistance, type GeoPoint } from '../utils/geo';

function svgPathForType(type: HazardType): string {
  switch (type) {
    case 'pothole':
      return '<path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/>';
    case 'speed_bump':
      return '<path d="M2 16c3 0 4-8 10-8s7 8 10 8"/><path d="M2 19h20"/>';
    case 'damaged_road':
      return '<path d="M4 20 8 4h8l4 16"/><path d="M12 8v4m0 4v2"/>';
    case 'uneven_surface':
      return '<path d="M2 12c2-3 4 3 6 0s4 3 6 0 4 3 6 0"/>';
    default:
      return '<circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/>';
  }
}

function createHazardDivIcon(hazard: Hazard, isSelected: boolean): L.DivIcon {
  const baseColor =
    hazard.verification_status === 'Resolved'
      ? '#2563EB'
      : hazard.severity === 'High'
        ? '#DC2626'
        : HAZARD_META[hazard.hazard_type].color;
  const ring =
    hazard.verification_status === 'Verified'
      ? '#16A34A'
      : hazard.verification_status === 'Resolved'
        ? '#60A5FA'
        : '#FFFFFF';
  const size = isSelected ? 40 : 34;

  const html = `
    <div style="
      position:relative;
      width:${size}px;
      height:${size}px;
      display:flex;
      align-items:center;
      justify-content:center;
      border-radius:9999px;
      background:${baseColor};
      border:3px solid ${ring};
      box-shadow:0 6px 18px rgba(11,31,58,0.34);
      transform:${isSelected ? 'scale(1.12)' : 'scale(1)'};
      transition:transform 150ms ease;
    ">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        ${svgPathForType(hazard.hazard_type)}
      </svg>
      ${
        hazard.is_demo
          ? `<span style="position:absolute;top:-5px;right:-6px;background:#4F46E5;color:#fff;font-size:7px;font-weight:800;padding:1px 3px;border-radius:4px;border:1px solid #fff;">D</span>`
          : ''
      }
    </div>
  `;

  return L.divIcon({
    html,
    className: 'sb-marker-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createUserDivIcon(): L.DivIcon {
  return L.divIcon({
    html: '<div class="sb-user-pulse"><div class="sb-user-dot"></div></div>',
    className: 'sb-marker-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function createPickDivIcon(): L.DivIcon {
  return L.divIcon({
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#F97316;border:3px solid #fff;box-shadow:0 6px 18px rgba(249,115,22,0.5);display:flex;align-items:center;justify-content:center;">
      <div style="width:8px;height:8px;border-radius:9999px;background:#fff;"></div>
    </div>`,
    className: 'sb-marker-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

interface HazardMapProps {
  hazards: Hazard[];
  userLocation: GeoPoint | null;
  selectedHazardId?: string | null;
  onSelectHazard?: (hazardId: string) => void;
  pickMode?: boolean;
  pickedLocation?: GeoPoint | null;
  onPickLocation?: (pt: GeoPoint) => void;
  onLocateClick?: () => void;
  radiusMeters?: number;
  heightClass?: string;
  showSearch?: boolean;
  showLegend?: boolean;
  initialZoom?: number;
}

export const HazardMap: React.FC<HazardMapProps> = ({
  hazards,
  userLocation,
  selectedHazardId,
  onSelectHazard,
  pickMode = false,
  pickedLocation,
  onPickLocation,
  onLocateClick,
  radiusMeters,
  heightClass = 'h-[420px]',
  showSearch = true,
  showLegend = true,
  initialZoom = 14,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const pickLayerRef = useRef<L.LayerGroup | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = pickedLocation ?? userLocation ?? DEFAULT_CENTER;
    const map = L.map(containerRef.current, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: initialZoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    pickLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Ensure crisp layout after container mounts
    window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle pickMode map clicks
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e: L.LeafletMouseEvent) => {
      if (pickMode && onPickLocation) {
        onPickLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onPickLocation, pickMode]);

  // Update hazard markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    hazards.forEach((h) => {
      const marker = L.marker([h.latitude, h.longitude], {
        icon: createHazardDivIcon(h, h.hazard_id === selectedHazardId),
      });

      const meta = HAZARD_META[h.hazard_type];
      const distText =
        h.distance_meters !== undefined
          ? `<span style="color:#475569;font-size:11px;font-weight:600;">• ${formatDistance(h.distance_meters)} away</span>`
          : '';
      const demoTag = h.is_demo
        ? `<span style="background:#EEF2FF;color:#4338CA;font-size:9px;font-weight:800;padding:1px 5px;border-radius:4px;margin-left:4px;">DEMO</span>`
        : '';

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '210px';
      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
          <span style="font-weight:800;font-size:13px;color:#0B1F3A;">${meta.label}</span>
          ${demoTag}
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
          <span style="background:${
            h.severity === 'High' ? '#DC2626' : h.severity === 'Medium' ? '#FFEDD5' : '#F1F5F9'
          };color:${
            h.severity === 'High' ? '#fff' : h.severity === 'Medium' ? '#9A3412' : '#334155'
          };font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;">${h.severity}</span>
          <span style="font-size:11px;font-weight:600;color:${
            h.verification_status === 'Verified'
              ? '#16A34A'
              : h.verification_status === 'Resolved'
                ? '#2563EB'
                : '#B45309'
          };">${h.verification_status}</span>
          ${distText}
        </div>
        <p style="font-size:12px;color:#334155;margin:0 0 8px 0;line-height:1.35;">${
          (h.description || 'No description provided.').slice(0, 110)
        }</p>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-size:10px;color:#64748B;">Confidence ${Math.round(h.confidence_score * 100)}%</span>
          <button data-detail-id="${h.hazard_id}" style="background:#0B1F3A;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-size:11px;font-weight:700;cursor:pointer;">
            View Details
          </button>
        </div>
      `;

      const btn = popupEl.querySelector('button[data-detail-id]');
      if (btn && onSelectHazard) {
        btn.addEventListener('click', () => onSelectHazard(h.hazard_id));
      }

      marker.bindPopup(popupEl);
      marker.addTo(layer);
    });
  }, [hazards, onSelectHazard, selectedHazardId]);

  // Update user GPS marker and optional alert radius ring
  useEffect(() => {
    const layer = userLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!userLocation) return;

    if (radiusMeters && radiusMeters > 0) {
      L.circle([userLocation.lat, userLocation.lng], {
        radius: radiusMeters,
        color: '#F97316',
        weight: 1.5,
        fillColor: '#F97316',
        fillOpacity: 0.08,
        dashArray: '5 5',
      }).addTo(layer);
    }

    L.marker([userLocation.lat, userLocation.lng], {
      icon: createUserDivIcon(),
      zIndexOffset: 1000,
    })
      .bindTooltip('Your location', { direction: 'top', offset: [0, -10] })
      .addTo(layer);
  }, [radiusMeters, userLocation]);

  // Update picked location pin in report mode
  useEffect(() => {
    const layer = pickLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!pickedLocation) return;

    L.marker([pickedLocation.lat, pickedLocation.lng], {
      icon: createPickDivIcon(),
      zIndexOffset: 1200,
    })
      .bindTooltip('Selected hazard location', { direction: 'top', offset: [0, -12] })
      .addTo(layer);
  }, [pickedLocation]);

  // Pan to selected hazard
  useEffect(() => {
    if (!selectedHazardId || !mapRef.current) return;
    const h = hazards.find((item) => item.hazard_id === selectedHazardId);
    if (h) {
      mapRef.current.flyTo([h.latitude, h.longitude], 16, { duration: 0.5 });
    }
  }, [hazards, selectedHazardId]);

  const handleCenter = () => {
    const target = userLocation ?? pickedLocation ?? DEFAULT_CENTER;
    mapRef.current?.flyTo([target.lat, target.lng], 15, { duration: 0.5 });
    onLocateClick?.();
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || !mapRef.current) return;
    setSearchError(null);

    // 1. Check matching local hazard reports first
    const lower = q.toLowerCase();
    const localHit = hazards.find(
      (h) =>
        h.description.toLowerCase().includes(lower) ||
        HAZARD_META[h.hazard_type].label.toLowerCase().includes(lower),
    );
    if (localHit) {
      mapRef.current.flyTo([localHit.latitude, localHit.longitude], 16, { duration: 0.6 });
      onSelectHazard?.(localHit.hazard_id);
      return;
    }

    // 2. Fallback to OpenStreetMap Nominatim geocoding
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      );
      if (!res.ok) throw new Error('Geocoding service unavailable');
      const data = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (data.length === 0) {
        setSearchError('No matching hazard or location found.');
      } else {
        mapRef.current.flyTo([Number(data[0].lat), Number(data[0].lon)], 15, {
          duration: 0.7,
        });
      }
    } catch {
      setSearchError('Search offline — try a keyword from a nearby hazard.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-sm ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />

      {showSearch && (
        <form
          onSubmit={handleSearch}
          className="absolute top-3 left-14 right-14 z-[400] max-w-md"
        >
          <div className="flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchError(null);
              }}
              placeholder="Search street, area, or hazard…"
              className="w-full bg-transparent text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchError(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-[#0B1F3A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#193A66] disabled:opacity-60"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Go'}
            </button>
          </div>
          {searchError && (
            <p className="mt-1 rounded-lg bg-red-600/95 px-2.5 py-1 text-[11px] font-medium text-white shadow">
              {searchError}
            </p>
          )}
        </form>
      )}

      {/* Current location button */}
      <button
        type="button"
        onClick={handleCenter}
        title="Center on current location"
        aria-label="Center on current location"
        className="absolute right-3 bottom-6 z-[400] flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0B1F3A] shadow-lg hover:bg-orange-50 hover:text-orange-600 transition"
      >
        <Crosshair className="h-5 w-5" />
      </button>

      {pickMode && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-[400] -translate-x-1/2 rounded-full bg-[#0B1F3A]/95 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
          Tap anywhere on the map to pin hazard coordinates
        </div>
      )}

      {showLegend && (
        <div className="hidden sm:flex absolute left-3 bottom-6 z-[400] flex-wrap items-center gap-3 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-lg backdrop-blur">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            High Risk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
            Speed Bump
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-600 bg-white" />
            Verified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Resolved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded bg-indigo-600 px-1 text-[9px] font-bold text-white">D</span>
            Demo Data
          </span>
        </div>
      )}
    </div>
  );
};
