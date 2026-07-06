// frontend/src/app/modules/live-monitoring/live-monitoring.component.ts
import { Component, OnInit, OnDestroy, Input } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject, interval } from 'rxjs';
import { takeUntil, startWith, switchMap } from 'rxjs/operators';
import { MachineService } from '../../core/services/machine.service';
import { Machine, Telemetry } from '../../core/store/app.state';

@Component({
  selector: 'app-live-monitoring',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">Live Monitoring — {{ machine?.name }}</div>
    <div class="page-subtitle">
      {{ machine?.machineId }} · {{ machine?.location?.city }} ·
      <span class="live-indicator">Updating every 5s</span>
    </div>
  </div>
  <div class="page-actions">
    <span class="status-badge" [ngClass]="machine?.status">{{ machine?.status | titlecase }}</span>
    <button mat-stroked-button [routerLink]="['/control', machineId]">
      <mat-icon>settings_remote</mat-icon> Control
    </button>
  </div>
</div>

<!-- Live KPI strip -->
<div class="grid-kpi mb-4">
  <div class="kpi-card" style="--kpi-accent:var(--viz-temp); --kpi-icon-bg:#FEF3C7">
    <div class="kpi-icon"><mat-icon>thermostat</mat-icon></div>
    <div class="kpi-label">Internal temperature</div>
    <div class="kpi-value" [style.color]="getTempColor(t?.internalTemperature)">
      {{ t?.internalTemperature | number:'1.1-1' }}<span class="kpi-unit">°C</span>
    </div>
    <div class="kpi-sub">Setpoint {{ machine?.config?.internalTempMin }}–{{ machine?.config?.internalTempMax }}°C</div>
    <div class="kpi-bar">
      <div class="kpi-bar-fill" [style.background]="getTempColor(t?.internalTemperature)"
        [style.width.%]="getTempPercent(t?.internalTemperature)"></div>
    </div>
  </div>

  <div class="kpi-card" style="--kpi-accent:var(--viz-temp); --kpi-icon-bg:#FEF9F0">
    <div class="kpi-icon"><mat-icon>device_thermostat</mat-icon></div>
    <div class="kpi-label">Surface temperature</div>
    <div class="kpi-value">{{ t?.surfaceTemperature | number:'1.1-1' }}<span class="kpi-unit">°C</span></div>
    <div class="kpi-sub">Setpoint {{ machine?.config?.surfaceTempMin }}–{{ machine?.config?.surfaceTempMax }}°C</div>
  </div>

  <div class="kpi-card" style="--kpi-accent:var(--viz-moisture); --kpi-icon-bg:#EFF6FF">
    <div class="kpi-icon"><mat-icon>water_drop</mat-icon></div>
    <div class="kpi-label">Moisture</div>
    <div class="kpi-value">{{ t?.moisture | number:'1.0-0' }}<span class="kpi-unit">%</span></div>
    <div class="kpi-sub">Power save trigger: {{ machine?.config?.powerSaveMoisture }}%</div>
    <div class="kpi-bar"><div class="kpi-bar-fill" [style.background]="'var(--viz-moisture)'" [style.width.%]="t?.moisture"></div></div>
  </div>

  <div class="kpi-card" style="--kpi-accent:var(--viz-material); --kpi-icon-bg:#E6F9F8">
    <div class="kpi-icon"><mat-icon>scale</mat-icon></div>
    <div class="kpi-label">Material in tank</div>
    <div class="kpi-value">{{ t?.materialInTank | number:'1.0-0' }}<span class="kpi-unit">kg</span></div>
    <div class="kpi-sub">Loaded: {{ t?.loadedMaterial | number:'1.0-0' }} kg</div>
  </div>

  <div class="kpi-card" style="--kpi-accent:var(--viz-energy); --kpi-icon-bg:#F5F3FF">
    <div class="kpi-icon"><mat-icon>electric_bolt</mat-icon></div>
    <div class="kpi-label">Energy consumption</div>
    <div class="kpi-value">{{ t?.energyConsumption | number:'1.1-1' }}<span class="kpi-unit">kWh</span></div>
    <div class="kpi-sub">Scope 2: {{ t?.scope2Emissions | number:'1.1-1' }} kg CO₂</div>
  </div>

  <div class="kpi-card" style="--kpi-accent:var(--viz-compost); --kpi-icon-bg:#FEF9ED">
    <div class="kpi-icon"><mat-icon>compost</mat-icon></div>
    <div class="kpi-label">Compost weight</div>
    <div class="kpi-value">{{ t?.compostWeight | number:'1.0-0' }}<span class="kpi-unit">kg</span></div>
    <div class="kpi-sub">Net CO₂ benefit: {{ t?.netCarbonBenefit | number:'1.0-0' }} kg</div>
  </div>
</div>

<div class="grid-2 mb-4">
  <!-- Actuator status panel -->
  <div class="sc-card">
    <div class="sc-card-header">
      <div class="sc-card-title"><mat-icon>settings</mat-icon> Actuator status</div>
      <span class="status-badge" [ngClass]="t?.controlOn ? 'online' : 'offline'">
        Control {{ t?.controlOn ? 'ON' : 'OFF' }}
      </span>
    </div>
    <div class="sc-card-body" style="padding:0">
      <ng-container *ngFor="let act of actuators">
        <div style="display:flex; align-items:center; justify-content:space-between; padding:9px 16px; border-bottom:1px solid var(--card-border)">
          <div style="display:flex; align-items:center; gap:8px; font-size:13px;">
            <mat-icon style="font-size:16px; width:16px; height:16px; color:var(--text-tertiary)">{{ act.icon }}</mat-icon>
            {{ act.label }}
          </div>
          <span class="status-badge" [ngClass]="act.value ? 'composting' : 'offline'">
            {{ act.value ? act.onLabel : 'Off' }}
          </span>
        </div>
      </ng-container>
    </div>
  </div>

  <!-- Heater zone map + door sensors -->
  <div style="display:flex; flex-direction:column; gap:16px;">
    <div class="sc-card">
      <div class="sc-card-header">
        <div class="sc-card-title"><mat-icon>whatshot</mat-icon> Heater zones</div>
        <div class="text-xs text-tertiary">{{ activeHeaters }}/6 active</div>
      </div>
      <div class="sc-card-body">
        <div class="heater-zone-grid">
          <div *ngFor="let h of heaterZones; let i = index" class="heater-zone" [ngClass]="h.active ? 'active' : 'inactive'">
            H{{ i+1 }}
          </div>
        </div>
        <div class="text-xs text-tertiary mt-4">
          Int. hysteresis: ±{{ t?.internalHysteresis }}°C · Sur. hysteresis: ±{{ machine?.config?.surfaceHysteresis }}°C
        </div>
      </div>
    </div>

    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>sensor_door</mat-icon> Doors & sensors</div></div>
      <div class="sc-card-body" style="padding:0">
        <ng-container *ngFor="let d of doorSensors">
          <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 16px; border-bottom:1px solid var(--card-border)">
            <span style="font-size:12px;">{{ d.label }}</span>
            <span class="status-badge" [ngClass]="d.value === d.safeState ? 'online' : 'warning'">
              {{ d.value ? d.onLabel : d.offLabel }}
            </span>
          </div>
        </ng-container>
      </div>
    </div>
  </div>
</div>

<!-- Mode status + settings snapshot -->
<div class="grid-2 mb-4">
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>tune</mat-icon> Operating modes</div></div>
    <div class="sc-card-body">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div *ngFor="let mode of modes" style="padding:12px; border-radius:8px; border:1px solid var(--card-border);"
          [style.background]="mode.active ? mode.activeBg : 'var(--content-bg)'">
          <div style="font-size:11px; font-weight:500; margin-bottom:4px; display:flex; align-items:center; gap:6px;">
            <mat-icon style="font-size:14px; width:14px; height:14px;" [style.color]="mode.active ? mode.color : 'var(--text-tertiary)'">{{ mode.icon }}</mat-icon>
            {{ mode.label }}
          </div>
          <span class="status-badge" [ngClass]="mode.active ? mode.badgeClass : 'offline'">
            {{ mode.active ? 'Active' : 'Inactive' }}
          </span>
        </div>
      </div>
    </div>
  </div>

  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>history</mat-icon> DataLog bits</div></div>
    <div class="sc-card-body">
      <div style="display:flex; flex-direction:column; gap:10px;">
        <div style="display:flex; align-items:center; justify-content:space-between; padding:10px; border-radius:8px; background:var(--content-bg);">
          <div>
            <div style="font-size:13px; font-weight:500;">Material load bit</div>
            <div class="text-xs text-tertiary">Batch loading recorded</div>
          </div>
          <div class="sc-toggle" [class.on]="t?.dataLogLoadBit"></div>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; padding:10px; border-radius:8px; background:var(--content-bg);">
          <div>
            <div style="font-size:13px; font-weight:500;">Material unload bit</div>
            <div class="text-xs text-tertiary">Batch unloading recorded</div>
          </div>
          <div class="sc-toggle" [class.on]="t?.dataLogUnloadBit"></div>
        </div>
        <div style="padding:10px; border-radius:8px; background:var(--content-bg);">
          <div style="font-size:11px; font-weight:600; color:var(--text-secondary); text-transform:uppercase; letter-spacing:0.4px; margin-bottom:6px;">Power mode timing</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:12px;">
            <div>Fwd: {{ t?.powerModeForwardTime }}s</div>
            <div>Rev: {{ t?.powerModeReverseTime }}s</div>
            <div>Interval: {{ t?.powerModeIntervalTime }}s</div>
            <div>Delay: {{ t?.powerModeDelayTime }}s</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Auto reverse status -->
<div class="sc-card">
  <div class="sc-card-header">
    <div class="sc-card-title"><mat-icon>autorenew</mat-icon> Auto-reverse & bin lifter status</div>
  </div>
  <div class="sc-card-body">
    <div class="grid-4">
      <div *ngFor="let item of autoReverseItems" style="padding:12px; border-radius:8px; border:1px solid var(--card-border); text-align:center;">
        <div style="font-size:11px; font-weight:500; color:var(--text-secondary); margin-bottom:6px;">{{ item.label }}</div>
        <div class="sc-toggle" [class.on]="item.value" style="margin:0 auto;"></div>
        <div style="font-size:10px; color:var(--text-tertiary); margin-top:4px;">{{ item.value ? 'Enabled' : 'Disabled' }}</div>
      </div>
    </div>
  </div>
</div>
  `,
})
export class LiveMonitoringComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  machineId = '';
  machine: Machine | null = null;
  t: Telemetry | null = null;

  get activeHeaters(): number {
    if (!this.t) return 0;
    return [this.t.h1Heater,this.t.h2Heater,this.t.h3Heater,this.t.h4Heater,this.t.h5Heater,this.t.h6Heater].filter(Boolean).length;
  }

  get heaterZones() {
    const t = this.t;
    return [
      { active: t?.h1Heater }, { active: t?.h2Heater }, { active: t?.h3Heater },
      { active: t?.h4Heater }, { active: t?.h5Heater }, { active: t?.h6Heater }
    ];
  }

  get actuators() {
    const t = this.t;
    return [
      { label:'Shredder forward', icon:'rotate_right', value:t?.shredderForward, onLabel:'Running' },
      { label:'Shredder reverse', icon:'rotate_left', value:t?.shredderReverse, onLabel:'Reversing' },
      { label:'Agitator forward', icon:'autorenew', value:t?.agitatorForward, onLabel:'Running' },
      { label:'Agitator reverse', icon:'sync', value:t?.agitatorReverse, onLabel:'Reversing' },
      { label:'Heater (master)', icon:'whatshot', value:t?.heaterStatus, onLabel:'Heating' },
      { label:'Blower', icon:'air', value:t?.blowerStatus, onLabel:'Running' },
      { label:'Scrubber pump', icon:'water', value:t?.scrubberPumpOn, onLabel:'On' },
      { label:'Bin lifter motor', icon:'upgrade', value:t?.binLifterMotor, onLabel:'Running' },
    ];
  }

  get doorSensors() {
    const t = this.t;
    return [
      { label:'Shredder door',       value:t?.shredderDoorOpen,    safeState:false, onLabel:'OPEN ⚠',  offLabel:'Closed' },
      { label:'Shredder close',      value:t?.shredderClose,       safeState:true,  onLabel:'Closed',   offLabel:'Open ⚠' },
      { label:'Shredder door sensor',value:t?.shredderDoorSensor,  safeState:true,  onLabel:'Normal',   offLabel:'Fault' },
      { label:'Unloading door sensor',value:t?.unloadingDoorSensor, safeState:true, onLabel:'Normal',   offLabel:'Fault' },
      { label:'Unloading safety door',value:t?.unloadingSafetyDoor, safeState:true, onLabel:'Secure',   offLabel:'OPEN ⚠' },
      { label:'Bin lifter connected', value:t?.binLifterConnected,  safeState:true,  onLabel:'Connected',offLabel:'Disconnected' },
    ];
  }

  get modes() {
    const t = this.t;
    return [
      { label:'Feeding mode',    icon:'input',          active:t?.feedingMode,    activeBg:'#E8F5E9', color:'#2E7D32', badgeClass:'feeding' },
      { label:'Composting mode', icon:'compost',        active:t?.compostingMode, activeBg:'#E6F9F8', color:'#00796B', badgeClass:'composting' },
      { label:'Power save mode', icon:'battery_saver',  active:t?.powerSaveMode,  activeBg:'#FFF9E6', color:'#F57C00', badgeClass:'power-save' },
      { label:'Unloading mode',  icon:'output',         active:t?.unloadingMode,  activeBg:'#F3E5F5', color:'#6A1B9A', badgeClass:'info' },
    ];
  }

  get autoReverseItems() {
    const t = this.t;
    return [
      { label:'Shredder auto-reverse',  value:t?.shredderAutoReverse },
      { label:'Agitator auto-reverse',  value:t?.agitatorAutoReverse },
      { label:'Bin lifter connected',   value:t?.binLifterConnected },
      { label:'Control on',             value:t?.controlOn },
    ];
  }

  constructor(private route: ActivatedRoute, private machineService: MachineService) {}

  ngOnInit(): void {
    this.machineId = this.route.snapshot.params['machineId'] || 'CM-042';
    this.machineService.getMachine(this.machineId).subscribe(m => this.machine = m);

    interval(5000).pipe(startWith(0), takeUntil(this.destroy$),
      switchMap(() => this.machineService.getLatestTelemetry(this.machineId))
    ).subscribe(t => this.t = t);
  }

  getTempColor(temp?: number): string {
    if (!temp) return 'var(--text-primary)';
    if (temp > 70) return 'var(--critical)';
    if (temp < 55) return 'var(--status-info)';
    return 'var(--status-online)';
  }

  getTempPercent(temp?: number): number {
    if (!temp) return 0;
    return Math.min(100, Math.max(0, ((temp - 40) / (90 - 40)) * 100));
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
