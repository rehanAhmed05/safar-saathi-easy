import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  CityCondition,
  CrowdLevel,
  DepartureAdvisor,
  KarachiArea,
  MonthlySavingsSummary,
  OverviewStats,
  PassengerReport,
  PublicMapBus,
  PublicMapData,
  ReportType,
  RouteOption,
  RouteOptionAlert,
  RouteSearchResponse,
  StoreData,
  TransitRoute,
} from '../src/types.ts';

export const DEFAULT_CITY_CONDITION: CityCondition = {
  mode: 'normal',
  areas: [],
  note: '',
  updatedAt: new Date(0).toISOString(),
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export const KARACHI_AREAS: KarachiArea[] = [
  { id: 'saddar', name: 'Saddar', urdu: 'صدر', zone: 'South', lat: 24.8607, lng: 67.0289 },
  { id: 'tower', name: 'Tower', urdu: 'ٹاور', zone: 'South', lat: 24.8498, lng: 66.9992 },
  { id: 'clifton', name: 'Clifton', urdu: 'کلفٹن', zone: 'South', lat: 24.8138, lng: 67.0299 },
  { id: 'dha', name: 'DHA Phase 2', urdu: 'ڈی ایچ اے', zone: 'South', lat: 24.8286, lng: 67.0603 },
  { id: 'boat_basin', name: 'Boat Basin', urdu: 'بوٹ بیسن', zone: 'South', lat: 24.8261, lng: 67.0258 },
  { id: 'iic', name: 'I.I. Chundrigar Rd', urdu: 'آئی آئی چندریگر روڈ', zone: 'South', lat: 24.8494, lng: 67.0091 },
  { id: 'numaish', name: 'Numaish', urdu: 'نمائش', zone: 'East', lat: 24.8777, lng: 67.0379 },
  { id: 'pechs', name: 'PECHS / Nursery', urdu: 'پی ای سی ایچ ایس / نرسری', zone: 'East', lat: 24.8655, lng: 67.0609 },
  { id: 'tariq_road', name: 'Tariq Road', urdu: 'طارق روڈ', zone: 'East', lat: 24.8712, lng: 67.0574 },
  { id: 'bahadurabad', name: 'Bahadurabad', urdu: 'بہادرآباد', zone: 'East', lat: 24.8828, lng: 67.0684 },
  { id: 'karsaz', name: 'Karsaz', urdu: 'کارساز', zone: 'East', lat: 24.8806, lng: 67.0875 },
  { id: 'gulshan', name: 'Gulshan-e-Iqbal', urdu: 'گلشنِ اقبال', zone: 'East', lat: 24.918, lng: 67.0971 },
  { id: 'jauhar', name: 'Gulistan-e-Jauhar', urdu: 'گلستانِ جوہر', zone: 'East', lat: 24.9142, lng: 67.1292 },
  { id: 'university', name: 'Karachi University', urdu: 'جامعہ کراچی', zone: 'East', lat: 24.9403, lng: 67.1205 },
  { id: 'expo', name: 'Expo Centre', urdu: 'ایکسپو سینٹر', zone: 'East', lat: 24.9016, lng: 67.0755 },
  { id: 'nazimabad', name: 'Nazimabad', urdu: 'ناظم آباد', zone: 'Central', lat: 24.9167, lng: 67.0332 },
  { id: 'north_nazimabad', name: 'North Nazimabad', urdu: 'نارتھ ناظم آباد', zone: 'Central', lat: 24.9372, lng: 67.0423 },
  { id: 'ayesha_manzil', name: 'Ayesha Manzil', urdu: 'عائشہ منزل', zone: 'Central', lat: 24.9301, lng: 67.0638 },
  { id: 'sohrab_goth', name: 'Sohrab Goth', urdu: 'سہراب گوٹھ', zone: 'Central', lat: 24.9457, lng: 67.0871 },
  { id: 'surjani', name: 'Surjani Town', urdu: 'سرجانی ٹاؤن', zone: 'West', lat: 25.0258, lng: 67.0685 },
  { id: 'orangi', name: 'Orangi Town', urdu: 'اورنگی ٹاؤن', zone: 'West', lat: 24.9472, lng: 66.9885 },
  { id: 'korangi', name: 'Korangi Crossing', urdu: 'کورنگی کراسنگ', zone: 'Korangi', lat: 24.8329, lng: 67.1213 },
  { id: 'malir', name: 'Malir Halt', urdu: 'ملیر ہالٹ', zone: 'Malir', lat: 24.8888, lng: 67.1869 },
  { id: 'airport', name: 'Jinnah Airport', urdu: 'جناح ایئرپورٹ', zone: 'Malir', lat: 24.9065, lng: 67.1608 },
];

const INITIAL_ROUTES: TransitRoute[] = [
  {
    id: 'rt-r1',
    code: 'PBS R-1',
    name: 'Model Colony to Tower',
    serviceType: 'Peoples Bus',
    stops: ['Malir Halt', 'Jinnah Airport', 'Karsaz', 'PECHS / Nursery', 'Saddar', 'I.I. Chundrigar Rd', 'Tower'],
    baseFarePkr: 50,
    maxFarePkr: 100,
    avgSpeedKmh: 21,
    frequencyMin: 12,
    operatingHours: '07:00 – 22:00',
    status: 'active',
    crowdBaseline: 'moderate',
    notes: 'Air-conditioned red bus running along Shahrah-e-Faisal.',
  },
  {
    id: 'rt-r2',
    code: 'PBS R-2',
    name: 'North Karachi to Landhi / Korangi',
    serviceType: 'Peoples Bus',
    stops: ['Sohrab Goth', 'Ayesha Manzil', 'Gulshan-e-Iqbal', 'Gulistan-e-Jauhar', 'Malir Halt', 'Korangi Crossing'],
    baseFarePkr: 50,
    maxFarePkr: 100,
    avgSpeedKmh: 20,
    frequencyMin: 15,
    operatingHours: '07:00 – 21:30',
    status: 'active',
    crowdBaseline: 'high',
    notes: 'Connects Central and East hubs directly with Korangi industrial belt.',
  },
  {
    id: 'rt-r3',
    code: 'PBS R-3',
    name: 'Power House to Korangi via Expo',
    serviceType: 'Peoples Bus',
    stops: ['North Nazimabad', 'Ayesha Manzil', 'Gulshan-e-Iqbal', 'Expo Centre', 'PECHS / Nursery', 'Korangi Crossing'],
    baseFarePkr: 50,
    maxFarePkr: 100,
    avgSpeedKmh: 22,
    frequencyMin: 14,
    operatingHours: '07:00 – 22:00',
    status: 'active',
    crowdBaseline: 'moderate',
    notes: 'Popular student and office corridor past Expo Centre and Nursery.',
  },
  {
    id: 'rt-r4',
    code: 'PBS R-4',
    name: 'Surjani to Tower via Numaish',
    serviceType: 'Peoples Bus',
    stops: ['Surjani Town', 'North Nazimabad', 'Nazimabad', 'Numaish', 'Saddar', 'Tower'],
    baseFarePkr: 50,
    maxFarePkr: 100,
    avgSpeedKmh: 21,
    frequencyMin: 10,
    operatingHours: '06:30 – 22:30',
    status: 'delayed',
    crowdBaseline: 'high',
    notes: 'High-demand north-to-south artery into Saddar and Tower.',
  },
  {
    id: 'rt-r9',
    code: 'PBS R-9',
    name: 'Gulshan to Clifton / DHA',
    serviceType: 'Peoples Bus',
    stops: ['Gulistan-e-Jauhar', 'Gulshan-e-Iqbal', 'Tariq Road', 'PECHS / Nursery', 'DHA Phase 2', 'Clifton', 'Boat Basin'],
    baseFarePkr: 50,
    maxFarePkr: 100,
    avgSpeedKmh: 20,
    frequencyMin: 16,
    operatingHours: '07:30 – 22:00',
    status: 'active',
    crowdBaseline: 'moderate',
    notes: 'Direct AC option connecting Gulshan and Tariq Road to Clifton.',
  },
  {
    id: 'rt-r10',
    code: 'PBS R-10',
    name: 'Numaish to Sea View / Clifton',
    serviceType: 'Peoples Bus',
    stops: ['Numaish', 'Saddar', 'DHA Phase 2', 'Boat Basin', 'Clifton'],
    baseFarePkr: 50,
    maxFarePkr: 80,
    avgSpeedKmh: 19,
    frequencyMin: 15,
    operatingHours: '07:30 – 22:00',
    status: 'active',
    crowdBaseline: 'low',
    notes: 'Shortest AC loop linking Saddar markets to Clifton and Boat Basin.',
  },
  {
    id: 'rt-green',
    code: 'Green Line',
    name: 'Surjani to Numaish BRT Corridor',
    serviceType: 'Green Line BRT',
    stops: ['Surjani Town', 'North Nazimabad', 'Nazimabad', 'Numaish'],
    baseFarePkr: 15,
    maxFarePkr: 55,
    avgSpeedKmh: 31,
    frequencyMin: 6,
    operatingHours: '06:30 – 22:00',
    status: 'active',
    crowdBaseline: 'moderate',
    notes: 'Dedicated signal-free elevated BRT track. Fastest north-south ride.',
  },
  {
    id: 'rt-orange',
    code: 'Orange Line',
    name: 'Orangi to North Nazimabad BRT',
    serviceType: 'Orange Line BRT',
    stops: ['Orangi Town', 'Nazimabad', 'North Nazimabad'],
    baseFarePkr: 20,
    maxFarePkr: 40,
    avgSpeedKmh: 29,
    frequencyMin: 8,
    operatingHours: '06:30 – 21:30',
    status: 'active',
    crowdBaseline: 'low',
    notes: 'Dedicated feeder BRT connecting seamlessly with Green Line.',
  },
  {
    id: 'rt-pink',
    code: 'Pink R-1',
    name: 'Women-Only Model Colony to Tower',
    serviceType: 'Pink Bus',
    stops: ['Malir Halt', 'Jinnah Airport', 'Karsaz', 'Bahadurabad', 'PECHS / Nursery', 'Saddar', 'Tower'],
    baseFarePkr: 50,
    maxFarePkr: 100,
    avgSpeedKmh: 21,
    frequencyMin: 22,
    operatingHours: '07:30 – 20:00',
    status: 'active',
    crowdBaseline: 'low',
    notes: 'Dedicated women-only AC bus with female conductors.',
  },
  {
    id: 'rt-w11',
    code: 'W-11',
    name: 'Sohrab Goth to Tower / Clifton',
    serviceType: 'Minibus / Coach',
    stops: ['Sohrab Goth', 'Ayesha Manzil', 'Nazimabad', 'Numaish', 'Saddar', 'I.I. Chundrigar Rd', 'Tower', 'Boat Basin'],
    baseFarePkr: 30,
    maxFarePkr: 70,
    avgSpeedKmh: 16,
    frequencyMin: 5,
    operatingHours: '06:00 – 23:00',
    status: 'active',
    crowdBaseline: 'high',
    notes: 'Frequent traditional minibus; budget-friendly but often crowded at peak hours.',
  },
  {
    id: 'rt-uni',
    code: 'PBS R-8',
    name: 'Karachi University to Saddar Express',
    serviceType: 'Peoples Bus',
    stops: ['Karachi University', 'Gulistan-e-Jauhar', 'Gulshan-e-Iqbal', 'Expo Centre', 'Bahadurabad', 'Tariq Road', 'Saddar'],
    baseFarePkr: 50,
    maxFarePkr: 90,
    avgSpeedKmh: 22,
    frequencyMin: 12,
    operatingHours: '07:00 – 21:30',
    status: 'active',
    crowdBaseline: 'high',
    notes: 'Main University Road student corridor linking KU to Saddar.',
  },
  {
    id: 'rt-f11',
    code: 'D-7 Coach',
    name: 'Orangi to Korangi via Saddar',
    serviceType: 'Minibus / Coach',
    stops: ['Orangi Town', 'Nazimabad', 'Numaish', 'Saddar', 'PECHS / Nursery', 'Korangi Crossing'],
    baseFarePkr: 30,
    maxFarePkr: 80,
    avgSpeedKmh: 15,
    frequencyMin: 9,
    operatingHours: '06:00 – 22:00',
    status: 'delayed',
    crowdBaseline: 'high',
    notes: 'Cross-city budget coach; expect peak traffic around Numaish and Empress Market.',
  },
];

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000).toISOString();

const INITIAL_FLEET = [
  {
    id: 'fl-1',
    unitNumber: 'PBS-104',
    routeId: 'rt-r1',
    serviceType: 'Peoples Bus' as const,
    driverName: 'Kamran Siddiqui',
    capacity: 60,
    currentArea: 'Karsaz',
    status: 'on_time' as const,
    lastUpdated: hoursAgo(0.2),
  },
  {
    id: 'fl-2',
    unitNumber: 'PBS-208',
    routeId: 'rt-r2',
    serviceType: 'Peoples Bus' as const,
    driverName: 'Faisal Mehmood',
    capacity: 60,
    currentArea: 'Gulshan-e-Iqbal',
    status: 'crowded' as const,
    lastUpdated: hoursAgo(0.4),
  },
  {
    id: 'fl-3',
    unitNumber: 'PBS-412',
    routeId: 'rt-r4',
    serviceType: 'Peoples Bus' as const,
    driverName: 'Nadeem Qureshi',
    capacity: 60,
    currentArea: 'Nazimabad',
    status: 'delayed' as const,
    lastUpdated: hoursAgo(0.3),
  },
  {
    id: 'fl-4',
    unitNumber: 'GL-019',
    routeId: 'rt-green',
    serviceType: 'Green Line BRT' as const,
    driverName: 'Tariq Javed',
    capacity: 110,
    currentArea: 'North Nazimabad',
    status: 'on_time' as const,
    lastUpdated: hoursAgo(0.1),
  },
  {
    id: 'fl-5',
    unitNumber: 'OL-007',
    routeId: 'rt-orange',
    serviceType: 'Orange Line BRT' as const,
    driverName: 'Salman Raza',
    capacity: 85,
    currentArea: 'Orangi Town',
    status: 'on_time' as const,
    lastUpdated: hoursAgo(0.2),
  },
  {
    id: 'fl-6',
    unitNumber: 'PK-011',
    routeId: 'rt-pink',
    serviceType: 'Pink Bus' as const,
    driverName: 'Saima Bibi',
    capacity: 55,
    currentArea: 'PECHS / Nursery',
    status: 'on_time' as const,
    lastUpdated: hoursAgo(0.5),
  },
  {
    id: 'fl-7',
    unitNumber: 'PBS-809',
    routeId: 'rt-uni',
    serviceType: 'Peoples Bus' as const,
    driverName: 'Adnan Shaikh',
    capacity: 60,
    currentArea: 'Expo Centre',
    status: 'crowded' as const,
    lastUpdated: hoursAgo(0.25),
  },
  {
    id: 'fl-8',
    unitNumber: 'W11-34',
    routeId: 'rt-w11',
    serviceType: 'Minibus / Coach' as const,
    driverName: 'Bilal Khan',
    capacity: 32,
    currentArea: 'Saddar',
    status: 'maintenance' as const,
    lastUpdated: hoursAgo(1.2),
  },
];

const INITIAL_REPORTS: PassengerReport[] = [
  {
    id: 'rep-101',
    routeId: 'rt-r4',
    routeCode: 'PBS R-4',
    routeName: 'Surjani to Tower via Numaish',
    busNumber: 'PBS-412',
    area: 'Nazimabad',
    type: 'delay',
    severity: 'high',
    delayMinutes: 22,
    crowdLevel: 'high',
    comment: 'Signal congestion near Board Office slowed northbound and southbound buses by ~20 min.',
    reporterName: 'Hamza A.',
    status: 'open',
    managementNote: 'Dispatch monitoring Board Office junction.',
    createdAt: hoursAgo(0.4),
    updatedAt: hoursAgo(0.3),
  },
  {
    id: 'rep-102',
    routeId: 'rt-uni',
    routeCode: 'PBS R-8',
    routeName: 'Karachi University to Saddar Express',
    busNumber: 'PBS-809',
    area: 'Expo Centre',
    type: 'crowded',
    severity: 'medium',
    delayMinutes: 8,
    crowdLevel: 'high',
    comment: 'Evening university rush — standing room only from Maskan to Expo Centre.',
    reporterName: 'Ayesha K.',
    status: 'open',
    managementNote: 'Requested extra standby unit for 5 PM shift.',
    createdAt: hoursAgo(0.8),
    updatedAt: hoursAgo(0.8),
  },
  {
    id: 'rep-103',
    routeId: 'rt-f11',
    routeCode: 'D-7 Coach',
    routeName: 'Orangi to Korangi via Saddar',
    busNumber: 'D7-18',
    area: 'Numaish',
    type: 'diversion',
    severity: 'medium',
    delayMinutes: 15,
    crowdLevel: 'high',
    comment: 'Short detour around M.A. Jinnah road construction causing 15-minute wait.',
    reporterName: 'Usman R.',
    status: 'reviewing',
    managementNote: 'Coordinating updated stop advisory with traffic desk.',
    createdAt: hoursAgo(1.5),
    updatedAt: hoursAgo(1.0),
  },
  {
    id: 'rep-104',
    routeId: 'rt-r1',
    routeCode: 'PBS R-1',
    routeName: 'Model Colony to Tower',
    busNumber: 'PBS-104',
    area: 'Karsaz',
    type: 'crowded',
    severity: 'low',
    delayMinutes: 4,
    crowdLevel: 'moderate',
    comment: 'Office rush near Nursery, but AC is working and seats opened up after FTC.',
    reporterName: 'Zainab M.',
    status: 'resolved',
    managementNote: 'Normal headway restored.',
    createdAt: hoursAgo(3.2),
    updatedAt: hoursAgo(2.0),
  },
];

export function loadStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      areas: KARACHI_AREAS,
      routes: INITIAL_ROUTES,
      reports: INITIAL_REPORTS,
      fleet: INITIAL_FLEET,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  const raw = fs.readFileSync(STORE_PATH, 'utf-8');
  return JSON.parse(raw) as StoreData;
}

export function saveStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function haversineKm(a: KarachiArea, b: KarachiArea): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const roadFactor = 1.28; // Karachi urban road multiplier
  return Math.max(1.8, Math.round(R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)) * roadFactor * 10) / 10);
}

function escalateCrowd(base: CrowdLevel, reportCount: number, hasHigh: boolean): CrowdLevel {
  if (hasHigh) return 'high';
  if (reportCount >= 1 && base === 'low') return 'moderate';
  if (reportCount >= 1 && base === 'moderate') return 'high';
  return base;
}

function estimateTransitFare(route: TransitRoute, stopsCount: number): { min: number; max: number; avg: number } {
  if (route.serviceType === 'Peoples Bus' || route.serviceType === 'Pink Bus') {
    const fare = stopsCount <= 2 ? 50 : stopsCount <= 4 ? 70 : Math.min(route.maxFarePkr, 100);
    return { min: Math.min(route.baseFarePkr, fare), max: fare, avg: fare };
  }
  const ratio = Math.min(1, Math.max(0.25, stopsCount / Math.max(1, route.stops.length - 1)));
  const fare = Math.round((route.baseFarePkr + (route.maxFarePkr - route.baseFarePkr) * ratio) / 5) * 5;
  return { min: route.baseFarePkr, max: fare, avg: fare };
}

function getRouteAlerts(routeId: string, reports: PassengerReport[]): RouteOptionAlert[] {
  return reports
    .filter((r) => r.routeId === routeId && r.status !== 'resolved')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((r) => ({
      reportId: r.id,
      type: r.type,
      severity: r.severity,
      delayMinutes: r.delayMinutes,
      crowdLevel: r.crowdLevel,
      area: r.area,
      comment: r.comment,
      createdAt: r.createdAt,
    }));
}

function getKarachiTrafficMultiplier(hourPkt: number): {
  level: 'light' | 'moderate' | 'heavy';
  label: string;
  multiplier: number;
} {
  if (hourPkt >= 8 && hourPkt <= 10) {
    return { level: 'heavy', label: 'Morning Office Rush (PKT)', multiplier: 1.32 };
  }
  if (hourPkt >= 13 && hourPkt <= 14) {
    return { level: 'moderate', label: 'School & Lunch Rush (PKT)', multiplier: 1.15 };
  }
  if (hourPkt >= 17 && hourPkt <= 20) {
    return { level: 'heavy', label: 'Evening Peak Traffic (PKT)', multiplier: 1.38 };
  }
  if (hourPkt >= 21 || hourPkt <= 6) {
    return { level: 'light', label: 'Off-Peak Smooth Roads (PKT)', multiplier: 0.92 };
  }
  return { level: 'moderate', label: 'Midday Flow (PKT)', multiplier: 1.06 };
}

function buildDepartureAdvisor(baseRideMinutes: number): DepartureAdvisor {
  const pktNow = new Date(Date.now() + 5 * 3600 * 1000);
  const currentHourPkt = pktNow.getUTCHours();
  const futurePkt = new Date(Date.now() + (5 * 60 + 30) * 60 * 1000);
  const futureHourPkt = futurePkt.getUTCHours();

  const cur = getKarachiTrafficMultiplier(currentHourPkt);
  const fut = getKarachiTrafficMultiplier(futureHourPkt);
  const diff = Math.round(baseRideMinutes * (cur.multiplier - fut.multiplier));

  let recommendation = 'Good time to leave now — roads are moving smoothly.';
  if (cur.level === 'heavy' && diff >= 4) {
    recommendation = `Heavy rush right now. Leaving 30 min later can save about ${diff} min.`;
  } else if (cur.level === 'heavy') {
    recommendation = 'Peak Karachi rush active. Dedicated BRT lanes (Green/Orange Line) stay fastest.';
  } else if (diff <= -4) {
    recommendation = `Traffic builds soon — leaving now saves about ${Math.abs(diff)} min.`;
  }

  return {
    currentHourPkt,
    periodLabel: cur.label,
    trafficLevel: cur.level,
    multiplier: cur.multiplier,
    recommendation,
    saveMinutesByWaiting30: Math.max(0, diff),
  };
}

export function buildPublicMapData(store: StoreData): PublicMapData {
  const areaByName = new Map(store.areas.map((a) => [a.name, a]));
  const routeById = new Map(store.routes.map((r) => [r.id, r]));
  const alerts = store.reports
    .filter((r) => r.status !== 'resolved')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const buses: PublicMapBus[] = store.fleet
    .filter((f) => f.status !== 'maintenance')
    .map((f, idx) => {
      const anchor = areaByName.get(f.currentArea) ?? store.areas[0];
      const rt = routeById.get(f.routeId);
      // Slight deterministic offset so co-located buses stay distinct pins
      const offsetLat = ((idx % 3) - 1) * 0.0022;
      const offsetLng = ((idx % 2) === 0 ? 1 : -1) * 0.0026;
      return {
        id: f.id,
        unitNumber: f.unitNumber,
        routeId: f.routeId,
        routeCode: rt?.code ?? f.serviceType,
        serviceType: f.serviceType,
        currentArea: f.currentArea,
        lat: anchor.lat + offsetLat,
        lng: anchor.lng + offsetLng,
        status: f.status,
      };
    });

  return {
    areas: store.areas,
    routes: store.routes.filter((r) => r.status !== 'maintenance'),
    alerts,
    buses,
  };
}

function findNearestArea(areas: KarachiArea[], lat: number, lng: number): { area: KarachiArea; distanceKm: number } {
  let best = areas[0];
  let bestDist = Infinity;
  const probe: KarachiArea = { id: '_probe', name: '', urdu: '', zone: '', lat, lng };
  for (const area of areas) {
    const d = haversineKm(probe, area);
    if (d < bestDist) {
      bestDist = d;
      best = area;
    }
  }
  return { area: best, distanceKm: bestDist };
}

export function searchRoutesByCoords(
  store: StoreData,
  fromPlace: { name: string; lat: number; lng: number },
  toPlace: { name: string; lat: number; lng: number },
  sortBy: string = 'balanced'
): RouteSearchResponse | null {
  const nearFrom = findNearestArea(store.areas, fromPlace.lat, fromPlace.lng);
  const nearTo = findNearestArea(store.areas, toPlace.lat, toPlace.lng);
  const exactDistanceKm = haversineKm(
    { id: 'f', name: fromPlace.name, urdu: '', zone: 'Karachi', lat: fromPlace.lat, lng: fromPlace.lng },
    { id: 't', name: toPlace.name, urdu: '', zone: 'Karachi', lat: toPlace.lat, lng: toPlace.lng }
  );

  // If both map to the same hub, still compute private door-to-door options using exact coords
  let base: RouteSearchResponse | null = null;
  if (nearFrom.area.id !== nearTo.area.id) {
    base = searchRoutes(store, nearFrom.area.name, nearTo.area.name, sortBy);
  }

  const fromArea: KarachiArea = {
    id: 'custom-from',
    name: fromPlace.name,
    urdu: nearFrom.area.urdu,
    zone: nearFrom.area.zone,
    lat: fromPlace.lat,
    lng: fromPlace.lng,
  };
  const toArea: KarachiArea = {
    id: 'custom-to',
    name: toPlace.name,
    urdu: nearTo.area.urdu,
    zone: nearTo.area.zone,
    lat: toPlace.lat,
    lng: toPlace.lng,
  };

  if (!base) {
    // Same local neighborhood fallback — generate auto/bike/car using exact distance
    const qingqiMin = Math.round(exactDistanceKm * 3.8 + 7);
    const qingqiFare = Math.round((70 + exactDistanceKm * 32) / 10) * 10;
    const bikeMin = Math.round(exactDistanceKm * 2.5 + 5);
    const bikeFare = Math.round((65 + exactDistanceKm * 20) / 10) * 10;
    const carMin = Math.round(exactDistanceKm * 3.1 + 7);
    const carFare = Math.round((180 + exactDistanceKm * 58) / 10) * 10;
    const departureAdvisor = buildDepartureAdvisor(qingqiMin);

    const options: RouteOption[] = [
      {
        id: 'local-bike',
        mode: 'Ride-Hail Bike',
        label: 'Ride-Hail Bike (Bykea / inDrive / Yango)',
        routeCode: 'BIKE',
        routeId: null,
        kind: 'private_ride',
        fromArea: fromPlace.name,
        toArea: toPlace.name,
        stopsCount: 1,
        stopSequence: [fromPlace.name, toPlace.name],
        distanceKm: exactDistanceKm,
        estimatedMinutes: bikeMin,
        delayPenaltyMinutes: 0,
        totalMinutes: bikeMin,
        fareMinPkr: Math.max(80, bikeFare - 30),
        fareMaxPkr: bikeFare + 40,
        farePkr: bikeFare,
        frequencyMin: 4,
        crowdLevel: 'low',
        comfortNote: 'Short neighborhood trip; fastest in local traffic',
        wait30MinDeltaMinutes: departureAdvisor.saveMinutesByWaiting30,
        monthlyCostPkr: bikeFare * 44,
        activeAlerts: [],
      },
      {
        id: 'local-auto',
        mode: 'Qingqi / Auto',
        label: 'Auto Rickshaw (Meter / Bargain)',
        routeCode: 'AUTO',
        routeId: null,
        kind: 'private_ride',
        fromArea: fromPlace.name,
        toArea: toPlace.name,
        stopsCount: 1,
        stopSequence: [fromPlace.name, toPlace.name],
        distanceKm: exactDistanceKm,
        estimatedMinutes: qingqiMin,
        delayPenaltyMinutes: 0,
        totalMinutes: qingqiMin,
        fareMinPkr: Math.max(100, qingqiFare - 40),
        fareMaxPkr: qingqiFare + 60,
        farePkr: qingqiFare,
        frequencyMin: 3,
        crowdLevel: 'low',
        comfortNote: 'Door-to-door open rickshaw; confirm fare before boarding',
        wait30MinDeltaMinutes: departureAdvisor.saveMinutesByWaiting30,
        monthlyCostPkr: qingqiFare * 44,
        activeAlerts: [],
      },
      {
        id: 'local-car',
        mode: 'Ride-Hail Car',
        label: 'AC Ride-Hail Car (Mini / Go)',
        routeCode: 'CAR',
        routeId: null,
        kind: 'private_ride',
        fromArea: fromPlace.name,
        toArea: toPlace.name,
        stopsCount: 1,
        stopSequence: [fromPlace.name, toPlace.name],
        distanceKm: exactDistanceKm,
        estimatedMinutes: carMin,
        delayPenaltyMinutes: 0,
        totalMinutes: carMin,
        fareMinPkr: carFare - 60,
        fareMaxPkr: carFare + 120,
        farePkr: carFare,
        frequencyMin: 6,
        crowdLevel: 'low',
        comfortNote: 'Private AC sedan/hatchback; best for families',
        wait30MinDeltaMinutes: departureAdvisor.saveMinutesByWaiting30,
        monthlyCostPkr: carFare * 44,
        activeAlerts: [],
      },
    ];

    return {
      from: fromArea,
      to: toArea,
      distanceKm: exactDistanceKm,
      options,
      activeReportCount: 0,
      departureAdvisor,
      monthlySavings: {
        cheapestMode: 'BIKE',
        cheapestMonthlyPkr: bikeFare * 44,
        autoMonthlyPkr: qingqiFare * 44,
        carMonthlyPkr: carFare * 44,
        savingsVsAutoPkr: Math.max(0, qingqiFare * 44 - bikeFare * 44),
        savingsVsCarPkr: Math.max(0, carFare * 44 - bikeFare * 44),
      },
      nearestFromHub: { name: nearFrom.area.name, distanceKm: nearFrom.distanceKm },
      nearestToHub: { name: nearTo.area.name, distanceKm: nearTo.distanceKm },
    };
  }

  // Re-price private options using exact door-to-door Google distance and note nearest transit hubs
  const accessExtraMin =
    (nearFrom.distanceKm > 1.2 ? Math.round(nearFrom.distanceKm * 4) : 0) +
    (nearTo.distanceKm > 1.2 ? Math.round(nearTo.distanceKm * 4) : 0);

  const options = base.options.map((opt) => {
    if (opt.kind === 'private_ride') {
      const rate = opt.routeCode === 'CAR' ? [180, 58, 3.1, 7] : opt.routeCode === 'BIKE' ? [65, 20, 2.5, 5] : [70, 32, 3.8, 8];
      const newFare = Math.round((rate[0] + exactDistanceKm * rate[1]) / 10) * 10;
      const newMin = Math.round((exactDistanceKm * rate[2] + rate[3]) * base.departureAdvisor.multiplier);
      return {
        ...opt,
        fromArea: fromPlace.name,
        toArea: toPlace.name,
        stopSequence: [fromPlace.name, toPlace.name],
        distanceKm: exactDistanceKm,
        estimatedMinutes: newMin,
        totalMinutes: newMin,
        farePkr: newFare,
        fareMinPkr: Math.max(80, newFare - 40),
        fareMaxPkr: newFare + 60,
        monthlyCostPkr: newFare * 44,
      };
    }
    return {
      ...opt,
      fromArea: fromPlace.name,
      toArea: toPlace.name,
      estimatedMinutes: opt.estimatedMinutes + accessExtraMin,
      totalMinutes: opt.totalMinutes + accessExtraMin,
      comfortNote:
        accessExtraMin > 0
          ? `${opt.comfortNote} · Board near ${nearFrom.area.name} (${nearFrom.distanceKm} km) → exit near ${nearTo.area.name} (${nearTo.distanceKm} km)`
          : opt.comfortNote,
    };
  });

  const sortedByFare = [...options].sort((a, b) => a.farePkr - b.farePkr);
  const cheapest = sortedByFare[0];
  const autoOpt = options.find((o) => o.routeCode === 'AUTO');
  const carOpt = options.find((o) => o.routeCode === 'CAR');

  const cityCondition = store.cityCondition ?? DEFAULT_CITY_CONDITION;

  return {
    ...base,
    from: fromArea,
    to: toArea,
    distanceKm: exactDistanceKm,
    options,
    monthlySavings: {
      cheapestMode: cheapest?.routeCode ?? 'Transit',
      cheapestMonthlyPkr: cheapest?.monthlyCostPkr ?? 0,
      autoMonthlyPkr: autoOpt?.monthlyCostPkr ?? 0,
      carMonthlyPkr: carOpt?.monthlyCostPkr ?? 0,
      savingsVsAutoPkr: Math.max(0, (autoOpt?.monthlyCostPkr ?? 0) - (cheapest?.monthlyCostPkr ?? 0)),
      savingsVsCarPkr: Math.max(0, (carOpt?.monthlyCostPkr ?? 0) - (cheapest?.monthlyCostPkr ?? 0)),
    },
    nearestFromHub: { name: nearFrom.area.name, distanceKm: nearFrom.distanceKm },
    nearestToHub: { name: nearTo.area.name, distanceKm: nearTo.distanceKm },
    cityCondition,
  };
}

export function searchRoutes(
  store: StoreData,
  fromName: string,
  toName: string,
  sortBy: string = 'balanced'
): RouteSearchResponse | null {
  const findArea = (q: string) =>
    store.areas.find(
      (a) =>
        a.name.toLowerCase() === q.toLowerCase() ||
        a.id.toLowerCase() === q.toLowerCase() ||
        a.urdu === q
    );

  const from = findArea(fromName);
  const to = findArea(toName);
  if (!from || !to) return null;

  const distanceKm = haversineKm(from, to);
  const activeRoutes = store.routes.filter((r) => r.status !== 'maintenance');
  const options: RouteOption[] = [];

  // 1. Direct transit routes
  for (const route of activeRoutes) {
    const iFrom = route.stops.indexOf(from.name);
    const iTo = route.stops.indexOf(to.name);
    if (iFrom !== -1 && iTo !== -1 && iFrom !== iTo) {
      const start = Math.min(iFrom, iTo);
      const end = Math.max(iFrom, iTo);
      const seq = route.stops.slice(start, end + 1);
      if (iFrom > iTo) seq.reverse();
      const stopsCount = Math.max(1, seq.length - 1);
      const legDistance = Math.max(distanceKm, Math.round(stopsCount * 2.3 * 10) / 10);
      const alerts = getRouteAlerts(route.id, store.reports);
      const delayPenalty = alerts.reduce((acc, a) => Math.max(acc, a.delayMinutes), 0);
      const baseWait = Math.round(route.frequencyMin / 2);
      const estRide = Math.round((legDistance / route.avgSpeedKmh) * 60 + stopsCount * 1.4);
      const fare = estimateTransitFare(route, stopsCount);
      const crowd = escalateCrowd(
        route.crowdBaseline,
        alerts.filter((a) => a.type === 'crowded').length,
        alerts.some((a) => a.crowdLevel === 'high')
      );

      options.push({
        id: `direct-${route.id}`,
        mode: route.serviceType,
        label: `${route.code} · ${route.name}`,
        routeCode: route.code,
        routeId: route.id,
        kind: 'direct_transit',
        fromArea: from.name,
        toArea: to.name,
        stopsCount,
        stopSequence: seq,
        distanceKm: legDistance,
        estimatedMinutes: estRide + baseWait,
        delayPenaltyMinutes: delayPenalty,
        totalMinutes: estRide + baseWait + delayPenalty,
        fareMinPkr: fare.min,
        fareMaxPkr: fare.max,
        farePkr: fare.avg,
        frequencyMin: route.frequencyMin,
        crowdLevel: crowd,
        comfortNote:
          route.serviceType === 'Green Line BRT' || route.serviceType === 'Orange Line BRT'
            ? 'Dedicated signal-free track, AC stations'
            : route.serviceType === 'Peoples Bus' || route.serviceType === 'Pink Bus'
              ? route.serviceType === 'Pink Bus'
                ? 'Women-only AC bus service'
                : 'Air-conditioned low-floor city bus'
              : 'Frequent budget minibus, non-AC',
        isWomenOnly: route.serviceType === 'Pink Bus',
        wait30MinDeltaMinutes: 0,
        monthlyCostPkr: fare.avg * 44,
        activeAlerts: alerts,
      });
    }
  }

  // 2. Single-transfer transit routes (limit to best 2 transfer options)
  if (options.length < 2) {
    const transferCandidates: RouteOption[] = [];
    for (const r1 of activeRoutes) {
      const iFrom = r1.stops.indexOf(from.name);
      if (iFrom === -1) continue;
      for (const r2 of activeRoutes) {
        if (r1.id === r2.id) continue;
        const iTo = r2.stops.indexOf(to.name);
        if (iTo === -1) continue;
        const sharedStops = r1.stops.filter((s) => r2.stops.includes(s) && s !== from.name && s !== to.name);
        if (sharedStops.length === 0) continue;

        const transferStop = sharedStops[0];
        const iT1 = r1.stops.indexOf(transferStop);
        const iT2 = r2.stops.indexOf(transferStop);
        const seq1 = r1.stops.slice(Math.min(iFrom, iT1), Math.max(iFrom, iT1) + 1);
        if (iFrom > iT1) seq1.reverse();
        const seq2 = r2.stops.slice(Math.min(iT2, iTo), Math.max(iT2, iTo) + 1);
        if (iT2 > iTo) seq2.reverse();

        const combinedSeq = [...seq1, ...seq2.slice(1)];
        const stops1 = Math.max(1, seq1.length - 1);
        const stops2 = Math.max(1, seq2.length - 1);
        const f1 = estimateTransitFare(r1, stops1);
        const f2 = estimateTransitFare(r2, stops2);
        const alerts1 = getRouteAlerts(r1.id, store.reports);
        const alerts2 = getRouteAlerts(r2.id, store.reports);
        const combinedAlerts = [...alerts1, ...alerts2];
        const delayPenalty = combinedAlerts.reduce((acc, a) => Math.max(acc, a.delayMinutes), 0);
        const rideMin = Math.round(
          (stops1 * 2.5) / (r1.avgSpeedKmh / 60) + (stops2 * 2.5) / (r2.avgSpeedKmh / 60) + 10
        );
        const crowd = escalateCrowd(
          r1.crowdBaseline === 'high' || r2.crowdBaseline === 'high' ? 'high' : 'moderate',
          combinedAlerts.filter((a) => a.type === 'crowded').length,
          combinedAlerts.some((a) => a.crowdLevel === 'high')
        );

        transferCandidates.push({
          id: `xfer-${r1.id}-${r2.id}`,
          mode: r1.serviceType,
          label: `${r1.code} → ${r2.code} (via ${transferStop})`,
          routeCode: `${r1.code} → ${r2.code}`,
          routeId: r1.id,
          kind: 'transfer_transit',
          fromArea: from.name,
          toArea: to.name,
          transferAt: transferStop,
          secondaryRouteCode: r2.code,
          stopsCount: stops1 + stops2,
          stopSequence: combinedSeq,
          distanceKm: Math.round(Math.max(distanceKm, (stops1 + stops2) * 2.2) * 10) / 10,
          estimatedMinutes: rideMin,
          delayPenaltyMinutes: delayPenalty,
          totalMinutes: rideMin + delayPenalty,
          fareMinPkr: f1.min + f2.min,
          fareMaxPkr: f1.max + f2.max,
          farePkr: f1.avg + f2.avg,
          frequencyMin: Math.max(r1.frequencyMin, r2.frequencyMin),
          crowdLevel: crowd,
          comfortNote: `1 transfer at ${transferStop} (${r1.code} to ${r2.code})`,
          isWomenOnly: r1.serviceType === 'Pink Bus' && r2.serviceType === 'Pink Bus',
          wait30MinDeltaMinutes: 0,
          monthlyCostPkr: (f1.avg + f2.avg) * 44,
          activeAlerts: combinedAlerts.slice(0, 3),
        });
      }
    }
    transferCandidates
      .sort((a, b) => a.totalMinutes - b.totalMinutes || a.farePkr - b.farePkr)
      .slice(0, 2)
      .forEach((opt) => options.push(opt));
  }

  // 3. Always include Karachi private / shared street options for honest time vs fare comparison
  const qingqiMin = Math.round(distanceKm * 3.8 + 8);
  const qingqiFare = Math.round((70 + distanceKm * 32) / 10) * 10;
  options.push({
    id: `auto-${from.id}-${to.id}`,
    mode: 'Qingqi / Auto',
    label: 'Auto Rickshaw (Meter / Bargain)',
    routeCode: 'AUTO',
    routeId: null,
    kind: 'private_ride',
    fromArea: from.name,
    toArea: to.name,
    stopsCount: 1,
    stopSequence: [from.name, to.name],
    distanceKm,
    estimatedMinutes: qingqiMin,
    delayPenaltyMinutes: 0,
    totalMinutes: qingqiMin,
    fareMinPkr: Math.max(100, qingqiFare - 40),
    fareMaxPkr: qingqiFare + 60,
    farePkr: qingqiFare,
    frequencyMin: 3,
    crowdLevel: 'low',
    comfortNote: 'Door-to-door open rickshaw; confirm fare before boarding',
    wait30MinDeltaMinutes: 0,
    monthlyCostPkr: qingqiFare * 44,
    activeAlerts: [],
  });

  const bikeMin = Math.round(distanceKm * 2.5 + 5);
  const bikeFare = Math.round((65 + distanceKm * 20) / 10) * 10;
  options.push({
    id: `bike-${from.id}-${to.id}`,
    mode: 'Ride-Hail Bike',
    label: 'Ride-Hail Bike (Bykea / inDrive / Yango)',
    routeCode: 'BIKE',
    routeId: null,
    kind: 'private_ride',
    fromArea: from.name,
    toArea: to.name,
    stopsCount: 1,
    stopSequence: [from.name, to.name],
    distanceKm,
    estimatedMinutes: bikeMin,
    delayPenaltyMinutes: 0,
    totalMinutes: bikeMin,
    fareMinPkr: Math.max(80, bikeFare - 30),
    fareMaxPkr: bikeFare + 40,
    farePkr: bikeFare,
    frequencyMin: 4,
    crowdLevel: 'low',
    comfortNote: 'Fastest in Karachi traffic; solo rider, helmet required',
    wait30MinDeltaMinutes: 0,
    monthlyCostPkr: bikeFare * 44,
    activeAlerts: [],
  });

  const carMin = Math.round(distanceKm * 3.1 + 7);
  const carFare = Math.round((180 + distanceKm * 58) / 10) * 10;
  options.push({
    id: `car-${from.id}-${to.id}`,
    mode: 'Ride-Hail Car',
    label: 'AC Ride-Hail Car (Mini / Go)',
    routeCode: 'CAR',
    routeId: null,
    kind: 'private_ride',
    fromArea: from.name,
    toArea: to.name,
    stopsCount: 1,
    stopSequence: [from.name, to.name],
    distanceKm,
    estimatedMinutes: carMin,
    delayPenaltyMinutes: 0,
    totalMinutes: carMin,
    fareMinPkr: carFare - 60,
    fareMaxPkr: carFare + 120,
    farePkr: carFare,
    frequencyMin: 6,
    crowdLevel: 'low',
    comfortNote: 'Private AC sedan/hatchback; best for families or heatwaves',
    wait30MinDeltaMinutes: 0,
    monthlyCostPkr: carFare * 44,
    activeAlerts: [],
  });

  const crowdScore: Record<CrowdLevel, number> = { low: 1, moderate: 2, high: 3 };
  options.sort((a, b) => {
    if (sortBy === 'cheapest') return a.farePkr - b.farePkr || a.totalMinutes - b.totalMinutes;
    if (sortBy === 'fastest') return a.totalMinutes - b.totalMinutes || a.farePkr - b.farePkr;
    if (sortBy === 'calmest') {
      return crowdScore[a.crowdLevel] - crowdScore[b.crowdLevel] || a.totalMinutes - b.totalMinutes;
    }
    // balanced score normalizing fare and time
    const scoreA = a.farePkr / 150 + a.totalMinutes / 20 + a.delayPenaltyMinutes / 15;
    const scoreB = b.farePkr / 150 + b.totalMinutes / 20 + b.delayPenaltyMinutes / 15;
    return scoreA - scoreB;
  });

  const avgRide = Math.round(
    options.reduce((sum, o) => sum + o.estimatedMinutes, 0) / Math.max(1, options.length)
  );
  const departureAdvisor = buildDepartureAdvisor(avgRide);

  const cityCondition = store.cityCondition ?? DEFAULT_CITY_CONDITION;

  const enrichedOptions = options.map((opt) => {
    const isDedicatedBrt =
      opt.mode === 'Green Line BRT' || opt.mode === 'Orange Line BRT';
    const trafficAdjust = isDedicatedBrt
      ? 1 + (departureAdvisor.multiplier - 1) * 0.25
      : departureAdvisor.multiplier;
    const adjustedBase = Math.max(8, Math.round(opt.estimatedMinutes * trafficAdjust));
    const wait30Delta = isDedicatedBrt
      ? Math.round(departureAdvisor.saveMinutesByWaiting30 * 0.25)
      : departureAdvisor.saveMinutesByWaiting30;

    let cityExtra = 0;
    let cityWarning: string | undefined;
    if (cityCondition.mode !== 'normal') {
      const hitsArea =
        cityCondition.areas.length === 0 ||
        opt.stopSequence.some((s) => cityCondition.areas.includes(s)) ||
        cityCondition.areas.includes(opt.fromArea) ||
        cityCondition.areas.includes(opt.toArea);
      if (hitsArea) {
        if (cityCondition.mode === 'rain') {
          cityExtra = isDedicatedBrt ? 6 : 15;
          cityWarning = isDedicatedBrt
            ? 'Rain mode: elevated BRT has fewer delays (+6m).'
            : 'Rain flooding delay added (+15m). Consider BRT if nearby.';
        } else {
          cityExtra = opt.kind === 'private_ride' ? 18 : 25;
          cityWarning =
            opt.kind === 'private_ride'
              ? 'Roadblock active: expect detours (+18m).'
              : 'Roadblock alert on this corridor (+25m).';
        }
      }
    }

    const finalPenalty = opt.delayPenaltyMinutes + cityExtra;
    return {
      ...opt,
      estimatedMinutes: adjustedBase,
      delayPenaltyMinutes: finalPenalty,
      totalMinutes: adjustedBase + finalPenalty,
      wait30MinDeltaMinutes: wait30Delta,
      monthlyCostPkr: opt.farePkr * 44, // 22 workdays round trip
      ...(cityWarning ? { cityWarning } : {}),
    };
  });

  const sortedByFare = [...enrichedOptions].sort((a, b) => a.farePkr - b.farePkr);
  const cheapest = sortedByFare[0];
  const autoOpt = enrichedOptions.find((o) => o.routeCode === 'AUTO');
  const carOpt = enrichedOptions.find((o) => o.routeCode === 'CAR');
  const monthlySavings: MonthlySavingsSummary = {
    cheapestMode: cheapest?.routeCode ?? 'Transit',
    cheapestMonthlyPkr: cheapest?.monthlyCostPkr ?? 0,
    autoMonthlyPkr: autoOpt?.monthlyCostPkr ?? 0,
    carMonthlyPkr: carOpt?.monthlyCostPkr ?? 0,
    savingsVsAutoPkr: Math.max(0, (autoOpt?.monthlyCostPkr ?? 0) - (cheapest?.monthlyCostPkr ?? 0)),
    savingsVsCarPkr: Math.max(0, (carOpt?.monthlyCostPkr ?? 0) - (cheapest?.monthlyCostPkr ?? 0)),
  };

  const activeReportCount = enrichedOptions.reduce((sum, o) => sum + o.activeAlerts.length, 0);

  return {
    from,
    to,
    distanceKm,
    options: enrichedOptions,
    activeReportCount,
    departureAdvisor,
    monthlySavings,
    cityCondition,
  };
}

export function computeOverview(store: StoreData): OverviewStats {
  const open = store.reports.filter((r) => r.status === 'open');
  const reviewing = store.reports.filter((r) => r.status === 'reviewing');
  const resolved = store.reports.filter((r) => r.status === 'resolved');
  const activeIssues = store.reports.filter((r) => r.status !== 'resolved');
  const delays = activeIssues.filter((r) => r.delayMinutes > 0).map((r) => r.delayMinutes);
  const avgReportedDelayMin = delays.length
    ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length)
    : 0;

  const routeMap = new Map<
    string,
    { routeId: string; routeCode: string; routeName: string; openIssues: number; totalDelay: number; highCrowdCount: number }
  >();
  for (const r of activeIssues) {
    const cur = routeMap.get(r.routeId) ?? {
      routeId: r.routeId,
      routeCode: r.routeCode,
      routeName: r.routeName,
      openIssues: 0,
      totalDelay: 0,
      highCrowdCount: 0,
    };
    cur.openIssues += 1;
    cur.totalDelay += r.delayMinutes;
    if (r.crowdLevel === 'high' || r.type === 'crowded') cur.highCrowdCount += 1;
    routeMap.set(r.routeId, cur);
  }

  const topAffectedRoutes = Array.from(routeMap.values())
    .map((x) => ({
      routeId: x.routeId,
      routeCode: x.routeCode,
      routeName: x.routeName,
      openIssues: x.openIssues,
      avgDelayMin: Math.round(x.totalDelay / x.openIssues),
      highCrowdCount: x.highCrowdCount,
    }))
    .sort((a, b) => b.openIssues - a.openIssues || b.avgDelayMin - a.avgDelayMin)
    .slice(0, 5);

  const typeLabels: Record<ReportType, string> = {
    delay: 'Traffic / Delay',
    crowded: 'Overcrowded Bus',
    breakdown: 'Vehicle Breakdown',
    diversion: 'Route Diversion',
    overcharge: 'Fare Overcharge',
  };

  const counts = new Map<ReportType, number>();
  for (const r of store.reports) {
    counts.set(r.type, (counts.get(r.type) ?? 0) + 1);
  }

  const reportsByType = (Object.keys(typeLabels) as ReportType[]).map((type) => ({
    type,
    label: typeLabels[type],
    count: counts.get(type) ?? 0,
  }));

  const overchargeMap = new Map<string, number>();
  for (const r of store.reports) {
    if (r.type === 'overcharge' && r.status !== 'resolved') {
      overchargeMap.set(r.area, (overchargeMap.get(r.area) ?? 0) + 1);
    }
  }
  const overchargeHotspots = Array.from(overchargeMap.entries())
    .map(([area, count]) => ({ area, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    totalRoutes: store.routes.length,
    activeRoutes: store.routes.filter((r) => r.status === 'active').length,
    totalFleet: store.fleet.length,
    activeFleet: store.fleet.filter((f) => f.status !== 'maintenance').length,
    maintenanceFleet: store.fleet.filter((f) => f.status === 'maintenance').length,
    openReports: open.length,
    reviewingReports: reviewing.length,
    resolvedReports: resolved.length,
    avgReportedDelayMin,
    topAffectedRoutes,
    reportsByType,
    overchargeHotspots,
  };
}
