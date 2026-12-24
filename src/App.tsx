import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Bus,
  Code2,
  Compass,
  Flag,
  LayoutDashboard,
  Lock,
  Map as MapIcon,
  Menu,
  MessageSquare,
  X,
} from 'lucide-react';
import AdminAuthGate from './components/AdminAuthGate';
import KarachiMapView from './components/KarachiMapView';
import ManagementView from './components/ManagementView';
import PythonSystemView from './components/PythonSystemView';
import ReportModal from './components/ReportModal';
import ReportsView from './components/ReportsView';
import RouteFinderView from './components/RouteFinderView';
import UrduAssistantView from './components/UrduAssistantView';
import type {
  AdminStatus,
  CityCondition,
  FleetVehicle,
  KarachiArea,
  OverviewStats,
  PassengerReport,
  PublicMapData,
  RouteSearchResponse,
  SelectedPlace,
  TransitRoute,
} from './types';

const DEFAULT_CITY_CONDITION: CityCondition = {
  mode: 'normal',
  areas: [],
  note: '',
  updatedAt: '',
};

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const DEFAULT_FROM_PLACE: SelectedPlace = {
  name: 'Gulshan-e-Iqbal',
  address: 'East, Karachi',
  lat: 24.918,
  lng: 67.0971,
  source: 'preset',
};

const DEFAULT_TO_PLACE: SelectedPlace = {
  name: 'Clifton',
  address: 'South, Karachi',
  lat: 24.8138,
  lng: 67.03,
  source: 'preset',
};

type NavView = 'routes' | 'map' | 'urdu' | 'reports' | 'management' | 'python';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof Compass }> = [
  { id: 'routes', label: 'Find Route', icon: Compass },
  { id: 'map', label: 'Live Map', icon: MapIcon },
  { id: 'urdu', label: 'Ask in Urdu', icon: MessageSquare },
  { id: 'reports', label: 'Live Reports', icon: AlertCircle },
  { id: 'management', label: 'Management', icon: LayoutDashboard },
  { id: 'python', label: 'Python System', icon: Code2 },
];

const VIEW_TITLES: Record<NavView, string> = {
  routes: 'Route Finder',
  map: 'Transit Map',
  urdu: 'Urdu Helper',
  reports: 'Passenger Reports',
  management: 'Management',
  python: 'Python Edition',
};

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('routes');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [areas, setAreas] = useState<KarachiArea[]>([]);
  const [routes, setRoutes] = useState<TransitRoute[]>([]);
  const [reports, setReports] = useState<PassengerReport[]>([]);
  const [mapData, setMapData] = useState<PublicMapData | null>(null);
  const [cityCondition, setCityCondition] = useState<CityCondition>(DEFAULT_CITY_CONDITION);

  // Admin auth token stored strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    configuredViaEnv: false,
    needsSetup: false,
    authenticated: false,
  });
  const [fleet, setFleet] = useState<FleetVehicle[]>([]);
  const [overview, setOverview] = useState<OverviewStats | null>(null);

  // Route finder state (supports any Google Maps Karachi location + presets)
  const [fromPlace, setFromPlace] = useState<SelectedPlace>(DEFAULT_FROM_PLACE);
  const [toPlace, setToPlace] = useState<SelectedPlace>(DEFAULT_TO_PLACE);
  const [sortBy, setSortBy] = useState<'balanced' | 'cheapest' | 'fastest' | 'calmest'>('balanced');
  const [searchResult, setSearchResult] = useState<RouteSearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Report modal state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportDefaultRouteId, setReportDefaultRouteId] = useState<string | null>(null);
  const [reportDefaultArea, setReportDefaultArea] = useState<string | undefined>(undefined);

  // Urdu prefill
  const [urduPrefill, setUrduPrefill] = useState('');

  const runSearch = useCallback(
    async (
      fromOverride?: SelectedPlace,
      toOverride?: SelectedPlace,
      sortOverride?: 'balanced' | 'cheapest' | 'fastest' | 'calmest'
    ) => {
      const f = fromOverride ?? fromPlace;
      const t = toOverride ?? toPlace;
      const s = sortOverride ?? sortBy;
      if (fromOverride) setFromPlace(fromOverride);
      if (toOverride) setToPlace(toOverride);
      setSearchLoading(true);
      setSearchError(null);
      try {
        const params = new URLSearchParams({
          from: f.name,
          to: t.name,
          sort: s,
        });
        if (Number.isFinite(f.lat) && Number.isFinite(f.lng)) {
          params.set('fromLat', String(f.lat));
          params.set('fromLng', String(f.lng));
        }
        if (Number.isFinite(t.lat) && Number.isFinite(t.lng)) {
          params.set('toLat', String(t.lat));
          params.set('toLng', String(t.lng));
        }
        const res = await fetch(`/api/search?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not find routes.');
        setSearchResult(data);
      } catch (err: unknown) {
        setSearchError(err instanceof Error ? err.message : 'Unable to search routes.');
      } finally {
        setSearchLoading(false);
      }
    },
    [fromPlace, toPlace, sortBy]
  );

  const loadPublic = useCallback(async () => {
    const [aRes, rtRes, repRes, mapRes, cityRes] = await Promise.all([
      fetch('/api/areas'),
      fetch('/api/routes'),
      fetch('/api/reports'),
      fetch('/api/map-data'),
      fetch('/api/city-condition'),
    ]);
    if (aRes.ok) setAreas(await aRes.json());
    if (rtRes.ok) setRoutes(await rtRes.json());
    if (repRes.ok) setReports(await repRes.json());
    if (mapRes.ok) setMapData(await mapRes.json());
    if (cityRes.ok) setCityCondition(await cityRes.json());
  }, []);

  const loadAdminStatus = useCallback(async (token: string | null) => {
    const res = await fetch('/api/admin/status', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) {
      const data: AdminStatus = await res.json();
      setAdminStatus(data);
      if (!data.authenticated && token) {
        setAdminToken(null);
      }
    }
  }, []);

  const loadAdminData = useCallback(async (token: string) => {
    const headers = { Authorization: `Bearer ${token}` };
    const [flRes, ovRes] = await Promise.all([
      fetch('/api/fleet', { headers }),
      fetch('/api/overview', { headers }),
    ]);
    if (flRes.status === 401 || ovRes.status === 401) {
      setAdminToken(null);
      setFleet([]);
      setOverview(null);
      await loadAdminStatus(null);
      return;
    }
    if (flRes.ok) setFleet(await flRes.json());
    if (ovRes.ok) setOverview(await ovRes.json());
  }, [loadAdminStatus]);

  useEffect(() => {
    loadPublic();
    loadAdminStatus(null);
  }, [loadPublic, loadAdminStatus]);

  useEffect(() => {
    if (adminToken) {
      loadAdminData(adminToken);
    }
  }, [adminToken, loadAdminData]);

  useEffect(() => {
    if (areas.length > 0 && !searchResult && !searchLoading) {
      runSearch(fromPlace, toPlace, sortBy);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas.length]);

  const handleRefreshAfterMutation = useCallback(async () => {
    await loadPublic();
    if (adminToken) {
      await loadAdminData(adminToken);
    }
    if (fromPlace.name && toPlace.name) {
      await runSearch(fromPlace, toPlace, sortBy);
    }
  }, [loadPublic, loadAdminData, adminToken, runSearch, fromPlace, toPlace, sortBy]);

  const handleAdminAuthenticated = async (token: string) => {
    setAdminToken(token);
    await loadAdminStatus(token);
    await loadAdminData(token);
  };

  const handleAdminSignOut = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
    }
    setAdminToken(null);
    setFleet([]);
    setOverview(null);
    await loadAdminStatus(null);
  };

  const handleChangeSort = (val: 'balanced' | 'cheapest' | 'fastest' | 'calmest') => {
    setSortBy(val);
    runSearch(fromPlace, toPlace, val);
  };

  const handleSwap = () => {
    const prevFrom = fromPlace;
    const prevTo = toPlace;
    setFromPlace(prevTo);
    setToPlace(prevFrom);
    runSearch(prevTo, prevFrom, sortBy);
  };

  const openReportModal = (routeId: string | null = null, area?: string) => {
    setReportDefaultRouteId(routeId);
    setReportDefaultArea(area);
    setReportModalOpen(true);
  };

  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  const appShell = (
    <div className="flex min-h-screen bg-[#F6F8FB] text-[#0F1F3D]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#091326]/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#0F1F3D] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5">
            <Bus className="h-5 w-5 text-amber-400" />
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              Safar Saathi
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="rounded p-1 text-slate-300 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-white/12 text-white'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className={`h-4 w-4 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {item.id === 'reports' && openReportsCount > 0 && (
                  <span className="font-mono text-xs text-amber-300 tabular-nums">
                    {openReportsCount}
                  </span>
                )}
                {item.id === 'management' && !adminToken && (
                  <Lock className="h-3.5 w-3.5 text-slate-400" aria-label="Admin login required" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 text-xs text-slate-400">
          <p className="font-medium text-slate-200">CodeStorm · Karachi</p>
          <p className="mt-0.5 leading-relaxed">
            Transit helper for daily Karachi commutes.
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-lg font-semibold text-[#0F1F3D]">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => openReportModal(null, searchResult?.nearestFromHub?.name ?? fromPlace.name)}
            className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[#D97706] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#B45309]"
          >
            <Flag className="h-3.5 w-3.5" />
            Report Issue
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 p-4 md:p-8">
          {activeView === 'routes' && (
            <RouteFinderView
              areas={areas}
              routesLookup={routes}
              fromPlace={fromPlace}
              toPlace={toPlace}
              mapsEnabled={Boolean(MAPS_API_KEY)}
              sortBy={sortBy}
              result={searchResult}
              loading={searchLoading}
              error={searchError}
              onChangeFromPlace={setFromPlace}
              onChangeToPlace={setToPlace}
              onSwap={handleSwap}
              onChangeSort={handleChangeSort}
              onSearch={(f, t) => runSearch(f, t, sortBy)}
              onLoadOfflineSnapshot={(snapshot) => {
                setSearchError(null);
                setSearchResult(snapshot);
              }}
              onReportRoute={(routeId, area) => openReportModal(routeId, area)}
              onReported={handleRefreshAfterMutation}
              onAskUrdu={(prefill) => {
                setUrduPrefill(prefill);
                setActiveView('urdu');
              }}
              onOpenFullMap={() => setActiveView('map')}
            />
          )}

          {activeView === 'map' && (
            <KarachiMapView
              mapData={mapData}
              onSelectTrip={(from, to) => {
                const fArea = areas.find((a) => a.name === from);
                const tArea = areas.find((a) => a.name === to);
                const nextFrom: SelectedPlace = fArea
                  ? { name: fArea.name, address: `${fArea.zone}, Karachi`, lat: fArea.lat, lng: fArea.lng, source: 'preset' }
                  : { name: from, lat: DEFAULT_FROM_PLACE.lat, lng: DEFAULT_FROM_PLACE.lng, source: 'preset' };
                const nextTo: SelectedPlace = tArea
                  ? { name: tArea.name, address: `${tArea.zone}, Karachi`, lat: tArea.lat, lng: tArea.lng, source: 'preset' }
                  : { name: to, lat: DEFAULT_TO_PLACE.lat, lng: DEFAULT_TO_PLACE.lng, source: 'preset' };
                runSearch(nextFrom, nextTo, sortBy);
                setActiveView('routes');
              }}
              onReportHere={(area) => openReportModal(null, area)}
            />
          )}

          {activeView === 'urdu' && (
            <UrduAssistantView
              prefillQuery={urduPrefill}
              onClearPrefill={() => setUrduPrefill('')}
            />
          )}

          {activeView === 'reports' && (
            <ReportsView
              reports={reports}
              routes={routes}
              onOpenReportModal={() => openReportModal(null, searchResult?.nearestFromHub?.name ?? fromPlace.name)}
            />
          )}

          {activeView === 'management' &&
            (adminToken ? (
              <ManagementView
                adminToken={adminToken}
                overview={overview}
                routes={routes}
                reports={reports}
                fleet={fleet}
                areas={areas}
                cityCondition={cityCondition}
                onRefresh={handleRefreshAfterMutation}
                onSignOut={handleAdminSignOut}
              />
            ) : (
              <AdminAuthGate
                status={adminStatus}
                onAuthenticated={handleAdminAuthenticated}
                onRefreshStatus={() => loadAdminStatus(adminToken)}
              />
            ))}

          {activeView === 'python' && <PythonSystemView />}
        </main>
      </div>

      <ReportModal
        open={reportModalOpen}
        routes={routes}
        areas={areas}
        defaultRouteId={reportDefaultRouteId}
        defaultArea={reportDefaultArea}
        onClose={() => setReportModalOpen(false)}
        onSubmitted={handleRefreshAfterMutation}
      />
    </div>
  );

  if (MAPS_API_KEY) {
    return (
      <APIProvider
        apiKey={MAPS_API_KEY}
        language="en"
        region="PK"
        libraries={['places', 'marker', 'routes']}
      >
        {appShell}
      </APIProvider>
    );
  }

  return appShell;
}
