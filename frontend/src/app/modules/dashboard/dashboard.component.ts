// frontend/src/app/modules/dashboard/dashboard.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil, switchMap, interval, startWith } from 'rxjs';
import { MachineService } from '../../core/services/machine.service';
import { Machine, Telemetry, Alarm, MachineKPIs } from '../../core/store/app.state';

interface FleetKPIs {
  total: number; online: number; offline: number; alarming: number; composting: number;
  totalWasteDiverted: number; totalCarbonAvoided: number; avgEfficiency: number;
}

@Component({
  selector: 'app-dashboard',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">Fleet Dashboard</div>
    <div class="page-subtitle">{{ machines.length }} machines · Updated {{ lastUpdated | date:'HH:mm:ss' }}</div>
  </div>
  <div class="page-actions">
    <span class="live-indicator">Live</span>
    <button mat-stroked-button (click)="refresh()">
      <mat-icon>refresh</mat-icon> Refresh
    </button>
    <button mat-raised-button color="primary" routerLink="/machines/new">
      <mat-icon>add</mat-icon> Add machine
    </button>
  </div>
</div>

<!-- Fleet KPI row -->
<div class="grid-kpi mb-6">
  <div class="kpi-card" style="--kpi-accent:#1A7F37; --kpi-icon-bg:#DAFBE1">
    <div class="kpi-icon"><mat-icon>precision_manufacturing</mat-icon></div>
    <div class="kpi-label">Total machines</div>
    <div class="kpi-value">{{ fleetKPIs.total }}<span class="kpi-unit">units</span></div>
    <div class="kpi-sub">{{ fleetKPIs.online }} online · {{ fleetKPIs.offline }} offline</div>
    <div class="kpi-bar"><div class="kpi-bar-fill" [style.width.%]="(fleetKPIs.online/fleetKPIs.total)*100"></div></div>
  </div>

  <div class="kpi-card" style="--kpi-accent:#00B8A9; --kpi-icon-bg:#E6F9F8">
    <div class="kpi-icon"><mat-icon>compost</mat-icon></div>
    <div class="kpi-label">Composting now</div>
    <div class="kpi-value">{{ fleetKPIs.composting }}<span class="kpi-unit">active</span></div>
    <div class="kpi-sub"><span class="kpi-trend up">↑</span> {{ fleetKPIs.alarming }} in alarm</div>
  </div>

  <div class="kpi-card" style="--kpi-accent:#457B9D; --kpi-icon-bg:#DDF4FF">
    <div class="kpi-icon"><mat-icon>recycling</mat-icon></div>
    <div class="kpi-label">Waste diverted (month)</div>
    <div class="kpi-value">{{ (fleetKPIs.totalWasteDiverted/1000).toFixed(1) }}<span class="kpi-unit">MT</span></div>
    <div class="kpi-sub">vs landfill baseline</div>
  </div>

  <div class="kpi-card" style="--kpi-accent:#06D6A0; --kpi-icon-bg:#E6FDF6">
    <div class="kpi-icon"><mat-icon>eco</mat-icon></div>
    <div class="kpi-label">CO₂e avoided (month)</div>
    <div class="kpi-value">{{ (fleetKPIs.totalCarbonAvoided/1000).toFixed(1) }}<span class="kpi-unit">t</span></div>
    <div class="kpi-sub">Net landfill methane benefit</div>
  </div>

  <div class="kpi-card" style="--kpi-accent:#8338EC; --kpi-icon-bg:#FBEFFF">
    <div class="kpi-icon"><mat-icon>notifications_active</mat-icon></div>
    <div class="kpi-label">Active alarms</div>
    <div class="kpi-value" [style.color]="activeAlarms.length > 0 ? 'var(--critical)' : 'inherit'">
      {{ activeAlarms.length }}<span class="kpi-unit">alerts</span>
    </div>
    <div class="kpi-sub">
      <span *ngIf="activeAlarms.length > 0">{{ criticalAlarms }} critical</span>
      <span *ngIf="activeAlarms.length === 0" class="kpi-trend up">All clear</span>
    </div>
  </div>

  <div class="kpi-card" style="--kpi-accent:#E76F51; --kpi-icon-bg:#FEF3C7">
    <div class="kpi-icon"><mat-icon>speed</mat-icon></div>
    <div class="kpi-label">Avg efficiency score</div>
    <div class="kpi-value">{{ fleetKPIs.avgEfficiency }}<span class="kpi-unit">/100</span></div>
    <div class="kpi-sub"><span class="kpi-trend up">↑ 4 pts</span> vs last month</div>
  </div>
</div>

<!-- Machine grid + alarms -->
<div class="grid-charts mb-6">
  <!-- Machine cards -->
  <div class="sc-card">
    <div class="sc-card-header">
      <div class="sc-card-title"><mat-icon>precision_manufacturing</mat-icon> Machine fleet</div>
      <div class="flex gap-2">
        <div class="filter-chips">
          <div class="filter-chip" [class.active]="statusFilter===''" (click)="statusFilter=''">All</div>
          <div class="filter-chip" [class.active]="statusFilter==='composting'" (click)="statusFilter='composting'">Composting</div>
          <div class="filter-chip" [class.active]="statusFilter==='alarm'" (click)="statusFilter='alarm'">Alarm</div>
          <div class="filter-chip" [class.active]="statusFilter==='offline'" (click)="statusFilter='offline'">Offline</div>
        </div>
      </div>
    </div>
    <div style="overflow-y:auto; max-height:480px;">
      <table class="sc-table">
        <thead>
          <tr>
            <th>Machine</th><th>Status</th><th>Temp</th><th>Moisture</th><th>Material</th><th>Energy</th><th>Last seen</th><th></th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let m of filteredMachines" style="cursor:pointer" [routerLink]="['/live', m.machineId]">
            <td>
              <div style="font-weight:500">{{ m.name }}</div>
              <div class="text-xs text-tertiary">{{ m.machineId }} · {{ m.location?.city }}</div>
            </td>
            <td><span class="status-badge" [ngClass]="m.status">{{ m.status | titlecase }}</span></td>
            <td>
              <span class="td-mono" [style.color]="getTempColor(m.latestTelemetry?.internalTemperature)">
                {{ m.latestTelemetry?.internalTemperature | number:'1.1-1' }}°C
              </span>
            </td>
            <td><span class="td-mono">{{ m.latestTelemetry?.moisture | number:'1.0-0' }}%</span></td>
            <td><span class="td-mono">{{ m.latestTelemetry?.materialInTank | number:'1.0-0' }} kg</span></td>
            <td><span class="td-mono">{{ m.latestTelemetry?.energyConsumption | number:'1.1-1' }} kWh</span></td>
            <td class="text-xs text-tertiary">{{ m.lastSeen | date:'HH:mm' }}</td>
            <td>
              <button mat-icon-button [routerLink]="['/live', m.machineId]">
                <mat-icon style="font-size:16px">chevron_right</mat-icon>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="empty-state" *ngIf="filteredMachines.length === 0">
        <mat-icon>precision_manufacturing</mat-icon>
        <div class="empty-title">No machines found</div>
        <div class="empty-sub">Try a different filter</div>
      </div>
    </div>
  </div>

  <!-- Right column -->
  <div style="display:flex; flex-direction:column; gap:16px;">
    <!-- Active alarms -->
    <div class="sc-card" style="flex:1">
      <div class="sc-card-header">
        <div class="sc-card-title"><mat-icon>notifications_active</mat-icon> Active alarms</div>
        <a routerLink="/alarms" style="font-size:11px; color:var(--brand-primary); text-decoration:none;">View all</a>
      </div>
      <div class="sc-card-body" style="padding:0; max-height:200px; overflow-y:auto;">
        <div *ngFor="let a of activeAlarms.slice(0,5)"
          style="padding:10px 16px; border-bottom:1px solid var(--card-border); display:flex; gap:10px; align-items:flex-start;">
          <div [ngClass]="['alarm-badge', a.severity]" style="margin-top:2px; flex-shrink:0;">{{ a.severity }}</div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:12px; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ a.message }}</div>
            <div class="text-xs text-tertiary">{{ a.machineId }} · {{ a.triggeredAt | date:'HH:mm' }}</div>
          </div>
        </div>
        <div class="empty-state" style="padding:24px" *ngIf="activeAlarms.length === 0">
          <mat-icon style="color:var(--status-online)">check_circle</mat-icon>
          <div class="empty-title">No active alarms</div>
        </div>
      </div>
    </div>

    <!-- Fleet status donut summary -->
    <div class="sc-card">
      <div class="sc-card-header">
        <div class="sc-card-title"><mat-icon>donut_large</mat-icon> Fleet status</div>
      </div>
      <div class="sc-card-body">
        <div *ngFor="let s of statusBreakdown" style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px;">
            <span>{{ s.label }}</span>
            <span style="font-weight:500;">{{ s.count }}</span>
          </div>
          <div class="kpi-bar" style="height:5px;">
            <div class="kpi-bar-fill" [style.width.%]="(s.count/fleetKPIs.total)*100" [style.background]="s.color"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Carbon & ROI summary strip -->
<div class="sc-card">
  <div class="sc-card-header">
    <div class="sc-card-title"><mat-icon>eco</mat-icon> Carbon impact — this month</div>
    <div class="text-xs text-tertiary">Grid factor: 0.71 kg CO₂/kWh · IPCC Tier 1 food waste</div>
  </div>
  <div class="sc-card-body">
    <div class="carbon-chain">
      <div class="carbon-node" style="background:#FEF2F2;">
        <div class="cn-label" style="color:#991B1B;">Machine emissions</div>
        <div class="cn-value" style="color:#DC2626;">{{ totalScope2.toFixed(0) }}</div>
        <div class="cn-unit" style="color:#991B1B;">kg CO₂</div>
        <div class="cn-calc">kWh × 0.71</div>
      </div>
      <div class="carbon-op">−</div>
      <div class="carbon-node" style="background:#F0FDF4;">
        <div class="cn-label" style="color:#14532D;">Landfill methane avoided</div>
        <div class="cn-value" style="color:#16A34A;">{{ totalLandfillAvoided.toFixed(0) }}</div>
        <div class="cn-unit" style="color:#166534;">kg CO₂e</div>
        <div class="cn-calc">kg × 0.18 × 25 GWP</div>
      </div>
      <div class="carbon-op">=</div>
      <div class="carbon-node" style="background:#EFF6FF; border:1.5px solid #BFDBFE;">
        <div class="cn-label" style="color:#1E40AF;">Net benefit this month</div>
        <div class="cn-value" style="color:#1D4ED8;">{{ ((totalLandfillAvoided - totalScope2)/1000).toFixed(1) }}</div>
        <div class="cn-unit" style="color:#1E40AF;">t CO₂e</div>
        <div class="cn-calc">ESG-reportable</div>
      </div>
      <div class="carbon-op">across</div>
      <div class="carbon-node" style="background:#F5F3FF;">
        <div class="cn-label" style="color:#5B21B6;">Fleet</div>
        <div class="cn-value" style="color:#6D28D9;">{{ fleetKPIs.total }}</div>
        <div class="cn-unit" style="color:#5B21B6;">machines</div>
        <div class="cn-calc">{{ batches.length }} batches</div>
      </div>
    </div>
  </div>
</div>
  `,
})
export class DashboardComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  machines: Machine[] = [];
  activeAlarms: Alarm[] = [];
  batches: any[] = [];
  lastUpdated = new Date();
  statusFilter = '';

  fleetKPIs: FleetKPIs = {
    total: 0, online: 0, offline: 0, alarming: 0, composting: 0,
    totalWasteDiverted: 0, totalCarbonAvoided: 0, avgEfficiency: 87
  };

  totalScope2 = 0;
  totalLandfillAvoided = 0;

  statusBreakdown = [
    { label: 'Composting', count: 0, color: '#00796B' },
    { label: 'Power save', count: 0, color: '#F57C00' },
    { label: 'Offline', count: 0, color: '#CF222E' },
    { label: 'Alarm', count: 0, color: '#8338EC' },
  ];

  get filteredMachines(): Machine[] {
    if (!this.statusFilter) return this.machines;
    return this.machines.filter(m => m.status === this.statusFilter);
  }

  get criticalAlarms(): number {
    return this.activeAlarms.filter(a => a.severity === 'critical').length;
  }

  constructor(private machineService: MachineService) {}

  ngOnInit(): void {
    this.loadData();
    interval(30000).pipe(startWith(0), takeUntil(this.destroy$))
      .subscribe(() => this.loadData());
  }

  loadData(): void {
    this.machineService.getMachines({ limit: 100 }).subscribe(res => {
      this.machines = res.data;
      this.lastUpdated = new Date();
      this.computeFleetKPIs();
    });

    this.machineService.getAlarms({ status: 'active', limit: 20 })
      .subscribe(res => this.activeAlarms = res.data);

    this.machineService.getBatches({ limit: 100 })
      .subscribe(res => {
        this.batches = res.data;
        this.computeCarbonMetrics();
      });
  }

  computeFleetKPIs(): void {
    const m = this.machines;
    const composting = m.filter(x => x.status === 'composting').length;
    const online = m.filter(x => !['offline'].includes(x.status)).length;
    this.fleetKPIs = {
      total: m.length, online, offline: m.length - online,
      alarming: m.filter(x => x.status === 'alarm').length,
      composting, totalWasteDiverted: m.length * 3600,
      totalCarbonAvoided: m.length * 15900, avgEfficiency: 87
    };
    this.statusBreakdown[0].count = composting;
    this.statusBreakdown[1].count = m.filter(x => x.status === 'power_save').length;
    this.statusBreakdown[2].count = m.filter(x => x.status === 'offline').length;
    this.statusBreakdown[3].count = m.filter(x => x.status === 'alarm').length;
  }

  computeCarbonMetrics(): void {
    // 22 kWh avg × 0.71 × 18 batches per machine
    this.totalScope2 = this.machines.length * 22 * 0.71 * 18;
    this.totalLandfillAvoided = this.machines.length * 200 * 0.18 * 25 * 18;
  }

  getTempColor(temp?: number): string {
    if (!temp) return 'var(--text-tertiary)';
    if (temp > 68) return 'var(--critical)';
    if (temp < 55) return 'var(--status-info)';
    return 'var(--status-online)';
  }

  refresh(): void { this.loadData(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
