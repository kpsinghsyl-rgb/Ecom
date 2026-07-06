// backend/src/models/Telemetry.js
const mongoose = require('mongoose');

const telemetrySchema = new mongoose.Schema({
  machineId: { type: String, required: true, index: true },
  timestamp: { type: Date, default: Date.now, index: true },
  batchId: { type: String, index: true },

  // --- Sensor readings ---
  internalTemperature: { type: Number },      // °C
  surfaceTemperature: { type: Number },        // °C
  moisture: { type: Number },                  // %
  compostWeight: { type: Number },             // kg
  energyConsumption: { type: Number },         // kWh cumulative
  materialInTank: { type: Number },            // kg (computed: loaded - processed)

  // --- Batch data ---
  loadedMaterial: { type: Number },            // kg this batch
  unloadedMaterial: { type: Number },          // kg this batch

  // --- Actuator statuses (boolean) ---
  shredderForward: { type: Boolean },
  shredderReverse: { type: Boolean },
  agitatorForward: { type: Boolean },
  agitatorReverse: { type: Boolean },
  heaterStatus: { type: Boolean },
  blowerStatus: { type: Boolean },
  scrubberPumpOn: { type: Boolean },
  binLifterMotor: { type: Boolean },

  // --- Heater zones ---
  h1Heater: { type: Boolean },
  h2Heater: { type: Boolean },
  h3Heater: { type: Boolean },
  h4Heater: { type: Boolean },
  h5Heater: { type: Boolean },
  h6Heater: { type: Boolean },

  // --- Door & sensor statuses ---
  shredderDoorOpen: { type: Boolean },
  shredderClose: { type: Boolean },
  shredderDoorSensor: { type: Boolean },
  unloadingDoorSensor: { type: Boolean },
  unloadingSafetyDoor: { type: Boolean },

  // --- Control & mode statuses ---
  controlOn: { type: Boolean },
  shredderAutoReverse: { type: Boolean },
  agitatorAutoReverse: { type: Boolean },
  binLifterConnected: { type: Boolean },

  // --- DataLog bits ---
  dataLogLoadBit: { type: Boolean },
  dataLogUnloadBit: { type: Boolean },

  // --- Mode flags (derived server-side) ---
  feedingMode: { type: Boolean },
  compostingMode: { type: Boolean },
  powerSaveMode: { type: Boolean },
  unloadingMode: { type: Boolean },

  // --- Settings snapshot (from device) ---
  internalHysteresis: { type: Number },
  surfaceHysteresis: { type: Number },
  powerModeForwardTime: { type: Number },
  powerModeIntervalTime: { type: Number },
  powerModeReverseTime: { type: Number },
  powerModeDelayTime: { type: Number },
  powerModeBlowerOn: { type: Boolean },
  powerSaveModeForwardTime: { type: Number },
  powerSaveModeIntervalTime: { type: Number },
  powerSaveModeReverseTime: { type: Number },
  powerSaveModeDelayTime: { type: Number },
  powerSaveModeBlowerOn: { type: Boolean },
  minSetInternalTemp: { type: Number },
  maxSetInternalTemp: { type: Number },
  minSetSurfaceTemp: { type: Number },
  maxSetSurfaceTemp: { type: Number },
  agitatorForwardTimeWhileLoading: { type: Number },
  agitatorReverseTimeWhileLoading: { type: Number },
  powerSaveMoisture: { type: Number },

  // --- Computed analytics ---
  scope2Emissions: { type: Number },           // kg CO2
  netCarbonBenefit: { type: Number },          // kg CO2e

  // --- Metadata ---
  rawPayload: { type: mongoose.Schema.Types.Mixed },
  source: { type: String, enum: ['tcp', 'mqtt', 'api', 'simulated'], default: 'api' }
}, {
  timestamps: true,
  timeseries: {
    timeField: 'timestamp',
    metaField: 'machineId',
    granularity: 'minutes'
  }
});

// Compound indexes for fast time-series queries
telemetrySchema.index({ machineId: 1, timestamp: -1 });
telemetrySchema.index({ batchId: 1, timestamp: 1 });
telemetrySchema.index({ machineId: 1, timestamp: -1, internalTemperature: 1 });

module.exports = mongoose.model('Telemetry', telemetrySchema);
