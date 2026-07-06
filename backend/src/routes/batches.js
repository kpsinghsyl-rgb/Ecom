const express = require('express');
const router = express.Router();
const { Batch } = require('../models');
const { protect } = require('../middleware/auth');
router.get('/', protect, async (req, res) => {
  try {
    const { machineId, status, page=1, limit=20 } = req.query;
    const q = {};
    if (machineId) q.machineId = machineId;
    if (status) q.status = status;
    const total = await Batch.countDocuments(q);
    const data = await Batch.find(q).sort({startTime:-1}).skip((page-1)*limit).limit(+limit);
    res.json({success:true,data,total});
  } catch(err){ res.status(500).json({success:false,message:err.message}); }
});
module.exports = router;
