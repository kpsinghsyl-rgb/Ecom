// backend/src/services/simulator.js
const Telemetry = require('../models/Telemetry');
const Machine = require('../models/Machine');
const { Alarm } = require('../models');

const MACHINE_IDS = ['CM-042', 'CM-041', 'CM-043', 'CM-038'];

// Per-machine state
const machineState = {};
MACHINE_IDS.forEach(id => {
  machineState[id] = {
    internalTemp: 55 + Math.random() * 10,
    surfaceTemp: 35 + Math.random() * 10,
    moisture: 45 + Math.random() * 15,
    compostWeight: 150 + Math.random() * 80,
    materialInTank: 180 + Math.random() * 40,
    energyKwh: Math.random() * 10,
    loadedMaterial: 200 + Math.random() * 20,
    unloadedMaterial: 0,
    batchId: `BATCH-${id}-${Date.now()}`,
    autoReverseCount: 0,
    powerSaveMode: false,
    compostingMode: true,
    feedingMode: false,
    unloadingMode: false,
    heaters: [true, true, true, false, true, false],
    lat: 19.033 + (Math.random() - 0.5) * 0.1,
    lng: 73.029 + (Math.random() - 0.5) * 0.1
  };
});

const fluctuate = (val, delta, min, max) =>
  Math.min(max, Math.max(min, val + (Math.random() - 0.5) * 2 * delta));

const startSimulator = (broadcast) => {
  console.log('🤖 Telemetry simulator started');

  // Ensure machines exist in DB
  MACHINE_IDS.forEach(async (id, i) => {
    await Machine.findOneAndUpdate({ machineId: id }, {
      machineId: id,
      name: `Compost Machine ${id}`,
      serialNumber: `SYL-2024-${id}`,
      status: 'composting',
      lastSeen: new Date(),
      location: {
        name: `Site ${i+1}`,
        lat: machineState[id].lat,
        lng: machineState[id].lng,
        city: 'Navi Mumbai',
        state: 'Maharashtra'
      }
    }, { upsert: true, new: true });
  });

  const interval = setInterval(async () => {
    for (const machineId of MACHINE_IDS) {
      const s = machineState[machineId];

      // Update state with realistic fluctuations
      s.internalTemp = fluctuate(s.internalTemp, 0.5, 52, 72);
      s.surfaceTemp = fluctuate(s.surfaceTemp, 0.3, 32, 52);
      s.moisture = fluctuate(s.moisture, 0.4, 35, 65);
      s.compostWeight = Math.max(30, s.compostWeight - Math.random() * 0.1);
      s.materialInTank = Math.max(30, s.materialInTank - Math.random() * 0.2);
      s.energyKwh = s.energyKwh + Math.random() * 0.05;
      s.powerSaveMode = s.moisture < 40;

      // Randomly cycle heaters based on temp
      s.heaters = s.heaters.map((h, i) => {
        if (s.internalTemp > 68) return i < 3; // only 3 zones
        if (s.internalTemp < 56) return true;   // all zones
        return Math.random() > 0.2;
      });

      // Occasional auto-reverse
      const autoReverse = Math.random() < 0.02;
      if (autoReverse) s.autoReverseCount++;

      const telemetryData = {
        machineId,
        batchId: s.batchId,
        internalTemperature: +s.internalTemp.toFixed(1),
        surfaceTemperature: +s.surfaceTemp.toFixed(1),
        moisture: +s.moisture.toFixed(1),
        compostWeight: +s.compostWeight.toFixed(1),
        materialInTank: +s.materialInTank.toFixed(1),
        energyConsumption: +s.energyKwh.toFixed(2),
        loadedMaterial: +s.loadedMaterial.toFixed(1),
        unloadedMaterial: s.unloadedMaterial,
        shredderForward: !s.powerSaveMode,
        shredderReverse: false,
        agitatorForward: true,
        agitatorReverse: false,
        heaterStatus: s.heaters.some(h => h),
        blowerStatus: !s.powerSaveMode,
        scrubberPumpOn: false,
        binLifterMotor: false,
        h1Heater: s.heaters[0], h2Heater: s.heaters[1], h3Heater: s.heaters[2],
        h4Heater: s.heaters[3], h5Heater: s.heaters[4], h6Heater: s.heaters[5],
        shredderDoorOpen: false, shredderClose: true,
        shredderDoorSensor: true, unloadingDoorSensor: true, unloadingSafetyDoor: true,
        controlOn: true,
        shredderAutoReverse: autoReverse,
        agitatorAutoReverse: false,
        binLifterConnected: true,
        dataLogLoadBit: true, dataLogUnloadBit: false,
        feedingMode: s.feedingMode,
        compostingMode: s.compostingMode,
        powerSaveMode: s.powerSaveMode,
        unloadingMode: s.unloadingMode,
        // Config snapshot
        internalHysteresis: 3, surfaceHysteresis: 4,
        minSetInternalTemp: 55, maxSetInternalTemp: 70,
        minSetSurfaceTemp: 35, maxSetSurfaceTemp: 50,
        powerSaveMoisture: 40,
        // Carbon
        scope2Emissions: +(s.energyKwh * 0.71).toFixed(3),
        netCarbonBenefit: +((s.loadedMaterial * 0.18 * 25) - (s.energyKwh * 0.71)).toFixed(1),
        source: 'simulated'
      };

      try {
        const telemetry = await Telemetry.create(telemetryData);
        broadcast(machineId, 'TELEMETRY_UPDATE', telemetry, 'telemetry');

        // Update machine status
        await Machine.findOneAndUpdate({ machineId }, {
          status: s.powerSaveMode ? 'power_save' : 'composting',
          lastSeen: new Date()
        });

        // Trigger alarm if temp exceeds max
        if (s.internalTemp > 70) {
          const alarm = await Alarm.create({
            machineId,
            alarmCode: 'TEMP_HIGH',
            severity: 'warning',
            category: 'temperature',
            parameter: 'internalTemperature',
            message: `Internal temperature exceeded maximum: ${s.internalTemp.toFixed(1)}°C`,
            value: +s.internalTemp.toFixed(1),
            threshold: 70,
            status: 'active'
          });
          broadcast(machineId, 'ALARM_TRIGGERED', alarm, 'alarms');
        }

        // Broadcast location update every 30s
        if (Math.random() < 0.05) {
          broadcast(machineId, 'LOCATION_UPDATE', {
            machineId,
            lat: machineState[machineId].lat,
            lng: machineState[machineId].lng,
            status: s.powerSaveMode ? 'power_save' : 'composting',
            lastSeen: new Date()
          }, 'location');
        }

      } catch (e) {
        // Silently skip if DB not connected
      }
    }
  }, 5000); // Every 5 seconds

  return () => clearInterval(interval);
};

module.exports = { startSimulator };
