// frontend/src/app/modules/bi/bi.component.ts
import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MachineService } from '../../core/services/machine.service';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

@Component({
  selector: 'app-bi',
  template: `
<div class="page-header">
  <div><div class="page-title">Business Intelligence</div><div class="page-subtitle">ROI, sustainability & fleet benchmarking</div></div>
  <div class="page-actions">
    <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-secondary);">
      Grid tariff ₹/kWh:
      <input type="range" class="sc-range" [(ngModel)]="tariff" min="4" max="12" step="0.5" style="width:100px;" (input)="recalc()">
      <span style="font-weight:600;color:var(--brand-primary);">₹{{ tariff }}/kWh</span>
    </div>
  </div>
</div>

<!-- Carbon chain -->
<div class="sc-card mb-6">
  <div class="sc-card-header"><div class="sc-card-title"><mat-icon>eco</mat-icon> Monthly carbon impact — fleet</div></div>
  <div class="sc-card-body">
    <div class="carbon-chain">
      <div class="carbon-node" style="background:#FEF2F2;">
        <div class="cn-label" style="color:#991B1B;">Scope 2 emissions</div>
        <div class="cn-value" style="color:#DC2626;">{{ scope2.toFixed(0) }}</div>
        <div class="cn-unit" style="color:#991B1B;">kg CO₂</div>
        <div class="cn-calc">{{ totalKwh.toFixed(0) }} kWh × 0.71</div>
      </div>
      <div class="carbon-op">−</div>
      <div class="carbon-node" style="background:#F0FDF4;">
        <div class="cn-label" style="color:#14532D;">Landfill avoided</div>
        <div class="cn-value" style="color:#16A34A;">{{ landfillAvoided.toFixed(0) }}</div>
        <div class="cn-unit" style="color:#166534;">kg CO₂e</div>
        <div class="cn-calc">{{ wasteKg.toFixed(0) }} kg × 0.18 × 25 GWP</div>
      </div>
      <div class="carbon-op">=</div>
      <div class="carbon-node" style="background:#EFF6FF; border:1.5px solid #BFDBFE;">
        <div class="cn-label" style="color:#1E40AF;">Net benefit</div>
        <div class="cn-value" style="color:#1D4ED8;">{{ ((landfillAvoided - scope2)/1000).toFixed(1) }}</div>
        <div class="cn-unit" style="color:#1E40AF;">t CO₂e</div>
        <div class="cn-calc">ESG / BRSR reportable</div>
      </div>
      <div class="carbon-op">→</div>
      <div class="carbon-node" style="background:#F0FDF4;">
        <div class="cn-label" style="color:#14532D;">Cost avoided</div>
        <div class="cn-value" style="color:#15803D;">₹{{ (wasteKg * 0.8).toFixed(0) }}</div>
        <div class="cn-unit" style="color:#14532D;">per tonne compost</div>
        <div class="cn-calc">vs disposal cost</div>
      </div>
    </div>
  </div>
</div>

<!-- ROI cards -->
<div class="grid-4 mb-6">
  <div class="kpi-card" style="--kpi-accent:#00B8A9; --kpi-icon-bg:#E6F9F8">
    <div class="kpi-icon"><mat-icon>recycling</mat-icon></div>
    <div class="kpi-label">Waste diverted (month)</div>
    <div class="kpi-value">{{ (wasteKg/1000).toFixed(1) }}<span class="kpi-unit">MT</span></div>
    <div class="kpi-sub">{{ batches }} batches · {{ machineCount }} machines</div>
  </div>
  <div class="kpi-card" style="--kpi-accent:#2563EB; --kpi-icon-bg:#EFF6FF">
    <div class="kpi-icon"><mat-icon>electric_bolt</mat-icon></div>
    <div class="kpi-label">Energy cost (month)</div>
    <div class="kpi-value">₹{{ energyCost.toFixed(0) }}</div>
    <div class="kpi-sub">{{ totalKwh.toFixed(0) }} kWh · ₹{{ tariff }}/kWh</div>
  </div>
  <div class="kpi-card" style="--kpi-accent:#16A34A; --kpi-icon-bg:#F0FDF4">
    <div class="kpi-icon"><mat-icon>compost</mat-icon></div>
    <div class="kpi-label">Compost produced</div>
    <div class="kpi-value">{{ compostKg.toFixed(0) }}<span class="kpi-unit">kg</span></div>
    <div class="kpi-sub">Avg {{ avgConversion }}% conversion rate</div>
  </div>
  <div class="kpi-card" style="--kpi-accent:#D97706; --kpi-icon-bg:#FEF3C7">
    <div class="kpi-icon"><mat-icon>savings</mat-icon></div>
    <div class="kpi-label">Cost per t CO₂e avoided</div>
    <div class="kpi-value">₹{{ costPerTonne.toFixed(0) }}</div>
    <div class="kpi-sub">Carbon credit benchmark</div>
  </div>
</div>

<!-- Charts -->
<div class="grid-2 mb-6">
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>bar_chart</mat-icon> Monthly efficiency & energy</div></div>
    <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:220px;"><canvas #roiChart></canvas></div></div>
  </div>
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>donut_large</mat-icon> Mode distribution</div></div>
    <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:220px;"><canvas #modeChart></canvas></div></div>
  </div>
</div>

<!-- Fleet benchmark -->
<div class="sc-card">
  <div class="sc-card-header"><div class="sc-card-title"><mat-icon>leaderboard</mat-icon> Fleet benchmark</div></div>
  <div style="overflow-x:auto;">
    <table class="sc-table">
      <thead><tr><th>Machine</th><th>Batches</th><th>Avg conversion</th><th>kWh/batch</th><th>CO₂e avoided (t)</th><th>Energy cost ₹</th><th>Efficiency</th></tr></thead>
      <tbody>
        <tr *ngFor="let m of fleetBenchmark">
          <td style="font-weight:500;">{{ m.machineId }}</td>
          <td>{{ m.batchCount }}</td>
          <td><div style="display:flex;align-items:center;gap:6px;"><div style="width:60px;height:4px;background:var(--content-bg-deep);border-radius:2px;"><div [style.width.%]="m.conversionRate" style="height:100%;background:var(--viz-material);border-radius:2px;"></div></div>{{ m.conversionRate }}%</div></td>
          <td class="td-mono">{{ m.kwhPerBatch | number:'1.1-1' }}</td>
          <td class="td-mono">{{ m.carbonAvoided | number:'1.1-1' }}</td>
          <td class="td-mono">₹{{ m.energyCost | number:'1.0-0' }}</td>
          <td><span class="status-badge" [ngClass]="m.efficiency >= 80 ? 'online' : 'warning'">{{ m.efficiency }}/100</span></td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
  `,
})
export class BiComponent implements OnInit, OnDestroy, AfterViewInit {
  private destroy$ = new Subject<void>();
  @ViewChild('roiChart') roiRef!: ElementRef;
  @ViewChild('modeChart') modeRef!: ElementRef;
  private charts: Chart[] = [];

  tariff = 7.0;
  machineCount = 4; batches = 18;
  wasteKg = 14400; totalKwh = 396;
  get scope2() { return this.totalKwh * 0.71; }
  get landfillAvoided() { return this.wasteKg * 0.18 * 25; }
  get energyCost() { return this.totalKwh * this.tariff; }
  get compostKg() { return this.wasteKg * 0.45; }
  avgConversion = 45;
  get costPerTonne() { return this.energyCost / ((this.landfillAvoided - this.scope2) / 1000); }

  fleetBenchmark = [
    { machineId:'CM-042', batchCount:19, conversionRate:47, kwhPerBatch:22, carbonAvoided:15.9, energyCost:1848, efficiency:89 },
    { machineId:'CM-041', batchCount:17, conversionRate:44, kwhPerBatch:24, carbonAvoided:14.2, energyCost:2016, efficiency:82 },
    { machineId:'CM-043', batchCount:18, conversionRate:46, kwhPerBatch:21, carbonAvoided:15.3, energyCost:1764, efficiency:87 },
    { machineId:'CM-038', batchCount:16, conversionRate:42, kwhPerBatch:26, carbonAvoided:13.5, energyCost:2184, efficiency:78 },
  ];

  constructor(private machineService: MachineService) {}
  ngOnInit(): void {}
  ngAfterViewInit(): void { setTimeout(() => this.buildCharts(), 200); }

  recalc(): void { /* reactive via getter */ }

  buildCharts(): void {
    this.charts.forEach(c => c.destroy()); this.charts = [];
    const months = ['Jan','Feb','Mar','Apr','May','Jun'];
    if (this.roiRef) {
      this.charts.push(new Chart(this.roiRef.nativeElement, {
        type:'bar',
        data:{ labels: months, datasets:[
          { label:'Efficiency (%)', data:[82,84,86,85,87,89], backgroundColor:'rgba(0,184,169,.25)', borderColor:'#00B8A9', borderWidth:1.5, borderRadius:3, yAxisID:'y' },
          { label:'Energy (kWh)', data:[380,390,395,388,396,401], type:'line' as any, borderColor:'#8338EC', borderWidth:2, pointRadius:2, tension:.4, yAxisID:'y2' }
        ]},
        options:{ responsive:true, maintainAspectRatio:false, plugins:{legend:{labels:{font:{size:10}}}}, scales:{
          x:{ticks:{font:{size:10},color:'#8B949E'}},
          y:{position:'left',ticks:{font:{size:10},color:'#8B949E'},grid:{color:'rgba(0,0,0,.04)'}},
          y2:{position:'right',ticks:{font:{size:10},color:'#8B949E'},grid:{drawOnChartArea:false}}
        }}
      }));
    }
    if (this.modeRef) {
      this.charts.push(new Chart(this.modeRef.nativeElement, {
        type:'doughnut',
        data:{ labels:['Composting','Power save','Feeding','Idle'], datasets:[{ data:[62,22,10,6], backgroundColor:['#00B8A9','#F57C00','#2E7D32','#9CA3AF'], borderWidth:0 }]},
        options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{ position:'right', labels:{ font:{size:11}, padding:12 } } }, cutout:'65%' }
      }));
    }
  }

  ngOnDestroy(): void { this.charts.forEach(c => c.destroy()); this.destroy$.next(); }
}

// ─── Predictive Maintenance ──────────────────────────────────────────────────
// frontend/src/app/modules/predictive/predictive.component.ts
@Component({
  selector: 'app-predictive',
  template: `
<div class="page-header">
  <div><div class="page-title">Predictive Maintenance</div><div class="page-subtitle">Component health, anomaly detection & maintenance schedule</div></div>
</div>

<div class="grid-2 mb-6">
  <!-- Health index panel -->
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>favorite</mat-icon> Component health index</div></div>
    <div class="sc-card-body">
      <div *ngFor="let c of components" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:13px;">
            <mat-icon style="font-size:16px;width:16px;height:16px;" [style.color]="getHealthColor(c.health)">{{ c.icon }}</mat-icon>
            {{ c.name }}
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="status-badge" [ngClass]="getHealthBadge(c.health)">{{ c.health }}%</span>
            <span *ngIf="c.daysToService" class="text-xs text-tertiary">~{{ c.daysToService }}d</span>
          </div>
        </div>
        <div class="kpi-bar" style="height:6px;">
          <div class="kpi-bar-fill" [style.background]="getHealthColor(c.health)" [style.width.%]="c.health"></div>
        </div>
        <div *ngIf="c.alert" style="font-size:11px;color:var(--warning-light);margin-top:3px;">⚠ {{ c.alert }}</div>
      </div>
    </div>
  </div>

  <!-- Maintenance schedule -->
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>event</mat-icon> Maintenance forecast</div></div>
    <div class="sc-card-body" style="padding:0;">
      <div *ngFor="let m of maintenanceForecast" style="padding:12px 16px;border-bottom:1px solid var(--card-border);">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-size:13px;font-weight:500;">{{ m.task }}</div>
            <div class="text-xs text-tertiary">{{ m.component }} · {{ m.machineId }}</div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <span class="alarm-badge" [ngClass]="m.urgency">{{ m.daysLeft }}d</span>
            <div class="text-xs text-tertiary mt-4">{{ m.confidence }}% confidence</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Auto-reverse anomaly chart -->
<div class="sc-card mb-6">
  <div class="sc-card-header">
    <div class="sc-card-title"><mat-icon>monitor_heart</mat-icon> Auto-reverse frequency — leading indicator (last 7 days)</div>
    <div class="text-xs text-tertiary">Elevated frequency → bearing/blade wear</div>
  </div>
  <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:180px;"><canvas #anomalyChart></canvas></div></div>
</div>
  `,
})
export class PredictiveComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('anomalyChart') anomalyRef!: ElementRef;
  private charts: Chart[] = [];

  components = [
    { name:'Agitator assembly', icon:'autorenew', health:92, daysToService:null, alert:'' },
    { name:'Shredder blades',   icon:'rotate_right', health:61, daysToService:14, alert:'Auto-reverse trips elevated — inspect blades' },
    { name:'Heater array',      icon:'whatshot', health:84, daysToService:null, alert:'' },
    { name:'Blower motor',      icon:'air', health:88, daysToService:null, alert:'' },
    { name:'Scrubber pump',     icon:'water', health:71, daysToService:28, alert:'Vibration signature trending upward' },
    { name:'Bin lifter',        icon:'upgrade', health:95, daysToService:null, alert:'' },
  ];

  maintenanceForecast = [
    { task:'Inspect & replace shredder blades', component:'Shredder', machineId:'CM-042', daysLeft:12, urgency:'warning', confidence:78 },
    { task:'Scrubber pump bearing check',       component:'Scrubber', machineId:'CM-041', daysLeft:28, urgency:'info', confidence:65 },
    { task:'Agitator gearbox oil change',       component:'Agitator', machineId:'CM-043', daysLeft:45, urgency:'info', confidence:72 },
    { task:'Heater element resistance test',    component:'Heaters',  machineId:'CM-038', daysLeft:60, urgency:'info', confidence:55 },
  ];

  ngOnInit(): void {}
  ngAfterViewInit(): void { setTimeout(() => this.buildCharts(), 200); }

  buildCharts(): void {
    const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const machines = [
      { label:'CM-042', data:[3,5,7,12,18,22,19], color:'#E76F51' },
      { label:'CM-041', data:[2,3,4,5,6,7,5], color:'#457B9D' },
      { label:'CM-043', data:[4,4,5,6,5,7,6], color:'#00B8A9' },
    ];
    if (this.anomalyRef) {
      this.charts.push(new Chart(this.anomalyRef.nativeElement, {
        type:'bar',
        data:{ labels:days, datasets: machines.map(m => ({ label:m.label, data:m.data, backgroundColor:`${m.color}40`, borderColor:m.color, borderWidth:1.5, borderRadius:3 }))},
        options:{ responsive:true, maintainAspectRatio:false, plugins:{legend:{labels:{font:{size:11}}}}, scales:{
          x:{ticks:{font:{size:10},color:'#8B949E'}},
          y:{ticks:{font:{size:10},color:'#8B949E'},grid:{color:'rgba(0,0,0,.04)'}}
        }}
      }));
    }
  }

  getHealthColor(h: number): string { return h >= 80 ? '#1A7F37' : h >= 60 ? '#D97706' : '#CF222E'; }
  getHealthBadge(h: number): string { return h >= 80 ? 'online' : h >= 60 ? 'warning' : 'offline'; }
  ngOnDestroy(): void { this.charts.forEach(c => c.destroy()); }
}

// ─── AI Insights ─────────────────────────────────────────────────────────────
@Component({
  selector: 'app-ai',
  template: `
<div class="page-header">
  <div><div class="page-title">AI Insights</div><div class="page-subtitle">Rule-based + ML recommendations across fleet</div></div>
  <div class="page-actions">
    <mat-select [(ngModel)]="selectedMachineId" (ngModelChange)="load()" style="width:150px;font-size:13px;">
      <mat-option *ngFor="let m of machineIds" [value]="m">{{ m }}</mat-option>
    </mat-select>
    <button mat-stroked-button (click)="load()"><mat-icon>refresh</mat-icon> Refresh</button>
  </div>
</div>

<!-- Summary -->
<div class="grid-4 mb-6" *ngIf="summary">
  <div class="kpi-card" style="--kpi-accent:var(--brand-primary)"><div class="kpi-label">Insights found</div><div class="kpi-value">{{ summary.totalInsights }}</div></div>
  <div class="kpi-card" style="--kpi-accent:var(--viz-energy)"><div class="kpi-label">Energy savings</div><div class="kpi-value">{{ summary.totalSavingsKwh }}<span class="kpi-unit">kWh/batch</span></div></div>
  <div class="kpi-card" style="--kpi-accent:var(--status-online)"><div class="kpi-label">Cost savings</div><div class="kpi-value">₹{{ summary.totalSavingsRs }}<span class="kpi-unit">/batch</span></div></div>
  <div class="kpi-card" style="--kpi-accent:var(--viz-carbon)"><div class="kpi-label">CO₂ saved</div><div class="kpi-value">{{ summary.totalCo2Saved }}<span class="kpi-unit">kg/batch</span></div></div>
</div>

<!-- Insight cards -->
<div style="display:flex;flex-direction:column;gap:12px;">
  <div *ngFor="let ins of insights" class="sc-card" style="border-left:3px solid {{ getSeverityColor(ins.severity) }};">
    <div class="sc-card-body">
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <div [ngClass]="['alarm-badge', ins.severity]" style="flex-shrink:0;margin-top:2px;">{{ ins.type }}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:14px;font-weight:600;margin-bottom:3px;">{{ ins.title }}</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">{{ ins.description }}</div>
          <div style="background:var(--content-bg);border-radius:6px;padding:8px 12px;font-size:12px;">
            <span style="font-weight:500;color:var(--brand-primary);">Recommendation: </span>{{ ins.recommendation }}
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-size:11px;color:var(--text-tertiary);">Confidence</div>
          <div style="font-size:20px;font-weight:600;color:var(--brand-primary);">{{ ins.confidence }}%</div>
          <div *ngIf="ins.savingsKwh > 0" style="font-size:11px;margin-top:4px;">
            <span style="color:var(--status-online);">↓ {{ ins.savingsKwh }} kWh</span><br>
            <span style="color:var(--status-online);">₹{{ ins.savingsRs }}/batch</span>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div class="empty-state" *ngIf="insights.length === 0 && !loading">
    <mat-icon style="color:var(--status-online)">psychology</mat-icon>
    <div class="empty-title">All clear — no active insights</div>
    <div class="empty-sub">Machine is running optimally</div>
  </div>
</div>
  `,
})
export class AiComponent implements OnInit {
  machineIds = ['CM-042','CM-041','CM-043','CM-038'];
  selectedMachineId = 'CM-042';
  insights: any[] = [];
  summary: any = null;
  loading = false;

  constructor(private machineService: MachineService) {}
  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.machineService.getAIInsights(this.selectedMachineId).subscribe(r => {
      this.insights = r.insights;
      this.summary = r.summary;
      this.loading = false;
    });
  }

  getSeverityColor(s: string): string {
    return { critical:'var(--critical)', warning:'var(--warning-light)', info:'var(--status-info)' }[s] || '#ccc';
  }
}

// ─── Map component ────────────────────────────────────────────────────────────
@Component({
  selector: 'app-map',
  template: `
<div class="page-header">
  <div><div class="page-title">Location Map</div><div class="page-subtitle">{{ machines.length }} machines · Real-time locations</div></div>
</div>
<div class="sc-card" style="overflow:hidden;">
  <div id="machineMap" style="height:calc(100vh - 220px); width:100%; border-radius:var(--card-radius); background:var(--content-bg-deep);">
    <!-- Map renders here via Leaflet / Google Maps -->
    <div style="display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column;gap:12px;color:var(--text-tertiary);">
      <mat-icon style="font-size:48px;width:48px;height:48px;">map</mat-icon>
      <div style="font-size:13px;font-weight:500;">Map requires Google Maps API key</div>
      <div style="font-size:12px;">Set GOOGLE_MAPS_KEY in environment.ts to enable</div>
      <div style="margin-top:16px;display:flex;flex-direction:column;gap:8px;width:320px;">
        <div *ngFor="let m of machines" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:white;border-radius:8px;border:1px solid var(--card-border);">
          <div>
            <div style="font-size:13px;font-weight:500;">{{ m.name }}</div>
            <div class="text-xs text-tertiary">{{ m.location?.lat?.toFixed(4) }}, {{ m.location?.lng?.toFixed(4) }}</div>
          </div>
          <span class="status-badge" [ngClass]="m.status">{{ m.status }}</span>
        </div>
      </div>
    </div>
  </div>
</div>
  `,
})
export class MapComponent implements OnInit {
  machines: any[] = [];
  constructor(private machineService: MachineService) {}
  ngOnInit(): void {
    this.machineService.getMachines({ limit: 100 }).subscribe(r => this.machines = r.data);
  }
}

// ─── Reports ─────────────────────────────────────────────────────────────────
@Component({
  selector: 'app-reports',
  template: `
<div class="page-header">
  <div><div class="page-title">Reports</div><div class="page-subtitle">Generate, schedule & export operational reports</div></div>
</div>
<div class="grid-2">
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>description</mat-icon> Generate report</div></div>
    <div class="sc-card-body">
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div>
          <div style="font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text-secondary);">Machine</div>
          <mat-select [(ngModel)]="reportConfig.machineId" style="width:100%;font-size:13px;">
            <mat-option *ngFor="let m of machineIds" [value]="m">{{ m }}</mat-option>
          </mat-select>
        </div>
        <div>
          <div style="font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text-secondary);">Report type</div>
          <div class="filter-chips" style="flex-wrap:wrap;">
            <div *ngFor="let t of reportTypes" class="filter-chip" [class.active]="reportConfig.type===t.id" (click)="reportConfig.type=t.id">{{ t.label }}</div>
          </div>
        </div>
        <div>
          <div style="font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text-secondary);">Date range</div>
          <div style="display:flex;gap:8px;">
            <input type="date" [(ngModel)]="reportConfig.from" style="flex:1;padding:6px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
            <input type="date" [(ngModel)]="reportConfig.to" style="flex:1;padding:6px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
          </div>
        </div>
        <button mat-raised-button color="primary" (click)="generate()" style="width:100%;">
          <mat-icon>download</mat-icon> Generate & download
        </button>
      </div>
    </div>
  </div>
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>schedule</mat-icon> Scheduled reports</div></div>
    <div class="sc-card-body" style="padding:0;">
      <div *ngFor="let s of scheduled" style="padding:12px 16px;border-bottom:1px solid var(--card-border);">
        <div style="font-size:13px;font-weight:500;">{{ s.name }}</div>
        <div class="text-xs text-tertiary">{{ s.frequency }} · {{ s.recipient }}</div>
        <div class="text-xs text-tertiary">Next: {{ s.next }}</div>
      </div>
    </div>
  </div>
</div>
  `,
})
export class ReportsComponent implements OnInit {
  machineIds = ['CM-042','CM-041','CM-043','CM-038'];
  reportConfig: any = { machineId:'CM-042', type:'daily', from:'', to:'' };
  reportTypes = [
    {id:'daily',label:'Daily summary'},{id:'batch',label:'Batch report'},
    {id:'energy',label:'Energy report'},{id:'carbon',label:'Carbon / ESG'},
    {id:'alarm',label:'Alarm log'},{id:'maintenance',label:'Maintenance'}
  ];
  scheduled = [
    { name:'Daily fleet summary', frequency:'Daily 06:00', recipient:'ops@company.com', next:'Tomorrow 06:00' },
    { name:'Monthly ESG report', frequency:'1st of month', recipient:'esg@company.com', next:'1 Jul 2026' },
    { name:'Weekly alarm digest', frequency:'Every Monday', recipient:'manager@company.com', next:'29 Jun 2026' },
  ];

  constructor(private machineService: MachineService) {}
  ngOnInit(): void {}

  generate(): void {
    this.machineService.generateReport(this.reportConfig).subscribe(r => {
      const data = JSON.stringify(r.summary, null, 2);
      const blob = new Blob([data], { type:'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `report-${this.reportConfig.machineId}-${this.reportConfig.type}.json`;
      a.click();
    });
  }
}

// ─── Gateway component ────────────────────────────────────────────────────────
@Component({
  selector: 'app-gateway',
  template: `
<div class="page-header">
  <div><div class="page-title">IoT Gateway</div><div class="page-subtitle">Connectivity, protocol config & device management</div></div>
</div>
<div class="grid-2 mb-4">
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>router</mat-icon> Active gateways</div></div>
    <div class="sc-card-body" style="padding:0;">
      <div *ngFor="let gw of gateways" style="padding:12px 16px;border-bottom:1px solid var(--card-border);">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div style="font-size:13px;font-weight:500;">{{ gw.id }}</div>
            <div class="text-xs text-tertiary">{{ gw.protocol }} · {{ gw.machines }} machines · {{ gw.ip }}</div>
          </div>
          <span class="status-badge" [ngClass]="gw.status">{{ gw.status }}</span>
        </div>
      </div>
    </div>
  </div>
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>cable</mat-icon> Ingest endpoints</div></div>
    <div class="sc-card-body">
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div *ngFor="let ep of endpoints" style="background:var(--content-bg);padding:10px 12px;border-radius:6px;">
          <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:3px;">{{ ep.label }}</div>
          <div class="td-mono" style="font-size:12px;word-break:break-all;">{{ ep.url }}</div>
        </div>
      </div>
    </div>
  </div>
</div>
<div class="sc-card">
  <div class="sc-card-header"><div class="sc-card-title"><mat-icon>terminal</mat-icon> Live gateway log</div></div>
  <div style="background:#0D1117;padding:16px;border-radius:0 0 var(--card-radius) var(--card-radius);font-family:var(--font-mono);font-size:12px;color:#8B949E;height:200px;overflow-y:auto;">
    <div *ngFor="let log of gatewayLogs" [style.color]="log.color">{{ log.ts }} {{ log.msg }}</div>
  </div>
</div>
  `,
})
export class GatewayComponent implements OnInit {
  gateways = [
    { id:'GW-SITE-01', protocol:'4G/TCP', machines:2, ip:'192.168.1.100', status:'online' },
    { id:'GW-SITE-02', protocol:'4G/TCP', machines:2, ip:'192.168.1.101', status:'online' },
  ];
  endpoints = [
    { label:'Telemetry ingest (POST)', url:'POST /api/machines/:machineId/telemetry' },
    { label:'WebSocket live feed', url:'ws://server:3000/ws' },
    { label:'Health check', url:'GET /api/health' },
  ];
  gatewayLogs = [
    { ts:'[14:22:01]', msg:'CM-042 → telemetry received (52 params) ✓', color:'#8B949E' },
    { ts:'[14:22:05]', msg:'CM-041 → telemetry received ✓', color:'#8B949E' },
    { ts:'[14:22:06]', msg:'CM-042 → ALARM: Internal temp 71.2°C > 70°C threshold', color:'#F59E0B' },
    { ts:'[14:22:10]', msg:'CM-043 → telemetry received ✓', color:'#8B949E' },
    { ts:'[14:22:14]', msg:'CM-038 → telemetry received ✓', color:'#8B949E' },
    { ts:'[14:22:15]', msg:'WS → 3 clients notified of CM-042 alarm', color:'#60A5FA' },
  ];
  ngOnInit(): void {}
}

// ─── License Management ───────────────────────────────────────────────────────
@Component({
  selector: 'app-licensing',
  template: `
<div class="page-header">
  <div><div class="page-title">License Management</div><div class="page-subtitle">Subscription tiers, features & machine activation</div></div>
  <div class="page-actions">
    <button mat-raised-button color="primary" (click)="showActivate=true"><mat-icon>vpn_key</mat-icon> Activate license</button>
  </div>
</div>

<div *ngIf="showActivate" style="background:var(--card-bg);border:1px solid var(--card-border);border-radius:var(--card-radius);padding:20px;margin-bottom:16px;display:flex;gap:12px;align-items:flex-end;">
  <div style="flex:1;">
    <div style="font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text-secondary);">License key</div>
    <input type="text" [(ngModel)]="activateKey" placeholder="SYL-XXXX-XXXX-XXXX" style="width:100%;padding:8px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
  </div>
  <button mat-raised-button color="primary" (click)="activate()">Activate</button>
  <button mat-stroked-button (click)="showActivate=false">Cancel</button>
</div>

<div class="grid-3 mb-6">
  <div *ngFor="let tier of tiers" class="sc-card" [style.border]="tier.active ? '2px solid var(--brand-primary)' : '1px solid var(--card-border)'">
    <div class="sc-card-body">
      <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;color:var(--text-tertiary);margin-bottom:4px;">{{ tier.type }}</div>
      <div style="font-size:24px;font-weight:600;margin-bottom:4px;">{{ tier.price }}</div>
      <div class="text-xs text-tertiary" style="margin-bottom:16px;">per machine/month</div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:16px;">
        <div *ngFor="let f of tier.features" style="display:flex;align-items:center;gap:6px;font-size:12px;">
          <mat-icon style="font-size:14px;width:14px;height:14px;" [style.color]="f.included ? 'var(--status-online)' : 'var(--text-tertiary)'">{{ f.included ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon>
          {{ f.label }}
        </div>
      </div>
      <span class="status-badge" [ngClass]="tier.active ? 'online' : 'offline'">{{ tier.active ? 'Current plan' : 'Upgrade' }}</span>
    </div>
  </div>
</div>

<div class="sc-card">
  <div class="sc-card-header"><div class="sc-card-title"><mat-icon>verified</mat-icon> License details</div></div>
  <div class="sc-card-body">
    <div class="grid-4">
      <div><div class="text-xs text-tertiary">License type</div><div style="font-size:14px;font-weight:500;margin-top:3px;">Professional</div></div>
      <div><div class="text-xs text-tertiary">Max machines</div><div style="font-size:14px;font-weight:500;margin-top:3px;">25</div></div>
      <div><div class="text-xs text-tertiary">Valid until</div><div style="font-size:14px;font-weight:500;margin-top:3px;">31 Dec 2026</div></div>
      <div><div class="text-xs text-tertiary">Activated machines</div><div style="font-size:14px;font-weight:500;margin-top:3px;">4 / 25</div></div>
    </div>
  </div>
</div>
  `,
})
export class LicensingComponent implements OnInit {
  showActivate = false;
  activateKey = '';
  tiers = [
    { type:'Basic', price:'₹999', active:false, features:[
      {label:'Up to 5 machines',included:true},{label:'Live monitoring',included:true},{label:'Analytics',included:true},
      {label:'Predictive maintenance',included:false},{label:'AI insights',included:false},{label:'API access',included:false}
    ]},
    { type:'Professional', price:'₹2,499', active:true, features:[
      {label:'Up to 25 machines',included:true},{label:'Live monitoring',included:true},{label:'Analytics',included:true},
      {label:'Predictive maintenance',included:true},{label:'AI insights',included:true},{label:'API access',included:false}
    ]},
    { type:'Enterprise', price:'Custom', active:false, features:[
      {label:'Unlimited machines',included:true},{label:'Live monitoring',included:true},{label:'Analytics',included:true},
      {label:'Predictive maintenance',included:true},{label:'AI insights',included:true},{label:'API access',included:true}
    ]},
  ];

  constructor(private machineService: MachineService) {}
  ngOnInit(): void {}
  activate(): void {
    this.machineService.activateLicense(this.activateKey).subscribe(() => { this.showActivate = false; this.activateKey = ''; });
  }
}

// ─── Login ────────────────────────────────────────────────────────────────────
@Component({
  selector: 'app-login',
  template: `
<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--content-bg);">
  <div style="width:380px;">
    <div style="text-align:center;margin-bottom:32px;">
      <div style="width:48px;height:48px;background:var(--brand-primary);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;color:white;margin:0 auto 12px;">S</div>
      <div style="font-size:22px;font-weight:600;letter-spacing:-.3px;">sylCloud CompostIQ</div>
      <div style="font-size:13px;color:var(--text-secondary);margin-top:4px;">Sign in to your account</div>
    </div>
    <div class="sc-card">
      <div class="sc-card-body">
        <div *ngIf="error" style="background:var(--status-offline-bg);color:var(--status-offline);padding:10px 12px;border-radius:6px;font-size:13px;margin-bottom:16px;">{{ error }}</div>
        <form (ngSubmit)="login()" style="display:flex;flex-direction:column;gap:16px;">
          <div>
            <div style="font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text-secondary);">Email address</div>
            <input type="email" [(ngModel)]="email" name="email" placeholder="admin@sylcloud.com"
              style="width:100%;padding:9px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
          </div>
          <div>
            <div style="font-size:12px;font-weight:500;margin-bottom:6px;color:var(--text-secondary);">Password</div>
            <input type="password" [(ngModel)]="password" name="password" placeholder="••••••••"
              style="width:100%;padding:9px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
          </div>
          <button type="submit" mat-raised-button color="primary" style="width:100%;padding:10px;" [disabled]="loading">
            {{ loading ? 'Signing in...' : 'Sign in' }}
          </button>
        </form>
        <div style="text-align:center;margin-top:16px;font-size:12px;color:var(--text-tertiary);">
          Demo: admin@sylcloud.com / admin123
        </div>
      </div>
    </div>
  </div>
</div>
  `,
})
export class LoginComponent {
  email = '';
  password = '';
  loading = false;
  error = '';
  showPassword = false;

  constructor(
    private router: Router,
    private api: ApiService
  ) {}

  login(): void {
    if (!this.email || !this.password) {
      this.error = 'Email and password are required.';
      return;
    }
    this.loading = true;
    this.error = '';
    this.api.post<{ token: string; user: any }>('/auth/login', {
      email: this.email,
      password: this.password
    }).subscribe({
      next: (res: any) => {
        if (res.success) {
          localStorage.setItem('sc_token', res.token);
          localStorage.setItem('sc_user', JSON.stringify(res.user));
          this.router.navigate(['/dashboard']);
        } else {
          this.error = res.message || 'Login failed';
          this.loading = false;
        }
      },
      error: (err) => {
        this.error = err?.error?.message || 'Invalid credentials. Please try again.';
        this.loading = false;
      }
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') this.login();
  }
}

// needed imports for decorators
import { OnInit as OI2, AfterViewInit as AV2, OnDestroy as OD2 } from '@angular/core';

// ─── Users Management Component ───────────────────────────────────────────────
import { Router } from '@angular/router';
import { Component as UC, OnInit as UOI } from '@angular/core';
import { ApiService as UApi } from '../core/services/core.services';

@UC({
  selector: 'app-users',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">User Management</div>
    <div class="page-subtitle">{{ users.length }} users across {{ orgCount }} organization(s)</div>
  </div>
  <div class="page-actions">
    <button mat-raised-button color="primary" (click)="showInvite=true">
      <mat-icon>person_add</mat-icon> Invite user
    </button>
  </div>
</div>

<!-- Invite panel -->
<div *ngIf="showInvite" style="background:var(--card-bg);border:1px solid var(--card-border);border-radius:var(--card-radius);padding:20px;margin-bottom:20px;">
  <div style="font-size:14px;font-weight:600;margin-bottom:14px;">Invite new user</div>
  <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr auto;gap:10px;align-items:end;">
    <div>
      <div style="font-size:12px;font-weight:500;margin-bottom:5px;color:var(--text-secondary);">Full name</div>
      <input [(ngModel)]="invite.name" placeholder="Rahul Sharma" style="width:100%;padding:7px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
    </div>
    <div>
      <div style="font-size:12px;font-weight:500;margin-bottom:5px;color:var(--text-secondary);">Email address</div>
      <input [(ngModel)]="invite.email" type="email" placeholder="user@company.com" style="width:100%;padding:7px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
    </div>
    <div>
      <div style="font-size:12px;font-weight:500;margin-bottom:5px;color:var(--text-secondary);">Role</div>
      <select [(ngModel)]="invite.role" style="width:100%;padding:7px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
        <option value="admin">Admin</option>
        <option value="operator">Operator</option>
        <option value="viewer">Viewer</option>
      </select>
    </div>
    <div>
      <div style="font-size:12px;font-weight:500;margin-bottom:5px;color:var(--text-secondary);">Assign machines</div>
      <input [(ngModel)]="invite.machines" placeholder="CM-042, CM-041" style="width:100%;padding:7px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;">
    </div>
    <div style="display:flex;gap:6px;">
      <button mat-raised-button color="primary" (click)="createUser()">Create</button>
      <button mat-stroked-button (click)="showInvite=false">Cancel</button>
    </div>
  </div>
</div>

<!-- Filter + search -->
<div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap;">
  <div class="filter-chips">
    <div class="filter-chip" [class.active]="roleFilter===''" (click)="roleFilter=''">All roles</div>
    <div class="filter-chip" [class.active]="roleFilter==='superadmin'" (click)="roleFilter='superadmin'">Superadmin</div>
    <div class="filter-chip" [class.active]="roleFilter==='admin'" (click)="roleFilter='admin'">Admin</div>
    <div class="filter-chip" [class.active]="roleFilter==='operator'" (click)="roleFilter='operator'">Operator</div>
    <div class="filter-chip" [class.active]="roleFilter==='viewer'" (click)="roleFilter='viewer'">Viewer</div>
  </div>
  <input [(ngModel)]="searchText" placeholder="Search by name or email…"
    style="padding:6px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:12px;width:220px;margin-left:auto;">
</div>

<!-- Users table -->
<div class="sc-card">
  <div style="overflow-x:auto;">
    <table class="sc-table">
      <thead>
        <tr>
          <th>User</th><th>Email</th><th>Role</th><th>Organization</th>
          <th>Assigned machines</th><th>Last login</th><th>Status</th>
          <th style="width:100px;">Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr *ngFor="let u of filteredUsers">
          <td>
            <div style="display:flex;align-items:center;gap:10px;">
              <div style="width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;color:white;flex-shrink:0;"
                [style.background]="getRoleColor(u.role)">
                {{ u.name.charAt(0).toUpperCase() }}
              </div>
              <div>
                <div style="font-weight:500;font-size:13px;">{{ u.name }}</div>
                <div class="text-xs text-tertiary">UID: {{ u._id.slice(-6) }}</div>
              </div>
            </div>
          </td>
          <td>{{ u.email }}</td>
          <td>
            <span class="status-badge" [ngClass]="getRoleBadge(u.role)">{{ u.role | titlecase }}</span>
          </td>
          <td>{{ u.organization?.name || '—' }}</td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:4px;max-width:200px;">
              <span *ngFor="let m of u.assignedMachines.slice(0,4)"
                style="font-size:10px;font-weight:600;background:var(--content-bg-deep);padding:1px 6px;border-radius:4px;font-family:var(--font-mono);">{{ m }}</span>
              <span *ngIf="u.assignedMachines.length>4" style="font-size:10px;color:var(--text-tertiary);">+{{ u.assignedMachines.length-4 }}</span>
              <span *ngIf="u.assignedMachines.length===0" class="text-xs text-tertiary">All (admin)</span>
            </div>
          </td>
          <td class="text-xs text-tertiary">{{ u.lastLogin ? (u.lastLogin | date:'dd/MM/yy HH:mm') : 'Never' }}</td>
          <td>
            <span class="status-badge" [ngClass]="u.isActive?'online':'offline'">{{ u.isActive ? 'Active' : 'Inactive' }}</span>
          </td>
          <td>
            <div style="display:flex;gap:4px;">
              <button mat-icon-button (click)="editUser(u)" matTooltip="Edit" style="width:28px;height:28px;">
                <mat-icon style="font-size:15px;width:15px;height:15px;">edit</mat-icon>
              </button>
              <button mat-icon-button (click)="toggleActive(u)" [matTooltip]="u.isActive?'Deactivate':'Activate'" style="width:28px;height:28px;">
                <mat-icon style="font-size:15px;width:15px;height:15px;" [style.color]="u.isActive?'var(--critical)':'var(--status-online)'">
                  {{ u.isActive ? 'person_off' : 'person' }}
                </mat-icon>
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="empty-state" *ngIf="filteredUsers.length===0">
      <mat-icon>people</mat-icon>
      <div class="empty-title">No users found</div>
    </div>
  </div>
</div>

<!-- Role legend -->
<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:16px;padding:12px 16px;background:var(--card-bg);border:1px solid var(--card-border);border-radius:var(--card-radius);">
  <div style="font-size:11px;font-weight:600;color:var(--text-secondary);align-self:center;text-transform:uppercase;letter-spacing:.4px;">Role permissions:</div>
  <div *ngFor="let r of roleDefs" style="font-size:12px;display:flex;align-items:center;gap:6px;">
    <span class="status-badge" [ngClass]="r.badge" style="flex-shrink:0;">{{ r.label }}</span>
    <span class="text-tertiary">{{ r.desc }}</span>
  </div>
</div>
  `,
})
export class UsersManagementComponent implements UOI {
  users: any[] = [];
  roleFilter = '';
  searchText = '';
  showInvite = false;
  invite: any = { name:'', email:'', role:'operator', machines:'' };

  roleDefs = [
    { label:'Superadmin', badge:'maintenance', desc:'Full platform access across all orgs' },
    { label:'Admin',     badge:'info',         desc:'Full org access, user & config management' },
    { label:'Operator',  badge:'composting',   desc:'Assigned machines, remote control' },
    { label:'Viewer',    badge:'online',       desc:'Read-only access to assigned machines' },
  ];

  get orgCount(): number { return new Set(this.users.map(u => u.organization?._id)).size; }

  get filteredUsers(): any[] {
    return this.users.filter(u => {
      const matchRole = !this.roleFilter || u.role === this.roleFilter;
      const matchSearch = !this.searchText || u.name.toLowerCase().includes(this.searchText.toLowerCase()) || u.email.toLowerCase().includes(this.searchText.toLowerCase());
      return matchRole && matchSearch;
    });
  }

  constructor(private api: UApi) {}

  ngOnInit(): void {
    this.api.get<any[]>('/users').subscribe((r: any) => this.users = r.data || []);
  }

  createUser(): void {
    const payload = {
      name: this.invite.name,
      email: this.invite.email,
      password: 'Welcome@123',
      role: this.invite.role,
      assignedMachines: this.invite.machines ? this.invite.machines.split(',').map((m: string) => m.trim()) : []
    };
    this.api.post('/auth/register', payload).subscribe({
      next: () => { this.showInvite = false; this.invite = { name:'', email:'', role:'operator', machines:'' }; this.ngOnInit(); },
      error: (e) => alert(e.error?.message || 'Failed to create user')
    });
  }

  editUser(u: any): void { /* open modal — extend as needed */ }

  toggleActive(u: any): void {
    this.api.put(`/users/${u._id}`, { isActive: !u.isActive }).subscribe({
      next: () => { u.isActive = !u.isActive; }
    });
  }

  getRoleColor(role: string): string {
    return { superadmin:'#8338EC', admin:'#0969DA', operator:'#00796B', viewer:'#6E7781' }[role] || '#8B949E';
  }

  getRoleBadge(role: string): string {
    return { superadmin:'maintenance', admin:'info', operator:'composting', viewer:'online' }[role] || '';
  }
}
