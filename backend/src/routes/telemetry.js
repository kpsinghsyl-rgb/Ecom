// backend/src/routes/telemetry.js
const { protect, canAccessMachine } = require('../middleware/auth');
const express = require('express');
const router = express.Router();
const Telemetry = require('../models/Telemetry');

router.get('/:machineId/latest', protect, canAccessMachine, async (req, res) => {
  try {
    const data = await Telemetry.findOne({ machineId: req.params.machineId }).sort({ timestamp: -1 });
    res.json({ success: true, data });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/:machineId/history', protect, canAccessMachine, async (req, res) => {
  try {
    const { from, to, limit = 1000 } = req.query;
    const query = { machineId: req.params.machineId };
    if (from || to) { query.timestamp = {}; if (from) query.timestamp.$gte = new Date(from); if (to) query.timestamp.$lte = new Date(to); }
    const data = await Telemetry.find(query).sort({ timestamp: 1 }).limit(+limit);
    res.json({ success: true, data, count: data.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/:machineId/hourly', protect, canAccessMachine, async (req, res) => {
  try {
    const { from, to } = req.query;
    const match = { machineId: req.params.machineId };
    if (from || to) { match.timestamp = {}; if (from) match.timestamp.$gte = new Date(from); if (to) match.timestamp.$lte = new Date(to); }
    const data = await Telemetry.aggregate([
      { $match: match },
      { $group: {
        _id: { y: { $year: '$timestamp' }, m: { $month: '$timestamp' }, d: { $dayOfMonth: '$timestamp' }, h: { $hour: '$timestamp' } },
        avgTemp: { $avg: '$internalTemperature' }, maxTemp: { $max: '$internalTemperature' },
        avgMoisture: { $avg: '$moisture' }, lastMaterial: { $last: '$materialInTank' },
        totalEnergy: { $max: '$energyConsumption' }, runMins: { $sum: 1 },
        loadedMaterial: { $max: '$loadedMaterial' }, unloadedMaterial: { $max: '$unloadedMaterial' }
      }},
      { $sort: { '_id.y': 1, '_id.m': 1, '_id.d': 1, '_id.h': 1 } }
    ]);
    res.json({ success: true, data });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});
module.exports = router;
