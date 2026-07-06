// frontend/src/app/core/store/app.state.ts
export interface AppState {
  auth: AuthState;
  machines: MachinesState;
  telemetry: TelemetryState;
  alarms: AlarmsState;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string | null;
}

export interface MachinesState {
  machines: Machine[];
  selectedMachineId: string | null;
  loading: boolean;
  error: string | null;
  total: number;
  page: number;
  filters: MachineFilters;
}

export interface TelemetryState {
  latestByMachine: Record<string, Telemetry>;
  historyByMachine: Record<string, Telemetry[]>;
  kpisByMachine: Record<string, MachineKPIs>;
  loading: boolean;
}

export interface AlarmsState {
  alarms: Alarm[];
  activeCount: number;
  loading: boolean;
  total: number;
}

// ─── Domain models ────────────────────────────────────────────────────────────
export interface User {
  _id: string;
  name: string;
  email: string;
  role: 'superadmin' | 'admin' | 'operator' | 'viewer';
  organization?: { _id: string; name: string };
  assignedMachines: string[];
  avatar?: string;
  preferences?: UserPreferences;
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  alertEmail: boolean;
  alertSMS: boolean;
  dashboardLayout?: any;
}

export interface Machine {
  _id: string;
  machineId: string;
  name: string;
  serialNumber: string;
  model: string;
  capacity: number;
  location: MachineLocation;
  gatewayId?: string;
  status: MachineStatus;
  lastSeen?: string;
  organization?: { _id: string; name: string };
  config: MachineConfig;
  co2Factor: number;
  tariffPerKwh: number;
  latestTelemetry?: Telemetry;
}

export type MachineStatus = 'online' | 'offline' | 'idle' | 'composting' | 'feeding' | 'power_save' | 'unloading' | 'alarm' | 'maintenance';

export interface MachineLocation {
  name: string;
  address?: string;
  lat: number;
  lng: number;
  city?: string;
  state?: string;
  country?: string;
}

export interface MachineConfig {
  internalTempMin: number;
  internalTempMax: number;
  surfaceTempMin: number;
  surfaceTempMax: number;
  internalHysteresis: number;
  surfaceHysteresis: number;
  powerModeForwardTime: number;
  powerModeIntervalTime: number;
  powerModeReverseTime: number;
  powerModeDelayTime: number;
  powerModeBlowerOn: boolean;
  powerSaveModeForwardTime: number;
  powerSaveModeIntervalTime: number;
  powerSaveModeReverseTime: number;
  powerSaveModeDelayTime: number;
  powerSaveModeBlowerOn: boolean;
  powerSaveMoisture: number;
  agitatorForwardTimeWhileLoading: number;
  agitatorReverseTimeWhileLoading: number;
  shredderAutoReverseEnabled: boolean;
  agitatorAutoReverseEnabled: boolean;
  binLifterEnabled: boolean;
}

export interface MachineFilters {
  status?: MachineStatus;
  search?: string;
  page: number;
  limit: number;
}

export interface Telemetry {
  _id?: string;
  machineId: string;
  timestamp: string;
  batchId?: string;
  // Sensors
  internalTemperature?: number;
  surfaceTemperature?: number;
  moisture?: number;
  compostWeight?: number;
  energyConsumption?: number;
  materialInTank?: number;
  loadedMaterial?: number;
  unloadedMaterial?: number;
  // Actuators
  shredderForward?: boolean;
  shredderReverse?: boolean;
  agitatorForward?: boolean;
  agitatorReverse?: boolean;
  heaterStatus?: boolean;
  blowerStatus?: boolean;
  scrubberPumpOn?: boolean;
  binLifterMotor?: boolean;
  // Heater zones
  h1Heater?: boolean;
  h2Heater?: boolean;
  h3Heater?: boolean;
  h4Heater?: boolean;
  h5Heater?: boolean;
  h6Heater?: boolean;
  // Doors & sensors
  shredderDoorOpen?: boolean;
  shredderClose?: boolean;
  shredderDoorSensor?: boolean;
  unloadingDoorSensor?: boolean;
  unloadingSafetyDoor?: boolean;
  // Control
  controlOn?: boolean;
  shredderAutoReverse?: boolean;
  agitatorAutoReverse?: boolean;
  binLifterConnected?: boolean;
  dataLogLoadBit?: boolean;
  dataLogUnloadBit?: boolean;
  // Modes
  feedingMode?: boolean;
  compostingMode?: boolean;
  powerSaveMode?: boolean;
  unloadingMode?: boolean;
  // Carbon
  scope2Emissions?: number;
  netCarbonBenefit?: number;
}

export interface MachineKPIs {
  machineId: string;
  latest: Telemetry;
  runHoursToday: number;
  runHoursMonth: number;
  activeAlarms: number;
  feedingMode?: boolean;
  compostingMode?: boolean;
  powerSaveMode?: boolean;
  unloadingMode?: boolean;
}

export interface Alarm {
  _id: string;
  machineId: string;
  alarmCode: string;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  parameter?: string;
  message: string;
  value?: number;
  threshold?: number;
  triggeredAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: { _id: string; name: string };
  resolvedAt?: string;
  status: 'active' | 'acknowledged' | 'resolved';
  notes?: string;
}

export interface Batch {
  _id: string;
  batchId: string;
  machineId: string;
  batchNumber: number;
  startTime: string;
  endTime?: string;
  status: string;
  loadedWeight?: number;
  unloadedWeight?: number;
  conversionRate?: number;
  totalEnergyKwh?: number;
  peakInternalTemp?: number;
  avgMoisture?: number;
  durationHours?: number;
  autoReverseCount: number;
  scope2Kg?: number;
  netCarbonBenefitKg?: number;
  energyCostRs?: number;
  efficiencyScore?: number;
}

export interface AIInsight {
  type: 'predictive' | 'optimization' | 'alert';
  severity: 'critical' | 'warning' | 'info';
  component: string;
  title: string;
  description: string;
  recommendation: string;
  confidence: number;
  savingsKwh: number;
  savingsRs: number;
}

export interface HourlyData {
  _id: { y: number; m: number; d: number; h: number };
  avgTemp: number;
  maxTemp: number;
  avgMoisture: number;
  lastMaterial: number;
  totalEnergy: number;
  runMins: number;
  loadedMaterial: number;
  unloadedMaterial: number;
}

export interface WebSocketMessage {
  type: 'TELEMETRY_UPDATE' | 'ALARM_TRIGGERED' | 'ALARM_UPDATED' | 'ALARM_RESOLVED' | 'CONTROL_COMMAND' | 'LOCATION_UPDATE' | 'CONNECTED' | 'AUTH_OK' | 'AUTH_FAIL' | 'PONG' | 'SUBSCRIBED';
  machineId?: string;
  topic?: string;
  data?: any;
  ts?: number;
  clientId?: string;
}
