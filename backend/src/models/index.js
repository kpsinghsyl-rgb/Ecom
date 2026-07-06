// backend/src/models/User.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['superadmin', 'admin', 'operator', 'viewer'], default: 'viewer' },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  assignedMachines: [{ type: String }], // machineIds
  avatar: { type: String },
  phone: { type: String },
  isActive: { type: Boolean, default: true },
  lastLogin: { type: Date },
  preferences: {
    theme: { type: String, enum: ['dark', 'light'], default: 'light' },
    alertEmail: { type: Boolean, default: true },
    alertSMS: { type: Boolean, default: false },
    dashboardLayout: { type: mongoose.Schema.Types.Mixed }
  }
}, { timestamps: true });

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);

// ─── Alarm ───────────────────────────────────────────────────────────────────
const alarmSchema = new mongoose.Schema({
  machineId: { type: String, required: true, index: true },
  alarmCode: { type: String, required: true },
  severity: { type: String, enum: ['critical', 'warning', 'info'], default: 'warning' },
  category: { type: String, enum: ['temperature', 'moisture', 'mechanical', 'door', 'power', 'communication', 'sensor'], default: 'mechanical' },
  parameter: { type: String },
  message: { type: String, required: true },
  value: { type: Number },
  threshold: { type: Number },
  triggeredAt: { type: Date, default: Date.now, index: true },
  acknowledgedAt: { type: Date },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolvedAt: { type: Date },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['active', 'acknowledged', 'resolved'], default: 'active', index: true },
  notes: { type: String },
  autoResolved: { type: Boolean, default: false }
}, { timestamps: true });

alarmSchema.index({ machineId: 1, status: 1, triggeredAt: -1 });

const Alarm = mongoose.model('Alarm', alarmSchema);

// ─── Batch ────────────────────────────────────────────────────────────────────
const batchSchema = new mongoose.Schema({
  batchId: { type: String, required: true, unique: true },
  machineId: { type: String, required: true, index: true },
  batchNumber: { type: Number },
  startTime: { type: Date, required: true },
  endTime: { type: Date },
  status: { type: String, enum: ['loading', 'composting', 'power_save', 'unloading', 'completed', 'aborted'], default: 'loading' },
  loadedWeight: { type: Number },          // kg
  unloadedWeight: { type: Number },        // kg
  conversionRate: { type: Number },        // %
  totalEnergyKwh: { type: Number },
  peakInternalTemp: { type: Number },
  avgMoisture: { type: Number },
  durationHours: { type: Number },
  autoReverseCount: { type: Number, default: 0 },
  alarmCount: { type: Number, default: 0 },
  // Carbon metrics
  scope2Kg: { type: Number },
  landfillAvoidedKg: { type: Number },
  netCarbonBenefitKg: { type: Number },
  energyCostRs: { type: Number },
  efficiencyScore: { type: Number }        // 0-100
}, { timestamps: true });

batchSchema.index({ machineId: 1, startTime: -1 });

const Batch = mongoose.model('Batch', batchSchema);

// ─── License ──────────────────────────────────────────────────────────────────
const licenseSchema = new mongoose.Schema({
  licenseKey: { type: String, required: true, unique: true },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  type: { type: String, enum: ['basic', 'professional', 'enterprise'], default: 'basic' },
  maxMachines: { type: Number, default: 5 },
  features: {
    analytics: { type: Boolean, default: true },
    predictiveMaintenance: { type: Boolean, default: false },
    aiInsights: { type: Boolean, default: false },
    multiSite: { type: Boolean, default: false },
    apiAccess: { type: Boolean, default: false },
    exportReports: { type: Boolean, default: true },
    remoteControl: { type: Boolean, default: true },
    carbonTracking: { type: Boolean, default: true }
  },
  validFrom: { type: Date, required: true },
  validTo: { type: Date, required: true },
  status: { type: String, enum: ['active', 'expired', 'suspended', 'trial'], default: 'trial' },
  activatedAt: { type: Date },
  machinesActivated: [{ type: String }]
}, { timestamps: true });

const License = mongoose.model('License', licenseSchema);

// ─── Organization ─────────────────────────────────────────────────────────────
const orgSchema = new mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, unique: true },
  address: { type: String },
  contactEmail: { type: String },
  contactPhone: { type: String },
  logo: { type: String },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const Organization = mongoose.model('Organization', orgSchema);

// ─── ControlCommand ───────────────────────────────────────────────────────────
const commandSchema = new mongoose.Schema({
  machineId: { type: String, required: true, index: true },
  commandType: { type: String, required: true },
  payload: { type: mongoose.Schema.Types.Mixed },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  issuedAt: { type: Date, default: Date.now },
  status: { type: String, enum: ['pending', 'sent', 'acknowledged', 'failed'], default: 'pending' },
  acknowledgedAt: { type: Date },
  response: { type: mongoose.Schema.Types.Mixed }
}, { timestamps: true });

const ControlCommand = mongoose.model('ControlCommand', commandSchema);

module.exports = { User, Alarm, Batch, License, Organization, ControlCommand };
