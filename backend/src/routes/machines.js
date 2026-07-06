// backend/src/routes/machines.js
'use strict';
const express = require('express');
const router  = express.Router();
const { body, query, validationResult } = require('express-validator');
const Machine   = require('../models/Machine');
const Telemetry = require('../models/Telemetry');
const { protect, authorize, canAccessMachine } = require('../middleware/auth');

// Org scope helper
const orgScope = (req) => {
  if (req.user.role === 'superadmin') return {};
  return req.user.organization ? { organization: req.user.organization._id || req.user.organization } : {};
};

// GET /api/machines
router.get('/', protect, async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 50, sort = 'name' } = req.query;
    const q = { isActive: true, ...orgScope(req) };

    if (req.user.role === 'operator' || req.user.role === 'viewer') {
      if (!req.user.assignedMachines?.length) return res.json({ success: true, data: [], total: 0 });
      q.machineId = { $in: req.user.assignedMachines };
    }
    if (status) q.status = status;
    if (search) {
      const re = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      q.$or = [{ name: re }, { machineId: re }, { 'location.city': re }, { serialNumber: re }];
    }

    const safePage  = Math.max(1, parseInt(page, 10));
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10)));
    const allowedSorts = { name: 1, '-name': -1, status: 1, lastSeen: -1, machineId: 1 };
    const sortObj = allowedSorts[sort] !== undefined ? { [sort.replace('-','')]: allowedSorts[sort] } : { name: 1 };

    const [machines, total] = await Promise.all([
      Machine.find(q)
        .populate('organization', 'name')
        .sort(sortObj)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      Machine.countDocuments(q),
    ]);

    res.json({ success: true, data: machines, total, page: safePage, pages: Math.ceil(total / safeLimit) });
  } catch (err) { next(err); }
});

// GET /api/machines/map
router.get('/map', protect, async (req, res, next) => {
  try {
    const q = { isActive: true, ...orgScope(req) };
    if (['operator','viewer'].includes(req.user.role) && req.user.assignedMachines?.length) {
      q.machineId = { $in: req.user.assignedMachines };
    }
    const machines = await Machine.find(q)
      .select('machineId name status location lastSeen')
      .lean();
    res.json({ success: true, data: machines });
  } catch (err) { next(err); }
});

// GET /api/machines/stats
router.get('/stats', protect, async (req, res, next) => {
  try {
    const q = { isActive: true, ...orgScope(req) };
    const stats = await Machine.aggregate([
      { $match: q },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const total = await Machine.countDocuments(q);
    const online = await Machine.countDocuments({ ...q, status: { $in: ['online','composting','feeding','power_save','unloading'] } });
    res.json({ success: true, data: { total, online, offline: total - online, byStatus: stats } });
  } catch (err) { next(err); }
});

// GET /api/machines/:machineId
router.get('/:machineId', protect, canAccessMachine, async (req, res, next) => {
  try {
    const q = { machineId: req.params.machineId, ...orgScope(req) };
    const machine = await Machine.findOne(q).populate('organization').lean();
    if (!machine) return res.status(404).json({ success: false, message: 'Machine not found' });

    const latest = await Telemetry.findOne({ machineId: req.params.machineId }).sort({ timestamp: -1 }).lean();
    res.json({ success: true, data: { ...machine, latestTelemetry: latest } });
  } catch (err) { next(err); }
});

// POST /api/machines
router.post('/', protect, authorize('superadmin', 'admin'),
  body('machineId').notEmpty().trim(),
  body('name').notEmpty().trim(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

      const orgId = req.user.role === 'superadmin' ? req.body.organization : (req.user.organization?._id || req.user.organization);
      const machine = await Machine.create({ ...req.body, organization: orgId });
      logger.info('Machine created', { machineId: machine.machineId, by: req.user._id });
      res.status(201).json({ success: true, data: machine });
    } catch (err) {
      if (err.code === 11000) return res.status(409).json({ success: false, message: 'Machine ID already exists' });
      next(err);
    }
  }
);

// PUT /api/machines/:machineId
router.put('/:machineId', protect, authorize('superadmin', 'admin'), async (req, res, next) => {
  try {
    const q = { machineId: req.params.machineId, ...orgScope(req) };
    const { organization, machineId: _mid, ...updateData } = req.body; // prevent key fields being changed
    const machine = await Machine.findOneAndUpdate(q, updateData, { new: true, runValidators: true });
    if (!machine) return res.status(404).json({ success: false, message: 'Machine not found' });
    res.json({ success: true, data: machine });
  } catch (err) { next(err); }
});

// DELETE /api/machines/:machineId (soft delete)
router.delete('/:machineId', protect, authorize('superadmin', 'admin'), async (req, res, next) => {
  try {
    const q = { machineId: req.params.machineId, ...orgScope(req) };
    const machine = await Machine.findOneAndUpdate(q, { isActive: false }, { new: true });
    if (!machine) return res.status(404).json({ success: false, message: 'Machine not found' });
    logger.info('Machine deactivated', { machineId: req.params.machineId, by: req.user._id });
    res.json({ success: true, message: 'Machine deactivated' });
  } catch (err) { next(err); }
});

// POST /api/machines/:machineId/telemetry — IoT gateway ingest (no auth required, uses gateway key)
router.post('/:machineId/telemetry', async (req, res, next) => {
  try {
    // Optionally validate a gateway API key header
    // const gatewayKey = req.headers['x-gateway-key'];
    // if (process.env.GATEWAY_API_KEY && gatewayKey !== process.env.GATEWAY_API_KEY) {
    //   return res.status(401).json({ success: false, message: 'Invalid gateway key' });
    // }

    const { machineId } = req.params;
    const co2Factor  = parseFloat(process.env.CO2_FACTOR  || '0.71');
    const gridTariff = parseFloat(process.env.GRID_TARIFF || '7.0');

    const data = { ...req.body, machineId, source: 'api' };

    // Compute carbon metrics server-side
    if (data.energyConsumption != null) {
      data.scope2Emissions = +(data.energyConsumption * co2Factor).toFixed(3);
      if (data.loadedMaterial != null) {
        const avoided = data.loadedMaterial * 0.18 * 25;
        data.netCarbonBenefit = +(avoided - data.scope2Emissions).toFixed(1);
      }
    }

    const telemetry = await Telemetry.create(data);

    await Machine.findOneAndUpdate({ machineId }, {
      status: 'online',
      lastSeen: new Date(),
    });

    req.app.locals.broadcast(machineId, 'TELEMETRY_UPDATE', telemetry, 'telemetry');
    res.status(201).json({ success: true, data: { _id: telemetry._id, timestamp: telemetry.timestamp } });
  } catch (err) { next(err); }
});

module.exports = router;
