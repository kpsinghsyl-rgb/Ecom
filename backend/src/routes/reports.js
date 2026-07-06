const express = require('express');
const router = express.Router();
const Telemetry = require('../models/Telemetry');
const { protect } = require('../middleware/auth');
router.get('/generate', protect, async (req, res) => {
  try {
    const { machineId, from, to } = req.query;
    const q = { machineId };
    if (from||to) { q.timestamp={}; if(from) q.timestamp.$gte=new Date(from); if(to) q.timestamp.$lte=new Date(to); }
    const data = await Telemetry.find(q).sort({timestamp:1});
    const avg = f => data.length ? data.reduce((a,b)=>a+(b[f]||0),0)/data.length : 0;
    res.json({success:true,data:{summary:{machineId,totalRecords:data.length,avgInternalTemp:avg('internalTemperature'),avgMoisture:avg('moisture'),generatedAt:new Date()},records:data}});
  } catch(err){ res.status(500).json({success:false,message:err.message}); }
});
module.exports = router;
