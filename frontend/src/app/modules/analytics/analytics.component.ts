// frontend/src/app/modules/analytics/analytics.component.ts
import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MachineService } from '../../core/services/machine.service';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

@Component({
  selector: 'app-analytics',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">Analytics</div>
    <div class="page-subtitle">Hourly trends, batch analysis, material flow</div>
  </div>
  <div class="page-actions">
    <mat-select [(ngModel)]="selectedMachineId" (ngModelChange)="onMachineChange()" style="width:160px; font-size:13px;">
      <mat-option value="CM-042">CM-042</mat-option>
      <mat-option value="CM-041">CM-041</mat-option>
      <mat-option value="CM-043">CM-043</mat-option>
      <mat-option value="CM-038">CM-038</mat-option>
    </mat-select>
    <div class="filter-chips">
      <div class="filter-chip" *ngFor="let p of periods" [class.active]="period===p.value" (click)="setPeriod(p.value)">{{ p.label }}</div>
    </div>
    <button mat-stroked-button (click)="exportCSV()"><mat-icon>download</mat-icon> Export</button>
  </div>
</div>

<!-- Statistics strip -->
<div class="grid-4 mb-4">
  <div class="kpi-card" style="--kpi-accent:#1A7F37">
    <div class="kpi-label">Run hours today</div>
    <div class="kpi-value">{{ kpis?.runHoursToday }}<span class="kpi-unit">hrs</span></div>
  </div>
  <div class="kpi-card" style="--kpi-accent:#00B8A9">
    <div class="kpi-label">Run hours this month</div>
    <div class="kpi-value">{{ kpis?.runHoursMonth }}<span class="kpi-unit">hrs</span></div>
  </div>
  <div class="kpi-card" style="--kpi-accent:#457B9D">
    <div class="kpi-label">Composting mode</div>
    <div class="kpi-value"><span class="status-badge" [ngClass]="kpis?.compostingMode ? 'composting' : 'offline'">{{ kpis?.compostingMode ? 'Active' : 'Inactive' }}</span></div>
  </div>
  <div class="kpi-card" style="--kpi-accent:#E76F51">
    <div class="kpi-label">Active alarms</div>
    <div class="kpi-value" [style.color]="kpis?.activeAlarms ? 'var(--critical)' : 'inherit'">{{ kpis?.activeAlarms }}</div>
  </div>
</div>

<!-- Tab navigation -->
<div class="filter-chips mb-4">
  <div class="filter-chip" [class.active]="activeTab==='trends'" (click)="activeTab='trends'">Trends</div>
  <div class="filter-chip" [class.active]="activeTab==='material'" (click)="activeTab='material'">Material flow</div>
  <div class="filter-chip" [class.active]="activeTab==='energy'" (click)="activeTab='energy'">Energy</div>
  <div class="filter-chip" [class.active]="activeTab==='runhours'" (click)="activeTab='runhours'">Run hours</div>
</div>

<!-- Trends tab -->
<ng-container *ngIf="activeTab==='trends'">
  <div class="sc-card mb-4">
    <div class="sc-card-header">
      <div class="sc-card-title"><mat-icon>show_chart</mat-icon> Temperature · Moisture · Material in tank — hourly</div>
      <div style="display:flex; gap:12px; font-size:11px; color:var(--text-secondary);">
        <span><span style="display:inline-block;width:12px;height:3px;background:var(--viz-temp);border-radius:2px;margin-right:4px;vertical-align:middle;"></span>Int. temp</span>
        <span><span style="display:inline-block;width:12px;height:3px;background:var(--viz-moisture);border-radius:2px;margin-right:4px;vertical-align:middle;border-top:2px dashed var(--viz-moisture);height:0;"></span>Moisture</span>
        <span><span style="display:inline-block;width:12px;height:3px;background:var(--viz-material);border-radius:2px;margin-right:4px;vertical-align:middle;"></span>Material in tank</span>
      </div>
    </div>
    <div class="sc-card-body" style="padding:16px;">
      <div class="chart-container" style="height:260px;">
        <canvas #trendChart></canvas>
      </div>
    </div>
  </div>
</ng-container>

<!-- Material flow tab -->
<ng-container *ngIf="activeTab==='material'">
  <div class="grid-2 mb-4">
    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>inventory</mat-icon> Material loaded per batch</div></div>
      <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:220px;"><canvas #loadedChart></canvas></div></div>
    </div>
    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>output</mat-icon> Material unloaded per batch</div></div>
      <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:220px;"><canvas #unloadedChart></canvas></div></div>
    </div>
  </div>
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>swap_vert</mat-icon> Batch conversion analysis</div></div>
    <div class="sc-card-body" style="padding:0; overflow-x:auto;">
      <table class="sc-table">
        <thead><tr><th>Batch</th><th>Loaded (kg)</th><th>Unloaded (kg)</th><th>Conversion</th><th>Energy (kWh)</th><th>Duration</th><th>Efficiency</th></tr></thead>
        <tbody>
          <tr *ngFor="let b of batches">
            <td class="td-mono">{{ b.batchId }}</td>
            <td class="td-mono">{{ b.loadedWeight | number:'1.0-0' }}</td>
            <td class="td-mono">{{ b.unloadedWeight | number:'1.0-0' }}</td>
            <td><div style="display:flex;align-items:center;gap:6px;">
              <div style="flex:1;height:4px;background:var(--content-bg-deep);border-radius:2px;min-width:60px;">
                <div style="height:100%;border-radius:2px;background:var(--viz-material);" [style.width.%]="b.conversionRate"></div>
              </div>
              <span class="td-mono">{{ b.conversionRate | number:'1.1-1' }}%</span>
            </div></td>
            <td class="td-mono">{{ b.totalEnergyKwh | number:'1.1-1' }}</td>
            <td class="td-mono">{{ b.durationHours | number:'1.0-0' }}h</td>
            <td><span class="status-badge" [ngClass]="(b.efficiencyScore||0)>=80?'online':'warning'">{{ b.efficiencyScore }}/100</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</ng-container>

<!-- Energy tab -->
<ng-container *ngIf="activeTab==='energy'">
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>electric_bolt</mat-icon> Energy consumption — hourly kWh</div></div>
    <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:260px;"><canvas #energyChart></canvas></div></div>
  </div>
</ng-container>

<!-- Run hours tab -->
<ng-container *ngIf="activeTab==='runhours'">
  <div class="sc-card">
    <div class="sc-card-header"><div class="sc-card-title"><mat-icon>schedule</mat-icon> Machine run hours — daily</div></div>
    <div class="sc-card-body" style="padding:16px;"><div class="chart-container" style="height:260px;"><canvas #runHoursChart></canvas></div></div>
  </div>
</ng-container>
  `,
})
export class AnalyticsComponent implements OnInit, OnDestroy, AfterViewInit {
  private destroy$ = new Subject<void>();
  @ViewChild('trendChart') trendChartRef!: ElementRef;
  @ViewChild('loadedChart') loadedChartRef!: ElementRef;
  @ViewChild('unloadedChart') unloadedChartRef!: ElementRef;
  @ViewChild('energyChart') energyChartRef!: ElementRef;
  @ViewChild('runHoursChart') runHoursChartRef!: ElementRef;

  selectedMachineId = 'CM-042';
  period = '24h';
  activeTab = 'trends';
  periods = [{ label:'24h', value:'24h' }, { label:'7 days', value:'7d' }, { label:'30 days', value:'30d' }];
  hourlyData: any[] = [];
  batches: any[] = [];
  kpis: any = null;
  private charts: Chart[] = [];

  constructor(private machineService: MachineService) {}

  ngOnInit(): void { this.loadData(); }
  ngAfterViewInit(): void { setTimeout(() => this.buildCharts(), 200); }

  loadData(): void {
    const from = this.getFrom();
    this.machineService.getHourlyData(this.selectedMachineId, from).subscribe(data => {
      this.hourlyData = data;
      this.buildCharts();
    });
    this.machineService.getBatches({ machineId: this.selectedMachineId, limit: 20 })
      .subscribe(r => this.batches = r.data);
    this.machineService.getMachineKPIs(this.selectedMachineId)
      .subscribe(k => this.kpis = k);
  }

  getFrom(): Date {
    const d = new Date();
    if (this.period === '24h') d.setHours(d.getHours() - 24);
    else if (this.period === '7d') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 30);
    return d;
  }

  buildCharts(): void {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
    if (this.hourlyData.length === 0) return;

    const labels = this.hourlyData.map(d =>
      `${String(d._id?.h ?? 0).padStart(2,'0')}:00`
    );
    const temps = this.hourlyData.map(d => d.avgTemp ?? 0);
    const moist = this.hourlyData.map(d => d.avgMoisture ?? 0);
    const material = this.hourlyData.map(d => d.lastMaterial ?? 0);
    const energy = this.hourlyData.map(d => d.totalEnergy ?? 0);
    const runMins = this.hourlyData.map(d => d.runMins ?? 0);

    const commonOpts: any = {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false } },
    };

    if (this.trendChartRef && this.activeTab === 'trends') {
      this.charts.push(new Chart(this.trendChartRef.nativeElement, {
        type: 'line',
        data: { labels, datasets: [
          { label:'Int. temp (°C)', data:temps, borderColor:'#E76F51', backgroundColor:'rgba(231,111,81,.06)', tension:.4, pointRadius:1, borderWidth:2, yAxisID:'y' },
          { label:'Moisture (%)', data:moist, borderColor:'#457B9D', backgroundColor:'rgba(69,123,157,.06)', tension:.4, pointRadius:1, borderWidth:2, borderDash:[5,4], yAxisID:'y' },
          { label:'Material in tank (kg)', data:material, borderColor:'#2A9D8F', backgroundColor:'rgba(42,157,143,.08)', tension:.3, pointRadius:2, borderWidth:2.5, yAxisID:'y2' }
        ]},
        options: { ...commonOpts, scales: {
          x: { ticks: { font:{size:10}, color:'#8B949E', maxTicksLimit:12 }, grid: { color:'rgba(0,0,0,.04)' } },
          y: { position:'left', min:30, max:80, ticks:{font:{size:10},color:'#8B949E'}, grid:{color:'rgba(0,0,0,.04)'} },
          y2: { position:'right', ticks:{font:{size:10},color:'#8B949E'}, grid:{drawOnChartArea:false} }
        }}
      }));
    }

    if (this.energyChartRef && this.activeTab === 'energy') {
      this.charts.push(new Chart(this.energyChartRef.nativeElement, {
        type: 'bar',
        data: { labels, datasets: [{ label:'Energy (kWh)', data:energy, backgroundColor:'rgba(131,56,236,.25)', borderColor:'#8338EC', borderWidth:1.5, borderRadius:3 }]},
        options: { ...commonOpts, scales: { x:{ticks:{font:{size:10},color:'#8B949E'}}, y:{ticks:{font:{size:10},color:'#8B949E'},grid:{color:'rgba(0,0,0,.04)'}} } }
      }));
    }

    if (this.runHoursChartRef && this.activeTab === 'runhours') {
      this.charts.push(new Chart(this.runHoursChartRef.nativeElement, {
        type: 'bar',
        data: { labels, datasets: [{ label:'Run mins', data:runMins, backgroundColor:'rgba(0,184,169,.25)', borderColor:'#00B8A9', borderWidth:1.5, borderRadius:3 }]},
        options: { ...commonOpts, scales: { x:{ticks:{font:{size:10},color:'#8B949E'}}, y:{ticks:{font:{size:10},color:'#8B949E'},grid:{color:'rgba(0,0,0,.04)'}} } }
      }));
    }
  }

  exportCSV(): void {
    const rows = [['Hour','Avg Temp (°C)','Avg Moisture (%)','Material in Tank (kg)','Energy (kWh)','Run Mins']];
    this.hourlyData.forEach(d => {
      rows.push([`${d._id?.h}:00`, d.avgTemp?.toFixed(1), d.avgMoisture?.toFixed(1), d.lastMaterial?.toFixed(0), d.totalEnergy?.toFixed(2), d.runMins]);
    });
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `analytics-${this.selectedMachineId}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  }

  onMachineChange(): void { this.loadData(); }
  setPeriod(p: string): void { this.period = p; this.loadData(); }
  ngOnDestroy(): void { this.charts.forEach(c => c.destroy()); this.destroy$.next(); }
}
