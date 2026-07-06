// frontend/src/app/modules/config/config.component.ts
import {
  Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit, ChangeDetectorRef
} from '@angular/core';
import { FormBuilder, FormGroup, FormArray, Validators, AbstractControl } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '../../core/services/core.services';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

// ─── Types ────────────────────────────────────────────────────────────────────
interface Parameter {
  _id: string; key: string; label: string; unit: string; dataType: string;
  category: string; icon: string; color: string; description: string;
  minValue?: number; maxValue?: number; warningMin?: number; warningMax?: number;
  criticalMin?: number; criticalMax?: number; decimalPlaces: number;
  isBuiltIn: boolean; isVisible: boolean; displayOrder: number;
  createdBy?: { name: string }; updatedAt?: string;
}
interface AlarmRule {
  _id: string; name: string; description: string; parameter: string;
  operator: string; threshold: number; severity: string; category: string;
  message: string; cooldownMinutes: number; isActive: boolean;
  triggerCount: number; lastTriggered?: string; createdBy?: { name: string };
}
interface GraphSeries {
  parameter: string; label: string; color: string; yAxis: string;
  aggregation: string; borderDash: number[]; fill: boolean;
}
interface AnalyticsGraph {
  _id: string; name: string; description: string; chartType: string;
  series: GraphSeries[]; timeRange: string; granularity: string;
  leftAxisLabel: string; rightAxisLabel: string; displayOrder: number;
  isVisible: boolean; isPinned: boolean; createdBy?: { name: string };
}
interface KPI {
  _id: string; name: string; label: string; parameter: string;
  aggregation: string; aggregationPeriod: string; unit: string;
  icon: string; accentColor: string; iconBg: string; showBar: boolean;
  barMin: number; barMax: number; showTrend: boolean; subLabel: string;
  decimalPlaces: number; displayOrder: number; isVisible: boolean; isPinned: boolean;
  page: string; createdBy?: { name: string };
}

// ─── Constants ────────────────────────────────────────────────────────────────
const TELEMETRY_FIELDS = [
  { key: 'internalTemperature', label: 'Internal Temperature (°C)' },
  { key: 'surfaceTemperature', label: 'Surface Temperature (°C)' },
  { key: 'moisture', label: 'Moisture (%)' },
  { key: 'compostWeight', label: 'Compost Weight (kg)' },
  { key: 'energyConsumption', label: 'Energy Consumption (kWh)' },
  { key: 'materialInTank', label: 'Material in Tank (kg)' },
  { key: 'loadedMaterial', label: 'Loaded Material (kg)' },
  { key: 'unloadedMaterial', label: 'Unloaded Material (kg)' },
  { key: 'shredderForward', label: 'Shredder Forward' },
  { key: 'shredderReverse', label: 'Shredder Reverse' },
  { key: 'agitatorForward', label: 'Agitator Forward' },
  { key: 'agitatorReverse', label: 'Agitator Reverse' },
  { key: 'heaterStatus', label: 'Heater Status' },
  { key: 'blowerStatus', label: 'Blower Status' },
  { key: 'scrubberPumpOn', label: 'Scrubber Pump' },
  { key: 'binLifterMotor', label: 'Bin Lifter Motor' },
  { key: 'h1Heater', label: 'H1 Heater Zone' }, { key: 'h2Heater', label: 'H2 Heater Zone' },
  { key: 'h3Heater', label: 'H3 Heater Zone' }, { key: 'h4Heater', label: 'H4 Heater Zone' },
  { key: 'h5Heater', label: 'H5 Heater Zone' }, { key: 'h6Heater', label: 'H6 Heater Zone' },
  { key: 'shredderDoorOpen', label: 'Shredder Door Open' },
  { key: 'shredderClose', label: 'Shredder Door Closed' },
  { key: 'shredderDoorSensor', label: 'Shredder Door Sensor' },
  { key: 'unloadingDoorSensor', label: 'Unloading Door Sensor' },
  { key: 'unloadingSafetyDoor', label: 'Unloading Safety Door' },
  { key: 'controlOn', label: 'Control On' },
  { key: 'shredderAutoReverse', label: 'Shredder Auto-Reverse' },
  { key: 'agitatorAutoReverse', label: 'Agitator Auto-Reverse' },
  { key: 'binLifterConnected', label: 'Bin Lifter Connected' },
  { key: 'dataLogLoadBit', label: 'DataLog Load Bit' },
  { key: 'dataLogUnloadBit', label: 'DataLog Unload Bit' },
  { key: 'scope2Emissions', label: 'Scope 2 Emissions (kg CO₂)' },
  { key: 'netCarbonBenefit', label: 'Net Carbon Benefit (kg CO₂e)' },
];

const MATERIAL_ICONS = [
  'thermostat','device_thermostat','water_drop','scale','electric_bolt','inventory',
  'sensors','whatshot','air','rotate_right','rotate_left','autorenew','sync',
  'water','upgrade','sensor_door','door_front','lock','power_settings_new','link',
  'add_circle','remove_circle','factory','eco','analytics','bar_chart','show_chart',
  'speed','compost','recycling','bolt','battery_saver','tune','timeline','insights',
];

const COLORS = [
  '#00B8A9','#E76F51','#457B9D','#F4A261','#8338EC','#2A9D8F','#06D6A0',
  '#1A7F37','#CF222E','#F59E0B','#6D28D9','#1D4ED8','#D97706','#059669',
];

@Component({
  selector: 'app-config',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">Configuration Manager</div>
    <div class="page-subtitle">Add, edit and delete parameters · alarm rules · analytics graphs · KPI widgets</div>
  </div>
  <div class="page-actions">
    <button mat-stroked-button (click)="seedDefaults()" [disabled]="seeding">
      <mat-icon>auto_fix_high</mat-icon> {{ seeding ? 'Seeding...' : 'Seed defaults' }}
    </button>
  </div>
</div>

<!-- Toast -->
<div *ngIf="toast" class="sc-toast" [ngClass]="toast.type" (@toastAnim.start)="void" style="position:fixed;top:72px;right:24px;z-index:999;min-width:300px;padding:12px 16px;border-radius:8px;display:flex;align-items:center;gap:10px;box-shadow:0 4px 20px rgba(0,0,0,.15);"
  [style.background]="toast.type==='success'?'#DAFBE1':'#FFEBE9'" [style.color]="toast.type==='success'?'#1A7F37':'#CF222E'">
  <mat-icon style="font-size:18px;width:18px;height:18px;">{{ toast.type==='success'?'check_circle':'error' }}</mat-icon>
  <span style="font-size:13px;flex:1;">{{ toast.message }}</span>
  <mat-icon style="font-size:16px;width:16px;height:16px;cursor:pointer;" (click)="toast=null">close</mat-icon>
</div>

<!-- Tab strip -->
<div style="display:flex;gap:0;border-bottom:2px solid var(--card-border);margin-bottom:24px;overflow-x:auto;">
  <button *ngFor="let t of tabs" (click)="activeTab=t.id"
    style="padding:10px 20px;font-size:13px;font-weight:500;border:none;background:transparent;cursor:pointer;display:flex;align-items:center;gap:6px;white-space:nowrap;transition:all .15s;border-bottom:2px solid transparent;margin-bottom:-2px;"
    [style.color]="activeTab===t.id?'var(--brand-primary)':'var(--text-secondary)'"
    [style.border-bottom-color]="activeTab===t.id?'var(--brand-primary)':'transparent'">
    <mat-icon style="font-size:16px;width:16px;height:16px;">{{ t.icon }}</mat-icon>
    {{ t.label }}
    <span style="background:var(--content-bg-deep);color:var(--text-secondary);font-size:10px;font-weight:600;padding:1px 6px;border-radius:10px;">{{ t.count }}</span>
  </button>
</div>

<!-- ═══ PARAMETERS TAB ══════════════════════════════════════════════════════ -->
<ng-container *ngIf="activeTab==='parameters'">
  <div class="page-header" style="margin-bottom:16px;">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <div class="filter-chips">
        <div class="filter-chip" *ngFor="let c of paramCategories" [class.active]="paramCategoryFilter===c.value" (click)="paramCategoryFilter=c.value">{{ c.label }}</div>
      </div>
      <input placeholder="Search parameters…" [(ngModel)]="paramSearch" style="padding:6px 12px;border:1px solid var(--card-border);border-radius:6px;font-size:12px;width:200px;">
    </div>
    <button mat-raised-button color="primary" (click)="openParamModal()">
      <mat-icon>add</mat-icon> Add parameter
    </button>
  </div>

  <div class="sc-card">
    <div style="overflow-x:auto;">
      <table class="sc-table">
        <thead>
          <tr>
            <th style="width:36px"></th>
            <th>Label</th><th>Key</th><th>Type</th><th>Category</th>
            <th>Unit</th><th>Range</th><th>Built-in</th><th>Visible</th>
            <th>Created by</th><th style="width:120px">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let p of filteredParameters" [style.opacity]="p.isVisible?1:0.5">
            <td>
              <div style="width:28px;height:28px;border-radius:6px;display:flex;align-items:center;justify-content:center;" [style.background]="p.color+'20'">
                <mat-icon style="font-size:15px;width:15px;height:15px;" [style.color]="p.color">{{ p.icon }}</mat-icon>
              </div>
            </td>
            <td style="font-weight:500;">{{ p.label }}</td>
            <td class="td-mono">{{ p.key }}</td>
            <td><span class="status-badge info">{{ p.dataType }}</span></td>
            <td><span class="status-badge" [ngClass]="getCategoryClass(p.category)">{{ p.category }}</span></td>
            <td class="td-mono">{{ p.unit || '—' }}</td>
            <td class="td-mono text-xs text-tertiary">
              <span *ngIf="p.minValue!=null||p.maxValue!=null">{{ p.minValue ?? '—' }} – {{ p.maxValue ?? '—' }}</span>
              <span *ngIf="p.warningMax != null" style="color:var(--warning-light);margin-left:4px;">⚠{{ p.warningMax }}</span>
              <span *ngIf="p.criticalMax != null" style="color:var(--critical);margin-left:4px;">🔴{{ p.criticalMax }}</span>
            </td>
            <td>
              <span *ngIf="p.isBuiltIn" style="font-size:10px;color:var(--status-info);font-weight:600;background:var(--status-info-bg);padding:2px 6px;border-radius:4px;">Built-in</span>
              <span *ngIf="!p.isBuiltIn" style="font-size:10px;color:var(--text-tertiary);">Custom</span>
            </td>
            <td>
              <div class="sc-toggle" [class.on]="p.isVisible" (click)="toggleParamVisibility(p)" style="cursor:pointer;"></div>
            </td>
            <td class="text-xs text-tertiary">{{ p.createdBy?.name || '—' }}</td>
            <td>
              <div style="display:flex;gap:4px;">
                <button mat-icon-button (click)="openParamModal(p)" matTooltip="Edit" style="width:28px;height:28px;">
                  <mat-icon style="font-size:15px;width:15px;height:15px;">edit</mat-icon>
                </button>
                <button mat-icon-button (click)="deleteParam(p)" [disabled]="p.isBuiltIn" matTooltip="{{ p.isBuiltIn ? 'Cannot delete built-in' : 'Delete' }}" style="width:28px;height:28px;" [style.color]="p.isBuiltIn?'var(--text-tertiary)':'var(--critical)'">
                  <mat-icon style="font-size:15px;width:15px;height:15px;">delete</mat-icon>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="empty-state" *ngIf="filteredParameters.length===0">
        <mat-icon>device_unknown</mat-icon>
        <div class="empty-title">No parameters found</div>
        <div class="empty-sub">Click "Add parameter" or seed defaults to get started</div>
      </div>
    </div>
  </div>
</ng-container>

<!-- ═══ ALARM RULES TAB ════════════════════════════════════════════════════ -->
<ng-container *ngIf="activeTab==='alarms'">
  <div class="page-header" style="margin-bottom:16px;">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <div class="filter-chips">
        <div class="filter-chip" [class.active]="alarmFilter===''" (click)="alarmFilter=''">All</div>
        <div class="filter-chip" [class.active]="alarmFilter==='critical'" (click)="alarmFilter='critical'">Critical</div>
        <div class="filter-chip" [class.active]="alarmFilter==='warning'" (click)="alarmFilter='warning'">Warning</div>
        <div class="filter-chip" [class.active]="alarmFilter==='active'" (click)="alarmFilter='active'">Active only</div>
      </div>
    </div>
    <button mat-raised-button color="primary" (click)="openAlarmModal()">
      <mat-icon>add</mat-icon> Add alarm rule
    </button>
  </div>

  <div class="sc-card">
    <div style="overflow-x:auto;">
      <table class="sc-table">
        <thead>
          <tr>
            <th>Rule name</th><th>Parameter</th><th>Condition</th>
            <th>Severity</th><th>Cooldown</th><th>Triggers</th>
            <th>Last triggered</th><th>Enabled</th><th style="width:120px">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let r of filteredAlarmRules" [style.opacity]="r.isActive?1:0.5">
            <td>
              <div style="font-weight:500;">{{ r.name }}</div>
              <div class="text-xs text-tertiary">{{ r.description || r.message }}</div>
            </td>
            <td class="td-mono">{{ r.parameter }}</td>
            <td>
              <span class="td-mono" style="font-size:12px;">{{ getOperatorLabel(r.operator) }} <strong>{{ r.threshold }}</strong></span>
            </td>
            <td><span class="alarm-badge" [ngClass]="r.severity">{{ r.severity }}</span></td>
            <td class="text-xs text-tertiary">{{ r.cooldownMinutes }} min</td>
            <td style="font-weight:600;">{{ r.triggerCount }}</td>
            <td class="text-xs text-tertiary">{{ r.lastTriggered ? (r.lastTriggered | date:'dd/MM HH:mm') : 'Never' }}</td>
            <td>
              <div class="sc-toggle" [class.on]="r.isActive" (click)="toggleAlarmRule(r)" style="cursor:pointer;"></div>
            </td>
            <td>
              <div style="display:flex;gap:4px;">
                <button mat-icon-button (click)="testAlarmRule(r)" matTooltip="Test rule" style="width:28px;height:28px;">
                  <mat-icon style="font-size:15px;width:15px;height:15px;">play_arrow</mat-icon>
                </button>
                <button mat-icon-button (click)="openAlarmModal(r)" matTooltip="Edit" style="width:28px;height:28px;">
                  <mat-icon style="font-size:15px;width:15px;height:15px;">edit</mat-icon>
                </button>
                <button mat-icon-button (click)="deleteAlarmRule(r)" matTooltip="Delete" style="width:28px;height:28px;color:var(--critical);">
                  <mat-icon style="font-size:15px;width:15px;height:15px;">delete</mat-icon>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="empty-state" *ngIf="filteredAlarmRules.length===0">
        <mat-icon>notifications_off</mat-icon>
        <div class="empty-title">No alarm rules defined</div>
        <div class="empty-sub">Add rules to get automatic alerts when parameters go out of range</div>
      </div>
    </div>
  </div>
</ng-container>

<!-- ═══ GRAPHS TAB ═════════════════════════════════════════════════════════ -->
<ng-container *ngIf="activeTab==='graphs'">
  <div class="page-header" style="margin-bottom:16px;">
    <div style="display:flex;gap:8px;align-items:center;">
      <div class="filter-chips">
        <div class="filter-chip" [class.active]="graphFilter===''" (click)="graphFilter=''">All</div>
        <div class="filter-chip" [class.active]="graphFilter==='pinned'" (click)="graphFilter='pinned'">Pinned</div>
        <div class="filter-chip" [class.active]="graphFilter==='line'" (click)="graphFilter='line'">Line</div>
        <div class="filter-chip" [class.active]="graphFilter==='bar'" (click)="graphFilter='bar'">Bar</div>
      </div>
    </div>
    <button mat-raised-button color="primary" (click)="openGraphModal()">
      <mat-icon>add</mat-icon> Add graph
    </button>
  </div>

  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px;">
    <div *ngFor="let g of filteredGraphs" class="sc-card" [style.opacity]="g.isVisible?1:0.55">
      <!-- Graph preview header -->
      <div class="sc-card-header" style="padding:12px 14px;">
        <div class="sc-card-title" style="font-size:12px;">
          <mat-icon style="font-size:15px;width:15px;height:15px;color:var(--brand-primary)">{{ getChartIcon(g.chartType) }}</mat-icon>
          {{ g.name }}
          <span *ngIf="g.isPinned" style="font-size:10px;color:var(--brand-accent);margin-left:4px;">📌</span>
        </div>
        <div style="display:flex;gap:4px;">
          <button mat-icon-button (click)="pinGraph(g)" [matTooltip]="g.isPinned?'Unpin':'Pin to analytics'" style="width:24px;height:24px;">
            <mat-icon style="font-size:14px;width:14px;height:14px;" [style.color]="g.isPinned?'var(--brand-primary)':'var(--text-tertiary)'">push_pin</mat-icon>
          </button>
          <button mat-icon-button (click)="openGraphModal(g)" matTooltip="Edit" style="width:24px;height:24px;">
            <mat-icon style="font-size:14px;width:14px;height:14px;">edit</mat-icon>
          </button>
          <button mat-icon-button (click)="deleteGraph(g)" matTooltip="Delete" style="width:24px;height:24px;color:var(--critical);">
            <mat-icon style="font-size:14px;width:14px;height:14px;">delete</mat-icon>
          </button>
        </div>
      </div>

      <!-- Mini preview chart -->
      <div style="padding:12px 14px;padding-bottom:0;">
        <div style="height:100px;position:relative;">
          <canvas [id]="'gc-'+g._id" style="max-height:100px;"></canvas>
        </div>
      </div>

      <!-- Series tags -->
      <div style="padding:10px 14px;display:flex;flex-wrap:wrap;gap:6px;">
        <span *ngFor="let s of g.series" style="display:inline-flex;align-items:center;gap:4px;font-size:11px;padding:2px 7px;border-radius:4px;background:var(--content-bg-deep);">
          <span style="width:8px;height:8px;border-radius:50%;flex-shrink:0;" [style.background]="s.color"></span>
          {{ s.label }}
          <span class="text-tertiary" style="font-size:10px;">({{ s.aggregation }})</span>
        </span>
      </div>

      <!-- Meta row -->
      <div class="sc-card-footer" style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-tertiary);">
        <span>{{ g.timeRange }} · {{ g.granularity }}</span>
        <span>{{ g.chartType }} chart</span>
        <div class="sc-toggle" [class.on]="g.isVisible" (click)="toggleGraphVisibility(g)" style="transform:scale(.75);cursor:pointer;"></div>
      </div>
    </div>

    <!-- Add card -->
    <div (click)="openGraphModal()" class="sc-card" style="display:flex;align-items:center;justify-content:center;min-height:200px;cursor:pointer;border:2px dashed var(--card-border);background:transparent;box-shadow:none;transition:all .2s;"
      (mouseenter)="$event.currentTarget.style.borderColor='var(--brand-primary)'" (mouseleave)="$event.currentTarget.style.borderColor='var(--card-border)'">
      <div style="text-align:center;color:var(--text-tertiary);">
        <mat-icon style="font-size:36px;width:36px;height:36px;margin-bottom:8px;">add_chart</mat-icon>
        <div style="font-size:13px;font-weight:500;">Add analytics graph</div>
      </div>
    </div>
  </div>
</ng-container>

<!-- ═══ KPIs TAB ═══════════════════════════════════════════════════════════ -->
<ng-container *ngIf="activeTab==='kpis'">
  <div class="page-header" style="margin-bottom:16px;">
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <div class="filter-chips">
        <div class="filter-chip" *ngFor="let p of kpiPages" [class.active]="kpiPageFilter===p.value" (click)="kpiPageFilter=p.value">{{ p.label }}</div>
      </div>
    </div>
    <button mat-raised-button color="primary" (click)="openKpiModal()">
      <mat-icon>add</mat-icon> Add KPI widget
    </button>
  </div>

  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px;">
    <div *ngFor="let k of filteredKPIs" class="kpi-card"
      [style]="'--kpi-accent:'+k.accentColor+';--kpi-icon-bg:'+k.iconBg+';opacity:'+(k.isVisible?1:0.5)">
      <!-- Pin + actions -->
      <div style="position:absolute;top:12px;right:12px;display:flex;gap:2px;">
        <button mat-icon-button (click)="openKpiModal(k)" style="width:22px;height:22px;" matTooltip="Edit">
          <mat-icon style="font-size:13px;width:13px;height:13px;color:var(--text-tertiary)">edit</mat-icon>
        </button>
        <button mat-icon-button (click)="deleteKpi(k)" style="width:22px;height:22px;" matTooltip="Delete">
          <mat-icon style="font-size:13px;width:13px;height:13px;color:var(--critical)">delete</mat-icon>
        </button>
      </div>

      <div class="kpi-icon"><mat-icon>{{ k.icon }}</mat-icon></div>
      <div class="kpi-label">{{ k.label }}</div>
      <div class="kpi-value">—<span class="kpi-unit">{{ k.unit }}</span></div>
      <div class="kpi-sub">
        <span class="text-tertiary">{{ k.parameter }}</span>
        <span style="margin-left:6px;" class="text-tertiary">{{ k.aggregation }}/{{ k.aggregationPeriod }}</span>
      </div>
      <div class="kpi-bar" *ngIf="k.showBar"><div class="kpi-bar-fill" style="width:60%"></div></div>
      <div style="position:absolute;bottom:10px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:10px;color:var(--text-tertiary);background:var(--content-bg-deep);padding:1px 6px;border-radius:4px;">{{ k.page }}</span>
        <div class="sc-toggle" [class.on]="k.isVisible" (click)="toggleKpiVisibility(k)" style="transform:scale(.7);cursor:pointer;"></div>
      </div>
    </div>

    <!-- Add card -->
    <div (click)="openKpiModal()" style="display:flex;align-items:center;justify-content:center;min-height:160px;cursor:pointer;border:2px dashed var(--card-border);border-radius:var(--card-radius);background:transparent;transition:all .2s;"
      (mouseenter)="$event.currentTarget.style.borderColor='var(--brand-primary)'" (mouseleave)="$event.currentTarget.style.borderColor='var(--card-border)'">
      <div style="text-align:center;color:var(--text-tertiary);">
        <mat-icon style="font-size:32px;width:32px;height:32px;margin-bottom:6px;">add_box</mat-icon>
        <div style="font-size:13px;font-weight:500;">Add KPI widget</div>
      </div>
    </div>
  </div>
</ng-container>

<!-- ═══════════════════════════════════════════════════════════════════════════
     MODALS
     ═══════════════════════════════════════════════════════════════════════ -->

<!-- Parameter modal -->
<div *ngIf="showParamModal" class="modal-overlay" (click)="closeModals()">
  <div class="modal-box" (click)="$event.stopPropagation()">
    <div class="modal-header">
      <div style="font-size:16px;font-weight:600;">{{ editingParam?._id ? 'Edit parameter' : 'Add parameter' }}</div>
      <button mat-icon-button (click)="closeModals()"><mat-icon>close</mat-icon></button>
    </div>
    <div class="modal-body">
      <form [formGroup]="paramForm">
        <div class="form-grid-2">
          <div class="form-field">
            <label>Label *</label>
            <input formControlName="label" placeholder="e.g. CO₂ Level">
          </div>
          <div class="form-field">
            <label>Key * <span class="hint">(unique, no spaces)</span></label>
            <input formControlName="key" placeholder="e.g. co2Level" [readonly]="editingParam?.isBuiltIn">
          </div>
        </div>
        <div class="form-grid-3">
          <div class="form-field">
            <label>Unit</label>
            <input formControlName="unit" placeholder="e.g. ppm, °C, %">
          </div>
          <div class="form-field">
            <label>Data type</label>
            <select formControlName="dataType">
              <option value="number">Number</option>
              <option value="boolean">Boolean</option>
              <option value="string">String</option>
            </select>
          </div>
          <div class="form-field">
            <label>Category</label>
            <select formControlName="category">
              <option value="sensor">Sensor</option>
              <option value="actuator">Actuator</option>
              <option value="config">Config</option>
              <option value="computed">Computed</option>
              <option value="custom">Custom</option>
            </select>
          </div>
        </div>
        <div class="form-grid-4">
          <div class="form-field">
            <label>Min value</label>
            <input formControlName="minValue" type="number">
          </div>
          <div class="form-field">
            <label>Max value</label>
            <input formControlName="maxValue" type="number">
          </div>
          <div class="form-field">
            <label>Warning max</label>
            <input formControlName="warningMax" type="number">
          </div>
          <div class="form-field">
            <label>Critical max</label>
            <input formControlName="criticalMax" type="number">
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label>Icon (Material Icons)</label>
            <select formControlName="icon">
              <option *ngFor="let ic of materialIcons" [value]="ic">{{ ic }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>Decimal places</label>
            <input formControlName="decimalPlaces" type="number" min="0" max="4">
          </div>
        </div>
        <div class="form-field">
          <label>Color</label>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
            <div *ngFor="let c of colorPalette" (click)="paramForm.get('color')?.setValue(c)"
              style="width:24px;height:24px;border-radius:50%;cursor:pointer;transition:transform .1s;"
              [style.background]="c"
              [style.outline]="paramForm.get('color')?.value===c?'2px solid var(--text-primary)':'none'"
              [style.outline-offset]="'2px'">
            </div>
          </div>
        </div>
        <div class="form-field">
          <label>Description</label>
          <textarea formControlName="description" rows="2" placeholder="Optional description"></textarea>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button mat-stroked-button (click)="closeModals()">Cancel</button>
      <button mat-raised-button color="primary" (click)="saveParam()" [disabled]="paramForm.invalid||saving">
        {{ saving ? 'Saving...' : (editingParam?._id ? 'Save changes' : 'Add parameter') }}
      </button>
    </div>
  </div>
</div>

<!-- Alarm rule modal -->
<div *ngIf="showAlarmModal" class="modal-overlay" (click)="closeModals()">
  <div class="modal-box" (click)="$event.stopPropagation()">
    <div class="modal-header">
      <div style="font-size:16px;font-weight:600;">{{ editingAlarm?._id ? 'Edit alarm rule' : 'Add alarm rule' }}</div>
      <button mat-icon-button (click)="closeModals()"><mat-icon>close</mat-icon></button>
    </div>
    <div class="modal-body">
      <form [formGroup]="alarmForm">
        <div class="form-field">
          <label>Rule name *</label>
          <input formControlName="name" placeholder="e.g. High Internal Temperature">
        </div>
        <div class="form-grid-3">
          <div class="form-field">
            <label>Parameter *</label>
            <select formControlName="parameter">
              <option *ngFor="let f of telemetryFields" [value]="f.key">{{ f.label }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>Operator *</label>
            <select formControlName="operator">
              <option value="gt">Greater than (&gt;)</option>
              <option value="gte">Greater or equal (≥)</option>
              <option value="lt">Less than (&lt;)</option>
              <option value="lte">Less or equal (≤)</option>
              <option value="eq">Equal to (=)</option>
              <option value="neq">Not equal (≠)</option>
              <option value="change">On change</option>
            </select>
          </div>
          <div class="form-field">
            <label>Threshold *</label>
            <input formControlName="threshold" type="number" placeholder="e.g. 70">
          </div>
        </div>
        <div class="form-grid-3">
          <div class="form-field">
            <label>Severity</label>
            <select formControlName="severity">
              <option value="critical">🔴 Critical</option>
              <option value="warning">⚠ Warning</option>
              <option value="info">ℹ Info</option>
            </select>
          </div>
          <div class="form-field">
            <label>Category</label>
            <select formControlName="category">
              <option value="temperature">Temperature</option>
              <option value="moisture">Moisture</option>
              <option value="mechanical">Mechanical</option>
              <option value="door">Door</option>
              <option value="power">Power</option>
              <option value="communication">Communication</option>
              <option value="sensor">Sensor</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div class="form-field">
            <label>Cooldown (minutes)</label>
            <input formControlName="cooldownMinutes" type="number" min="1" max="1440">
          </div>
        </div>
        <div class="form-field">
          <label>Alarm message *<span class="hint"> · Use {{value}} for live reading</span></label>
          <input formControlName="message" placeholder="e.g. Internal temperature exceeded {{value}}°C">
        </div>
        <div class="form-field">
          <label>Description</label>
          <textarea formControlName="description" rows="2"></textarea>
        </div>
        <div style="display:flex;gap:16px;">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
            <input type="checkbox" formControlName="notifyEmail"> Email notification
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
            <input type="checkbox" formControlName="notifySMS"> SMS notification
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
            <input type="checkbox" formControlName="isActive"> Rule active
          </label>
        </div>

        <!-- Test result banner -->
        <div *ngIf="alarmTestResult" style="margin-top:12px;padding:10px 14px;border-radius:7px;"
          [style.background]="alarmTestResult.triggered?'#FEF3C7':'#DAFBE1'">
          <div style="font-size:12px;font-weight:600;" [style.color]="alarmTestResult.triggered?'#92400E':'#1A7F37'">
            Test result: {{ alarmTestResult.triggered ? '⚠ Would trigger' : '✓ Would NOT trigger' }}
          </div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">
            Current value: <strong>{{ alarmTestResult.value }}</strong> at {{ alarmTestResult.timestamp | date:'HH:mm:ss dd/MM' }}
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button mat-stroked-button (click)="closeModals()">Cancel</button>
      <button mat-stroked-button (click)="testCurrentAlarmRule()" [disabled]="alarmForm.invalid">
        <mat-icon>play_arrow</mat-icon> Test
      </button>
      <button mat-raised-button color="primary" (click)="saveAlarmRule()" [disabled]="alarmForm.invalid||saving">
        {{ saving ? 'Saving...' : (editingAlarm?._id ? 'Save changes' : 'Add rule') }}
      </button>
    </div>
  </div>
</div>

<!-- Analytics graph modal -->
<div *ngIf="showGraphModal" class="modal-overlay" (click)="closeModals()">
  <div class="modal-box modal-wide" (click)="$event.stopPropagation()">
    <div class="modal-header">
      <div style="font-size:16px;font-weight:600;">{{ editingGraph?._id ? 'Edit analytics graph' : 'Add analytics graph' }}</div>
      <button mat-icon-button (click)="closeModals()"><mat-icon>close</mat-icon></button>
    </div>
    <div class="modal-body">
      <form [formGroup]="graphForm">
        <div class="form-grid-2">
          <div class="form-field">
            <label>Graph name *</label>
            <input formControlName="name" placeholder="e.g. Temperature & Moisture Trend">
          </div>
          <div class="form-field">
            <label>Chart type</label>
            <select formControlName="chartType">
              <option value="line">Line chart</option>
              <option value="bar">Bar chart</option>
              <option value="area">Area chart</option>
              <option value="scatter">Scatter plot</option>
            </select>
          </div>
        </div>
        <div class="form-grid-3">
          <div class="form-field">
            <label>Default time range</label>
            <select formControlName="timeRange">
              <option value="1h">Last 1 hour</option>
              <option value="6h">Last 6 hours</option>
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>
          <div class="form-field">
            <label>Granularity</label>
            <select formControlName="granularity">
              <option value="raw">Raw data</option>
              <option value="hourly">Hourly aggregates</option>
              <option value="daily">Daily aggregates</option>
            </select>
          </div>
          <div class="form-field">
            <label>Description</label>
            <input formControlName="description" placeholder="Optional description">
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label>Left axis label</label>
            <input formControlName="leftAxisLabel" placeholder="e.g. Temperature (°C)">
          </div>
          <div class="form-field">
            <label>Right axis label</label>
            <input formControlName="rightAxisLabel" placeholder="e.g. Weight (kg)">
          </div>
        </div>

        <!-- Series editor -->
        <div style="margin-top:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <div style="font-size:13px;font-weight:600;">Data series</div>
            <button mat-stroked-button (click)="addSeries()" style="font-size:12px;padding:4px 10px;height:30px;">
              <mat-icon style="font-size:14px;width:14px;height:14px;">add</mat-icon> Add series
            </button>
          </div>
          <div formArrayName="series">
            <div *ngFor="let s of seriesArray.controls; let i=index" [formGroupName]="i"
              style="display:grid;grid-template-columns:1fr 1fr 80px 80px 80px 80px 28px;gap:8px;align-items:end;padding:10px 12px;background:var(--content-bg);border-radius:7px;margin-bottom:8px;border:1px solid var(--card-border);">
              <div class="form-field" style="margin:0">
                <label>Parameter</label>
                <select formControlName="parameter" style="width:100%">
                  <option *ngFor="let f of telemetryFields" [value]="f.key">{{ f.label }}</option>
                </select>
              </div>
              <div class="form-field" style="margin:0">
                <label>Label</label>
                <input formControlName="label" placeholder="Series label">
              </div>
              <div class="form-field" style="margin:0">
                <label>Color</label>
                <input type="color" formControlName="color" style="width:100%;height:32px;border:1px solid var(--card-border);border-radius:5px;cursor:pointer;padding:2px;">
              </div>
              <div class="form-field" style="margin:0">
                <label>Y-axis</label>
                <select formControlName="yAxis"><option value="left">Left</option><option value="right">Right</option></select>
              </div>
              <div class="form-field" style="margin:0">
                <label>Aggregation</label>
                <select formControlName="aggregation">
                  <option value="avg">Avg</option><option value="max">Max</option><option value="min">Min</option><option value="last">Last</option><option value="sum">Sum</option>
                </select>
              </div>
              <div class="form-field" style="margin:0">
                <label>Fill</label>
                <select formControlName="fill"><option [ngValue]="false">No</option><option [ngValue]="true">Yes</option></select>
              </div>
              <button mat-icon-button (click)="removeSeries(i)" [disabled]="seriesArray.length<=1" style="width:28px;height:28px;color:var(--critical);align-self:end;">
                <mat-icon style="font-size:16px;width:16px;height:16px;">remove_circle</mat-icon>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button mat-stroked-button (click)="closeModals()">Cancel</button>
      <button mat-raised-button color="primary" (click)="saveGraph()" [disabled]="graphForm.invalid||saving">
        {{ saving ? 'Saving...' : (editingGraph?._id ? 'Save changes' : 'Add graph') }}
      </button>
    </div>
  </div>
</div>

<!-- KPI modal -->
<div *ngIf="showKpiModal" class="modal-overlay" (click)="closeModals()">
  <div class="modal-box" (click)="$event.stopPropagation()">
    <div class="modal-header">
      <div style="font-size:16px;font-weight:600;">{{ editingKpi?._id ? 'Edit KPI widget' : 'Add KPI widget' }}</div>
      <button mat-icon-button (click)="closeModals()"><mat-icon>close</mat-icon></button>
    </div>
    <div class="modal-body">
      <form [formGroup]="kpiForm">
        <div class="form-grid-2">
          <div class="form-field">
            <label>Widget name *</label>
            <input formControlName="name" placeholder="e.g. Surface Temp KPI">
          </div>
          <div class="form-field">
            <label>Display label *</label>
            <input formControlName="label" placeholder="e.g. Surface Temperature">
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label>Parameter *</label>
            <select formControlName="parameter">
              <option *ngFor="let f of telemetryFields" [value]="f.key">{{ f.label }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>Unit</label>
            <input formControlName="unit" placeholder="e.g. °C, %, kg">
          </div>
        </div>
        <div class="form-grid-3">
          <div class="form-field">
            <label>Aggregation</label>
            <select formControlName="aggregation">
              <option value="latest">Latest value</option>
              <option value="avg">Average</option>
              <option value="max">Maximum</option>
              <option value="min">Minimum</option>
              <option value="sum">Sum</option>
              <option value="count">Count</option>
            </select>
          </div>
          <div class="form-field">
            <label>Period</label>
            <select formControlName="aggregationPeriod">
              <option value="realtime">Real-time</option>
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
            </select>
          </div>
          <div class="form-field">
            <label>Show on page</label>
            <select formControlName="page">
              <option value="dashboard">Dashboard</option>
              <option value="live">Live monitoring</option>
              <option value="analytics">Analytics</option>
              <option value="bi">BI dashboard</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label>Icon (Material Icons name)</label>
            <select formControlName="icon">
              <option *ngFor="let ic of materialIcons" [value]="ic">{{ ic }}</option>
            </select>
          </div>
          <div class="form-field">
            <label>Sub-label</label>
            <input formControlName="subLabel" placeholder="e.g. Setpoint 55–70°C">
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label>Accent color</label>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px;">
              <div *ngFor="let c of colorPalette" (click)="kpiForm.get('accentColor')?.setValue(c)"
                style="width:22px;height:22px;border-radius:50%;cursor:pointer;" [style.background]="c"
                [style.outline]="kpiForm.get('accentColor')?.value===c?'2px solid #333':'none'" [style.outline-offset]="'2px'">
              </div>
            </div>
          </div>
          <div>
            <div class="form-field">
              <label>Decimal places</label>
              <input formControlName="decimalPlaces" type="number" min="0" max="4">
            </div>
            <div style="display:flex;gap:14px;margin-top:8px;">
              <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                <input type="checkbox" formControlName="showBar"> Progress bar
              </label>
              <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                <input type="checkbox" formControlName="showTrend"> Trend indicator
              </label>
            </div>
          </div>
        </div>
        <div *ngIf="kpiForm.get('showBar')?.value" class="form-grid-2">
          <div class="form-field"><label>Bar min</label><input formControlName="barMin" type="number"></div>
          <div class="form-field"><label>Bar max</label><input formControlName="barMax" type="number"></div>
        </div>
        <!-- Live KPI preview -->
        <div style="margin-top:16px;">
          <div style="font-size:11px;font-weight:600;color:var(--text-secondary);text-transform:uppercase;letter-spacing:.4px;margin-bottom:8px;">Preview</div>
          <div class="kpi-card" style="max-width:240px;" [style]="'--kpi-accent:'+(kpiForm.get('accentColor')?.value||'#00B8A9')+';--kpi-icon-bg:'+(kpiForm.get('accentColor')?.value||'#00B8A9')+'20'">
            <div class="kpi-icon"><mat-icon>{{ kpiForm.get('icon')?.value || 'analytics' }}</mat-icon></div>
            <div class="kpi-label">{{ kpiForm.get('label')?.value || 'KPI Label' }}</div>
            <div class="kpi-value">—<span class="kpi-unit">{{ kpiForm.get('unit')?.value }}</span></div>
            <div class="kpi-sub">{{ kpiForm.get('subLabel')?.value }}</div>
            <div class="kpi-bar" *ngIf="kpiForm.get('showBar')?.value"><div class="kpi-bar-fill" style="width:65%"></div></div>
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button mat-stroked-button (click)="closeModals()">Cancel</button>
      <button mat-raised-button color="primary" (click)="saveKpi()" [disabled]="kpiForm.invalid||saving">
        {{ saving ? 'Saving...' : (editingKpi?._id ? 'Save changes' : 'Add KPI') }}
      </button>
    </div>
  </div>
</div>

<!-- Confirm delete dialog -->
<div *ngIf="confirmDelete" class="modal-overlay" (click)="confirmDelete=null">
  <div class="modal-box" style="max-width:400px;" (click)="$event.stopPropagation()">
    <div class="modal-header">
      <div style="font-size:16px;font-weight:600;color:var(--critical);">Confirm delete</div>
      <button mat-icon-button (click)="confirmDelete=null"><mat-icon>close</mat-icon></button>
    </div>
    <div class="modal-body">
      <div style="font-size:13px;color:var(--text-secondary);">
        Are you sure you want to delete <strong style="color:var(--text-primary);">{{ confirmDelete.name }}</strong>?
        This action cannot be undone.
      </div>
    </div>
    <div class="modal-footer">
      <button mat-stroked-button (click)="confirmDelete=null">Cancel</button>
      <button mat-raised-button style="background:var(--critical);color:white;" (click)="executeDelete()">Delete</button>
    </div>
  </div>
</div>
  `,
  styles: [`
    .modal-overlay { position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:var(--z-modal);display:flex;align-items:center;justify-content:center;padding:20px; }
    .modal-box { background:var(--card-bg);border-radius:12px;width:100%;max-width:640px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.25); }
    .modal-wide { max-width:860px; }
    .modal-header { display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--card-border); }
    .modal-body { padding:20px;overflow-y:auto;flex:1; }
    .modal-footer { display:flex;justify-content:flex-end;gap:8px;padding:14px 20px;border-top:1px solid var(--card-border); }
    .form-field { display:flex;flex-direction:column;gap:5px;margin-bottom:14px; }
    .form-field label { font-size:12px;font-weight:500;color:var(--text-secondary); }
    .form-field .hint { font-weight:400;color:var(--text-tertiary); }
    .form-field input, .form-field select, .form-field textarea { padding:7px 10px;border:1px solid var(--card-border);border-radius:6px;font-size:13px;font-family:inherit;background:var(--card-bg);color:var(--text-primary);transition:border-color .15s; }
    .form-field input:focus, .form-field select:focus, .form-field textarea:focus { outline:none;border-color:var(--brand-primary); }
    .form-field textarea { resize:vertical; }
    .form-grid-2 { display:grid;grid-template-columns:1fr 1fr;gap:12px; }
    .form-grid-3 { display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px; }
    .form-grid-4 { display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:12px; }
    @media(max-width:600px) { .form-grid-2,.form-grid-3,.form-grid-4 { grid-template-columns:1fr; } }
  `]
})
export class ConfigComponent implements OnInit, OnDestroy, AfterViewInit {
  private destroy$ = new Subject<void>();

  // ─── State ─────────────────────────────────────────────────────────────────
  activeTab = 'parameters';
  parameters: Parameter[] = [];
  alarmRules: AlarmRule[] = [];
  graphs: AnalyticsGraph[] = [];
  kpis: KPI[] = [];
  toast: { type: string; message: string } | null = null;
  saving = false;
  seeding = false;
  confirmDelete: any = null;
  private deleteCallback: (() => void) | null = null;
  alarmTestResult: any = null;

  // ─── Filters ───────────────────────────────────────────────────────────────
  paramSearch = '';
  paramCategoryFilter = '';
  alarmFilter = '';
  graphFilter = '';
  kpiPageFilter = '';

  // ─── Modal state ──────────────────────────────────────────────────────────
  showParamModal = false;
  showAlarmModal = false;
  showGraphModal = false;
  showKpiModal = false;
  editingParam: Parameter | null = null;
  editingAlarm: AlarmRule | null = null;
  editingGraph: AnalyticsGraph | null = null;
  editingKpi: KPI | null = null;

  // ─── Forms ─────────────────────────────────────────────────────────────────
  paramForm!: FormGroup;
  alarmForm!: FormGroup;
  graphForm!: FormGroup;
  kpiForm!: FormGroup;

  // ─── Constants ─────────────────────────────────────────────────────────────
  telemetryFields = TELEMETRY_FIELDS;
  materialIcons = MATERIAL_ICONS;
  colorPalette = COLORS;
  paramCategories = [
    { label:'All', value:'' }, { label:'Sensor', value:'sensor' }, { label:'Actuator', value:'actuator' },
    { label:'Config', value:'config' }, { label:'Computed', value:'computed' }, { label:'Custom', value:'custom' },
  ];
  kpiPages = [
    { label:'All pages', value:'' }, { label:'Dashboard', value:'dashboard' },
    { label:'Live monitoring', value:'live' }, { label:'Analytics', value:'analytics' },
  ];

  private previewCharts: Map<string, Chart> = new Map();

  get tabs() {
    return [
      { id:'parameters', label:'Parameters', icon:'device_unknown', count:this.parameters.length },
      { id:'alarms',     label:'Alarm Rules', icon:'notifications_active', count:this.alarmRules.length },
      { id:'graphs',     label:'Analytics Graphs', icon:'show_chart', count:this.graphs.length },
      { id:'kpis',       label:'KPI Widgets', icon:'analytics', count:this.kpis.length },
    ];
  }

  get filteredParameters(): Parameter[] {
    return this.parameters.filter(p => {
      const matchCat = !this.paramCategoryFilter || p.category === this.paramCategoryFilter;
      const matchSearch = !this.paramSearch || p.label.toLowerCase().includes(this.paramSearch.toLowerCase()) || p.key.toLowerCase().includes(this.paramSearch.toLowerCase());
      return matchCat && matchSearch;
    });
  }

  get filteredAlarmRules(): AlarmRule[] {
    return this.alarmRules.filter(r => {
      if (this.alarmFilter === 'active') return r.isActive;
      if (this.alarmFilter === 'critical' || this.alarmFilter === 'warning') return r.severity === this.alarmFilter;
      return true;
    });
  }

  get filteredGraphs(): AnalyticsGraph[] {
    return this.graphs.filter(g => {
      if (this.graphFilter === 'pinned') return g.isPinned;
      if (this.graphFilter) return g.chartType === this.graphFilter;
      return true;
    });
  }

  get filteredKPIs(): KPI[] {
    return this.kpis.filter(k => !this.kpiPageFilter || k.page === this.kpiPageFilter);
  }

  get seriesArray(): FormArray {
    return this.graphForm.get('series') as FormArray;
  }

  constructor(private api: ApiService, private fb: FormBuilder, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.buildForms();
    this.loadAll();
  }

  ngAfterViewInit(): void {
    // preview charts built after graphs load
  }

  // ─── Load all data ─────────────────────────────────────────────────────────
  loadAll(): void {
    this.loadParameters();
    this.loadAlarmRules();
    this.loadGraphs();
    this.loadKpis();
  }

  loadParameters(): void {
    this.api.get<Parameter[]>('/config/parameters').subscribe({
      next: (r: any) => { this.parameters = r.data; },
      error: () => {}
    });
  }

  loadAlarmRules(): void {
    this.api.get<AlarmRule[]>('/config/alarm-rules').subscribe({
      next: (r: any) => { this.alarmRules = r.data; },
      error: () => {}
    });
  }

  loadGraphs(): void {
    this.api.get<AnalyticsGraph[]>('/config/graphs').subscribe({
      next: (r: any) => {
        this.graphs = r.data;
        this.cdr.detectChanges();
        setTimeout(() => this.buildPreviewCharts(), 200);
      },
      error: () => {}
    });
  }

  loadKpis(): void {
    this.api.get<KPI[]>('/config/kpis').subscribe({
      next: (r: any) => { this.kpis = r.data; },
      error: () => {}
    });
  }

  // ─── Seed defaults ─────────────────────────────────────────────────────────
  seedDefaults(): void {
    this.seeding = true;
    this.api.post('/config/seed-defaults', {}).subscribe({
      next: (r: any) => {
        this.seeding = false;
        this.showToast('success', r.message || 'Defaults seeded successfully');
        this.loadAll();
      },
      error: (e) => { this.seeding = false; this.showToast('error', e.error?.message || 'Seed failed'); }
    });
  }

  // ─── Build forms ──────────────────────────────────────────────────────────
  buildForms(): void {
    this.paramForm = this.fb.group({
      key: ['', [Validators.required, Validators.pattern(/^[a-zA-Z][a-zA-Z0-9_]*$/)]],
      label: ['', Validators.required],
      unit: [''], dataType: ['number'], category: ['sensor'],
      icon: ['sensors'], color: ['#00B8A9'], description: [''],
      minValue: [null], maxValue: [null], warningMin: [null], warningMax: [null],
      criticalMin: [null], criticalMax: [null], decimalPlaces: [1], displayOrder: [100],
    });

    this.alarmForm = this.fb.group({
      name: ['', Validators.required],
      description: [''],
      parameter: ['internalTemperature', Validators.required],
      operator: ['gt', Validators.required],
      threshold: [70, Validators.required],
      severity: ['warning'], category: ['temperature'],
      message: ['', Validators.required],
      cooldownMinutes: [5, [Validators.min(1)]],
      isActive: [true], notifyEmail: [false], notifySMS: [false],
    });

    this.graphForm = this.fb.group({
      name: ['', Validators.required],
      description: [''], chartType: ['line'],
      timeRange: ['24h'], granularity: ['hourly'],
      leftAxisLabel: [''], rightAxisLabel: [''],
      series: this.fb.array([this.buildSeriesGroup()]),
    });

    this.kpiForm = this.fb.group({
      name: ['', Validators.required],
      label: ['', Validators.required],
      parameter: ['internalTemperature', Validators.required],
      unit: ['°C'], icon: ['thermostat'], accentColor: ['#E76F51'],
      iconBg: ['#FEF3C7'], aggregation: ['latest'], aggregationPeriod: ['realtime'],
      subLabel: [''], decimalPlaces: [1], displayOrder: [100],
      showBar: [true], barMin: [0], barMax: [100],
      showTrend: [false], page: ['dashboard'],
    });
  }

  buildSeriesGroup(s?: Partial<GraphSeries>): FormGroup {
    return this.fb.group({
      parameter: [s?.parameter || 'internalTemperature'],
      label: [s?.label || 'Series'],
      color: [s?.color || '#00B8A9'],
      yAxis: [s?.yAxis || 'left'],
      aggregation: [s?.aggregation || 'avg'],
      borderDash: [s?.borderDash || []],
      fill: [s?.fill || false],
    });
  }

  addSeries(): void { this.seriesArray.push(this.buildSeriesGroup()); }
  removeSeries(i: number): void { if (this.seriesArray.length > 1) this.seriesArray.removeAt(i); }

  // ─── Parameter CRUD ────────────────────────────────────────────────────────
  openParamModal(p?: Parameter): void {
    this.editingParam = p || null;
    this.buildForms();
    if (p) this.paramForm.patchValue(p as any);
    this.showParamModal = true;
  }

  saveParam(): void {
    if (this.paramForm.invalid) return;
    this.saving = true;
    const val = this.paramForm.value;
    const obs = this.editingParam?._id
      ? this.api.put(`/config/parameters/${this.editingParam._id}`, val)
      : this.api.post('/config/parameters', val);
    obs.subscribe({
      next: () => { this.saving = false; this.closeModals(); this.showToast('success', `Parameter ${this.editingParam?._id ? 'updated' : 'created'}`); this.loadParameters(); },
      error: (e) => { this.saving = false; this.showToast('error', e.error?.message || 'Save failed'); }
    });
  }

  deleteParam(p: Parameter): void {
    this.confirmDelete = { name: p.label };
    this.deleteCallback = () => {
      this.api.delete(`/config/parameters/${p._id}`).subscribe({
        next: () => { this.showToast('success', 'Parameter deleted'); this.loadParameters(); },
        error: (e) => this.showToast('error', e.error?.message || 'Delete failed')
      });
    };
  }

  toggleParamVisibility(p: Parameter): void {
    this.api.patch(`/config/parameters/${p._id}/toggle`).subscribe({
      next: (r: any) => { p.isVisible = r.data.isVisible; },
      error: () => {}
    });
  }

  // ─── Alarm Rules CRUD ──────────────────────────────────────────────────────
  openAlarmModal(r?: AlarmRule): void {
    this.editingAlarm = r || null;
    this.alarmTestResult = null;
    this.buildForms();
    if (r) this.alarmForm.patchValue(r as any);
    this.showAlarmModal = true;
  }

  saveAlarmRule(): void {
    if (this.alarmForm.invalid) return;
    this.saving = true;
    const val = this.alarmForm.value;
    const obs = this.editingAlarm?._id
      ? this.api.put(`/config/alarm-rules/${this.editingAlarm._id}`, val)
      : this.api.post('/config/alarm-rules', val);
    obs.subscribe({
      next: () => { this.saving = false; this.closeModals(); this.showToast('success', `Alarm rule ${this.editingAlarm?._id ? 'updated' : 'created'}`); this.loadAlarmRules(); },
      error: (e) => { this.saving = false; this.showToast('error', e.error?.message || 'Save failed'); }
    });
  }

  testAlarmRule(r: AlarmRule): void {
    this.api.post(`/config/alarm-rules/${r._id}/test`, { machineId: 'CM-042' }).subscribe({
      next: (res: any) => this.alarmTestResult = res.data,
      error: (e) => this.showToast('error', e.error?.message || 'Test failed')
    });
  }

  testCurrentAlarmRule(): void {
    if (!this.editingAlarm?._id) return;
    this.testAlarmRule(this.editingAlarm);
  }

  toggleAlarmRule(r: AlarmRule): void {
    this.api.patch(`/config/alarm-rules/${r._id}/toggle`).subscribe({
      next: (res: any) => { r.isActive = res.data.isActive; },
      error: () => {}
    });
  }

  deleteAlarmRule(r: AlarmRule): void {
    this.confirmDelete = { name: r.name };
    this.deleteCallback = () => {
      this.api.delete(`/config/alarm-rules/${r._id}`).subscribe({
        next: () => { this.showToast('success', 'Alarm rule deleted'); this.loadAlarmRules(); },
        error: (e) => this.showToast('error', e.error?.message || 'Delete failed')
      });
    };
  }

  // ─── Graphs CRUD ───────────────────────────────────────────────────────────
  openGraphModal(g?: AnalyticsGraph): void {
    this.editingGraph = g || null;
    this.buildForms();
    if (g) {
      this.graphForm.patchValue({ ...g, series: [] });
      const seriesArr = this.graphForm.get('series') as FormArray;
      while (seriesArr.length) seriesArr.removeAt(0);
      g.series.forEach(s => seriesArr.push(this.buildSeriesGroup(s)));
    }
    this.showGraphModal = true;
  }

  saveGraph(): void {
    if (this.graphForm.invalid) return;
    this.saving = true;
    const val = this.graphForm.value;
    const obs = this.editingGraph?._id
      ? this.api.put(`/config/graphs/${this.editingGraph._id}`, val)
      : this.api.post('/config/graphs', val);
    obs.subscribe({
      next: () => { this.saving = false; this.closeModals(); this.showToast('success', `Graph ${this.editingGraph?._id ? 'updated' : 'created'}`); this.loadGraphs(); },
      error: (e) => { this.saving = false; this.showToast('error', e.error?.message || 'Save failed'); }
    });
  }

  deleteGraph(g: AnalyticsGraph): void {
    this.confirmDelete = { name: g.name };
    this.deleteCallback = () => {
      this.api.delete(`/config/graphs/${g._id}`).subscribe({
        next: () => { this.showToast('success', 'Graph deleted'); this.loadGraphs(); },
        error: (e) => this.showToast('error', e.error?.message || 'Delete failed')
      });
    };
  }

  pinGraph(g: AnalyticsGraph): void {
    this.api.patch(`/config/graphs/${g._id}/pin`).subscribe({
      next: (r: any) => { g.isPinned = r.data.isPinned; },
      error: () => {}
    });
  }

  toggleGraphVisibility(g: AnalyticsGraph): void {
    this.api.put(`/config/graphs/${g._id}`, { ...g, isVisible: !g.isVisible }).subscribe({
      next: () => { g.isVisible = !g.isVisible; },
      error: () => {}
    });
  }

  buildPreviewCharts(): void {
    this.previewCharts.forEach(c => c.destroy());
    this.previewCharts.clear();
    this.graphs.forEach(g => {
      const canvas = document.getElementById('gc-' + g._id) as HTMLCanvasElement;
      if (!canvas) return;
      const labels = Array.from({ length: 12 }, (_, i) => `${i * 2}h`);
      const chart = new Chart(canvas, {
        type: g.chartType === 'bar' ? 'bar' : 'line',
        data: {
          labels,
          datasets: g.series.map(s => ({
            label: s.label,
            data: Array.from({ length: 12 }, () => Math.random() * 60 + 20),
            borderColor: s.color,
            backgroundColor: s.color + '30',
            borderWidth: 1.5,
            pointRadius: 0,
            tension: 0.4,
            fill: s.fill,
            borderDash: s.borderDash || [],
            yAxisID: 'y',
          }))
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { display: false },
            y: { display: false }
          }
        }
      });
      this.previewCharts.set(g._id, chart);
    });
  }

  // ─── KPI CRUD ──────────────────────────────────────────────────────────────
  openKpiModal(k?: KPI): void {
    this.editingKpi = k || null;
    this.buildForms();
    if (k) this.kpiForm.patchValue(k as any);
    this.showKpiModal = true;
  }

  saveKpi(): void {
    if (this.kpiForm.invalid) return;
    this.saving = true;
    const val = this.kpiForm.value;
    const obs = this.editingKpi?._id
      ? this.api.put(`/config/kpis/${this.editingKpi._id}`, val)
      : this.api.post('/config/kpis', val);
    obs.subscribe({
      next: () => { this.saving = false; this.closeModals(); this.showToast('success', `KPI ${this.editingKpi?._id ? 'updated' : 'created'}`); this.loadKpis(); },
      error: (e) => { this.saving = false; this.showToast('error', e.error?.message || 'Save failed'); }
    });
  }

  deleteKpi(k: KPI): void {
    this.confirmDelete = { name: k.label };
    this.deleteCallback = () => {
      this.api.delete(`/config/kpis/${k._id}`).subscribe({
        next: () => { this.showToast('success', 'KPI deleted'); this.loadKpis(); },
        error: (e) => this.showToast('error', e.error?.message || 'Delete failed')
      });
    };
  }

  toggleKpiVisibility(k: KPI): void {
    this.api.patch(`/config/kpis/${k._id}/toggle`).subscribe({
      next: (r: any) => { k.isVisible = r.data.isVisible; },
      error: () => {}
    });
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────
  closeModals(): void {
    this.showParamModal = this.showAlarmModal = this.showGraphModal = this.showKpiModal = false;
    this.editingParam = this.editingAlarm = this.editingGraph = this.editingKpi = null;
    this.alarmTestResult = null;
  }

  executeDelete(): void {
    if (this.deleteCallback) { this.deleteCallback(); this.deleteCallback = null; }
    this.confirmDelete = null;
  }

  showToast(type: string, message: string): void {
    this.toast = { type, message };
    setTimeout(() => this.toast = null, 4000);
  }

  getCategoryClass(cat: string): string {
    return { sensor:'info', actuator:'composting', config:'warning', computed:'maintenance', custom:'online' }[cat] || '';
  }

  getOperatorLabel(op: string): string {
    return { gt:'>', gte:'≥', lt:'<', lte:'≤', eq:'=', neq:'≠', change:'Δ' }[op] || op;
  }

  getChartIcon(type: string): string {
    return { line:'show_chart', bar:'bar_chart', area:'area_chart', scatter:'scatter_plot', doughnut:'donut_large' }[type] || 'analytics';
  }

  ngOnDestroy(): void {
    this.previewCharts.forEach(c => c.destroy());
    this.destroy$.next();
    this.destroy$.complete();
  }
}
