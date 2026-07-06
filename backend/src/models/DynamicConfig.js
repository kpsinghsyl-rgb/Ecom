// backend/src/models/DynamicConfig.js
// Stores all user-configurable entities: Parameters, AlarmRules, AnalyticsGraphs, KPIs
const mongoose = require('mongoose');

// ─── Parameter Definition ─────────────────────────────────────────────────────
// Lets users add custom telemetry parameters beyond the 52 built-ins
const parameterSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  machineId:    { type: String, index: true }, // null = org-wide
  key:          { type: String, required: true },         // e.g. "co2Level"
  label:        { type: String, required: true },         // e.g. "CO₂ Level"
  unit:         { type: String, default: '' },            // e.g. "ppm"
  dataType:     { type: String, enum: ['number','boolean','string'], default: 'number' },
  category:     { type: String, enum: ['sensor','actuator','config','computed','custom'], default: 'custom' },
  icon:         { type: String, default: 'sensors' },     // Material icon name
  color:        { type: String, default: '#00B8A9' },
  description:  { type: String, default: '' },
  minValue:     { type: Number },
  maxValue:     { type: Number },
  warningMin:   { type: Number },
  warningMax:   { type: Number },
  criticalMin:  { type: Number },
  criticalMax:  { type: Number },
  decimalPlaces: { type: Number, default: 1 },
  isBuiltIn:    { type: Boolean, default: false },        // true = from the 52-param set
  isVisible:    { type: Boolean, default: true },
  displayOrder: { type: Number, default: 100 },
  createdBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

parameterSchema.index({ organization: 1, key: 1 }, { unique: true });

// ─── Alarm Rule ───────────────────────────────────────────────────────────────
// User-defined alarm triggers — evaluated on every telemetry ingestion
const alarmRuleSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  machineId:    { type: String, index: true },            // null = all org machines
  name:         { type: String, required: true },
  description:  { type: String, default: '' },
  parameter:    { type: String, required: true },         // telemetry field key
  operator:     { type: String, enum: ['gt','gte','lt','lte','eq','neq','change'], required: true },
  threshold:    { type: Number },                         // numeric threshold
  severity:     { type: String, enum: ['critical','warning','info'], default: 'warning' },
  category:     { type: String, enum: ['temperature','moisture','mechanical','door','power','communication','sensor','custom'], default: 'custom' },
  message:      { type: String, required: true },         // alarm message template
  cooldownMinutes: { type: Number, default: 5 },          // don't re-trigger for N minutes
  isActive:     { type: Boolean, default: true },
  notifyEmail:  { type: Boolean, default: false },
  notifySMS:    { type: Boolean, default: false },
  triggerCount: { type: Number, default: 0 },
  lastTriggered:{ type: Date },
  createdBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

alarmRuleSchema.index({ organization: 1, isActive: 1 });

// ─── Analytics Graph ──────────────────────────────────────────────────────────
// User-defined chart widgets for the Analytics module
const analyticsGraphSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  machineId:    { type: String },                         // null = selectable in UI
  name:         { type: String, required: true },
  description:  { type: String, default: '' },
  chartType:    { type: String, enum: ['line','bar','doughnut','scatter','area'], default: 'line' },
  series: [{
    parameter:  { type: String, required: true },         // telemetry field key
    label:      { type: String, required: true },
    color:      { type: String, default: '#00B8A9' },
    yAxis:      { type: String, enum: ['left','right'], default: 'left' },
    aggregation:{ type: String, enum: ['avg','max','min','last','sum'], default: 'avg' },
    borderDash: { type: [Number], default: [] },
    fill:       { type: Boolean, default: false },
  }],
  timeRange:    { type: String, enum: ['1h','6h','24h','7d','30d','custom'], default: '24h' },
  granularity:  { type: String, enum: ['raw','hourly','daily'], default: 'hourly' },
  leftAxisLabel:{ type: String, default: '' },
  rightAxisLabel:{ type: String, default: '' },
  leftAxisMin:  { type: Number },
  leftAxisMax:  { type: Number },
  showAnnotations: { type: Boolean, default: true },
  displayOrder: { type: Number, default: 100 },
  isVisible:    { type: Boolean, default: true },
  isPinned:     { type: Boolean, default: false },
  createdBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

// ─── KPI Widget ───────────────────────────────────────────────────────────────
// User-defined KPI cards shown on the dashboard and monitoring pages
const kpiSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  machineId:    { type: String },
  name:         { type: String, required: true },
  label:        { type: String, required: true },         // card header text
  parameter:    { type: String, required: true },         // source telemetry field
  aggregation:  { type: String, enum: ['latest','avg','max','min','sum','count'], default: 'latest' },
  aggregationPeriod: { type: String, enum: ['realtime','today','week','month'], default: 'realtime' },
  unit:         { type: String, default: '' },
  icon:         { type: String, default: 'analytics' },
  accentColor:  { type: String, default: '#00B8A9' },
  iconBg:       { type: String, default: '#E6F9F8' },
  showBar:      { type: Boolean, default: true },
  barMin:       { type: Number, default: 0 },
  barMax:       { type: Number, default: 100 },
  showTrend:    { type: Boolean, default: false },
  subLabel:     { type: String, default: '' },
  decimalPlaces:{ type: Number, default: 1 },
  displayOrder: { type: Number, default: 100 },
  isVisible:    { type: Boolean, default: true },
  isPinned:     { type: Boolean, default: false },
  page:         { type: String, enum: ['dashboard','live','analytics','bi'], default: 'dashboard' },
  createdBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

kpiSchema.index({ organization: 1, page: 1, displayOrder: 1 });

module.exports = {
  Parameter:      mongoose.model('Parameter', parameterSchema),
  AlarmRule:      mongoose.model('AlarmRule', alarmRuleSchema),
  AnalyticsGraph: mongoose.model('AnalyticsGraph', analyticsGraphSchema),
  KPI:            mongoose.model('KPI', kpiSchema),
};
