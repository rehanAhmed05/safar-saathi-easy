import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CrowdLevel, KarachiArea, ReportSeverity, ReportType, TransitRoute } from '../types';

interface ReportModalProps {
  open: boolean;
  routes: TransitRoute[];
  areas: KarachiArea[];
  defaultRouteId?: string | null;
  defaultArea?: string;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}

export default function ReportModal({
  open,
  routes,
  areas,
  defaultRouteId,
  defaultArea,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const [routeId, setRouteId] = useState('');
  const [area, setArea] = useState('');
  const [busNumber, setBusNumber] = useState('');
  const [type, setType] = useState<ReportType>('delay');
  const [severity, setSeverity] = useState<ReportSeverity>('medium');
  const [delayMinutes, setDelayMinutes] = useState('15');
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>('high');
  const [comment, setComment] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRouteId(defaultRouteId || routes[0]?.id || '');
      setArea(defaultArea || areas[0]?.name || '');
      setError(null);
    }
  }, [open, defaultRouteId, defaultArea, routes, areas]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId,
          area,
          busNumber: busNumber.trim() || 'Unspecified',
          type,
          severity,
          delayMinutes: Number(delayMinutes) || 0,
          crowdLevel,
          comment: comment.trim(),
          reporterName: reporterName.trim() || 'Karachi Commuter',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit report.');
      setBusNumber('');
      setComment('');
      setDelayMinutes('15');
      await onSubmitted();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091326]/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 id="report-modal-title" className="text-lg font-semibold text-[#0F1F3D]">
              Report Delay or Crowded Bus
            </h3>
            <p className="text-xs text-slate-500">
              Adds a live alert to this route right away.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F1F3D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Route</label>
              <select
                required
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              >
                {routes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.code} · {rt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Affected stop / area
              </label>
              <select
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Issue type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ReportType)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              >
                <option value="delay">Delay</option>
                <option value="crowded">Crowded Bus</option>
                <option value="breakdown">Breakdown</option>
                <option value="diversion">Diversion</option>
                <option value="overcharge">Fare Overcharge</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ReportSeverity)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Delay (min)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm text-[#0F1F3D] tabular-nums focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Crowd level</label>
              <select
                value={crowdLevel}
                onChange={(e) => setCrowdLevel(e.target.value as CrowdLevel)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              >
                <option value="low">Seats available</option>
                <option value="moderate">Moderate</option>
                <option value="high">Crowded</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Bus unit (optional)
              </label>
              <input
                type="text"
                value={busNumber}
                onChange={(e) => setBusNumber(e.target.value)}
                placeholder="e.g. PBS-412"
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Your name (optional)
              </label>
              <input
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="e.g. Bilal S."
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Details</label>
            <textarea
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="What is happening on this bus or road? (e.g. Jam at Teen Hatti, standing room only)"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded-md bg-[#D97706] px-5 text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
