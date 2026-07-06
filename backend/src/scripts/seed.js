// backend/src/scripts/seed.js
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/sylcloud_compost';

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log('🌱 Connected to MongoDB');

  const Machine = require('../models/Machine');
  const { User, Organization, License, Alarm, Batch } = require('../models');

  await Promise.all([Machine.deleteMany(), User.deleteMany(), Organization.deleteMany(), License.deleteMany(), Alarm.deleteMany(), Batch.deleteMany()]);
  console.log('🗑  Cleared existing data');

  // ── Organizations ──────────────────────────────────────────────────────────
  const org1 = await Organization.create({ name:'SYL Technologies Pvt. Ltd.', slug:'syl-technologies', address:'239 Satra Plaza, Sector 19D, Vashi, Navi Mumbai 400705', contactEmail:'sales@syltechnologies.in', contactPhone:'+91-9820133192' });
  const org2 = await Organization.create({ name:'Green Earth Hospitality', slug:'green-earth', address:'Plot 12, MIDC, Andheri East, Mumbai', contactEmail:'ops@greenearth.in', contactPhone:'+91-9876543210' });
  const org3 = await Organization.create({ name:'Metro Food Courts Ltd', slug:'metro-food', address:'Tower B, BKC, Bandra, Mumbai', contactEmail:'facility@metrofood.in', contactPhone:'+91-9123456789' });
  console.log('🏢 3 Organizations created');

  // ── Users ──────────────────────────────────────────────────────────────────
  const hash = (p) => bcrypt.hash(p, 12);

  const users = await User.create([
    // Superadmin (SYL internal)
    { name:'Super Admin', email:'superadmin@sylcloud.com', password: await hash('super123'), role:'superadmin', organization:org1._id, assignedMachines:[], isActive:true },

    // Org1 Admin
    { name:'Rahul Sharma', email:'admin@sylcloud.com', password: await hash('admin123'), role:'admin', organization:org1._id, assignedMachines:['CM-042','CM-041','CM-043','CM-038'], isActive:true, phone:'+91-9820133192' },

    // Org1 Operators
    { name:'Priya Desai', email:'priya@sylcloud.com', password: await hash('priya123'), role:'operator', organization:org1._id, assignedMachines:['CM-042','CM-041'], isActive:true },
    { name:'Amit Kulkarni', email:'amit@sylcloud.com', password: await hash('amit123'), role:'operator', organization:org1._id, assignedMachines:['CM-043','CM-038'], isActive:true },

    // Org1 Viewer
    { name:'Neha Joshi', email:'neha@sylcloud.com', password: await hash('neha123'), role:'viewer', organization:org1._id, assignedMachines:['CM-042'], isActive:true },

    // Org2 Admin
    { name:'Sanjay Mehta', email:'admin@greenearth.in', password: await hash('green123'), role:'admin', organization:org2._id, assignedMachines:['GE-001','GE-002'], isActive:true },

    // Org2 Operator
    { name:'Kavita Nair', email:'kavita@greenearth.in', password: await hash('kavita123'), role:'operator', organization:org2._id, assignedMachines:['GE-001'], isActive:true },

    // Org3 Admin
    { name:'Vikram Patel', email:'admin@metrofood.in', password: await hash('metro123'), role:'admin', organization:org3._id, assignedMachines:['MF-001','MF-002','MF-003'], isActive:true },

    // Deactivated user
    { name:'Old Operator', email:'old@sylcloud.com', password: await hash('old123'), role:'operator', organization:org1._id, assignedMachines:[], isActive:false },
  ]);
  console.log('👤 9 Users created across 3 organizations');

  // ── Machines ───────────────────────────────────────────────────────────────
  const defaultConfig = {
    internalTempMin:55, internalTempMax:70, surfaceTempMin:35, surfaceTempMax:50,
    internalHysteresis:3, surfaceHysteresis:4,
    powerModeForwardTime:45, powerModeIntervalTime:120, powerModeReverseTime:15, powerModeDelayTime:5, powerModeBlowerOn:true,
    powerSaveModeForwardTime:30, powerSaveModeIntervalTime:180, powerSaveModeReverseTime:10, powerSaveModeDelayTime:8, powerSaveModeBlowerOn:false,
    powerSaveMoisture:40, agitatorForwardTimeWhileLoading:20, agitatorReverseTimeWhileLoading:10,
    shredderAutoReverseEnabled:true, agitatorAutoReverseEnabled:true, binLifterEnabled:true
  };

  const machines = [
    // Org1 machines
    { machineId:'CM-042', name:'CompostMaster Pro 042', serialNumber:'SYL-2024-042', organization:org1._id, status:'composting', location:{ name:'Site A - Cafeteria', lat:19.0330, lng:73.0297, city:'Navi Mumbai', state:'Maharashtra' } },
    { machineId:'CM-041', name:'CompostMaster Pro 041', serialNumber:'SYL-2024-041', organization:org1._id, status:'power_save', location:{ name:'Site B - Canteen', lat:19.0410, lng:73.0350, city:'Navi Mumbai', state:'Maharashtra' } },
    { machineId:'CM-043', name:'CompostMaster Pro 043', serialNumber:'SYL-2024-043', organization:org1._id, status:'composting', location:{ name:'Site C - Food Court', lat:19.0280, lng:73.0280, city:'Navi Mumbai', state:'Maharashtra' } },
    { machineId:'CM-038', name:'CompostMaster Pro 038', serialNumber:'SYL-2023-038', organization:org1._id, status:'offline', location:{ name:'Site D - Warehouse', lat:19.0360, lng:73.0330, city:'Navi Mumbai', state:'Maharashtra' } },

    // Org2 machines
    { machineId:'GE-001', name:'Green Earth Unit 1', serialNumber:'SYL-2024-GE1', organization:org2._id, status:'composting', location:{ name:'Kitchen Block A', lat:19.1150, lng:72.8780, city:'Mumbai', state:'Maharashtra' } },
    { machineId:'GE-002', name:'Green Earth Unit 2', serialNumber:'SYL-2024-GE2', organization:org2._id, status:'feeding', location:{ name:'Kitchen Block B', lat:19.1160, lng:72.8790, city:'Mumbai', state:'Maharashtra' } },

    // Org3 machines
    { machineId:'MF-001', name:'Metro BKC Unit 1', serialNumber:'SYL-2024-MF1', organization:org3._id, status:'composting', location:{ name:'BKC Food Court L1', lat:19.0605, lng:72.8649, city:'Mumbai', state:'Maharashtra' } },
    { machineId:'MF-002', name:'Metro BKC Unit 2', serialNumber:'SYL-2024-MF2', organization:org3._id, status:'alarm', location:{ name:'BKC Food Court L2', lat:19.0607, lng:72.8651, city:'Mumbai', state:'Maharashtra' } },
    { machineId:'MF-003', name:'Metro BKC Unit 3', serialNumber:'SYL-2024-MF3', organization:org3._id, status:'maintenance', location:{ name:'BKC Food Court L3', lat:19.0603, lng:72.8647, city:'Mumbai', state:'Maharashtra' } },
  ];

  for (const m of machines) {
    await Machine.create({ ...m, lastSeen: new Date(), config: defaultConfig, co2Factor:0.71, tariffPerKwh:7.0 });
  }
  console.log('🏭 9 Machines across 3 organizations created');

  // ── Licenses ───────────────────────────────────────────────────────────────
  await License.create([
    { licenseKey:'SYL-PROF-2024-ORG1-001', organization:org1._id, type:'professional', maxMachines:25, validFrom:new Date('2024-01-01'), validTo:new Date('2026-12-31'), status:'active', activatedAt:new Date(), machinesActivated:['CM-042','CM-041','CM-043','CM-038'], features:{ analytics:true, predictiveMaintenance:true, aiInsights:true, multiSite:true, apiAccess:false, exportReports:true, remoteControl:true, carbonTracking:true } },
    { licenseKey:'SYL-BASIC-2024-ORG2-001', organization:org2._id, type:'basic', maxMachines:5, validFrom:new Date('2024-06-01'), validTo:new Date('2025-12-31'), status:'active', activatedAt:new Date(), machinesActivated:['GE-001','GE-002'], features:{ analytics:true, predictiveMaintenance:false, aiInsights:false, multiSite:false, apiAccess:false, exportReports:true, remoteControl:true, carbonTracking:true } },
    { licenseKey:'SYL-ENT-2024-ORG3-001', organization:org3._id, type:'enterprise', maxMachines:50, validFrom:new Date('2024-03-01'), validTo:new Date('2027-12-31'), status:'active', activatedAt:new Date(), machinesActivated:['MF-001','MF-002','MF-003'], features:{ analytics:true, predictiveMaintenance:true, aiInsights:true, multiSite:true, apiAccess:true, exportReports:true, remoteControl:true, carbonTracking:true } },
  ]);
  console.log('🔑 3 Licenses created');

  // ── Alarms ─────────────────────────────────────────────────────────────────
  await Alarm.create([
    { machineId:'CM-042', alarmCode:'TEMP_HIGH', severity:'warning', category:'temperature', parameter:'internalTemperature', message:'Internal temperature exceeded maximum: 71.2°C', value:71.2, threshold:70, status:'active', triggeredAt:new Date(Date.now()-300000) },
    { machineId:'CM-038', alarmCode:'COMM_LOST', severity:'critical', category:'communication', message:'Communication lost — no telemetry for 2+ hours', status:'active', triggeredAt:new Date(Date.now()-7200000) },
    { machineId:'MF-002', alarmCode:'DOOR_OPEN', severity:'critical', category:'door', parameter:'shredderDoorOpen', message:'Shredder door open during operation', status:'active', triggeredAt:new Date(Date.now()-600000) },
    { machineId:'CM-041', alarmCode:'POWER_SAVE', severity:'info', category:'power', message:'Machine entered power save mode', status:'acknowledged', triggeredAt:new Date(Date.now()-1800000), acknowledgedAt:new Date(Date.now()-900000) },
    { machineId:'GE-002', alarmCode:'MOISTURE_LOW', severity:'warning', category:'sensor', message:'Moisture below threshold: 32% < 38%', value:32, threshold:38, status:'active', triggeredAt:new Date(Date.now()-450000) },
  ]);
  console.log('🚨 Alarms created');

  // ── Batches ────────────────────────────────────────────────────────────────
  const batchData = [];
  ['CM-042','CM-041','CM-043','GE-001','MF-001'].forEach(mid => {
    for (let i = 1; i <= 5; i++) {
      const loaded = 180 + Math.random() * 40;
      const unloaded = loaded * (0.40 + Math.random() * 0.08);
      batchData.push({
        batchId:`${mid}-B${String(i).padStart(3,'0')}`, machineId:mid, batchNumber:i,
        startTime:new Date(Date.now() - i * 28 * 3600000),
        endTime:new Date(Date.now() - i * 28 * 3600000 + 26 * 3600000),
        status:'completed', loadedWeight:+loaded.toFixed(1), unloadedWeight:+unloaded.toFixed(1),
        conversionRate:+((unloaded/loaded)*100).toFixed(1), totalEnergyKwh:+(20+Math.random()*8).toFixed(1),
        peakInternalTemp:+(63+Math.random()*8).toFixed(1), avgMoisture:+(45+Math.random()*10).toFixed(1),
        durationHours:26, autoReverseCount:Math.floor(Math.random()*15),
        scope2Kg:+(22*0.71).toFixed(2), landfillAvoidedKg:+(loaded*0.18*25).toFixed(1),
        netCarbonBenefitKg:+(loaded*0.18*25-22*0.71).toFixed(1),
        energyCostRs:+(22*7).toFixed(0), efficiencyScore:Math.floor(78+Math.random()*15)
      });
    }
  });
  await Batch.create(batchData);
  console.log('📦 Sample batches created');

  console.log('\n✅ Seed complete! Login credentials:');
  console.log('─────────────────────────────────────────────────────────');
  console.log('  SUPERADMIN  superadmin@sylcloud.com  / super123');
  console.log('  ADMIN       admin@sylcloud.com       / admin123  (SYL Tech - 4 machines)');
  console.log('  OPERATOR    priya@sylcloud.com       / priya123  (CM-042, CM-041 only)');
  console.log('  OPERATOR    amit@sylcloud.com        / amit123   (CM-043, CM-038 only)');
  console.log('  VIEWER      neha@sylcloud.com        / neha123   (CM-042 only)');
  console.log('  ADMIN       admin@greenearth.in      / green123  (GE-001, GE-002)');
  console.log('  ADMIN       admin@metrofood.in       / metro123  (MF-001, MF-002, MF-003)');
  console.log('─────────────────────────────────────────────────────────');

  await mongoose.disconnect();
}

seed().catch(err => { console.error('❌ Seed failed:', err); process.exit(1); });
