import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_CITY_CONDITION,
  buildPublicMapData,
  computeOverview,
  loadStore,
  makeId,
  saveStore,
  searchRoutes,
  searchRoutesByCoords,
} from './server/data.ts';
import type {
  AdminStatus,
  CityConditionMode,
  CrowdLevel,
  FleetStatus,
  FleetVehicle,
  PassengerReport,
  PythonBundleFile,
  ReportSeverity,
  ReportStatus,
  ReportType,
  RouteStatus,
  ServiceType,
  TransitRoute,
} from './src/types.ts';

const PORT = 3000;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const adminSessions = new Map<string, number>(); // token -> expiresAt

const app = express();
app.use(express.json({ limit: '1mb' }));

// Shared server-side Gemini client
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// --- Server-Side Admin Authentication Helpers ---
function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const s = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, s, 64).toString('hex');
  return { salt: s, hash: derived };
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const expiry = adminSessions.get(token);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function issueSessionToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

function getEnvPasscode(): string {
  const raw = (process.env.ADMIN_PASSCODE ?? '').trim();
  if (
    raw.length >= 2 &&
    ((raw.startsWith('"') && raw.endsWith('"')) ||
      (raw.startsWith("'") && raw.endsWith("'")))
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

// --- Admin Auth Endpoints ---
app.get('/api/admin/status', (req, res) => {
  const store = loadStore();
  const configuredViaEnv = Boolean(getEnvPasscode());
  const needsSetup = !configuredViaEnv && !store.adminCredential;
  const status: AdminStatus = {
    configuredViaEnv,
    needsSetup,
    authenticated: isTokenValid(extractBearerToken(req)),
  };
  res.json(status);
});

app.post('/api/admin/setup', (req, res) => {
  const configuredViaEnv = Boolean(getEnvPasscode());
  if (configuredViaEnv) {
    res.status(403).json({ error: 'Admin passcode is already managed via server environment.' });
    return;
  }
  const store = loadStore();
  if (store.adminCredential) {
    res.status(409).json({ error: 'Admin password has already been set up.' });
    return;
  }
  const password = String(req.body?.password ?? '');
  if (password.length < 6) {
    res.status(400).json({ error: 'Choose an admin password of at least 6 characters.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  store.adminCredential = {
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };
  saveStore(store);
  const token = issueSessionToken();
  res.status(201).json({ token, authenticated: true });
});

app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password ?? '');
  if (!password) {
    res.status(400).json({ error: 'Please enter the admin password.' });
    return;
  }
  const envPasscode = getEnvPasscode();
  if (envPasscode) {
    if (!safeEqualText(password, envPasscode)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    res.json({ token: issueSessionToken(), authenticated: true });
    return;
  }
  const store = loadStore();
  if (!store.adminCredential) {
    res.status(409).json({ error: 'Admin password not configured yet. Please complete first-run setup.' });
    return;
  }
  const candidate = hashPassword(password, store.adminCredential.salt).hash;
  if (!safeEqualText(candidate, store.adminCredential.hash)) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }
  res.json({ token: issueSessionToken(), authenticated: true });
});

app.post('/api/admin/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) adminSessions.delete(token);
  res.json({ ok: true });
});

// --- Public Commuter Endpoints ---
app.get('/api/areas', (_req, res) => {
  const store = loadStore();
  res.json(store.areas);
});

app.get('/api/map-data', (_req, res) => {
  const store = loadStore();
  res.json(buildPublicMapData(store));
});

app.get('/api/city-condition', (_req, res) => {
  const store = loadStore();
  res.json(store.cityCondition ?? DEFAULT_CITY_CONDITION);
});

app.put('/api/city-condition', requireAdmin, (req, res) => {
  const store = loadStore();
  const body = req.body ?? {};
  const allowedModes: CityConditionMode[] = ['normal', 'rain', 'roadblock'];
  const mode = allowedModes.includes(body.mode) ? (body.mode as CityConditionMode) : 'normal';
  const validAreaSet = new Set(store.areas.map((a) => a.name));
  const areas = Array.isArray(body.areas)
    ? body.areas
        .map((a: unknown) => String(a).trim())
        .filter((a: string) => validAreaSet.has(a))
        .slice(0, 12)
    : [];
  const note = String(body.note ?? '').trim().slice(0, 200);
  store.cityCondition = {
    mode,
    areas: mode === 'normal' ? [] : areas,
    note: mode === 'normal' ? '' : note,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);
  res.json(store.cityCondition);
});

app.get('/api/search', (req, res) => {
  const from = String(req.query.from ?? '').trim();
  const to = String(req.query.to ?? '').trim();
  const sort = String(req.query.sort ?? 'balanced');
  const fromLat = req.query.fromLat !== undefined ? Number(req.query.fromLat) : NaN;
  const fromLng = req.query.fromLng !== undefined ? Number(req.query.fromLng) : NaN;
  const toLat = req.query.toLat !== undefined ? Number(req.query.toLat) : NaN;
  const toLng = req.query.toLng !== undefined ? Number(req.query.toLng) : NaN;
  const hasCoords =
    Number.isFinite(fromLat) &&
    Number.isFinite(fromLng) &&
    Number.isFinite(toLat) &&
    Number.isFinite(toLng);

  const store = loadStore();

  if (hasCoords) {
    const inKarachi = (lat: number, lng: number) =>
      lat >= 24.6 && lat <= 25.35 && lng >= 66.55 && lng <= 67.55;
    if (!inKarachi(fromLat, fromLng) || !inKarachi(toLat, toLng)) {
      res.status(400).json({ error: 'Please choose locations within Karachi, Pakistan.' });
      return;
    }
    const result = searchRoutesByCoords(
      store,
      { name: (from || 'Selected Origin').slice(0, 80), lat: fromLat, lng: fromLng },
      { name: (to || 'Selected Destination').slice(0, 80), lat: toLat, lng: toLng },
      sort
    );
    if (!result) {
      res.status(404).json({ error: 'Could not compute routes for those locations.' });
      return;
    }
    res.json(result);
    return;
  }

  if (!from || !to) {
    res.status(400).json({ error: 'Please select both origin and destination areas.' });
    return;
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    res.status(400).json({ error: 'Origin and destination must be different areas.' });
    return;
  }
  const result = searchRoutes(store, from, to, sort);
  if (!result) {
    res.status(404).json({ error: 'Could not find one of the selected Karachi areas.' });
    return;
  }
  res.json(result);
});

// Public read for route catalog (needed by commuter report dropdowns & map)
app.get('/api/routes', (_req, res) => {
  const store = loadStore();
  res.json(store.routes);
});

// Protected Management Route CRUD
app.post('/api/routes', requireAdmin, (req, res) => {
  const store = loadStore();
  const body = req.body ?? {};
  const code = String(body.code ?? '').trim();
  const name = String(body.name ?? '').trim();
  const serviceType = String(body.serviceType ?? 'Peoples Bus') as ServiceType;
  const stops = Array.isArray(body.stops)
    ? body.stops.map((s: unknown) => String(s).trim()).filter(Boolean)
    : [];

  if (!code || !name || stops.length < 2) {
    res.status(400).json({ error: 'Route code, name, and at least 2 stops are required.' });
    return;
  }

  const route: TransitRoute = {
    id: makeId('rt'),
    code,
    name,
    serviceType,
    stops,
    baseFarePkr: Math.max(10, Number(body.baseFarePkr) || 50),
    maxFarePkr: Math.max(10, Number(body.maxFarePkr) || 100),
    avgSpeedKmh: Math.max(8, Number(body.avgSpeedKmh) || 20),
    frequencyMin: Math.max(3, Number(body.frequencyMin) || 15),
    operatingHours: String(body.operatingHours ?? '07:00 – 22:00').trim(),
    status: (['active', 'delayed', 'maintenance'].includes(body.status) ? body.status : 'active') as RouteStatus,
    crowdBaseline: (['low', 'moderate', 'high'].includes(body.crowdBaseline)
      ? body.crowdBaseline
      : 'moderate') as CrowdLevel,
    notes: String(body.notes ?? '').trim(),
  };

  store.routes.unshift(route);
  saveStore(store);
  res.status(201).json(route);
});

app.put('/api/routes/:id', requireAdmin, (req, res) => {
  const store = loadStore();
  const idx = store.routes.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Route not found.' });
    return;
  }
  const existing = store.routes[idx];
  const body = req.body ?? {};
  const stops = Array.isArray(body.stops)
    ? body.stops.map((s: unknown) => String(s).trim()).filter(Boolean)
    : existing.stops;

  const updated: TransitRoute = {
    ...existing,
    code: body.code !== undefined ? String(body.code).trim() : existing.code,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    serviceType: (body.serviceType ?? existing.serviceType) as ServiceType,
    stops: stops.length >= 2 ? stops : existing.stops,
    baseFarePkr: body.baseFarePkr !== undefined ? Math.max(10, Number(body.baseFarePkr) || 50) : existing.baseFarePkr,
    maxFarePkr: body.maxFarePkr !== undefined ? Math.max(10, Number(body.maxFarePkr) || 100) : existing.maxFarePkr,
    avgSpeedKmh: body.avgSpeedKmh !== undefined ? Math.max(8, Number(body.avgSpeedKmh) || 20) : existing.avgSpeedKmh,
    frequencyMin: body.frequencyMin !== undefined ? Math.max(3, Number(body.frequencyMin) || 15) : existing.frequencyMin,
    operatingHours: body.operatingHours !== undefined ? String(body.operatingHours).trim() : existing.operatingHours,
    status: (['active', 'delayed', 'maintenance'].includes(body.status) ? body.status : existing.status) as RouteStatus,
    crowdBaseline: (['low', 'moderate', 'high'].includes(body.crowdBaseline)
      ? body.crowdBaseline
      : existing.crowdBaseline) as CrowdLevel,
    notes: body.notes !== undefined ? String(body.notes).trim() : existing.notes,
  };

  store.routes[idx] = updated;
  saveStore(store);
  res.json(updated);
});

app.delete('/api/routes/:id', requireAdmin, (req, res) => {
  const store = loadStore();
  const next = store.routes.filter((r) => r.id !== req.params.id);
  if (next.length === store.routes.length) {
    res.status(404).json({ error: 'Route not found.' });
    return;
  }
  store.routes = next;
  saveStore(store);
  res.json({ ok: true });
});

// --- Passenger Reports (Public read & submit; Admin triage & delete) ---
app.get('/api/reports', (req, res) => {
  const store = loadStore();
  const status = String(req.query.status ?? 'all');
  const routeId = String(req.query.routeId ?? 'all');
  const type = String(req.query.type ?? 'all');
  const items = store.reports
    .filter((r) => (status === 'all' ? true : r.status === status))
    .filter((r) => (routeId === 'all' ? true : r.routeId === routeId))
    .filter((r) => (type === 'all' ? true : r.type === type))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(items);
});

app.post('/api/reports', (req, res) => {
  const store = loadStore();
  const body = req.body ?? {};
  const route = store.routes.find((r) => r.id === String(body.routeId ?? ''));
  if (!route) {
    res.status(400).json({ error: 'Please select a valid route.' });
    return;
  }
  const area = String(body.area ?? '').trim().slice(0, 80);
  const comment = String(body.comment ?? '').trim().slice(0, 400);
  if (!area) {
    res.status(400).json({ error: 'Please enter the affected stop or area.' });
    return;
  }
  const now = new Date().toISOString();
  const allowedTypes: ReportType[] = ['delay', 'crowded', 'breakdown', 'diversion', 'overcharge'];
  const allowedSeverity: ReportSeverity[] = ['low', 'medium', 'high'];
  const allowedCrowd: CrowdLevel[] = ['low', 'moderate', 'high'];

  const report: PassengerReport = {
    id: makeId('rep'),
    routeId: route.id,
    routeCode: route.code,
    routeName: route.name,
    busNumber: String(body.busNumber ?? 'Unspecified').trim().slice(0, 24) || 'Unspecified',
    area,
    type: allowedTypes.includes(body.type) ? body.type : 'delay',
    severity: allowedSeverity.includes(body.severity) ? body.severity : 'medium',
    delayMinutes: Math.max(0, Math.min(180, Number(body.delayMinutes) || 0)),
    crowdLevel: allowedCrowd.includes(body.crowdLevel) ? body.crowdLevel : 'moderate',
    comment: comment || 'Passenger reported service disruption.',
    reporterName: String(body.reporterName ?? 'Karachi Commuter').trim().slice(0, 60) || 'Karachi Commuter',
    status: 'open',
    managementNote: '',
    createdAt: now,
    updatedAt: now,
  };

  store.reports.unshift(report);
  if ((report.type === 'delay' || report.type === 'breakdown') && report.severity === 'high' && route.status === 'active') {
    route.status = 'delayed';
  }
  saveStore(store);
  res.status(201).json(report);
});

app.patch('/api/reports/:id', requireAdmin, (req, res) => {
  const store = loadStore();
  const idx = store.reports.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const existing = store.reports[idx];
  const body = req.body ?? {};
  const allowedStatus: ReportStatus[] = ['open', 'reviewing', 'resolved'];
  const updated: PassengerReport = {
    ...existing,
    status: allowedStatus.includes(body.status) ? body.status : existing.status,
    managementNote:
      body.managementNote !== undefined ? String(body.managementNote).trim().slice(0, 240) : existing.managementNote,
    updatedAt: new Date().toISOString(),
  };
  store.reports[idx] = updated;

  const hasSevere = store.reports.some(
    (r) =>
      r.routeId === existing.routeId &&
      r.status !== 'resolved' &&
      r.severity === 'high' &&
      (r.type === 'delay' || r.type === 'breakdown')
  );
  const route = store.routes.find((r) => r.id === existing.routeId);
  if (route && route.status === 'delayed' && !hasSevere) {
    route.status = 'active';
  }
  saveStore(store);
  res.json(updated);
});

app.delete('/api/reports/:id', requireAdmin, (req, res) => {
  const store = loadStore();
  const next = store.reports.filter((r) => r.id !== req.params.id);
  if (next.length === store.reports.length) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  store.reports = next;
  saveStore(store);
  res.json({ ok: true });
});

// --- Fleet CRUD (Protected — Management only) ---
app.get('/api/fleet', requireAdmin, (_req, res) => {
  const store = loadStore();
  res.json(store.fleet);
});

app.post('/api/fleet', requireAdmin, (req, res) => {
  const store = loadStore();
  const body = req.body ?? {};
  const unitNumber = String(body.unitNumber ?? '').trim().toUpperCase().slice(0, 20);
  const route = store.routes.find((r) => r.id === String(body.routeId ?? ''));
  if (!unitNumber || !route) {
    res.status(400).json({ error: 'Unit number and valid route are required.' });
    return;
  }
  const vehicle: FleetVehicle = {
    id: makeId('fl'),
    unitNumber,
    routeId: route.id,
    serviceType: route.serviceType,
    driverName: String(body.driverName ?? 'Assigned Driver').trim().slice(0, 60) || 'Assigned Driver',
    capacity: Math.max(12, Math.min(200, Number(body.capacity) || 60)),
    currentArea: String(body.currentArea ?? route.stops[0]).trim() || route.stops[0],
    status: (['on_time', 'delayed', 'crowded', 'maintenance'].includes(body.status)
      ? body.status
      : 'on_time') as FleetStatus,
    lastUpdated: new Date().toISOString(),
  };
  store.fleet.unshift(vehicle);
  saveStore(store);
  res.status(201).json(vehicle);
});

app.patch('/api/fleet/:id', requireAdmin, (req, res) => {
  const store = loadStore();
  const idx = store.fleet.findIndex((f) => f.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  const existing = store.fleet[idx];
  const body = req.body ?? {};
  const allowedStatus: FleetStatus[] = ['on_time', 'delayed', 'crowded', 'maintenance'];
  store.fleet[idx] = {
    ...existing,
    status: allowedStatus.includes(body.status) ? body.status : existing.status,
    currentArea: body.currentArea !== undefined ? String(body.currentArea).trim() : existing.currentArea,
    driverName: body.driverName !== undefined ? String(body.driverName).trim().slice(0, 60) : existing.driverName,
    lastUpdated: new Date().toISOString(),
  };
  saveStore(store);
  res.json(store.fleet[idx]);
});

app.delete('/api/fleet/:id', requireAdmin, (req, res) => {
  const store = loadStore();
  const next = store.fleet.filter((f) => f.id !== req.params.id);
  if (next.length === store.fleet.length) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  store.fleet = next;
  saveStore(store);
  res.json({ ok: true });
});

// --- Management Overview (Protected — Admin only) ---
app.get('/api/overview', requireAdmin, (_req, res) => {
  const store = loadStore();
  res.json(computeOverview(store));
});

// --- Gemini Urdu / Roman Urdu Route Assistant ---
app.post('/api/ai/route', async (req, res) => {
  try {
    const query = String(req.body?.query ?? '').trim().slice(0, 500);
    const preferredLanguage = String(req.body?.language ?? 'auto');
    if (!query) {
      res.status(400).json({ error: 'Please type your route question in Urdu, Roman Urdu, or English.' });
      return;
    }
    const store = loadStore();
    const openReports = store.reports
      .filter((r) => r.status !== 'resolved')
      .map(
        (r) =>
          `- ${r.routeCode} (${r.area}): ${r.type.toUpperCase()}, severity ${r.severity}, delay ~${r.delayMinutes} min, crowd ${r.crowdLevel}. Note: ${r.comment}`
      )
      .join('\n');

    const routeCatalog = store.routes
      .map(
        (r) =>
          `- ${r.code} [${r.serviceType}] "${r.name}" | Status: ${r.status} | Fare: PKR ${r.baseFarePkr}–${r.maxFarePkr} | Frequency: every ${r.frequencyMin} min | Stops: ${r.stops.join(' -> ')}`
      )
      .join('\n');

    const systemInstruction = `You are Safar Saathi, a practical Karachi daily commuter travel assistant.
Your job is to help Karachi passengers choose the best bus, BRT, rickshaw, bike, or ride-hail option using the REAL transit data and LIVE passenger reports provided below.

Language rules:
- If preferredLanguage is "urdu", reply cleanly in natural Urdu script (اردو).
- If preferredLanguage is "roman_urdu", reply cleanly in natural Karachi Roman Urdu.
- If preferredLanguage is "english", reply in clear English.
- If preferredLanguage is "auto", mirror the language the user wrote in (Urdu script -> Urdu script, Roman Urdu -> Roman Urdu, English -> English).

Answer format (concise, warm, practical, scannable):
1. Best recommended option (route code, estimated time, and PKR fare range).
2. One cheaper alternative and one faster alternative (auto rickshaw / ride-hail bike / AC car rough PKR estimate).
3. Clearly mention any active live delay or crowding alert from the live passenger reports that touches the route.
4. Keep the answer under 160 words. Do not invent fake bus routes that aren't in the list.`;

    const cityCond = store.cityCondition ?? DEFAULT_CITY_CONDITION;
    const cityStatusLine =
      cityCond.mode === 'normal'
        ? 'Normal city conditions.'
        : `ACTIVE ${cityCond.mode.toUpperCase()} ALERT | Areas: ${cityCond.areas.length > 0 ? cityCond.areas.join(', ') : 'City-wide'} | Note: ${cityCond.note || 'Expect delays and waterlogging/detours.'}`;

    const prompt = `User question: ${query}
Preferred language: ${preferredLanguage}

CURRENT CITY CONDITION:
${cityStatusLine}

CURRENT KARACHI ROUTES DATABASE:
${routeCatalog}

LIVE OPEN PASSENGER REPORTS (DELAYS & CROWDING):
${openReports || 'No active delays or crowding alerts right now.'}`;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    res.json({
      answer,
      isUrduScript: /[\u0600-\u06FF]/.test(answer),
      liveAlertCount: store.reports.filter((r) => r.status !== 'resolved').length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
    console.error('[AI route error]', err);
    res.status(500).json({ error: message });
  }
});

// --- Python System Files (Safe allowlisted files served from /python) ---
app.get('/api/python-files', (_req, res) => {
  const pyDir = path.resolve(process.cwd(), 'python');
  const meta: Array<{ filename: string; language: string; description: string }> = [
    {
      filename: 'safar_saathi.py',
      language: 'python',
      description: 'Complete Flask + SQLite + Gemini Urdu/Roman Urdu Karachi commuter & management backend.',
    },
    {
      filename: 'requirements.txt',
      language: 'text',
      description: 'Python dependencies for running Safar Saathi locally or on a server.',
    },
    {
      filename: 'README.md',
      language: 'markdown',
      description: 'Setup, database schema, API routes, and submission instructions.',
    },
  ];

  const files: PythonBundleFile[] = meta
    .map((item) => {
      const fullPath = path.resolve(pyDir, item.filename);
      if (!fullPath.startsWith(pyDir + path.sep) || !fs.existsSync(fullPath)) return null;
      return {
        ...item,
        content: fs.readFileSync(fullPath, 'utf-8'),
      };
    })
    .filter((f): f is PythonBundleFile => Boolean(f));

  res.json(files);
});

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Safar Saathi running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
