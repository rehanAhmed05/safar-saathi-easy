import { useEffect, useState } from 'react';
import { Download, LogOut, Plus, Trash2, Check, X } from 'lucide-react';
import type {
  CityCondition,
  CityConditionMode,
  FleetStatus,
  FleetVehicle,
  KarachiArea,
  OverviewStats,
  PassengerReport,
  ReportStatus,
  RouteStatus,
  ServiceType,
  TransitRoute,
} from '../types';

interface ManagementViewProps {
  adminToken: string;
  overview: OverviewStats | null;
  routes: TransitRoute[];
  reports: PassengerReport[];
  fleet: FleetVehicle[];
  areas: KarachiArea[];
  cityCondition: CityCondition;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

const SERVICE_TYPES: ServiceType[] = [
  'Peoples Bus',
  'Green Line BRT',
  'Orange Line BRT',
  'Pink Bus',
  'Minibus / Coach',
];

const FLEET_STATUS_LABEL: Record<FleetStatus, { text: string; cls: string }> = {
  on_time: { text: 'On Time', cls: 'text-teal-700' },
  delayed: { text: 'Delayed', cls: 'text-amber-700' },
  crowded: { text: 'Crowded', cls: 'text-red-700' },
  maintenance: { text: 'Maintenance', cls: 'text-slate-500' },
};

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ManagementView({
  adminToken,
  overview,
  routes,
  reports,
  fleet,
  areas,
  cityCondition,
  onRefresh,
  onSignOut,
}: ManagementViewProps) {
  const authHeaders = (json = true): HeadersInit => ({
    Authorization: `Bearer ${adminToken}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  });
  const [tab, setTab] = useState<'overview' | 'reports' | 'routes' | 'fleet'>('overview');
  const [bannerFailed, setBannerFailed] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [showAddRoute, setShowAddRoute] = useState(false);
  const [showAddFleet, setShowAddFleet] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // City condition (Normal / Rain / Roadblock) editor state
  const [cityMode, setCityMode] = useState<CityConditionMode>(cityCondition.mode);
  const [cityAreas, setCityAreas] = useState<string[]>(cityCondition.areas);
  const [cityNote, setCityNote] = useState<string>(cityCondition.note);
  const [savingCity, setSavingCity] = useState(false);

  useEffect(() => {
    setCityMode(cityCondition.mode);
    setCityAreas(cityCondition.areas);
    setCityNote(cityCondition.note);
  }, [cityCondition.mode, cityCondition.note, cityCondition.updatedAt]);

  // Add route form state
  const [rCode, setRCode] = useState('');
  const [rName, setRName] = useState('');
  const [rType, setRType] = useState<ServiceType>('Peoples Bus');
  const [rBaseFare, setRBaseFare] = useState('50');
  const [rMaxFare, setRMaxFare] = useState('100');
  const [rFreq, setRFreq] = useState('15');
  const [rStops, setRStops] = useState('Saddar, Numaish, Gulshan-e-Iqbal, Karachi University');

  // Add fleet form state
  const [fUnit, setFUnit] = useState('');
  const [fRouteId, setFRouteId] = useState(routes[0]?.id || '');
  const [fDriver, setFDriver] = useState('');
  const [fCap, setFCap] = useState('60');
  const [fArea, setFArea] = useState(areas[0]?.name || 'Saddar');

  function notify(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2800);
  }

  function toggleCityArea(name: string) {
    setCityAreas((prev) =>
      prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name].slice(0, 12)
    );
  }

  async function saveCityCondition() {
    setSavingCity(true);
    try {
      const res = await fetch('/api/city-condition', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          mode: cityMode,
          areas: cityMode === 'normal' ? [] : cityAreas,
          note: cityMode === 'normal' ? '' : cityNote.trim(),
        }),
      });
      if (res.status === 401) {
        onSignOut();
        return;
      }
      if (res.ok) {
        await onRefresh();
        notify(
          cityMode === 'normal'
            ? 'City status reset to normal.'
            : `${cityMode === 'rain' ? 'Rain flooding' : 'Roadblock'} alert published to all commuters.`
        );
      }
    } finally {
      setSavingCity(false);
    }
  }

  async function updateReport(id: string, status: ReportStatus, managementNote?: string) {
    const res = await fetch(`/api/reports/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status, ...(managementNote !== undefined ? { managementNote } : {}) }),
    });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      setEditingNoteId(null);
      await onRefresh();
      notify(`Report updated to ${status}.`);
    }
  }

  async function deleteReport(id: string) {
    const res = await fetch(`/api/reports/${id}`, { method: 'DELETE', headers: authHeaders(false) });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      await onRefresh();
      notify('Report removed.');
    }
  }

  async function handleAddRoute(e: React.FormEvent) {
    e.preventDefault();
    const stops = rStops
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/routes', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        code: rCode.trim(),
        name: rName.trim(),
        serviceType: rType,
        baseFarePkr: Number(rBaseFare) || 50,
        maxFarePkr: Number(rMaxFare) || 100,
        frequencyMin: Number(rFreq) || 15,
        stops,
      }),
    });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      setRCode('');
      setRName('');
      setShowAddRoute(false);
      await onRefresh();
      notify('New route added and available to commuters.');
    }
  }

  async function updateRouteStatus(id: string, status: RouteStatus) {
    const res = await fetch(`/api/routes/${id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      await onRefresh();
      notify(`Route status set to ${status}.`);
    }
  }

  async function deleteRoute(id: string) {
    const res = await fetch(`/api/routes/${id}`, { method: 'DELETE', headers: authHeaders(false) });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      await onRefresh();
      notify('Route deleted.');
    }
  }

  async function handleAddFleet(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/fleet', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        unitNumber: fUnit.trim(),
        routeId: fRouteId || routes[0]?.id,
        driverName: fDriver.trim() || 'Assigned Driver',
        capacity: Number(fCap) || 60,
        currentArea: fArea,
      }),
    });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      setFUnit('');
      setFDriver('');
      setShowAddFleet(false);
      await onRefresh();
      notify('Fleet vehicle registered.');
    }
  }

  async function updateFleetStatus(id: string, status: FleetStatus) {
    const res = await fetch(`/api/fleet/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      await onRefresh();
      notify('Vehicle status updated.');
    }
  }

  async function deleteFleet(id: string) {
    const res = await fetch(`/api/fleet/${id}`, { method: 'DELETE', headers: authHeaders(false) });
    if (res.status === 401) {
      onSignOut();
      return;
    }
    if (res.ok) {
      await onRefresh();
      notify('Vehicle removed.');
    }
  }

  const maxTypeCount = overview
    ? Math.max(...overview.reportsByType.map((t) => t.count), 1)
    : 1;

  return (
    <div className="space-y-6">
      {/* Operations Banner */}
      <section className="relative overflow-hidden rounded-lg border border-slate-200 bg-[#0F1F3D]">
        {!bannerFailed ? (
          <img
            src="/src/assets/images/karachi_corridor_aerial_1798141380985.jpg"
            alt="Aerial view of a major coastal transit highway corridor"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-r from-[#091326] to-[#1E3A5F]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#091326]/90 via-[#0F1F3D]/80 to-[#091326]/65" />

        <div className="relative z-10 flex flex-col justify-between gap-4 p-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-medium text-amber-300">Management</p>
            <h2 className="mt-1 text-2xl font-semibold text-white">
              Transit Management
            </h2>
            <p className="mt-1 max-w-xl text-sm text-slate-200">
              Update routes and fares, track active buses, triage passenger reports, and download CSVs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'safar_saathi_reports.csv',
                  ['ID', 'Route', 'Bus', 'Area', 'Type', 'Severity', 'Delay Min', 'Crowd', 'Status', 'Comment'],
                  reports.map((r) => [
                    r.id,
                    r.routeCode,
                    r.busNumber,
                    r.area,
                    r.type,
                    r.severity,
                    r.delayMinutes,
                    r.crowdLevel,
                    r.status,
                    r.comment,
                  ])
                )
              }
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/25 bg-[#091326]/60 px-3 text-xs font-medium text-white transition-colors hover:bg-[#091326]/85"
            >
              <Download className="h-3.5 w-3.5" />
              Reports CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'safar_saathi_routes.csv',
                  ['Code', 'Name', 'Service', 'Status', 'Base Fare PKR', 'Max Fare PKR', 'Frequency Min', 'Stops'],
                  routes.map((rt) => [
                    rt.code,
                    rt.name,
                    rt.serviceType,
                    rt.status,
                    rt.baseFarePkr,
                    rt.maxFarePkr,
                    rt.frequencyMin,
                    rt.stops.join(' -> '),
                  ])
                )
              }
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/25 bg-[#091326]/60 px-3 text-xs font-medium text-white transition-colors hover:bg-[#091326]/85"
            >
              <Download className="h-3.5 w-3.5" />
              Routes CSV
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#D97706] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#B45309]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </section>

      {feedback && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800">
          {feedback}
        </div>
      )}

      {/* Karachi City Alert Mode Switch (Rain / Roadblock) */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#0F1F3D]">Karachi city condition</p>
            <p className="text-xs text-slate-500">
              Adds rain flooding or roadblock delay warnings across Find Route and Urdu Helper.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1" role="group" aria-label="City condition mode">
              {(
                [
                  ['normal', 'Normal'],
                  ['rain', 'Rain flooding'],
                  ['roadblock', 'Roadblock'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCityMode(key)}
                  className={`h-7 whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors ${
                    cityMode === key
                      ? 'bg-white text-[#0F1F3D] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F1F3D]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={saveCityCondition}
              disabled={savingCity}
              className="h-9 rounded-md bg-[#0F1F3D] px-3.5 text-xs font-medium text-white hover:bg-[#182E54] disabled:opacity-60"
            >
              {savingCity ? 'Saving...' : 'Update alert'}
            </button>
          </div>
        </div>

        {cityMode !== 'normal' && (
          <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
            <input
              type="text"
              value={cityNote}
              onChange={(e) => setCityNote(e.target.value)}
              placeholder={
                cityMode === 'rain'
                  ? 'Short note (e.g. Heavy waterlogging near Numaish and Karsaz underpass)'
                  : 'Short note (e.g. Protest near Empress Market, avoid Saddar loop)'
              }
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs text-[#0F1F3D]"
            />
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-slate-500">
                Select affected areas (leave empty for city-wide):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {areas.slice(0, 14).map((a) => {
                  const selected = cityAreas.includes(a.name);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => toggleCityArea(a.name)}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-[#0F1F3D] bg-[#0F1F3D] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Unified 4-Column Metric Strip */}
      {overview && (
        <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white lg:grid-cols-4 lg:divide-y-0">
          <div className="p-4">
            <p className="text-xs text-slate-500">Active routes</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#0F1F3D] tabular-nums">
              {overview.activeRoutes}
              <span className="ml-1 text-sm font-normal text-slate-400">
                / {overview.totalRoutes}
              </span>
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Fleet in service</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#0F1F3D] tabular-nums">
              {overview.activeFleet}
              <span className="ml-1 text-sm font-normal text-slate-400">
                ({overview.maintenanceFleet} maint.)
              </span>
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Open reports</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#0F1F3D] tabular-nums">
              {overview.openReports}
              <span className="ml-1 text-sm font-normal text-slate-400">
                ({overview.reviewingReports} review)
              </span>
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Avg delay</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#0F1F3D] tabular-nums">
              {overview.avgReportedDelayMin}
              <span className="ml-1 text-sm font-normal text-slate-400">min</span>
            </p>
          </div>
        </section>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1" role="tablist">
          {(
            [
              ['overview', 'Overview'],
              ['reports', `Reports (${reports.filter((r) => r.status !== 'resolved').length})`],
              ['routes', `Routes (${routes.length})`],
              ['fleet', `Fleet (${fleet.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === key
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F1F3D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'routes' && (
          <button
            type="button"
            onClick={() => setShowAddRoute((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F1F3D] px-3.5 text-xs font-medium text-white hover:bg-[#182E54]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Route
          </button>
        )}
        {tab === 'fleet' && (
          <button
            type="button"
            onClick={() => setShowAddFleet((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0F1F3D] px-3.5 text-xs font-medium text-white hover:bg-[#182E54]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Vehicle
          </button>
        )}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && overview && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
            <div className="border-b border-slate-200 px-5 py-3">
              <h3 className="text-sm font-semibold text-[#0F1F3D]">Most Affected Routes</h3>
            </div>
            {overview.topAffectedRoutes.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500">
                All Karachi routes are currently clear with no active passenger reports.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Route</th>
                      <th className="px-3 py-2.5 text-right font-medium">Open Issues</th>
                      <th className="px-3 py-2.5 text-right font-medium">Avg Delay</th>
                      <th className="px-5 py-2.5 text-right font-medium">High Crowd</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.topAffectedRoutes.map((row) => (
                      <tr key={row.routeId} className="hover:bg-slate-50">
                        <td className="px-5 py-3">
                          <span className="font-semibold text-[#0F1F3D]">{row.routeCode}</span>
                          <span className="ml-2 text-slate-500">{row.routeName}</span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-medium text-[#0F1F3D] tabular-nums">
                          {row.openIssues}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-amber-700 tabular-nums">
                          {row.avgDelayMin} min
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-red-700 tabular-nums">
                          {row.highCrowdCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
            <h3 className="text-sm font-semibold text-[#0F1F3D]">Reports by Issue Type</h3>
            <div className="mt-4 space-y-3.5">
              {overview.reportsByType.map((item) => (
                <div key={item.type}>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700">{item.label}</span>
                    <span className="font-mono font-medium text-[#0F1F3D] tabular-nums">
                      {item.count}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                    <div
                      className="h-full rounded-sm bg-[#0F1F3D]"
                      style={{
                        width: `${Math.max(item.count > 0 ? 8 : 0, Math.round((item.count / maxTypeCount) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {overview.overchargeHotspots.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold text-[#0F1F3D]">Overcharge hotspots</h4>
                <div className="mt-2 space-y-1.5 text-xs">
                  {overview.overchargeHotspots.map((spot) => (
                    <div key={spot.area} className="flex items-center justify-between">
                      <span className="text-slate-700">{spot.area}</span>
                      <span className="font-mono font-medium text-red-700 tabular-nums">
                        {spot.count} report{spot.count === 1 ? '' : 's'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* REPORTS TRIAGE TAB */}
      {tab === 'reports' && (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Route & Area</th>
                  <th className="px-4 py-2.5 font-medium">Issue</th>
                  <th className="px-4 py-2.5 font-medium">Comment & Dispatch Note</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((rep) => (
                  <tr key={rep.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-semibold text-[#0F1F3D]">{rep.routeCode}</p>
                      <p className="text-slate-500">
                        {rep.area} · {rep.busNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="capitalize font-medium text-[#0F1F3D]">{rep.type}</p>
                      <p className="font-mono text-slate-500 tabular-nums">
                        +{rep.delayMinutes}m · {rep.severity}
                      </p>
                    </td>
                    <td className="min-w-[260px] px-4 py-3">
                      <p className="text-slate-800">{rep.comment}</p>
                      {editingNoteId === rep.id ? (
                        <div className="mt-2 flex items-center gap-2">
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Add management note..."
                            className="h-8 flex-1 rounded border border-slate-300 bg-white px-2 text-xs text-[#0F1F3D]"
                          />
                          <button
                            type="button"
                            onClick={() => updateReport(rep.id, rep.status, noteDraft)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded bg-[#0F1F3D] text-white"
                            aria-label="Save note"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-300 text-slate-600"
                            aria-label="Cancel note"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(rep.id);
                            setNoteDraft(rep.managementNote || '');
                          }}
                          className="mt-1 text-left text-[11px] text-slate-500 underline decoration-slate-300 hover:text-[#0F1F3D]"
                        >
                          {rep.managementNote ? `Note: ${rep.managementNote}` : 'Add dispatch note'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={rep.status}
                        onChange={(e) => updateReport(rep.id, e.target.value as ReportStatus)}
                        aria-label={`Status for report ${rep.id}`}
                        className="h-8 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-[#0F1F3D]"
                      >
                        <option value="open">Open</option>
                        <option value="reviewing">In Review</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteReport(rep.id)}
                        aria-label="Delete report"
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ROUTES CRUD TAB */}
      {tab === 'routes' && (
        <div className="space-y-4">
          {showAddRoute && (
            <form
              onSubmit={handleAddRoute}
              className="grid gap-3 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-6"
            >
              <input
                required
                placeholder="Code (e.g. PBS R-12)"
                value={rCode}
                onChange={(e) => setRCode(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 text-xs text-[#0F1F3D]"
              />
              <input
                required
                placeholder="Route name"
                value={rName}
                onChange={(e) => setRName(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 text-xs text-[#0F1F3D] lg:col-span-2"
              />
              <select
                value={rType}
                onChange={(e) => setRType(e.target.value as ServiceType)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs text-[#0F1F3D]"
              >
                {SERVICE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                type="number"
                placeholder="Base PKR"
                value={rBaseFare}
                onChange={(e) => setRBaseFare(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 font-mono text-xs text-[#0F1F3D] tabular-nums"
              />
              <input
                type="number"
                placeholder="Max PKR"
                value={rMaxFare}
                onChange={(e) => setRMaxFare(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 font-mono text-xs text-[#0F1F3D] tabular-nums"
              />
              <input
                required
                placeholder="Stops separated by commas"
                value={rStops}
                onChange={(e) => setRStops(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 text-xs text-[#0F1F3D] sm:col-span-2 lg:col-span-4"
              />
              <input
                type="number"
                placeholder="Freq (min)"
                value={rFreq}
                onChange={(e) => setRFreq(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 font-mono text-xs text-[#0F1F3D] tabular-nums"
              />
              <button
                type="submit"
                className="h-9 rounded-md bg-[#D97706] px-4 text-xs font-semibold text-white hover:bg-[#B45309]"
              >
                Save Route
              </button>
            </form>
          )}

          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Code & Name</th>
                    <th className="px-4 py-2.5 font-medium">Service</th>
                    <th className="px-4 py-2.5 text-right font-medium">Fare (PKR)</th>
                    <th className="px-4 py-2.5 text-right font-medium">Freq.</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {routes.map((rt) => (
                    <tr key={rt.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0F1F3D]">{rt.code}</p>
                        <p className="text-slate-500">
                          {rt.name} · {rt.stops.length} stops
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{rt.serviceType}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#0F1F3D] tabular-nums">
                        {rt.baseFarePkr}–{rt.maxFarePkr}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                        {rt.frequencyMin}m
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={rt.status}
                          onChange={(e) => updateRouteStatus(rt.id, e.target.value as RouteStatus)}
                          aria-label={`Status for ${rt.code}`}
                          className="h-8 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-[#0F1F3D]"
                        >
                          <option value="active">Active</option>
                          <option value="delayed">Delayed</option>
                          <option value="maintenance">Maintenance</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRoute(rt.id)}
                          aria-label={`Delete ${rt.code}`}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* FLEET TAB */}
      {tab === 'fleet' && (
        <div className="space-y-4">
          {showAddFleet && (
            <form
              onSubmit={handleAddFleet}
              className="grid gap-3 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-6"
            >
              <input
                required
                placeholder="Unit (e.g. PBS-502)"
                value={fUnit}
                onChange={(e) => setFUnit(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 text-xs text-[#0F1F3D]"
              />
              <select
                value={fRouteId}
                onChange={(e) => setFRouteId(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs text-[#0F1F3D]"
              >
                {routes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.code}
                  </option>
                ))}
              </select>
              <input
                placeholder="Driver name"
                value={fDriver}
                onChange={(e) => setFDriver(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 text-xs text-[#0F1F3D]"
              />
              <input
                type="number"
                placeholder="Capacity"
                value={fCap}
                onChange={(e) => setFCap(e.target.value)}
                className="h-9 rounded-md border border-slate-300 px-3 font-mono text-xs text-[#0F1F3D] tabular-nums"
              />
              <select
                value={fArea}
                onChange={(e) => setFArea(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs text-[#0F1F3D]"
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-9 rounded-md bg-[#D97706] px-4 text-xs font-semibold text-white hover:bg-[#B45309]"
              >
                Add Unit
              </button>
            </form>
          )}

          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Unit</th>
                    <th className="px-4 py-2.5 font-medium">Route</th>
                    <th className="px-4 py-2.5 font-medium">Driver</th>
                    <th className="px-4 py-2.5 font-medium">Current Stop</th>
                    <th className="px-4 py-2.5 text-right font-medium">Seats</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fleet.map((unit) => {
                    const rt = routes.find((r) => r.id === unit.routeId);
                    const statusMeta = FLEET_STATUS_LABEL[unit.status];
                    return (
                      <tr key={unit.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-[#0F1F3D]">
                          {unit.unitNumber}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{rt?.code ?? unit.serviceType}</td>
                        <td className="px-4 py-3 text-slate-700">{unit.driverName}</td>
                        <td className="px-4 py-3 text-slate-600">{unit.currentArea}</td>
                        <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                          {unit.capacity}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={unit.status}
                            onChange={(e) =>
                              updateFleetStatus(unit.id, e.target.value as FleetStatus)
                            }
                            aria-label={`Fleet status for ${unit.unitNumber}`}
                            className={`h-8 rounded border border-slate-300 bg-white px-2 text-xs font-medium ${statusMeta.cls}`}
                          >
                            <option value="on_time">On Time</option>
                            <option value="delayed">Delayed</option>
                            <option value="crowded">Crowded</option>
                            <option value="maintenance">Maintenance</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => deleteFleet(unit.id)}
                            aria-label={`Remove ${unit.unitNumber}`}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
