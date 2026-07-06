// analytics.js
const express = require('express');
const r = express.Router();
const { protect, canAccessMachine } = require('../middleware/auth');
const Telemetry = require('../models/Telemetry');
const { Alarm, Batch } = require('../models');

r.get('/:machineId/kpis', protect, canAccessMachine, async (req, res) => {
  try {
    const { machineId } = req.params;
    const latest = await Telemetry.findOne({ machineId }).sort({ timestamp: -1 });
    const today = new Date(); today.setHours(0,0,0,0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const runToday = await Telemetry.countDocuments({ machineId, timestamp: { $gte: today } });
    const runMonth = await Telemetry.countDocuments({ machineId, timestamp: { $gte: monthStart } });
    const activeAlarms = await Alarm.countDocuments({ machineId, status: 'active' });
    res.json({ success: true, data: { latest, runHoursToday: +(runToday/60).toFixed(1), runHoursMonth: +(runMonth/60).toFixed(1), activeAlarms } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

r.get('/fleet/summary', protect, async (req, res) => {
  try {
    const data = await Batch.aggregate([{ $group: { _id: '$machineId', avgConversion: { $avg: '$conversionRate' }, avgEnergy: { $avg: '$totalEnergyKwh' }, totalWaste: { $sum: '$loadedWeight' }, totalCarbon: { $sum: '$netCarbonBenefitKg' }, count: { $sum: 1 } } }]);
    res.json({ success: true, data });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = r;
