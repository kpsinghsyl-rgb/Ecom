// backend/src/routes/telemetry.js
const express = require('express');
const router = express.Router();
const Telemetry = require('../models/Telemetry');
const { protect, canAccessMachine } = require('../middleware/auth');

// GET /api/telemetry/:machineId/latest
router.get('/:machineId/latest', protect, canAccessMachine, async (req, res) => {
  try {
    const latest = await Telemetry.findOne({ machineId: req.params.machineId }).sort({ timestamp: -1 });
    res.json({ success: true, data: latest });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/telemetry/:machineId/history
router.get('/:machineId/history', protect, canAccessMachine, async (req, res) => {
  try {
    const { from, to, limit = 1000, fields } = req.query;
    const query = { machineId: req.params.machineId };
    if (from || to) {
      query.timestamp = {};
      if (from) query.timestamp.$gte = new Date(from);
      if (to) query.timestamp.$lte = new Date(to);
    }
    let select = '';
    if (fields) select = fields.split(',').join(' ');
    const data = await Telemetry.find(query).select(select).sort({ timestamp: 1 }).limit(+limit);
    res.json({ success: true, data, count: data.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/telemetry/:machineId/hourly — hourly aggregates for analytics charts
router.get('/:machineId/hourly', protect, canAccessMachine, async (req, res) => {
  try {
    const { from, to } = req.query;
    const matchStage = { machineId: req.params.machineId };
    if (from || to) {
      matchStage.timestamp = {};
      if (from) matchStage.timestamp.$gte = new Date(from);
      if (to) matchStage.timestamp.$lte = new Date(to);
    }
    const data = await Telemetry.aggregate([
      { $match: matchStage },
      { $group: {
        _id: {
          year: { $year: '$timestamp' },
          month: { $month: '$timestamp' },
          day: { $dayOfMonth: '$timestamp' },
          hour: { $hour: '$timestamp' }
        },
        avgInternalTemp: { $avg: '$internalTemperature' },
        maxInternalTemp: { $max: '$internalTemperature' },
        avgMoisture: { $avg: '$moisture' },
        lastMaterialInTank: { $last: '$materialInTank' },
        lastCompostWeight: { $last: '$compostWeight' },
        totalEnergy: { $max: '$energyConsumption' },
        runMinutes: { $sum: 1 },
        loadedMaterial: { $max: '$loadedMaterial' },
        unloadedMaterial: { $max: '$unloadedMaterial' }
      }},
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1, '_id.hour': 1 } }
    ]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

// ─── analytics.js ─────────────────────────────────────────────────────────────
const analyticsRouter = express.Router();
const Batch = require('../models').Batch;

// GET /api/analytics/:machineId/run-hours
analyticsRouter.get('/:machineId/run-hours', protect, canAccessMachine, async (req, res) => {
  try {
    const { period = 'today' } = req.query;
    const now = new Date();
    let from;
    if (period === 'today') from = new Date(now.setHours(0,0,0,0));
    else if (period === 'week') from = new Date(Date.now() - 7*24*3600*1000);
    else if (period === 'month') from = new Date(now.getFullYear(), now.getMonth(), 1);

    const count = await Telemetry.countDocuments({
      machineId: req.params.machineId,
      timestamp: { $gte: from }
    });
    res.json({ success: true, data: { runMinutes: count, runHours: +(count / 60).toFixed(2) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/analytics/:machineId/kpis
analyticsRouter.get('/:machineId/kpis', protect, canAccessMachine, async (req, res) => {
  try {
    const latest = await Telemetry.findOne({ machineId: req.params.machineId }).sort({ timestamp: -1 });
    const today = new Date(); today.setHours(0,0,0,0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    const runToday = await Telemetry.countDocuments({ machineId: req.params.machineId, timestamp: { $gte: today } });
    const runMonth = await Telemetry.countDocuments({ machineId: req.params.machineId, timestamp: { $gte: monthStart } });

    const activeAlarms = await require('../models').Alarm.countDocuments({
      machineId: req.params.machineId, status: 'active'
    });

    res.json({ success: true, data: {
      latest,
      runHoursToday: +(runToday / 60).toFixed(1),
      runHoursMonth: +(runMonth / 60).toFixed(1),
      activeAlarms,
      feedingMode: latest?.dataLogLoadBit && !latest?.dataLogUnloadBit,
      compostingMode: latest?.compostingMode,
      powerSaveMode: latest?.powerSaveMode,
      unloadingMode: latest?.dataLogUnloadBit
    }});
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/analytics/fleet/summary
analyticsRouter.get('/fleet/summary', protect, async (req, res) => {
  try {
    const batches = await Batch.aggregate([
      { $group: {
        _id: '$machineId',
        avgConversion: { $avg: '$conversionRate' },
        avgEnergyKwh: { $avg: '$totalEnergyKwh' },
        totalWasteDivertedKg: { $sum: '$loadedWeight' },
        totalCompostKg: { $sum: '$unloadedWeight' },
        totalNetCarbonKg: { $sum: '$netCarbonBenefitKg' },
        avgEfficiency: { $avg: '$efficiencyScore' },
        batchCount: { $sum: 1 }
      }}
    ]);
    res.json({ success: true, data: batches });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports.analytics = analyticsRouter;

// ─── alarms.js ────────────────────────────────────────────────────────────────
const alarmsRouter = express.Router();
const { Alarm } = require('../models');

alarmsRouter.get('/', protect, async (req, res) => {
  try {
    const { machineId, status, severity, page = 1, limit = 50 } = req.query;
    const query = {};
    if (machineId) query.machineId = machineId;
    if (status) query.status = status;
    if (severity) query.severity = severity;

    const total = await Alarm.countDocuments(query);
    const alarms = await Alarm.find(query)
      .populate('acknowledgedBy', 'name')
      .sort({ triggeredAt: -1 })
      .skip((page - 1) * limit).limit(+limit);

    res.json({ success: true, data: alarms, total, page: +page });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

alarmsRouter.post('/', protect, async (req, res) => {
  try {
    const alarm = await Alarm.create(req.body);
    req.app.locals.broadcast(alarm.machineId, 'ALARM_TRIGGERED', alarm, 'alarms');
    res.status(201).json({ success: true, data: alarm });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

alarmsRouter.patch('/:id/acknowledge', protect, async (req, res) => {
  try {
    const alarm = await Alarm.findByIdAndUpdate(req.params.id, {
      status: 'acknowledged',
      acknowledgedAt: new Date(),
      acknowledgedBy: req.user._id,
      notes: req.body.notes
    }, { new: true });
    req.app.locals.broadcast(alarm.machineId, 'ALARM_UPDATED', alarm, 'alarms');
    res.json({ success: true, data: alarm });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

alarmsRouter.patch('/:id/resolve', protect, async (req, res) => {
  try {
    const alarm = await Alarm.findByIdAndUpdate(req.params.id, {
      status: 'resolved',
      resolvedAt: new Date(),
      resolvedBy: req.user._id
    }, { new: true });
    req.app.locals.broadcast(alarm.machineId, 'ALARM_RESOLVED', alarm, 'alarms');
    res.json({ success: true, data: alarm });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

module.exports.alarms = alarmsRouter;

// ─── control.js ───────────────────────────────────────────────────────────────
const controlRouter = express.Router();
const { ControlCommand } = require('../models');
const Machine = require('../models/Machine');

controlRouter.post('/:machineId/command', protect, canAccessMachine, async (req, res) => {
  try {
    const { commandType, payload } = req.body;
    const cmd = await ControlCommand.create({
      machineId: req.params.machineId,
      commandType,
      payload,
      issuedBy: req.user._id,
      status: 'sent'
    });

    // Update machine config cache for settings commands
    if (commandType === 'SET_CONFIG') {
      await Machine.findOneAndUpdate(
        { machineId: req.params.machineId },
        { $set: Object.fromEntries(Object.entries(payload).map(([k,v]) => [`config.${k}`, v])) }
      );
    }

    req.app.locals.broadcast(req.params.machineId, 'CONTROL_COMMAND', cmd, 'control');
    res.status(201).json({ success: true, data: cmd });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

controlRouter.get('/:machineId/history', protect, canAccessMachine, async (req, res) => {
  try {
    const cmds = await ControlCommand.find({ machineId: req.params.machineId })
      .populate('issuedBy', 'name')
      .sort({ issuedAt: -1 }).limit(100);
    res.json({ success: true, data: cmds });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports.control = controlRouter;

// ─── batches.js ───────────────────────────────────────────────────────────────
const batchesRouter = express.Router();

batchesRouter.get('/', protect, async (req, res) => {
  try {
    const { machineId, status, page = 1, limit = 20 } = req.query;
    const query = {};
    if (machineId) query.machineId = machineId;
    if (status) query.status = status;

    const total = await Batch.countDocuments(query);
    const batches = await Batch.find(query)
      .sort({ startTime: -1 })
      .skip((page - 1) * limit).limit(+limit);
    res.json({ success: true, data: batches, total });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports.batches = batchesRouter;

// ─── licenses.js ──────────────────────────────────────────────────────────────
const licensesRouter = express.Router();
const { License } = require('../models');

licensesRouter.get('/', protect, authorize('superadmin', 'admin'), async (req, res) => {
  try {
    const licenses = await License.find().populate('organization', 'name');
    res.json({ success: true, data: licenses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

licensesRouter.post('/activate', protect, authorize('superadmin', 'admin'), async (req, res) => {
  try {
    const { licenseKey } = req.body;
    const license = await License.findOneAndUpdate(
      { licenseKey, status: { $in: ['trial', 'active'] } },
      { status: 'active', activatedAt: new Date() },
      { new: true }
    );
    if (!license) return res.status(404).json({ success: false, message: 'License not found or invalid' });
    res.json({ success: true, data: license });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

module.exports.licenses = licensesRouter;

// ─── reports.js ───────────────────────────────────────────────────────────────
const reportsRouter = express.Router();

reportsRouter.get('/generate', protect, async (req, res) => {
  try {
    const { machineId, type, from, to, format = 'json' } = req.query;
    const query = { machineId };
    if (from || to) {
      query.timestamp = {};
      if (from) query.timestamp.$gte = new Date(from);
      if (to) query.timestamp.$lte = new Date(to);
    }
    const data = await Telemetry.find(query).sort({ timestamp: 1 });
    const summary = {
      machineId,
      period: { from, to },
      type,
      totalRecords: data.length,
      avgInternalTemp: data.reduce((a,b) => a + (b.internalTemperature||0), 0) / data.length,
      avgMoisture: data.reduce((a,b) => a + (b.moisture||0), 0) / data.length,
      generatedAt: new Date()
    };
    res.json({ success: true, data: { summary, records: format === 'full' ? data : [] } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports.reports = reportsRouter;

// ─── ai.js ────────────────────────────────────────────────────────────────────
const aiRouter = express.Router();

aiRouter.get('/insights/:machineId', protect, canAccessMachine, async (req, res) => {
  try {
    const latest = await Telemetry.findOne({ machineId: req.params.machineId }).sort({ timestamp: -1 });
    const recentHours = await Telemetry.find({
      machineId: req.params.machineId,
      timestamp: { $gte: new Date(Date.now() - 24*3600*1000) }
    }).sort({ timestamp: 1 });

    // Rule-based AI insights (extend with ML model)
    const insights = [];

    const autoReverseCount = recentHours.filter(t => t.shredderAutoReverse).length;
    if (autoReverseCount > 120) {
      insights.push({
        type: 'predictive',
        severity: 'warning',
        component: 'Shredder assembly',
        title: 'Shredder bearing anomaly detected',
        description: 'Auto-reverse frequency is elevated. Predicted intervention in 12–18 days.',
        recommendation: 'Inspect shredder blades and bearing. Consider preventive lubrication.',
        confidence: 78,
        savingsKwh: 0,
        savingsRs: 0
      });
    }

    if (latest?.moisture > 45) {
      insights.push({
        type: 'optimization',
        severity: 'info',
        component: 'Power save mode',
        title: 'Raise power-save moisture trigger',
        description: 'Current moisture is above 45%. Activating power-save sooner saves energy.',
        recommendation: 'Set power save moisture to 45% (currently 40%).',
        confidence: 85,
        savingsKwh: 1.8,
        savingsRs: +(1.8 * parseFloat(process.env.GRID_TARIFF || 7)).toFixed(2)
      });
    }

    if (!latest?.h4Heater || !latest?.h6Heater) {
      insights.push({
        type: 'optimization',
        severity: 'info',
        component: 'Heater zones H4/H6',
        title: 'Heater zone cycling off early',
        description: 'H4 and H6 are inactive while surface temp is within range. Possible overshoot.',
        recommendation: 'Reduce max surface temp setpoint by 3°C to improve heater efficiency.',
        confidence: 72,
        savingsKwh: 1.2,
        savingsRs: +(1.2 * parseFloat(process.env.GRID_TARIFF || 7)).toFixed(2)
      });
    }

    const totalSavingsKwh = insights.reduce((a,b) => a + b.savingsKwh, 0);
    const totalSavingsRs = insights.reduce((a,b) => a + b.savingsRs, 0);
    const totalCo2Saved = +(totalSavingsKwh * parseFloat(process.env.CO2_FACTOR || 0.71)).toFixed(2);

    res.json({ success: true, data: {
      insights,
      summary: { totalInsights: insights.length, totalSavingsKwh, totalSavingsRs, totalCo2Saved }
    }});
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports.ai = aiRouter;

// ─── users.js ─────────────────────────────────────────────────────────────────
const usersRouter = express.Router();

usersRouter.get('/', protect, authorize('superadmin', 'admin'), async (req, res) => {
  try {
    const { User } = require('../models');
    const users = await User.find({ isActive: true }).populate('organization', 'name').select('-password');
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

usersRouter.put('/:id', protect, async (req, res) => {
  try {
    const { User } = require('../models');
    const user = await User.findByIdAndUpdate(req.params.id, req.body, { new: true }).select('-password');
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

module.exports.users = usersRouter;
