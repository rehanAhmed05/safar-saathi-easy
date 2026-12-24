import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Bus, MapPin, Navigation } from 'lucide-react';
import type { KarachiArea, PassengerReport, PublicMapBus, PublicMapData, TransitRoute } from '../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
const KARACHI_CENTER = { lat: 24.882, lng: 67.068 };

function getRouteColor(serviceType: TransitRoute['serviceType']): string {
  if (serviceType === 'Green Line BRT') return '#0D9488';
  if (serviceType === 'Orange Line BRT') return '#EA580C';
  if (serviceType === 'Pink Bus') return '#DB2777';
  if (serviceType === 'Peoples Bus') return '#DC2626';
  return '#1D4ED8';
}

interface RoutePolylineLayerProps {
  points: Array<{ lat: number; lng: number }>;
  color: string;
  routeKey: string;
  fitBounds?: boolean;
}

interface GmpPolyline {
  setMap: (map: unknown) => void;
}

interface GmpLatLngBounds {
  extend: (pt: { lat: number; lng: number }) => void;
}

interface GmpWindow {
  google?: {
    maps?: {
      Polyline: new (opts: Record<string, unknown>) => GmpPolyline;
      LatLngBounds: new () => GmpLatLngBounds;
    };
  };
}

/**
 * Draws a selected Karachi transit route on the Google Map.
 * Uses modern Routes API (Route.computeRoutes) via useMapsLibrary('routes')
 * when available, with a clean stop-to-stop polyline fallback.
 */
function RoutePolylineLayer({ points, color, routeKey, fitBounds = true }: RoutePolylineLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<GmpPolyline[]>([]);
  const lastFetchedKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || points.length < 2) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      return;
    }

    let cancelled = false;

    const clearLines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    const drawFallback = () => {
      const gMaps = (window as unknown as GmpWindow).google?.maps;
      if (cancelled || !gMaps) return;
      clearLines();
      const line = new gMaps.Polyline({
        path: points,
        strokeColor: color,
        strokeOpacity: 0.9,
        strokeWeight: 5,
        geodesic: true,
        map,
      });
      polylinesRef.current = [line];
      if (fitBounds) {
        const bounds = new gMaps.LatLngBounds();
        points.forEach((pt) => bounds.extend(pt));
        (map as unknown as { fitBounds: (b: GmpLatLngBounds, pad: number) => void }).fitBounds(bounds, 56);
      }
    };

    // Fit bounds immediately with known stops while fetching road geometry
    drawFallback();

    if (!routesLib || typeof (routesLib as unknown as { Route?: { computeRoutes?: unknown } }).Route?.computeRoutes !== 'function') {
      return () => {
        cancelled = true;
        clearLines();
      };
    }

    if (lastFetchedKeyRef.current === routeKey) {
      return () => {
        cancelled = true;
      };
    }

    const origin = points[0];
    const destination = points[points.length - 1];
    const intermediates = points.slice(1, -1).slice(0, 8).map((pt) => ({ location: pt }));

    type RoutesComputeFn = {
      Route: {
        computeRoutes: (req: Record<string, unknown>) => Promise<{
          routes?: Array<{ createPolylines?: (opts?: Record<string, unknown>) => GmpPolyline[] }>;
        }>;
      };
    };

    (routesLib as unknown as RoutesComputeFn).Route.computeRoutes({
      origin,
      destination,
      ...(intermediates.length > 0 ? { intermediates } : {}),
      travelMode: 'DRIVING',
      fields: ['path', 'durationMillis', 'distanceMeters'],
    })
      .then((res) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = routeKey;
        const first = res.routes?.[0];
        if (first && typeof first.createPolylines === 'function') {
          const lines = first.createPolylines({
            polylineOptions: {
              strokeColor: color,
              strokeOpacity: 0.92,
              strokeWeight: 5,
            },
          });
          if (lines.length > 0) {
            clearLines();
            lines.forEach((l) => l.setMap(map));
            polylinesRef.current = lines;
          }
        }
      })
      .catch(() => {
        // Latch failed key to avoid retry loops; fallback stop-to-stop polyline stays visible
        if (!cancelled) {
          lastFetchedKeyRef.current = routeKey;
        }
      });

    return () => {
      cancelled = true;
      clearLines();
    };
    // Primitive dependency key prevents infinite re-renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, routesLib, routeKey, color, fitBounds]);

  return null;
}

function StopMarker({
  area,
  highlighted,
  roleTag,
  onSelect,
}: {
  area: KarachiArea;
  highlighted: boolean;
  roleTag?: 'start' | 'end' | 'stop';
  onSelect: (area: KarachiArea) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  const bg =
    roleTag === 'start'
      ? '#0F1F3D'
      : roleTag === 'end'
        ? '#D97706'
        : highlighted
          ? '#0D9488'
          : '#475569';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: area.lat, lng: area.lng }}
        title={`${area.name} (${area.zone})`}
        onClick={() => {
          setOpen(true);
          onSelect(area);
        }}
      >
        <Pin
          background={bg}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={roleTag === 'start' || roleTag === 'end' ? 1.15 : highlighted ? 0.95 : 0.72}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={220} onCloseClick={() => setOpen(false)}>
          <div className="space-y-1 text-xs text-[#0F1F3D]">
            <p className="font-semibold">{area.name}</p>
            <p className="font-urdu text-slate-600">{area.urdu}</p>
            <p className="text-slate-500">Zone: {area.zone}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function BusMarker({ bus }: { bus: PublicMapBus }) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  const bg =
    bus.status === 'delayed'
      ? 'bg-amber-600'
      : bus.status === 'crowded'
        ? 'bg-red-600'
        : 'bg-[#0F1F3D]';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: bus.lat, lng: bus.lng }}
        title={`${bus.unitNumber} · ${bus.routeCode}`}
        onClick={() => setOpen(true)}
      >
        <div
          className={`flex items-center gap-1 rounded-md border-2 border-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white shadow-md ${bg}`}
        >
          <Bus className="h-3 w-3" />
          <span>{bus.unitNumber}</span>
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={220} onCloseClick={() => setOpen(false)}>
          <div className="space-y-1 text-xs text-[#0F1F3D]">
            <p className="font-mono font-semibold">{bus.unitNumber}</p>
            <p>
              {bus.routeCode} · {bus.serviceType}
            </p>
            <p className="text-slate-600">Near: {bus.currentArea}</p>
            <p className="capitalize text-slate-700">Status: {bus.status.replace('_', ' ')}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function AlertMarker({
  report,
  coord,
}: {
  report: PassengerReport;
  coord: { lat: number; lng: number };
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={coord}
        title={`${report.routeCode}: ${report.type}`}
        onClick={() => setOpen(true)}
      >
        <div
          className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-white shadow-md ${
            report.severity === 'high' ? 'bg-red-600' : 'bg-amber-600'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={() => setOpen(false)}>
          <div className="space-y-1 text-xs text-[#0F1F3D]">
            <p className="font-semibold">
              {report.routeCode} · <span className="capitalize">{report.type}</span>
            </p>
            <p className="text-slate-600">
              {report.area} · +{report.delayMinutes} min · {report.crowdLevel} crowd
            </p>
            <p className="text-slate-800">{report.comment}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function RoutePreviewMap({
  areas,
  stopSequence,
  label,
  color = '#D97706',
  exactFrom,
  exactTo,
}: {
  areas: KarachiArea[];
  stopSequence: string[];
  label: string;
  color?: string;
  exactFrom?: { name: string; lat: number; lng: number };
  exactTo?: { name: string; lat: number; lng: number };
}) {
  const areaLookup = useMemo(() => {
    const out: Record<string, KarachiArea> = {};
    areas.forEach((a) => {
      out[a.name] = a;
    });
    return out;
  }, [areas]);

  const stopAreas = useMemo(() => {
    const mapped = stopSequence
      .map((s) => areaLookup[s])
      .filter((a): a is KarachiArea => Boolean(a));

    const out: KarachiArea[] = [...mapped];

    if (exactFrom) {
      const fromPt = {
        id: 'exact-from',
        name: exactFrom.name,
        urdu: '',
        zone: 'Selected pickup',
        lat: exactFrom.lat,
        lng: exactFrom.lng,
      };
      if (out.length === 0 || haversineMeters(exactFrom, out[0]) > 120) {
        out.unshift(fromPt);
      }
    }

    if (exactTo) {
      const toPt = {
        id: 'exact-to',
        name: exactTo.name,
        urdu: '',
        zone: 'Selected drop-off',
        lat: exactTo.lat,
        lng: exactTo.lng,
      };
      if (out.length === 0 || haversineMeters(exactTo, out[out.length - 1]) > 120) {
        out.push(toPt);
      }
    }

    return out;
  }, [stopSequence, areaLookup, exactFrom, exactTo]);

  const points = useMemo(() => stopAreas.map((a) => ({ lat: a.lat, lng: a.lng })), [stopAreas]);
  const routeKey = `${label}|${stopSequence.join('>')}|${exactFrom?.lat?.toFixed(4) ?? ''},${exactFrom?.lng?.toFixed(4) ?? ''}|${exactTo?.lat?.toFixed(4) ?? ''},${exactTo?.lng?.toFixed(4) ?? ''}`;

  if (!MAPS_API_KEY) {
    return (
      <div className="flex h-[260px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-6 text-center text-xs text-slate-600">
        Interactive Google Map requires <span className="mx-1 font-mono">VITE_GOOGLE_MAPS_API_KEY</span> to be configured.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-[#0F1F3D]">
          <Navigation className="h-3.5 w-3.5 text-amber-600" />
          {label}
        </span>
        <span className="text-slate-500 tabular-nums">{stopAreas.length} stops</span>
      </div>
      <div className="h-[280px] w-full">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={points[0] ?? KARACHI_CENTER}
          defaultZoom={12}
          gestureHandling="greedy"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          <RoutePolylineLayer points={points} color={color} routeKey={routeKey} fitBounds />
          {stopAreas.map((a, idx) => (
            <StopMarker
              key={`${a.id}-${idx}`}
              area={a}
              highlighted
              roleTag={idx === 0 ? 'start' : idx === stopAreas.length - 1 ? 'end' : 'stop'}
              onSelect={() => {}}
            />
          ))}
        </GoogleMap>
      </div>
    </div>
  );
}

interface KarachiMapViewProps {
  mapData: PublicMapData | null;
  onSelectTrip: (from: string, to: string) => void;
  onReportHere: (area: string) => void;
}

export default function KarachiMapView({
  mapData,
  onSelectTrip,
  onReportHere,
}: KarachiMapViewProps) {
  const [selectedRouteId, setSelectedRouteId] = useState<string>('all');
  const [showBuses, setShowBuses] = useState(true);
  const [showAlerts, setShowAlerts] = useState(true);
  const [showStops, setShowStops] = useState(true);
  const [focusedArea, setFocusedArea] = useState<KarachiArea | null>(null);

  const areaLookup = useMemo(() => {
    const out: Record<string, KarachiArea> = {};
    mapData?.areas.forEach((a) => {
      out[a.name] = a;
    });
    return out;
  }, [mapData]);

  const selectedRoute = useMemo(
    () =>
      selectedRouteId === 'all'
        ? null
        : mapData?.routes.find((r) => r.id === selectedRouteId) ?? null,
    [selectedRouteId, mapData]
  );

  const selectedRoutePoints = useMemo(() => {
    if (!selectedRoute) return [];
    return selectedRoute.stops
      .map((s) => areaLookup[s])
      .filter((a): a is KarachiArea => Boolean(a))
      .map((a) => ({ lat: a.lat, lng: a.lng }));
  }, [selectedRoute, areaLookup]);

  const visibleBuses = useMemo(() => {
    if (!mapData || !showBuses) return [];
    if (selectedRouteId === 'all') return mapData.buses;
    return mapData.buses.filter((b) => b.routeId === selectedRouteId);
  }, [mapData, showBuses, selectedRouteId]);

  const visibleAlerts = useMemo(() => {
    if (!mapData || !showAlerts) return [];
    if (selectedRouteId === 'all') return mapData.alerts;
    return mapData.alerts.filter((a) => a.routeId === selectedRouteId);
  }, [mapData, showAlerts, selectedRouteId]);

  if (!MAPS_API_KEY) {
    return (
      <div className="flex h-[420px] flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 text-center">
        <MapPin className="h-7 w-7 text-amber-600" />
        <p className="mt-3 text-base font-semibold text-[#0F1F3D]">Google Maps API key needed</p>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Set <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> in Settings &gt; Secrets to load the live interactive Karachi map.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs text-slate-500">
            Stops, active routes, buses, and reported delays across Karachi
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-[#0F1F3D]">
            Transit Map
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRouteId}
            onChange={(e) => setSelectedRouteId(e.target.value)}
            aria-label="Highlight a Karachi route"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
          >
            <option value="all">All routes</option>
            {mapData?.routes.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {rt.code} — {rt.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setShowBuses((v) => !v)}
              className={`h-7 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors ${
                showBuses
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F1F3D]'
              }`}
            >
              Buses ({mapData?.buses.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setShowAlerts((v) => !v)}
              className={`h-7 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors ${
                showAlerts
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F1F3D]'
              }`}
            >
              Alerts ({mapData?.alerts.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setShowStops((v) => !v)}
              className={`h-7 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors ${
                showStops
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F1F3D]'
              }`}
            >
              Stops
            </button>
          </div>
        </div>
      </div>

      {/* Main Google Map Container */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="h-[520px] w-full">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={KARACHI_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          >
            {selectedRoute && selectedRoutePoints.length >= 2 && (
              <RoutePolylineLayer
                points={selectedRoutePoints}
                color={getRouteColor(selectedRoute.serviceType)}
                routeKey={`${selectedRoute.id}|${selectedRoute.stops.join('>')}`}
                fitBounds
              />
            )}

            {showStops &&
              mapData?.areas.map((area) => {
                const isOnRoute = selectedRoute?.stops.includes(area.name) ?? false;
                const roleTag = selectedRoute
                  ? selectedRoute.stops[0] === area.name
                    ? 'start'
                    : selectedRoute.stops[selectedRoute.stops.length - 1] === area.name
                      ? 'end'
                      : isOnRoute
                        ? 'stop'
                        : undefined
                  : undefined;
                return (
                  <StopMarker
                    key={area.id}
                    area={area}
                    highlighted={isOnRoute}
                    roleTag={roleTag}
                    onSelect={(a) => setFocusedArea(a)}
                  />
                );
              })}

            {visibleBuses.map((bus) => (
              <BusMarker key={bus.id} bus={bus} />
            ))}

            {visibleAlerts.map((alert, i) => {
              const anchor = areaLookup[alert.area];
              if (!anchor) return null;
              return (
                <AlertMarker
                  key={alert.id}
                  report={alert}
                  coord={{
                    lat: anchor.lat + ((i % 2) === 0 ? 0.0028 : -0.0028),
                    lng: anchor.lng + 0.0025,
                  }}
                />
              );
            })}
          </GoogleMap>
        </div>

        {/* Map Legend & Quick Actions Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <span className="font-semibold text-[#0F1F3D]">Dark pins:</span> Active bus units
            </span>
            <span>
              <span className="font-semibold text-amber-700">Amber / Red:</span> Live delay or crowd alert
            </span>
            <span>
              <span className="font-semibold text-teal-700">Teal pins:</span> Selected route stops
            </span>
          </div>

          {focusedArea && (
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#0F1F3D]">Selected: {focusedArea.name}</span>
              <button
                type="button"
                onClick={() => onSelectTrip(focusedArea.name, focusedArea.name === 'Saddar' ? 'Clifton' : 'Saddar')}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-[#0F1F3D] hover:bg-slate-100"
              >
                Plan route from here
              </button>
              <button
                type="button"
                onClick={() => onReportHere(focusedArea.name)}
                className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100"
              >
                Report issue
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
