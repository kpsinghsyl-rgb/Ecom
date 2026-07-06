// backend/src/routes/config.js
// CRUD for Parameters, AlarmRules, AnalyticsGraphs, KPIs
const express = require('express');
const router = express.Router();
const { Parameter, AlarmRule, AnalyticsGraph, KPI } = require('../models/DynamicConfig');
const { protect, authorize } = require('../middleware/auth');

// ─── Helper ───────────────────────────────────────────────────────────────────
const orgFilter = (req) => ({ organization: req.user.organization });
const canWrite = [protect, authorize('superadmin', 'admin', 'operator')];
const canAdmin = [protect, authorize('superadmin', 'admin')];

// ═══════════════════════════════════════════════════════════════════════════════
// PARAMETERS
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/config/parameters
router.get('/parameters', protect, async (req, res) => {
  try {
    const { machineId, category, includeBuiltIn } = req.query;
    const q = orgFilter(req);
    if (machineId) q.$or = [{ machineId }, { machineId: null }];
    if (category) q.category = category;
    if (includeBuiltIn === 'false') q.isBuiltIn = false;
    const data = await Parameter.find(q)
      .populate('createdBy', 'name')
      .sort({ isBuiltIn: -1, displayOrder: 1, label: 1 });
    res.json({ success: true, data, total: data.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/config/parameters
router.post('/parameters', ...canWrite, async (req, res) => {
  try {
    const param = await Parameter.create({
      ...req.body,
      organization: req.user.organization,
      createdBy: req.user._id,
      updatedBy: req.user._id,
      isBuiltIn: false,
    });
    req.app.locals.broadcast('*', 'CONFIG_UPDATED', { type: 'parameter', action: 'created', data: param }, 'config');
    res.status(201).json({ success: true, data: param });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ success: false, message: 'Parameter key already exists for this organization' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/config/parameters/:id
router.put('/parameters/:id', ...canWrite, async (req, res) => {
  try {
    const param = await Parameter.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization },
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
    if (!param) return res.status(404).json({ success: false, message: 'Parameter not found' });
    req.app.locals.broadcast('*', 'CONFIG_UPDATED', { type: 'parameter', action: 'updated', data: param }, 'config');
    res.json({ success: true, data: param });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// DELETE /api/config/parameters/:id
router.delete('/parameters/:id', ...canAdmin, async (req, res) => {
  try {
    const param = await Parameter.findOneAndDelete({ _id: req.params.id, organization: req.user.organization, isBuiltIn: false });
    if (!param) return res.status(404).json({ success: false, message: 'Parameter not found or cannot delete built-in' });
    req.app.locals.broadcast('*', 'CONFIG_UPDATED', { type: 'parameter', action: 'deleted', id: req.params.id }, 'config');
    res.json({ success: true, message: 'Parameter deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/parameters/:id/toggle
router.patch('/parameters/:id/toggle', ...canWrite, async (req, res) => {
  try {
    const param = await Parameter.findOne({ _id: req.params.id, organization: req.user.organization });
    if (!param) return res.status(404).json({ success: false, message: 'Parameter not found' });
    param.isVisible = !param.isVisible;
    param.updatedBy = req.user._id;
    await param.save();
    res.json({ success: true, data: param });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/parameters/reorder — bulk update displayOrder
router.patch('/parameters/reorder', ...canWrite, async (req, res) => {
  try {
    const { orders } = req.body; // [{ id, displayOrder }]
    await Promise.all(orders.map(o => Parameter.findByIdAndUpdate(o.id, { displayOrder: o.displayOrder })));
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ═══════════════════════════════════════════════════════════════════════════════
// ALARM RULES
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/config/alarm-rules
router.get('/alarm-rules', protect, async (req, res) => {
  try {
    const { machineId, isActive } = req.query;
    const q = orgFilter(req);
    if (machineId) q.$or = [{ machineId }, { machineId: null }];
    if (isActive !== undefined) q.isActive = isActive === 'true';
    const data = await AlarmRule.find(q).populate('createdBy', 'name').sort({ severity: 1, name: 1 });
    res.json({ success: true, data, total: data.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/config/alarm-rules
router.post('/alarm-rules', ...canAdmin, async (req, res) => {
  try {
    const rule = await AlarmRule.create({
      ...req.body,
      organization: req.user.organization,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });
    req.app.locals.broadcast('*', 'CONFIG_UPDATED', { type: 'alarmRule', action: 'created', data: rule }, 'config');
    res.status(201).json({ success: true, data: rule });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// PUT /api/config/alarm-rules/:id
router.put('/alarm-rules/:id', ...canAdmin, async (req, res) => {
  try {
    const rule = await AlarmRule.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization },
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
    if (!rule) return res.status(404).json({ success: false, message: 'Alarm rule not found' });
    req.app.locals.broadcast('*', 'CONFIG_UPDATED', { type: 'alarmRule', action: 'updated', data: rule }, 'config');
    res.json({ success: true, data: rule });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// DELETE /api/config/alarm-rules/:id
router.delete('/alarm-rules/:id', ...canAdmin, async (req, res) => {
  try {
    const rule = await AlarmRule.findOneAndDelete({ _id: req.params.id, organization: req.user.organization });
    if (!rule) return res.status(404).json({ success: false, message: 'Alarm rule not found' });
    req.app.locals.broadcast('*', 'CONFIG_UPDATED', { type: 'alarmRule', action: 'deleted', id: req.params.id }, 'config');
    res.json({ success: true, message: 'Alarm rule deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/alarm-rules/:id/toggle
router.patch('/alarm-rules/:id/toggle', ...canAdmin, async (req, res) => {
  try {
    const rule = await AlarmRule.findOne({ _id: req.params.id, organization: req.user.organization });
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found' });
    rule.isActive = !rule.isActive;
    rule.updatedBy = req.user._id;
    await rule.save();
    res.json({ success: true, data: rule });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/config/alarm-rules/:id/test — fire a test alarm evaluation
router.post('/alarm-rules/:id/test', ...canAdmin, async (req, res) => {
  try {
    const rule = await AlarmRule.findOne({ _id: req.params.id, organization: req.user.organization });
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found' });
    const Telemetry = require('../models/Telemetry');
    const machineId = rule.machineId || req.body.machineId;
    const latest = await Telemetry.findOne({ machineId }).sort({ timestamp: -1 });
    if (!latest) return res.status(404).json({ success: false, message: 'No telemetry found for machine' });
    const value = latest[rule.parameter];
    const ops = { gt: v => v > rule.threshold, gte: v => v >= rule.threshold, lt: v => v < rule.threshold, lte: v => v <= rule.threshold, eq: v => v == rule.threshold, neq: v => v != rule.threshold };
    const triggered = ops[rule.operator] ? ops[rule.operator](value) : false;
    res.json({ success: true, data: { rule, value, triggered, timestamp: latest.timestamp } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ═══════════════════════════════════════════════════════════════════════════════
// ANALYTICS GRAPHS
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/config/graphs
router.get('/graphs', protect, async (req, res) => {
  try {
    const { machineId } = req.query;
    const q = orgFilter(req);
    if (machineId) q.$or = [{ machineId }, { machineId: null }];
    const data = await AnalyticsGraph.find(q).populate('createdBy', 'name').sort({ isPinned: -1, displayOrder: 1, name: 1 });
    res.json({ success: true, data, total: data.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/config/graphs/:id
router.get('/graphs/:id', protect, async (req, res) => {
  try {
    const g = await AnalyticsGraph.findOne({ _id: req.params.id, organization: req.user.organization }).populate('createdBy', 'name');
    if (!g) return res.status(404).json({ success: false, message: 'Graph not found' });
    res.json({ success: true, data: g });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/config/graphs
router.post('/graphs', ...canWrite, async (req, res) => {
  try {
    const graph = await AnalyticsGraph.create({
      ...req.body,
      organization: req.user.organization,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });
    res.status(201).json({ success: true, data: graph });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// PUT /api/config/graphs/:id
router.put('/graphs/:id', ...canWrite, async (req, res) => {
  try {
    const graph = await AnalyticsGraph.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization },
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
    if (!graph) return res.status(404).json({ success: false, message: 'Graph not found' });
    res.json({ success: true, data: graph });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// DELETE /api/config/graphs/:id
router.delete('/graphs/:id', ...canAdmin, async (req, res) => {
  try {
    const graph = await AnalyticsGraph.findOneAndDelete({ _id: req.params.id, organization: req.user.organization });
    if (!graph) return res.status(404).json({ success: false, message: 'Graph not found' });
    res.json({ success: true, message: 'Graph deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/graphs/:id/pin
router.patch('/graphs/:id/pin', ...canWrite, async (req, res) => {
  try {
    const g = await AnalyticsGraph.findOne({ _id: req.params.id, organization: req.user.organization });
    if (!g) return res.status(404).json({ success: false, message: 'Graph not found' });
    g.isPinned = !g.isPinned;
    g.updatedBy = req.user._id;
    await g.save();
    res.json({ success: true, data: g });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/graphs/reorder
router.patch('/graphs/reorder', ...canWrite, async (req, res) => {
  try {
    const { orders } = req.body;
    await Promise.all(orders.map(o => AnalyticsGraph.findByIdAndUpdate(o.id, { displayOrder: o.displayOrder })));
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ═══════════════════════════════════════════════════════════════════════════════
// KPI WIDGETS
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/config/kpis
router.get('/kpis', protect, async (req, res) => {
  try {
    const { page, machineId } = req.query;
    const q = orgFilter(req);
    if (page) q.page = page;
    if (machineId) q.$or = [{ machineId }, { machineId: null }];
    const data = await KPI.find(q).populate('createdBy', 'name').sort({ isPinned: -1, displayOrder: 1 });
    res.json({ success: true, data, total: data.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/config/kpis
router.post('/kpis', ...canWrite, async (req, res) => {
  try {
    const kpi = await KPI.create({
      ...req.body,
      organization: req.user.organization,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });
    res.status(201).json({ success: true, data: kpi });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// PUT /api/config/kpis/:id
router.put('/kpis/:id', ...canWrite, async (req, res) => {
  try {
    const kpi = await KPI.findOneAndUpdate(
      { _id: req.params.id, organization: req.user.organization },
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );
    if (!kpi) return res.status(404).json({ success: false, message: 'KPI not found' });
    res.json({ success: true, data: kpi });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

// DELETE /api/config/kpis/:id
router.delete('/kpis/:id', ...canAdmin, async (req, res) => {
  try {
    const kpi = await KPI.findOneAndDelete({ _id: req.params.id, organization: req.user.organization });
    if (!kpi) return res.status(404).json({ success: false, message: 'KPI not found' });
    res.json({ success: true, message: 'KPI deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/kpis/:id/toggle
router.patch('/kpis/:id/toggle', ...canWrite, async (req, res) => {
  try {
    const kpi = await KPI.findOne({ _id: req.params.id, organization: req.user.organization });
    if (!kpi) return res.status(404).json({ success: false, message: 'KPI not found' });
    kpi.isVisible = !kpi.isVisible;
    kpi.updatedBy = req.user._id;
    await kpi.save();
    res.json({ success: true, data: kpi });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/config/kpis/reorder
router.patch('/kpis/reorder', ...canWrite, async (req, res) => {
  try {
    const { orders } = req.body;
    await Promise.all(orders.map(o => KPI.findByIdAndUpdate(o.id, { displayOrder: o.displayOrder })));
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ═══════════════════════════════════════════════════════════════════════════════
// SEED BUILT-INS — POST /api/config/seed-defaults
// Populates the 52 built-in parameters for an organization (idempotent)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/seed-defaults', ...canAdmin, async (req, res) => {
  try {
    const org = req.user.organization;
    const builtInParams = [
      // Sensors
      { key:'internalTemperature',  label:'Internal Temperature',  unit:'°C', dataType:'number', category:'sensor',   icon:'thermostat',       color:'#E76F51', minValue:0,  maxValue:100, warningMax:68, criticalMax:72, decimalPlaces:1, displayOrder:1  },
      { key:'surfaceTemperature',   label:'Surface Temperature',   unit:'°C', dataType:'number', category:'sensor',   icon:'device_thermostat',color:'#F4A261', minValue:0,  maxValue:80,  warningMax:50, criticalMax:55, decimalPlaces:1, displayOrder:2  },
      { key:'moisture',             label:'Moisture',              unit:'%',  dataType:'number', category:'sensor',   icon:'water_drop',       color:'#457B9D', minValue:0,  maxValue:100, warningMin:30, warningMax:70,  decimalPlaces:1, displayOrder:3  },
      { key:'compostWeight',        label:'Compost Weight',        unit:'kg', dataType:'number', category:'sensor',   icon:'scale',            color:'#F4A261', minValue:0,  maxValue:500, decimalPlaces:1, displayOrder:4 },
      { key:'energyConsumption',    label:'Energy Consumption',    unit:'kWh',dataType:'number', category:'sensor',   icon:'electric_bolt',    color:'#8338EC', minValue:0,  maxValue:100, decimalPlaces:2, displayOrder:5 },
      { key:'materialInTank',       label:'Material in Tank',      unit:'kg', dataType:'number', category:'sensor',   icon:'inventory',        color:'#2A9D8F', minValue:0,  maxValue:500, decimalPlaces:0, displayOrder:6 },
      { key:'loadedMaterial',       label:'Loaded Material',       unit:'kg', dataType:'number', category:'sensor',   icon:'input',            color:'#1A7F37', minValue:0,  maxValue:500, decimalPlaces:0, displayOrder:7 },
      { key:'unloadedMaterial',     label:'Unloaded Material',     unit:'kg', dataType:'number', category:'sensor',   icon:'output',           color:'#6A1B9A', minValue:0,  maxValue:500, decimalPlaces:0, displayOrder:8 },
      // Actuators
      { key:'shredderForward',  label:'Shredder Forward',  unit:'', dataType:'boolean', category:'actuator', icon:'rotate_right',  color:'#00B8A9', displayOrder:10 },
      { key:'shredderReverse',  label:'Shredder Reverse',  unit:'', dataType:'boolean', category:'actuator', icon:'rotate_left',   color:'#E76F51', displayOrder:11 },
      { key:'agitatorForward',  label:'Agitator Forward',  unit:'', dataType:'boolean', category:'actuator', icon:'autorenew',     color:'#00B8A9', displayOrder:12 },
      { key:'agitatorReverse',  label:'Agitator Reverse',  unit:'', dataType:'boolean', category:'actuator', icon:'sync',          color:'#E76F51', displayOrder:13 },
      { key:'heaterStatus',     label:'Heater (Master)',   unit:'', dataType:'boolean', category:'actuator', icon:'whatshot',      color:'#F59E0B', displayOrder:14 },
      { key:'blowerStatus',     label:'Blower',            unit:'', dataType:'boolean', category:'actuator', icon:'air',           color:'#457B9D', displayOrder:15 },
      { key:'scrubberPumpOn',   label:'Scrubber Pump',     unit:'', dataType:'boolean', category:'actuator', icon:'water',         color:'#1D4ED8', displayOrder:16 },
      { key:'binLifterMotor',   label:'Bin Lifter Motor',  unit:'', dataType:'boolean', category:'actuator', icon:'upgrade',       color:'#6D28D9', displayOrder:17 },
      // Heater zones
      { key:'h1Heater', label:'H1 Heater Zone', unit:'', dataType:'boolean', category:'actuator', icon:'whatshot', color:'#F59E0B', displayOrder:20 },
      { key:'h2Heater', label:'H2 Heater Zone', unit:'', dataType:'boolean', category:'actuator', icon:'whatshot', color:'#F59E0B', displayOrder:21 },
      { key:'h3Heater', label:'H3 Heater Zone', unit:'', dataType:'boolean', category:'actuator', icon:'whatshot', color:'#F59E0B', displayOrder:22 },
      { key:'h4Heater', label:'H4 Heater Zone', unit:'', dataType:'boolean', category:'actuator', icon:'whatshot', color:'#F59E0B', displayOrder:23 },
      { key:'h5Heater', label:'H5 Heater Zone', unit:'', dataType:'boolean', category:'actuator', icon:'whatshot', color:'#F59E0B', displayOrder:24 },
      { key:'h6Heater', label:'H6 Heater Zone', unit:'', dataType:'boolean', category:'actuator', icon:'whatshot', color:'#F59E0B', displayOrder:25 },
      // Door & sensors
      { key:'shredderDoorOpen',    label:'Shredder Door Open',     unit:'', dataType:'boolean', category:'sensor', icon:'sensor_door', color:'#CF222E', displayOrder:30 },
      { key:'shredderClose',       label:'Shredder Door Closed',   unit:'', dataType:'boolean', category:'sensor', icon:'door_front',  color:'#1A7F37', displayOrder:31 },
      { key:'shredderDoorSensor',  label:'Shredder Door Sensor',   unit:'', dataType:'boolean', category:'sensor', icon:'sensors',     color:'#457B9D', displayOrder:32 },
      { key:'unloadingDoorSensor', label:'Unloading Door Sensor',  unit:'', dataType:'boolean', category:'sensor', icon:'sensors',     color:'#457B9D', displayOrder:33 },
      { key:'unloadingSafetyDoor', label:'Unloading Safety Door',  unit:'', dataType:'boolean', category:'sensor', icon:'lock',        color:'#1A7F37', displayOrder:34 },
      // Control
      { key:'controlOn',           label:'Control On',             unit:'', dataType:'boolean', category:'config', icon:'power_settings_new', color:'#1A7F37', displayOrder:40 },
      { key:'shredderAutoReverse', label:'Shredder Auto-Reverse',  unit:'', dataType:'boolean', category:'config', icon:'rotate_right',       color:'#F57C00', displayOrder:41 },
      { key:'agitatorAutoReverse', label:'Agitator Auto-Reverse',  unit:'', dataType:'boolean', category:'config', icon:'autorenew',           color:'#F57C00', displayOrder:42 },
      { key:'binLifterConnected',  label:'Bin Lifter Connected',   unit:'', dataType:'boolean', category:'config', icon:'link',               color:'#1A7F37', displayOrder:43 },
      // DataLog
      { key:'dataLogLoadBit',   label:'DataLog Load Bit',   unit:'', dataType:'boolean', category:'config', icon:'add_circle',    color:'#1A7F37', displayOrder:50 },
      { key:'dataLogUnloadBit', label:'DataLog Unload Bit', unit:'', dataType:'boolean', category:'config', icon:'remove_circle',  color:'#6A1B9A', displayOrder:51 },
      // Computed
      { key:'scope2Emissions',   label:'Scope 2 Emissions',    unit:'kg CO₂', dataType:'number', category:'computed', icon:'factory',  color:'#CF222E', decimalPlaces:2, displayOrder:60 },
      { key:'netCarbonBenefit',  label:'Net Carbon Benefit',   unit:'kg CO₂e',dataType:'number', category:'computed', icon:'eco',     color:'#06D6A0', decimalPlaces:1, displayOrder:61 },
    ];

    let created = 0, skipped = 0;
    for (const p of builtInParams) {
      try {
        await Parameter.findOneAndUpdate(
          { organization: org, key: p.key },
          { ...p, organization: org, isBuiltIn: true, createdBy: req.user._id, updatedBy: req.user._id },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        created++;
      } catch { skipped++; }
    }

    // Seed default alarm rules
    const defaultRules = [
      { name:'High Internal Temperature', parameter:'internalTemperature', operator:'gt', threshold:70, severity:'warning', category:'temperature', message:'Internal temperature exceeded maximum: {{value}}°C', cooldownMinutes:5 },
      { name:'Critical Internal Temperature', parameter:'internalTemperature', operator:'gt', threshold:75, severity:'critical', category:'temperature', message:'CRITICAL: Internal temperature dangerously high: {{value}}°C', cooldownMinutes:2 },
      { name:'Low Moisture Warning', parameter:'moisture', operator:'lt', threshold:30, severity:'warning', category:'sensor', message:'Moisture critically low: {{value}}%', cooldownMinutes:10 },
      { name:'Shredder Door Open', parameter:'shredderDoorOpen', operator:'eq', threshold:1, severity:'critical', category:'door', message:'Shredder door opened during operation', cooldownMinutes:1 },
    ];
    for (const r of defaultRules) {
      await AlarmRule.findOneAndUpdate(
        { organization: org, name: r.name },
        { ...r, organization: org, isActive: true, createdBy: req.user._id, updatedBy: req.user._id },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    // Seed default KPIs
    const defaultKPIs = [
      { name:'Internal Temperature KPI', label:'Internal Temp', parameter:'internalTemperature', unit:'°C', icon:'thermostat', accentColor:'#E76F51', iconBg:'#FEF3C7', aggregation:'latest', page:'dashboard', showBar:true, barMin:30, barMax:90, displayOrder:1 },
      { name:'Moisture KPI', label:'Moisture', parameter:'moisture', unit:'%', icon:'water_drop', accentColor:'#457B9D', iconBg:'#EFF6FF', aggregation:'latest', page:'dashboard', showBar:true, barMin:0, barMax:100, displayOrder:2 },
      { name:'Material in Tank KPI', label:'Material in Tank', parameter:'materialInTank', unit:'kg', icon:'inventory', accentColor:'#2A9D8F', iconBg:'#E6F9F8', aggregation:'latest', page:'dashboard', showBar:false, displayOrder:3 },
      { name:'Energy Consumption KPI', label:'Energy', parameter:'energyConsumption', unit:'kWh', icon:'electric_bolt', accentColor:'#8338EC', iconBg:'#F5F3FF', aggregation:'latest', page:'dashboard', showBar:false, displayOrder:4 },
    ];
    for (const k of defaultKPIs) {
      await KPI.findOneAndUpdate(
        { organization: org, name: k.name },
        { ...k, organization: org, createdBy: req.user._id, updatedBy: req.user._id },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    // Seed default analytics graphs
    const defaultGraphs = [
      { name:'Temperature & Moisture Trend', description:'24-hour temperature and moisture overlay', chartType:'line', timeRange:'24h', granularity:'hourly', displayOrder:1, isPinned:true,
        series:[
          { parameter:'internalTemperature', label:'Int. Temp (°C)', color:'#E76F51', yAxis:'left', aggregation:'avg' },
          { parameter:'moisture', label:'Moisture (%)', color:'#457B9D', yAxis:'left', aggregation:'avg', borderDash:[5,4] }
        ]},
      { name:'Material in Tank', description:'Material quantity over time with load/unload events', chartType:'line', timeRange:'24h', granularity:'hourly', displayOrder:2, isPinned:true,
        series:[{ parameter:'materialInTank', label:'Material in Tank (kg)', color:'#2A9D8F', yAxis:'right', aggregation:'last' }]},
      { name:'Energy Consumption', description:'Hourly energy usage', chartType:'bar', timeRange:'24h', granularity:'hourly', displayOrder:3,
        series:[{ parameter:'energyConsumption', label:'Energy (kWh)', color:'#8338EC', yAxis:'left', aggregation:'sum' }]},
      { name:'Run Hours', description:'Machine operation minutes per hour', chartType:'bar', timeRange:'7d', granularity:'daily', displayOrder:4,
        series:[{ parameter:'controlOn', label:'Run Minutes', color:'#00B8A9', yAxis:'left', aggregation:'count' }]},
    ];
    for (const g of defaultGraphs) {
      await AnalyticsGraph.findOneAndUpdate(
        { organization: org, name: g.name },
        { ...g, organization: org, createdBy: req.user._id, updatedBy: req.user._id },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    res.json({ success: true, message: `Seeded ${created} parameters, ${defaultRules.length} alarm rules, ${defaultKPIs.length} KPIs, ${defaultGraphs.length} graphs` });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
