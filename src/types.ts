export type ServiceType =
  | 'Peoples Bus'
  | 'Green Line BRT'
  | 'Orange Line BRT'
  | 'Pink Bus'
  | 'Minibus / Coach'
  | 'Qingqi / Auto'
  | 'Ride-Hail Bike'
  | 'Ride-Hail Car';

export type RouteStatus = 'active' | 'delayed' | 'maintenance';
export type CrowdLevel = 'low' | 'moderate' | 'high';
export type ReportType = 'delay' | 'crowded' | 'breakdown' | 'diversion' | 'overcharge';
export type ReportSeverity = 'low' | 'medium' | 'high';
export type ReportStatus = 'open' | 'reviewing' | 'resolved';
export type FleetStatus = 'on_time' | 'delayed' | 'crowded' | 'maintenance';

export interface KarachiArea {
  id: string;
  name: string;
  urdu: string;
  zone: string;
  lat: number;
  lng: number;
}

export interface TransitRoute {
  id: string;
  code: string;
  name: string;
  serviceType: ServiceType;
  stops: string[];
  baseFarePkr: number;
  maxFarePkr: number;
  avgSpeedKmh: number;
  frequencyMin: number;
  operatingHours: string;
  status: RouteStatus;
  crowdBaseline: CrowdLevel;
  notes?: string;
}

export interface PassengerReport {
  id: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  busNumber: string;
  area: string;
  type: ReportType;
  severity: ReportSeverity;
  delayMinutes: number;
  crowdLevel: CrowdLevel;
  comment: string;
  reporterName: string;
  status: ReportStatus;
  managementNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface FleetVehicle {
  id: string;
  unitNumber: string;
  routeId: string;
  serviceType: ServiceType;
  driverName: string;
  capacity: number;
  currentArea: string;
  status: FleetStatus;
  lastUpdated: string;
}

export interface RouteOptionAlert {
  reportId: string;
  type: ReportType;
  severity: ReportSeverity;
  delayMinutes: number;
  crowdLevel: CrowdLevel;
  area: string;
  comment: string;
  createdAt: string;
}

export interface RouteOption {
  id: string;
  mode: ServiceType;
  label: string;
  routeCode: string;
  routeId: string | null;
  kind: 'direct_transit' | 'transfer_transit' | 'private_ride';
  fromArea: string;
  toArea: string;
  transferAt?: string;
  secondaryRouteCode?: string;
  stopsCount: number;
  stopSequence: string[];
  distanceKm: number;
  estimatedMinutes: number;
  delayPenaltyMinutes: number;
  totalMinutes: number;
  fareMinPkr: number;
  fareMaxPkr: number;
  farePkr: number;
  frequencyMin: number;
  crowdLevel: CrowdLevel;
  comfortNote: string;
  isWomenOnly?: boolean;
  wait30MinDeltaMinutes: number;
  monthlyCostPkr: number;
  activeAlerts: RouteOptionAlert[];
  cityWarning?: string;
}

export interface DepartureAdvisor {
  currentHourPkt: number;
  periodLabel: string;
  trafficLevel: 'light' | 'moderate' | 'heavy';
  multiplier: number;
  recommendation: string;
  saveMinutesByWaiting30: number;
}

export interface MonthlySavingsSummary {
  cheapestMode: string;
  cheapestMonthlyPkr: number;
  carMonthlyPkr: number;
  autoMonthlyPkr: number;
  savingsVsCarPkr: number;
  savingsVsAutoPkr: number;
}

export interface SelectedPlace {
  name: string;
  address?: string;
  lat: number;
  lng: number;
  placeId?: string;
  source: 'google' | 'gps' | 'preset';
}

export type CityConditionMode = 'normal' | 'rain' | 'roadblock';

export interface CityCondition {
  mode: CityConditionMode;
  areas: string[];
  note: string;
  updatedAt: string;
}

export interface RouteSearchResponse {
  from: KarachiArea;
  to: KarachiArea;
  distanceKm: number;
  options: RouteOption[];
  activeReportCount: number;
  departureAdvisor: DepartureAdvisor;
  monthlySavings: MonthlySavingsSummary;
  nearestFromHub?: { name: string; distanceKm: number };
  nearestToHub?: { name: string; distanceKm: number };
  cityCondition?: CityCondition;
}

export interface PublicMapBus {
  id: string;
  unitNumber: string;
  routeId: string;
  routeCode: string;
  serviceType: ServiceType;
  currentArea: string;
  lat: number;
  lng: number;
  status: FleetStatus;
}

export interface PublicMapData {
  areas: KarachiArea[];
  routes: TransitRoute[];
  alerts: PassengerReport[];
  buses: PublicMapBus[];
}

export interface AdminStatus {
  configuredViaEnv: boolean;
  needsSetup: boolean;
  authenticated: boolean;
}

export interface AdminCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

export interface OverviewStats {
  totalRoutes: number;
  activeRoutes: number;
  totalFleet: number;
  activeFleet: number;
  maintenanceFleet: number;
  openReports: number;
  reviewingReports: number;
  resolvedReports: number;
  avgReportedDelayMin: number;
  topAffectedRoutes: Array<{
    routeId: string;
    routeCode: string;
    routeName: string;
    openIssues: number;
    avgDelayMin: number;
    highCrowdCount: number;
  }>;
  reportsByType: Array<{
    type: ReportType;
    label: string;
    count: number;
  }>;
  overchargeHotspots: Array<{
    area: string;
    count: number;
  }>;
}

export interface StoreData {
  areas: KarachiArea[];
  routes: TransitRoute[];
  reports: PassengerReport[];
  fleet: FleetVehicle[];
  adminCredential?: AdminCredential;
  cityCondition?: CityCondition;
}

export interface PythonBundleFile {
  filename: string;
  language: string;
  description: string;
  content: string;
}
