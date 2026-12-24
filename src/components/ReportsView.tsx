import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Flag, Users } from 'lucide-react';
import type { PassengerReport, ReportStatus, ReportType, TransitRoute } from '../types';

interface ReportsViewProps {
  reports: PassengerReport[];
  routes: TransitRoute[];
  onOpenReportModal: () => void;
}

const TYPE_LABEL: Record<ReportType, string> = {
  delay: 'Delay',
  crowded: 'Crowded Bus',
  breakdown: 'Breakdown',
  diversion: 'Diversion',
  overcharge: 'Fare Overcharge',
};

const STATUS_LABEL: Record<ReportStatus, { text: string; cls: string }> = {
  open: { text: 'Open', cls: 'text-red-700' },
  reviewing: { text: 'In Review', cls: 'text-amber-700' },
  resolved: { text: 'Resolved', cls: 'text-teal-700' },
};

function timeAgo(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export default function ReportsView({
  reports,
  routes,
  onOpenReportModal,
}: ReportsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ReportType>('all');
  const [routeFilter, setRouteFilter] = useState<string>('all');

  const filtered = useMemo(
    () =>
      reports
        .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
        .filter((r) => (typeFilter === 'all' ? true : r.type === typeFilter))
        .filter((r) => (routeFilter === 'all' ? true : r.routeId === routeFilter)),
    [reports, statusFilter, typeFilter, routeFilter]
  );

  const openCount = reports.filter((r) => r.status === 'open').length;
  const delayAvg = useMemo(() => {
    const active = reports.filter((r) => r.status !== 'resolved' && r.delayMinutes > 0);
    return active.length
      ? Math.round(active.reduce((s, r) => s + r.delayMinutes, 0) / active.length)
      : 0;
  }, [reports]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-mono tabular-nums">{openCount}</span> open alerts
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            Avg active delay{' '}
            <span className="font-mono tabular-nums">{delayAvg} min</span>
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-[#0F1F3D]">
            Live Passenger Reports
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenReportModal}
          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[#D97706] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#B45309]"
        >
          <Flag className="h-4 w-4" />
          Report Delay or Crowd
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1" role="tablist">
          {(
            [
              ['all', 'All'],
              ['open', 'Open'],
              ['reviewing', 'In Review'],
              ['resolved', 'Resolved'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === key
                  ? 'bg-white text-[#0F1F3D] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F1F3D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | ReportType)}
          aria-label="Filter by issue type"
          className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
        >
          <option value="all">All issue types</option>
          <option value="delay">Delay</option>
          <option value="crowded">Crowded Bus</option>
          <option value="breakdown">Breakdown</option>
          <option value="diversion">Diversion</option>
          <option value="overcharge">Fare Overcharge</option>
        </select>

        <select
          value={routeFilter}
          onChange={(e) => setRouteFilter(e.target.value)}
          aria-label="Filter by route"
          className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
        >
          <option value="all">All routes</option>
          {routes.map((rt) => (
            <option key={rt.id} value={rt.id}>
              {rt.code} — {rt.name}
            </option>
          ))}
        </select>
      </div>

      {/* Reports List */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <AlertTriangle className="h-6 w-6 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-[#0F1F3D]">No matching reports</p>
            <p className="mt-1 text-xs text-slate-500">
              Try changing your filters or submit a fresh delay or crowd report.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((rep) => {
              const statusMeta = STATUS_LABEL[rep.status];
              return (
                <article key={rep.id} className="px-5 py-4 hover:bg-slate-50/70">
                  <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-semibold text-[#0F1F3D]">{rep.routeCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{TYPE_LABEL[rep.type]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rep.area}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{rep.severity} severity</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${statusMeta.cls}`}>{statusMeta.text}</span>
                      </div>
                      <p className="text-sm text-[#0F1F3D]">{rep.comment}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>Bus: {rep.busNumber}</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          Crowd: <span className="capitalize text-slate-700">{rep.crowdLevel}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span className="font-mono tabular-nums text-slate-700">
                            {rep.delayMinutes} min
                          </span>{' '}
                          delay
                        </span>
                        <span>By {rep.reporterName}</span>
                      </div>
                      {rep.managementNote && (
                        <p className="pt-1 text-xs text-slate-600">
                          <span className="font-medium text-[#0F1F3D]">Management note:</span>{' '}
                          {rep.managementNote}
                        </p>
                      )}
                    </div>

                    <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                      {timeAgo(rep.createdAt)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
