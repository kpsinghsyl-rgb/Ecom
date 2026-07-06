const express = require('express');
const router = express.Router();
const { Alarm } = require('../models');
const { protect } = require('../middleware/auth');
router.get('/', protect, async (req, res) => {
  try {
    const { machineId, status, severity, page=1, limit=50 } = req.query;
    const q = {};
    if (machineId) q.machineId = machineId;
    if (status) q.status = status;
    if (severity) q.severity = severity;
    const total = await Alarm.countDocuments(q);
    const data = await Alarm.find(q).populate('acknowledgedBy','name').sort({triggeredAt:-1}).skip((page-1)*limit).limit(+limit);
    res.json({ success:true, data, total, page:+page });
  } catch(err){ res.status(500).json({success:false,message:err.message}); }
});
router.post('/', protect, async (req, res) => {
  try {
    const alarm = await Alarm.create(req.body);
    req.app.locals.broadcast(alarm.machineId,'ALARM_TRIGGERED',alarm,'alarms');
    res.status(201).json({success:true,data:alarm});
  } catch(err){ res.status(400).json({success:false,message:err.message}); }
});
router.patch('/:id/acknowledge', protect, async (req, res) => {
  try {
    const alarm = await Alarm.findByIdAndUpdate(req.params.id,{status:'acknowledged',acknowledgedAt:new Date(),acknowledgedBy:req.user._id,notes:req.body.notes},{new:true});
    req.app.locals.broadcast(alarm.machineId,'ALARM_UPDATED',alarm,'alarms');
    res.json({success:true,data:alarm});
  } catch(err){ res.status(400).json({success:false,message:err.message}); }
});
router.patch('/:id/resolve', protect, async (req, res) => {
  try {
    const alarm = await Alarm.findByIdAndUpdate(req.params.id,{status:'resolved',resolvedAt:new Date(),resolvedBy:req.user._id},{new:true});
    req.app.locals.broadcast(alarm.machineId,'ALARM_RESOLVED',alarm,'alarms');
    res.json({success:true,data:alarm});
  } catch(err){ res.status(400).json({success:false,message:err.message}); }
});
module.exports = router;
