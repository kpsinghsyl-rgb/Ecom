const express = require('express');
const router = express.Router();
const { ControlCommand } = require('../models');
const Machine = require('../models/Machine');
const { protect, canAccessMachine } = require('../middleware/auth');
router.post('/:machineId/command', protect, canAccessMachine, async (req, res) => {
  try {
    const { commandType, payload } = req.body;
    const cmd = await ControlCommand.create({ machineId:req.params.machineId, commandType, payload, issuedBy:req.user._id, status:'sent' });
    if (commandType === 'SET_CONFIG') {
      await Machine.findOneAndUpdate({machineId:req.params.machineId},{$set:Object.fromEntries(Object.entries(payload).map(([k,v])=>[`config.${k}`,v]))});
    }
    req.app.locals.broadcast(req.params.machineId,'CONTROL_COMMAND',cmd,'control');
    res.status(201).json({success:true,data:cmd});
  } catch(err){ res.status(400).json({success:false,message:err.message}); }
});
router.get('/:machineId/history', protect, canAccessMachine, async (req, res) => {
  try {
    const cmds = await ControlCommand.find({machineId:req.params.machineId}).populate('issuedBy','name').sort({issuedAt:-1}).limit(100);
    res.json({success:true,data:cmds});
  } catch(err){ res.status(500).json({success:false,message:err.message}); }
});
module.exports = router;
