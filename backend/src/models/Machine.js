// backend/src/models/Machine.js
const mongoose = require('mongoose');

const machineSchema = new mongoose.Schema({
  machineId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true },
  serialNumber: { type: String, unique: true },
  model: { type: String, default: 'CompostMaster-Pro' },
  capacity: { type: Number, default: 500 }, // kg
  location: {
    name: { type: String },
    address: { type: String },
    lat: { type: Number },
    lng: { type: Number },
    city: { type: String },
    state: { type: String },
    country: { type: String, default: 'India' }
  },
  gatewayId: { type: String, index: true },
  simNumber: { type: String },
  imei: { type: String },
  installDate: { type: Date },
  warrantyExpiry: { type: Date },
  licenseExpiry: { type: Date },
  status: {
    type: String,
    enum: ['online', 'offline', 'idle', 'composting', 'feeding', 'power_save', 'unloading', 'alarm', 'maintenance'],
    default: 'offline'
  },
  lastSeen: { type: Date },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  tags: [String],
  isActive: { type: Boolean, default: true },
  co2Factor: { type: Number, default: 0.71 },
  tariffPerKwh: { type: Number, default: 7.0 },
  // Config cache (latest pushed config)
  config: {
    internalTempMin: { type: Number, default: 55 },
    internalTempMax: { type: Number, default: 70 },
    surfaceTempMin: { type: Number, default: 35 },
    surfaceTempMax: { type: Number, default: 50 },
    internalHysteresis: { type: Number, default: 3 },
    surfaceHysteresis: { type: Number, default: 4 },
    powerModeForwardTime: { type: Number, default: 45 },
    powerModeIntervalTime: { type: Number, default: 120 },
    powerModeReverseTime: { type: Number, default: 15 },
    powerModeDelayTime: { type: Number, default: 5 },
    powerModeBlowerOn: { type: Boolean, default: true },
    powerSaveModeForwardTime: { type: Number, default: 30 },
    powerSaveModeIntervalTime: { type: Number, default: 180 },
    powerSaveModeReverseTime: { type: Number, default: 10 },
    powerSaveModeDelayTime: { type: Number, default: 8 },
    powerSaveModeBlowerOn: { type: Boolean, default: false },
    powerSaveMoisture: { type: Number, default: 40 },
    agitatorForwardTimeWhileLoading: { type: Number, default: 20 },
    agitatorReverseTimeWhileLoading: { type: Number, default: 10 },
    shredderAutoReverseEnabled: { type: Boolean, default: true },
    agitatorAutoReverseEnabled: { type: Boolean, default: true },
    binLifterEnabled: { type: Boolean, default: true }
  }
}, { timestamps: true });

machineSchema.index({ 'location.lat': 1, 'location.lng': 1 });
machineSchema.index({ organization: 1, status: 1 });

module.exports = mongoose.model('Machine', machineSchema);
