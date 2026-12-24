import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Flag,
  Map as MapIcon,
  Mic,
  MicOff,
  Search,
  Share2,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { RoutePreviewMap } from './KarachiMapView';
import KarachiPlaceInput from './KarachiPlaceInput';
import KirayaChecker from './KirayaChecker';
import { parseKarachiVoiceTrip, startVoiceCapture } from '../utils/voiceSearch';
import type { KarachiArea, RouteOption, RouteSearchResponse, SelectedPlace } from '../types';

const SAVED_TRIPS_KEY = 'safar_saathi_saved_trips_v1';

interface SavedTrip {
  id: string;
  label: string;
  from: SelectedPlace;
  to: SelectedPlace;
  cheapestFare: number;
  cheapestMin: number;
  snapshot: RouteSearchResponse;
  savedAt: string;
}

function readSavedTrips(): SavedTrip[] {
  try {
    const raw = localStorage.getItem(SAVED_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

interface RouteFinderViewProps {
  areas: KarachiArea[];
  routesLookup: Array<{ id: string; code: string }>;
  fromPlace: SelectedPlace;
  toPlace: SelectedPlace;
  mapsEnabled: boolean;
  sortBy: 'balanced' | 'cheapest' | 'fastest' | 'calmest';
  result: RouteSearchResponse | null;
  loading: boolean;
  error: string | null;
  onChangeFromPlace: (place: SelectedPlace) => void;
  onChangeToPlace: (place: SelectedPlace) => void;
  onSwap: () => void;
  onChangeSort: (val: 'balanced' | 'cheapest' | 'fastest' | 'calmest') => void;
  onSearch: (fromOverride?: SelectedPlace, toOverride?: SelectedPlace) => void;
  onLoadOfflineSnapshot: (snapshot: RouteSearchResponse) => void;
  onReportRoute: (routeId: string | null, area: string) => void;
  onReported: () => Promise<void>;
  onAskUrdu: (prefill: string) => void;
  onOpenFullMap: () => void;
}

const POPULAR_TRIPS = [
  { from: 'Gulshan-e-Iqbal', to: 'Clifton' },
  { from: 'Surjani Town', to: 'Saddar' },
  { from: 'Karachi University', to: 'Saddar' },
  { from: 'Malir Halt', to: 'Tower' },
];

const CROWD_LABEL: Record<RouteOption['crowdLevel'], { text: string; cls: string }> = {
  low: { text: 'Seats available', cls: 'text-teal-700' },
  moderate: { text: 'Moderate crowd', cls: 'text-amber-700' },
  high: { text: 'Crowded', cls: 'text-red-700' },
};

function getLineSwatchColor(mode: RouteOption['mode']): string {
  if (mode === 'Green Line BRT') return 'bg-[#0D9488]';
  if (mode === 'Orange Line BRT') return 'bg-[#EA580C]';
  if (mode === 'Pink Bus') return 'bg-[#DB2777]';
  if (mode === 'Peoples Bus') return 'bg-[#DC2626]';
  if (mode === 'Minibus / Coach') return 'bg-[#1D4ED8]';
  if (mode === 'Qingqi / Auto') return 'bg-[#D97706]';
  return 'bg-slate-400';
}

export default function RouteFinderView({
  areas,
  routesLookup,
  fromPlace,
  toPlace,
  mapsEnabled,
  sortBy,
  result,
  loading,
  error,
  onChangeFromPlace,
  onChangeToPlace,
  onSwap,
  onChangeSort,
  onSearch,
  onLoadOfflineSnapshot,
  onReportRoute,
  onReported,
  onAskUrdu,
  onOpenFullMap,
}: RouteFinderViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [womenOnlyFilter, setWomenOnlyFilter] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showMapPreview, setShowMapPreview] = useState(true);
  const [heroFailed, setHeroFailed] = useState(false);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const stopVoiceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setSavedTrips(readSavedTrips());
    return () => {
      stopVoiceRef.current?.();
    };
  }, []);

  function saveCurrentTrip() {
    if (!result) return;
    const cheapest = [...result.options].sort((a, b) => a.farePkr - b.farePkr)[0];
    const id = `${result.from.name.toLowerCase()}__${result.to.name.toLowerCase()}`;
    const entry: SavedTrip = {
      id,
      label: `${result.from.name.split(' ')[0]} → ${result.to.name.split(' ')[0]}`,
      from: fromPlace,
      to: toPlace,
      cheapestFare: cheapest?.farePkr ?? 0,
      cheapestMin: cheapest?.totalMinutes ?? 0,
      snapshot: result,
      savedAt: new Date().toISOString(),
    };
    const next = [entry, ...savedTrips.filter((t) => t.id !== id)].slice(0, 6);
    setSavedTrips(next);
    try {
      localStorage.setItem(SAVED_TRIPS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setOfflineNotice('Trip saved for offline access.');
    window.setTimeout(() => setOfflineNotice(null), 2200);
  }

  function removeSavedTrip(id: string) {
    const next = savedTrips.filter((t) => t.id !== id);
    setSavedTrips(next);
    try {
      localStorage.setItem(SAVED_TRIPS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function handleVoiceClick() {
    if (listening) {
      stopVoiceRef.current?.();
      setListening(false);
      return;
    }
    setVoiceNote(null);
    setListening(true);
    stopVoiceRef.current = startVoiceCapture({
      lang: 'ur-PK',
      onResult: (transcript) => {
        const parsed = parseKarachiVoiceTrip(transcript, areas);
        if (parsed) {
          setVoiceNote(`Heard: "${transcript}"`);
          onSearch(
            { name: parsed.from.name, address: `${parsed.from.zone}, Karachi`, lat: parsed.from.lat, lng: parsed.from.lng, source: 'preset' },
            { name: parsed.to.name, address: `${parsed.to.zone}, Karachi`, lat: parsed.to.lat, lng: parsed.to.lng, source: 'preset' }
          );
        } else {
          setVoiceNote(`Heard "${transcript}". Say two Karachi areas, e.g. "Gulshan se Clifton".`);
        }
      },
      onError: (msg) => setVoiceNote(msg),
      onEnd: () => setListening(false),
    });
  }

  const currentTripId = result
    ? `${result.from.name.toLowerCase()}__${result.to.name.toLowerCase()}`
    : '';
  const isCurrentSaved = Boolean(currentTripId && savedTrips.some((t) => t.id === currentTripId));

  const visibleOptions = useMemo(() => {
    if (!result) return [];
    if (!womenOnlyFilter) return result.options;
    const pinkFirst = result.options.filter((o) => o.isWomenOnly);
    return pinkFirst.length > 0 ? pinkFirst : result.options;
  }, [result, womenOnlyFilter]);

  const previewOption = useMemo(() => {
    if (!result) return null;
    if (expandedId) {
      return result.options.find((o) => o.id === expandedId) ?? visibleOptions[0] ?? null;
    }
    return visibleOptions[0] ?? null;
  }, [result, expandedId, visibleOptions]);

  const hasWomenOnlyOption = Boolean(result?.options.some((o) => o.isWomenOnly));
  const maxFare = result ? Math.max(...result.options.map((o) => o.farePkr), 100) : 100;
  const maxTime = result ? Math.max(...result.options.map((o) => o.totalMinutes), 30) : 30;
  const cheapestId = result
    ? [...result.options].sort((a, b) => a.farePkr - b.farePkr)[0]?.id
    : null;
  const fastestId = result
    ? [...result.options].sort((a, b) => a.totalMinutes - b.totalMinutes)[0]?.id
    : null;

  function shareSafeJourney(opt: RouteOption) {
    const alertLine =
      opt.activeAlerts.length > 0
        ? `Live alert: ${opt.activeAlerts[0].type} at ${opt.activeAlerts[0].area} (+${opt.activeAlerts[0].delayMinutes} min)`
        : 'Live status: No active delays reported';
    const text = `Safar Saathi Trip Share\nFrom: ${opt.fromArea} -> To: ${opt.toArea}\nRide: ${opt.label}\nStops: ${opt.stopSequence.join(' -> ')}\nEstimated time: ${opt.totalMinutes} min | Fare: PKR ${opt.farePkr}\n${alertLine}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(opt.id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  }

  return (
    <div className="space-y-6">
      {/* Hero + Route Search */}
      <section className="relative rounded-lg border border-slate-200 bg-[#0F1F3D]">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
          {!heroFailed ? (
            <img
              src="/src/assets/images/karachi_transit_hero_1798141377876.jpg"
              alt="Red Peoples Bus Service and teal BRT bus traveling along a Karachi boulevard at sunrise"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="h-full w-full object-cover object-center"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#091326] via-[#0F1F3D] to-[#1E3A5F]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#091326]/92 via-[#0F1F3D]/80 to-[#091326]/45" />
        </div>

        <div className="relative z-20 grid gap-6 p-6 md:p-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-amber-300">
              Karachi routes
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-tight text-white md:text-3xl">
              Which bus, BRT, or ride gets you there faster?
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-200">
              Type any spot in Karachi to compare buses, BRT, rickshaw, and bike fares with live commuter delays.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearch(fromPlace, toPlace);
            }}
            className="rounded-lg bg-white p-4 shadow-sm lg:col-span-7"
          >
            <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
              <KarachiPlaceInput
                id="from-place"
                label="From (any Karachi place)"
                placeholder="Search mall, street, university..."
                value={fromPlace}
                presets={areas}
                mapsEnabled={mapsEnabled}
                accent="navy"
                allowGps
                onSelect={(place) => onChangeFromPlace(place)}
              />

              <button
                type="button"
                onClick={onSwap}
                aria-label="Swap origin and destination"
                className="flex h-11 w-11 items-center justify-center self-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0F1F3D] md:self-end"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>

              <KarachiPlaceInput
                id="to-place"
                label="To (any Karachi place)"
                placeholder="Search destination in Karachi..."
                value={toPlace}
                presets={areas}
                mapsEnabled={mapsEnabled}
                accent="amber"
                onSelect={(place) => onChangeToPlace(place)}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-600">Popular:</span>
                {POPULAR_TRIPS.map((trip) => (
                  <button
                    key={`${trip.from}-${trip.to}`}
                    type="button"
                    onClick={() => {
                      const fArea = areas.find((a) => a.name === trip.from);
                      const tArea = areas.find((a) => a.name === trip.to);
                      if (fArea && tArea) {
                        onSearch(
                          { name: fArea.name, address: `${fArea.zone}, Karachi`, lat: fArea.lat, lng: fArea.lng, source: 'preset' },
                          { name: tArea.name, address: `${tArea.zone}, Karachi`, lat: tArea.lat, lng: tArea.lng, source: 'preset' }
                        );
                      }
                    }}
                    className="whitespace-nowrap text-slate-600 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-[#0F1F3D] hover:decoration-[#D97706]"
                  >
                    {trip.from.split(' ')[0]} → {trip.to.split(' ')[0]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleVoiceClick}
                  title="Speak route in Urdu or English (e.g. Gulshan se Clifton)"
                  aria-label="Voice search route"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    listening
                      ? 'border-red-500 bg-red-50 text-red-700'
                      : 'border-slate-300 bg-white text-[#0F1F3D] hover:bg-slate-50'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[#D97706] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B45309] disabled:opacity-60"
                >
                  <Search className="h-4 w-4" />
                  {loading ? 'Searching...' : 'Compare Rides'}
                </button>
              </div>
            </div>

            {voiceNote && (
              <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                {voiceNote}
              </p>
            )}
          </form>
        </div>
      </section>

      {/* Saved Daily Trips (Offline / Low-Data) */}
      {savedTrips.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-medium text-slate-500">Saved trips (offline ready):</span>
            {savedTrips.map((trip) => (
              <span key={trip.id} className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeFromPlace(trip.from);
                    onChangeToPlace(trip.to);
                    if (!navigator.onLine) {
                      onLoadOfflineSnapshot(trip.snapshot);
                      setOfflineNotice('Offline copy loaded.');
                    } else {
                      onSearch(trip.from, trip.to);
                    }
                  }}
                  className="font-medium text-[#0F1F3D] underline decoration-slate-300 underline-offset-2 hover:decoration-[#D97706]"
                >
                  {trip.label}
                  <span className="ml-1 font-mono font-normal text-slate-500 tabular-nums">
                    PKR {trip.cheapestFare} · {trip.cheapestMin}m
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeSavedTrip(trip.id)}
                  aria-label={`Remove saved trip ${trip.label}`}
                  className="text-slate-400 hover:text-red-700"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          {offlineNotice && (
            <span className="font-medium text-teal-700">{offlineNotice}</span>
          )}
        </section>
      )}

      {/* Active Karachi Rain / Roadblock City Alert */}
      {result?.cityCondition && result.cityCondition.mode !== 'normal' && (
        <div
          className={`flex flex-wrap items-start gap-3 rounded-lg border px-4 py-3 text-xs ${
            result.cityCondition.mode === 'rain'
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {result.cityCondition.mode === 'rain' ? (
            <CloudRain className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          )}
          <div className="space-y-0.5">
            <p className="font-semibold">
              {result.cityCondition.mode === 'rain'
                ? 'Rain flooding mode active in Karachi'
                : 'Roadblock alert active in Karachi'}
              {result.cityCondition.areas.length > 0 && (
                <span className="font-normal">
                  {' '}
                  · Affected: {result.cityCondition.areas.join(', ')}
                </span>
              )}
            </p>
            <p>
              {result.cityCondition.note ||
                (result.cityCondition.mode === 'rain'
                  ? 'Extra delays added to street buses and cars. Elevated BRT corridors are less affected.'
                  : 'Expect detours and +18 to +25 min on affected corridors.')}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !result ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white" />
          ))}
        </div>
      ) : result ? (
        <>
          {/* Unified Timing + Monthly Cost Strip */}
          <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-medium text-[#0F1F3D]">Right now in Karachi</span>
                <span>{result.departureAdvisor.periodLabel}</span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-[#0F1F3D]">
                {result.departureAdvisor.recommendation}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Traffic:{' '}
                <span
                  className={`font-medium capitalize ${
                    result.departureAdvisor.trafficLevel === 'heavy'
                      ? 'text-red-700'
                      : result.departureAdvisor.trafficLevel === 'moderate'
                        ? 'text-amber-700'
                        : 'text-teal-700'
                  }`}
                >
                  {result.departureAdvisor.trafficLevel}
                </span>
                {result.departureAdvisor.saveMinutesByWaiting30 > 0 && (
                  <>
                    {' · '}
                    <span className="font-mono tabular-nums text-teal-700">
                      ~{result.departureAdvisor.saveMinutesByWaiting30} min shorter in 30m
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-medium text-[#0F1F3D]">Monthly cost (22 round trips)</span>
                <span className="font-mono tabular-nums">{result.monthlySavings.cheapestMode}</span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-[#0F1F3D]">
                Save{' '}
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  PKR {result.monthlySavings.savingsVsCarPkr.toLocaleString()}/mo
                </span>{' '}
                vs AC Car
                {result.monthlySavings.savingsVsAutoPkr > 0 && (
                  <>
                    {' · '}
                    <span className="font-mono text-slate-700 tabular-nums">
                      PKR {result.monthlySavings.savingsVsAutoPkr.toLocaleString()} vs Auto
                    </span>
                  </>
                )}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Bus:{' '}
                <span className="font-mono tabular-nums text-slate-700">
                  PKR {result.monthlySavings.cheapestMonthlyPkr.toLocaleString()}
                </span>
                {' · '}Auto:{' '}
                <span className="font-mono tabular-nums text-slate-700">
                  PKR {result.monthlySavings.autoMonthlyPkr.toLocaleString()}
                </span>
                {' · '}Car:{' '}
                <span className="font-mono tabular-nums text-slate-700">
                  PKR {result.monthlySavings.carMonthlyPkr.toLocaleString()}
                </span>
              </p>
            </div>
          </section>

          {/* Controls Header */}
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-slate-500">
                <span className="font-mono tabular-nums">{result.distanceKm} km</span> estimated road distance
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span>{visibleOptions.length} options</span>
                {result.activeReportCount > 0 && (
                  <>
                    <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                    <span className="font-medium text-amber-700">
                      {result.activeReportCount} active live alert{result.activeReportCount > 1 ? 's' : ''}
                    </span>
                  </>
                )}
              </p>
              <h3 className="mt-1 text-xl font-semibold text-[#0F1F3D]">
                {result.from.name}
                {result.from.urdu ? (
                  <span className="font-urdu mx-1 text-base font-normal text-slate-500">
                    ({result.from.urdu})
                  </span>
                ) : null}{' '}
                to {result.to.name}
                {result.to.urdu ? (
                  <span className="font-urdu mx-1 text-base font-normal text-slate-500">
                    ({result.to.urdu})
                  </span>
                ) : null}
              </h3>
              {(result.nearestFromHub || result.nearestToHub) && (
                <p className="mt-1 text-xs text-slate-500">
                  Nearest transit hubs:{' '}
                  <span className="font-medium text-slate-700">
                    {result.nearestFromHub?.name ?? result.from.name}
                    {result.nearestFromHub ? ` (${result.nearestFromHub.distanceKm} km away)` : ''}
                  </span>
                  {' → '}
                  <span className="font-medium text-slate-700">
                    {result.nearestToHub?.name ?? result.to.name}
                    {result.nearestToHub ? ` (${result.nearestToHub.distanceKm} km away)` : ''}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
                role="tablist"
                aria-label="Sort route options"
              >
                {(
                  [
                    ['balanced', 'Best Value'],
                    ['cheapest', 'Cheapest'],
                    ['fastest', 'Fastest'],
                    ['calmest', 'Least Crowded'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={sortBy === key}
                    onClick={() => onChangeSort(key)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      sortBy === key
                        ? 'bg-white text-[#0F1F3D] shadow-sm'
                        : 'text-slate-600 hover:text-[#0F1F3D]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {hasWomenOnlyOption && (
                <button
                  type="button"
                  onClick={() => setWomenOnlyFilter((v) => !v)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors ${
                    womenOnlyFilter
                      ? 'border-pink-600 bg-pink-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-pink-50'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Pink Bus
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowMapPreview((v) => !v)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-[#0F1F3D] transition-colors hover:bg-slate-50"
              >
                <MapIcon className="h-3.5 w-3.5" />
                {showMapPreview ? 'Hide Map' : 'Show Map'}
              </button>

              <button
                type="button"
                onClick={saveCurrentTrip}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors ${
                  isCurrentSaved
                    ? 'border-teal-300 bg-teal-50 text-teal-800'
                    : 'border-slate-300 bg-white text-[#0F1F3D] hover:bg-slate-50'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {isCurrentSaved ? 'Saved' : 'Save trip'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onAskUrdu(
                    `${result.from.name} se ${result.to.name} jane ke liye sab se sasta aur tez rasta kaunsa hai?`
                  )
                }
                className="whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0F1F3D] transition-colors hover:bg-slate-50"
              >
                Ask in Roman Urdu
              </button>
            </div>
          </div>

          {/* Embedded Realistic Google Map Route Preview */}
          {showMapPreview && previewOption && (
            <div className="space-y-1.5">
              <RoutePreviewMap
                areas={areas}
                stopSequence={previewOption.stopSequence}
                label={previewOption.label}
                color={previewOption.isWomenOnly ? '#DB2777' : '#D97706'}
                exactFrom={result.from}
                exactTo={result.to}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onOpenFullMap}
                  className="text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-[#0F1F3D]"
                >
                  Open full Karachi live map (buses & delay alerts)
                </button>
              </div>
            </div>
          )}

          {/* Comparison Table */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <h4 className="text-sm font-semibold text-[#0F1F3D]">Route Options</h4>
              <p className="text-xs text-slate-500">Live delays included</p>
            </div>
            <div className="divide-y divide-slate-100">
              {visibleOptions.map((opt) => {
                const isExpanded = expandedId === opt.id;
                const farePct = Math.max(8, Math.round((opt.farePkr / maxFare) * 100));
                const timePct = Math.max(10, Math.round((opt.totalMinutes / maxTime) * 100));
                const crowdMeta = CROWD_LABEL[opt.crowdLevel];
                const tags: string[] = [];
                if (opt.id === cheapestId) tags.push('Lowest fare');
                if (opt.id === fastestId) tags.push('Fastest ride');
                if (opt.isWomenOnly) tags.push('Women-only');
                if (opt.kind === 'transfer_transit') tags.push('1 transfer');

                return (
                  <div key={opt.id} className="px-5 py-4 transition-colors hover:bg-slate-50/70">
                    <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
                      <div className="lg:col-span-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-[2px] ${getLineSwatchColor(opt.mode)}`}
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium text-[#0F1F3D]">{opt.label}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span>{opt.mode}</span>
                          {tags.map((t) => (
                            <span
                              key={t}
                              className={`font-medium ${t === 'Women-only' ? 'text-pink-700' : 'text-teal-700'}`}
                            >
                              · {t}
                            </span>
                          ))}
                          <span className={crowdMeta.cls}>· {crowdMeta.text}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{opt.comfortNote}</p>
                      </div>

                      <div className="lg:col-span-3">
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="text-slate-500">Est. time</span>
                          <span className="font-mono font-semibold text-[#0F1F3D] tabular-nums">
                            {opt.totalMinutes} min
                            {opt.delayPenaltyMinutes > 0 && (
                              <span className="ml-1 font-normal text-red-600">
                                (+{opt.delayPenaltyMinutes}m)
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                          <div
                            className={`h-full rounded-sm ${
                              opt.delayPenaltyMinutes > 0 ? 'bg-red-500' : 'bg-[#0F1F3D]'
                            }`}
                            style={{ width: `${timePct}%` }}
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-3">
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="text-slate-500">Est. fare</span>
                          <span className="font-mono font-semibold text-[#0F1F3D] tabular-nums">
                            PKR {opt.farePkr}
                            {opt.fareMinPkr !== opt.fareMaxPkr && (
                              <span className="ml-1 font-normal text-slate-400">
                                ({opt.fareMinPkr}–{opt.fareMaxPkr})
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                          <div
                            className="h-full rounded-sm bg-[#D97706]"
                            style={{ width: `${farePct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 lg:col-span-2">
                        <button
                          type="button"
                          onClick={() => shareSafeJourney(opt)}
                          title="Copy safe trip details for WhatsApp / family"
                          aria-label="Share trip summary"
                          className="inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          {copiedId === opt.id ? (
                            <Check className="h-3.5 w-3.5 text-teal-700" />
                          ) : (
                            <Share2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {opt.routeId && (
                          <button
                            type="button"
                            onClick={() => onReportRoute(opt.routeId, opt.fromArea)}
                            title="Report delay or crowding on this route"
                            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:border-amber-300 hover:text-amber-800"
                          >
                            <Flag className="h-3 w-3" />
                            Report
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : opt.id)}
                          aria-expanded={isExpanded}
                          className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          Stops
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {opt.cityWarning && (
                      <p className="mt-2.5 text-xs font-medium text-amber-800">
                        {opt.cityWarning}
                      </p>
                    )}

                    {opt.activeAlerts.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-start gap-2 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <div className="space-y-0.5">
                          {opt.activeAlerts.slice(0, 2).map((alert) => (
                            <p key={alert.reportId}>
                              <span className="font-semibold capitalize">{alert.type}</span>
                              {' · '}
                              <span>{alert.area}</span>
                              {alert.delayMinutes > 0 && (
                                <span className="font-mono tabular-nums">
                                  {' '}
                                  (+{alert.delayMinutes} min)
                                </span>
                              )}
                              {' — '}
                              <span>{alert.comment}</span>
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {isExpanded && (
                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5" />
                            Frequency: every{' '}
                            <span className="font-mono tabular-nums text-slate-700">
                              {opt.frequencyMin} min
                            </span>
                            <span aria-hidden="true">·</span>
                            Distance:{' '}
                            <span className="font-mono tabular-nums text-slate-700">
                              {opt.distanceKm} km
                            </span>
                            <span aria-hidden="true">·</span>
                            Monthly:{' '}
                            <span className="font-mono tabular-nums text-slate-700">
                              PKR {opt.monthlyCostPkr.toLocaleString()}
                            </span>
                          </span>
                          <span>
                            {opt.stopsCount} segment{opt.stopsCount > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-y-2 text-xs font-medium text-[#0F1F3D]">
                          {opt.stopSequence.map((stop, idx) => (
                            <div key={`${opt.id}-${stop}-${idx}`} className="flex items-center">
                              <span
                                className={
                                  stop === opt.transferAt
                                    ? 'rounded bg-amber-100 px-2 py-0.5 text-amber-900'
                                    : ''
                                }
                              >
                                {stop}
                                {stop === opt.transferAt ? ' (transfer)' : ''}
                              </span>
                              {idx < opt.stopSequence.length - 1 && (
                                <span className="mx-2 text-slate-300" aria-hidden="true">
                                  →
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Kiraya Checker (Overcharge Detector) + Ride Split Calculator */}
          <KirayaChecker
            options={result.options}
            selectedOptionId={expandedId}
            areaFallback={result.nearestFromHub?.name ?? result.from.name}
            routesLookup={routesLookup}
            onReported={onReported}
          />
        </>
      ) : null}
    </div>
  );
}
