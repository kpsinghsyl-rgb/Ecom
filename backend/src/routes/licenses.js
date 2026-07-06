const express = require('express');
const router = express.Router();
const { License } = require('../models');
const { protect, authorize } = require('../middleware/auth');
router.get('/', protect, authorize('superadmin','admin'), async (req, res) => {
  try { const data = await License.find().populate('organization','name'); res.json({success:true,data}); }
  catch(err){ res.status(500).json({success:false,message:err.message}); }
});
router.post('/activate', protect, authorize('superadmin','admin'), async (req, res) => {
  try {
    const lic = await License.findOneAndUpdate({licenseKey:req.body.licenseKey,status:{$in:['trial','active']}},{status:'active',activatedAt:new Date()},{new:true});
    if (!lic) return res.status(404).json({success:false,message:'License not found'});
    res.json({success:true,data:lic});
  } catch(err){ res.status(400).json({success:false,message:err.message}); }
});
module.exports = router;
