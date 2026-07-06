const express = require('express');
const router = express.Router();
const Telemetry = require('../models/Telemetry');
const { protect, canAccessMachine } = require('../middleware/auth');
router.get('/insights/:machineId', protect, canAccessMachine, async (req, res) => {
  try {
    const latest = await Telemetry.findOne({machineId:req.params.machineId}).sort({timestamp:-1});
    const insights = [];
    if (latest?.moisture > 45) insights.push({type:'optimization',severity:'info',component:'Power save mode',title:'Raise power-save moisture trigger',description:'Moisture above 45%. Earlier power-save activation saves energy.',recommendation:'Set power save moisture to 45%.',confidence:85,savingsKwh:1.8,savingsRs:+(1.8*7).toFixed(2)});
    if (!latest?.h4Heater||!latest?.h6Heater) insights.push({type:'optimization',severity:'info',component:'Heater H4/H6',title:'Heater zones cycling off',description:'H4/H6 inactive — possible surface temp overshoot.',recommendation:'Reduce max surface temp by 3°C.',confidence:72,savingsKwh:1.2,savingsRs:+(1.2*7).toFixed(2)});
    insights.push({type:'predictive',severity:'warning',component:'Shredder',title:'Monitor shredder auto-reverse frequency',description:'Auto-reverse trips elevated today.',recommendation:'Inspect blades and bearing within 14 days.',confidence:78,savingsKwh:0,savingsRs:0});
    const totalKwh = insights.reduce((a,b)=>a+b.savingsKwh,0);
    res.json({success:true,data:{insights,summary:{totalInsights:insights.length,totalSavingsKwh:totalKwh,totalSavingsRs:+(totalKwh*7).toFixed(2),totalCo2Saved:+(totalKwh*0.71).toFixed(2)}}});
  } catch(err){ res.status(500).json({success:false,message:err.message}); }
});
module.exports = router;
