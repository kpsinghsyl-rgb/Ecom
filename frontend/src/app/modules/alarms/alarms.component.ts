// frontend/src/app/modules/alarms/alarms.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject, interval } from 'rxjs';
import { takeUntil, startWith, switchMap } from 'rxjs/operators';
import { MachineService } from '../../core/services/machine.service';
import { Alarm } from '../../core/store/app.state';

@Component({
  selector: 'app-alarms',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">Alarm Management</div>
    <div class="page-subtitle">{{ totalAlarms }} total · {{ activeCount }} active · {{ criticalCount }} critical</div>
  </div>
  <div class="page-actions">
    <span class="live-indicator" *ngIf="activeCount > 0">{{ activeCount }} active</span>
    <button mat-stroked-button (click)="exportAlarms()"><mat-icon>download</mat-icon> Export</button>
  </div>
</div>

<!-- Summary KPIs -->
<div class="grid-4 mb-6">
  <div class="kpi-card" style="--kpi-accent:var(--critical)">
    <div class="kpi-label">Critical alarms</div>
    <div class="kpi-value" [style.color]="criticalCount > 0 ? 'var(--critical)' : 'inherit'">{{ criticalCount }}</div>
    <div class="kpi-sub">Require immediate action</div>
  </div>
  <div class="kpi-card" style="--kpi-accent:var(--warning-light)">
    <div class="kpi-label">Warning alarms</div>
    <div class="kpi-value">{{ warningCount }}</div>
    <div class="kpi-sub">Monitor closely</div>
  </div>
  <div class="kpi-card" style="--kpi-accent:var(--status-online)">
    <div class="kpi-label">Acknowledged</div>
    <div class="kpi-value">{{ acknowledgedCount }}</div>
    <div class="kpi-sub">In progress</div>
  </div>
  <div class="kpi-card" style="--kpi-accent:var(--text-tertiary)">
    <div class="kpi-label">Resolved today</div>
    <div class="kpi-value">{{ resolvedCount }}</div>
    <div class="kpi-sub">Auto + manual</div>
  </div>
</div>

<!-- Filters -->
<div style="display:flex; gap:12px; margin-bottom:16px; flex-wrap:wrap; align-items:center;">
  <div class="filter-chips">
    <div class="filter-chip" *ngFor="let f of statusFilters" [class.active]="statusFilter===f.value" (click)="setStatusFilter(f.value)">{{ f.label }}</div>
  </div>
  <div class="filter-chips">
    <div class="filter-chip" *ngFor="let s of severityFilters" [class.active]="severityFilter===s.value" (click)="setSeverityFilter(s.value)">{{ s.label }}</div>
  </div>
  <mat-select [(ngModel)]="machineFilter" (ngModelChange)="loadAlarms()" placeholder="All machines" style="width:140px; font-size:12px;">
    <mat-option value="">All machines</mat-option>
    <mat-option *ngFor="let m of machineIds" [value]="m">{{ m }}</mat-option>
  </mat-select>
</div>

<!-- Alarm list -->
<div class="sc-card">
  <div style="overflow-x:auto;">
    <table class="sc-table">
      <thead>
        <tr>
          <th>Severity</th><th>Machine</th><th>Category</th><th>Message</th>
          <th>Value</th><th>Triggered</th><th>Status</th><th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr *ngFor="let a of alarms" [style.background]="a.severity==='critical' && a.status==='active' ? 'rgba(207,34,46,.03)' : ''">
          <td><span class="alarm-badge" [ngClass]="a.severity">{{ a.severity }}</span></td>
          <td style="font-weight:500;">{{ a.machineId }}</td>
          <td>
            <span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--text-secondary);">
              <mat-icon style="font-size:13px;width:13px;height:13px;">{{ getCategoryIcon(a.category) }}</mat-icon>
              {{ a.category | titlecase }}
            </span>
          </td>
          <td style="max-width:300px;">
            <div style="font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ a.message }}</div>
            <div *ngIf="a.parameter" class="text-xs text-tertiary">Parameter: {{ a.parameter }}</div>
          </td>
          <td>
            <span *ngIf="a.value != null" class="td-mono">
              {{ a.value }}<span *ngIf="a.threshold"> / {{ a.threshold }}</span>
            </span>
          </td>
          <td class="text-xs text-tertiary">{{ a.triggeredAt | date:'dd/MM HH:mm' }}</td>
          <td>
            <span class="status-badge" [ngClass]="getStatusClass(a.status)">{{ a.status | titlecase }}</span>
            <div *ngIf="a.acknowledgedBy" class="text-xs text-tertiary">{{ a.acknowledgedBy?.name }}</div>
          </td>
          <td>
            <div style="display:flex; gap:4px;">
              <button mat-icon-button [disabled]="a.status !== 'active'" (click)="acknowledge(a)"
                matTooltip="Acknowledge" style="width:28px;height:28px;">
                <mat-icon style="font-size:16px;">check</mat-icon>
              </button>
              <button mat-icon-button [disabled]="a.status === 'resolved'" (click)="resolve(a)"
                matTooltip="Resolve" style="width:28px;height:28px;">
                <mat-icon style="font-size:16px;">done_all</mat-icon>
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="empty-state" *ngIf="alarms.length === 0">
      <mat-icon>check_circle</mat-icon>
      <div class="empty-title">No alarms matching this filter</div>
      <div class="empty-sub">All clear or try a different filter combination</div>
    </div>
  </div>

  <!-- Pagination -->
  <div *ngIf="totalAlarms > pageSize" style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-top:1px solid var(--card-border);">
    <div class="text-xs text-tertiary">Showing {{ (page-1)*pageSize+1 }}–{{ Math.min(page*pageSize, totalAlarms) }} of {{ totalAlarms }}</div>
    <div style="display:flex;gap:8px;">
      <button mat-stroked-button [disabled]="page===1" (click)="page=page-1;loadAlarms()">← Prev</button>
      <button mat-stroked-button [disabled]="page*pageSize>=totalAlarms" (click)="page=page+1;loadAlarms()">Next →</button>
    </div>
  </div>
</div>
  `,
})
export class AlarmsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  Math = Math;

  alarms: Alarm[] = [];
  totalAlarms = 0;
  page = 1;
  pageSize = 20;
  statusFilter = '';
  severityFilter = '';
  machineFilter = '';
  machineIds = ['CM-042', 'CM-041', 'CM-043', 'CM-038'];

  statusFilters = [
    { label:'All', value:'' }, { label:'Active', value:'active' },
    { label:'Acknowledged', value:'acknowledged' }, { label:'Resolved', value:'resolved' }
  ];
  severityFilters = [
    { label:'All', value:'' }, { label:'Critical', value:'critical' },
    { label:'Warning', value:'warning' }, { label:'Info', value:'info' }
  ];

  get activeCount(): number { return this.alarms.filter(a => a.status === 'active').length; }
  get criticalCount(): number { return this.alarms.filter(a => a.severity === 'critical' && a.status === 'active').length; }
  get warningCount(): number { return this.alarms.filter(a => a.severity === 'warning' && a.status === 'active').length; }
  get acknowledgedCount(): number { return this.alarms.filter(a => a.status === 'acknowledged').length; }
  get resolvedCount(): number { return this.alarms.filter(a => a.status === 'resolved').length; }

  constructor(private machineService: MachineService) {}

  ngOnInit(): void {
    this.loadAlarms();
    interval(15000).pipe(takeUntil(this.destroy$)).subscribe(() => this.loadAlarms());
  }

  loadAlarms(): void {
    const params: any = { page: this.page, limit: this.pageSize };
    if (this.statusFilter) params.status = this.statusFilter;
    if (this.severityFilter) params.severity = this.severityFilter;
    if (this.machineFilter) params.machineId = this.machineFilter;
    this.machineService.getAlarms(params).subscribe(r => { this.alarms = r.data; this.totalAlarms = r.total; });
  }

  acknowledge(alarm: Alarm): void {
    this.machineService.acknowledgeAlarm(alarm._id).subscribe(() => this.loadAlarms());
  }

  resolve(alarm: Alarm): void {
    this.machineService.resolveAlarm(alarm._id).subscribe(() => this.loadAlarms());
  }

  setStatusFilter(v: string): void { this.statusFilter = v; this.page = 1; this.loadAlarms(); }
  setSeverityFilter(v: string): void { this.severityFilter = v; this.page = 1; this.loadAlarms(); }

  getCategoryIcon(cat: string): string {
    const m: Record<string,string> = { temperature:'thermostat', moisture:'water_drop', mechanical:'settings', door:'sensor_door', power:'bolt', communication:'wifi', sensor:'sensors' };
    return m[cat] || 'warning';
  }

  getStatusClass(s: string): string {
    return { active:'offline', acknowledged:'warning', resolved:'online' }[s] || '';
  }

  exportAlarms(): void {
    const rows = [['Severity','Machine','Category','Message','Value','Threshold','Triggered','Status']];
    this.alarms.forEach(a => rows.push([a.severity, a.machineId, a.category, a.message, String(a.value??''), String(a.threshold??''), a.triggeredAt, a.status]));
    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `alarms-${new Date().toISOString().split('T')[0]}.csv`; a.click();
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
