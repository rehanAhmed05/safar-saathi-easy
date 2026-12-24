import { useEffect, useMemo, useState } from 'react';
import { Check, Flag, Users } from 'lucide-react';
import type { RouteOption } from '../types';

interface KirayaCheckerProps {
  options: RouteOption[];
  selectedOptionId: string | null;
  areaFallback: string;
  routesLookup: Array<{ id: string; code: string }>;
  onReported: () => Promise<void>;
}

export default function KirayaChecker({
  options,
  selectedOptionId,
  areaFallback,
  routesLookup,
  onReported,
}: KirayaCheckerProps) {
  const [optionId, setOptionId] = useState<string>('');
  const [askedFare, setAskedFare] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [splitOptionId, setSplitOptionId] = useState<string>('');
  const [riders, setRiders] = useState<number>(3);

  useEffect(() => {
    if (selectedOptionId && options.some((o) => o.id === selectedOptionId)) {
      setOptionId(selectedOptionId);
      setReportDone(false);
      setReportError(null);
      return;
    }
    if (!options.some((o) => o.id === optionId)) {
      const preferred =
        options.find((o) => o.routeCode === 'AUTO') ?? options[0];
      setOptionId(preferred?.id ?? '');
    }
  }, [options, selectedOptionId, optionId]);

  useEffect(() => {
    if (!options.some((o) => o.id === splitOptionId)) {
      const carOrAuto =
        options.find((o) => o.routeCode === 'CAR') ??
        options.find((o) => o.routeCode === 'AUTO') ??
        options[0];
      setSplitOptionId(carOrAuto?.id ?? '');
    }
  }, [options, splitOptionId]);

  const activeOpt = options.find((o) => o.id === optionId) ?? options[0];
  const splitOpt = options.find((o) => o.id === splitOptionId) ?? options[0];
  const cheapestBus = useMemo(() => {
    const transit = options.filter((o) => o.kind !== 'private_ride');
    return (transit.length ? transit : options).sort((a, b) => a.farePkr - b.farePkr)[0];
  }, [options]);

  const numericAsked = Number(askedFare);
  const hasVerdict = Boolean(activeOpt && askedFare.trim() !== '' && Number.isFinite(numericAsked) && numericAsked > 0);
  const extraAmount = hasVerdict ? Math.round(numericAsked - activeOpt.fareMaxPkr) : 0;
  const pctOver =
    hasVerdict && activeOpt.fareMaxPkr > 0
      ? Math.round(((numericAsked - activeOpt.fareMaxPkr) / activeOpt.fareMaxPkr) * 100)
      : 0;

  const verdict = !hasVerdict
    ? null
    : numericAsked <= activeOpt.fareMaxPkr
      ? { level: 'fair' as const, text: 'Fair fare', detail: `Within PKR ${activeOpt.fareMinPkr}–${activeOpt.fareMaxPkr} expected range.` }
      : pctOver <= 15
        ? { level: 'high' as const, text: `PKR ${extraAmount} above range`, detail: `Try negotiating down to PKR ${activeOpt.farePkr}–${activeOpt.fareMaxPkr}.` }
        : { level: 'overcharge' as const, text: `Overcharge (+PKR ${extraAmount} / ${pctOver}%)`, detail: `Standard range for this ride is PKR ${activeOpt.fareMinPkr}–${activeOpt.fareMaxPkr}.` };

  async function reportOvercharge() {
    if (!activeOpt || !hasVerdict || submitting) return;
    setSubmitting(true);
    setReportError(null);
    const targetRouteId = activeOpt.routeId ?? routesLookup[0]?.id;
    if (!targetRouteId) {
      setReportError('No transit route available to attach report.');
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: targetRouteId,
          area: areaFallback,
          busNumber: activeOpt.routeCode,
          type: 'overcharge',
          severity: pctOver > 30 ? 'high' : 'medium',
          delayMinutes: 0,
          crowdLevel: activeOpt.crowdLevel,
          comment: `Asked PKR ${numericAsked} for ${activeOpt.label} (expected PKR ${activeOpt.fareMinPkr}–${activeOpt.fareMaxPkr}).`,
          reporterName: 'Kiraya Checker',
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Could not save report.');
      }
      setReportDone(true);
      await onReported();
    } catch (err: unknown) {
      setReportError(err instanceof Error ? err.message : 'Unable to send report.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!activeOpt || !splitOpt) return null;

  const perPerson = Math.round(splitOpt.farePkr / riders);
  const diffVsBus = cheapestBus ? perPerson - cheapestBus.farePkr : 0;

  return (
    <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white lg:grid-cols-2 lg:divide-x lg:divide-y-0">
      {/* Kiraya Checker */}
      <div className="p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-sm font-semibold text-[#0F1F3D]">Kiraya Checker</h4>
          <span className="text-xs text-slate-500">Spot extra fare</span>
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-[1fr_140px]">
          <select
            value={optionId}
            onChange={(e) => {
              setOptionId(e.target.value);
              setReportDone(false);
              setReportError(null);
            }}
            aria-label="Choose ride to check fare"
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.routeCode} · PKR {o.fareMinPkr}–{o.fareMaxPkr}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={10}
            max={10000}
            value={askedFare}
            onChange={(e) => {
              setAskedFare(e.target.value);
              setReportDone(false);
              setReportError(null);
            }}
            placeholder="Asked PKR"
            aria-label="Fare demanded in PKR"
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 font-mono text-sm text-[#0F1F3D] tabular-nums focus:border-[#D97706] focus:outline-none"
          />
        </div>

        {verdict ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div>
              <p
                className={`text-xs font-semibold ${
                  verdict.level === 'fair'
                    ? 'text-teal-700'
                    : verdict.level === 'high'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                {verdict.text}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{verdict.detail}</p>
            </div>

            {verdict.level !== 'fair' && (
              <button
                type="button"
                onClick={reportOvercharge}
                disabled={submitting || reportDone}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-70"
              >
                {reportDone ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-teal-700" />
                    Reported
                  </>
                ) : (
                  <>
                    <Flag className="h-3 w-3" />
                    {submitting ? 'Sending...' : 'Report overcharge'}
                  </>
                )}
              </button>
            )}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            Enter what the conductor or rickshaw driver asked to check if it matches expected Karachi fares.
          </p>
        )}

        {reportError && <p className="mt-2 text-xs text-red-700">{reportError}</p>}
      </div>

      {/* Ride Split Calculator */}
      <div className="p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-sm font-semibold text-[#0F1F3D]">Ride Split Calculator</h4>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Users className="h-3 w-3" />
            Share fare
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <select
            value={splitOptionId}
            onChange={(e) => setSplitOptionId(e.target.value)}
            aria-label="Choose ride to split"
            className="h-10 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-[#0F1F3D] focus:border-[#D97706] focus:outline-none"
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.routeCode} · PKR {o.farePkr} total
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-1" role="group" aria-label="Number of riders">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRiders(n)}
                className={`h-8 rounded px-2.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                  riders === n
                    ? 'bg-white text-[#0F1F3D] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F1F3D]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-sm font-semibold text-[#0F1F3D]">
            <span className="font-mono text-lg tabular-nums">PKR {perPerson}</span>{' '}
            <span className="text-xs font-normal text-slate-500">per person ({riders} riders)</span>
          </p>
          {cheapestBus && splitOpt.id !== cheapestBus.id && (
            <p className="text-xs text-slate-500">
              {diffVsBus > 0 ? (
                <>
                  <span className="font-mono tabular-nums text-amber-700">+PKR {diffVsBus}</span> more than {cheapestBus.routeCode} (PKR {cheapestBus.farePkr})
                </>
              ) : (
                <span className="font-medium text-teal-700">
                  Cheaper or equal to {cheapestBus.routeCode} (PKR {cheapestBus.farePkr})
                </span>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
