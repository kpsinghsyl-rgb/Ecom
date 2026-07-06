// frontend/src/app/modules/control/control.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MachineService } from '../../core/services/machine.service';
import { Machine } from '../../core/store/app.state';

@Component({
  selector: 'app-control',
  template: `
<div class="page-header">
  <div>
    <div class="page-title">Remote Control — {{ machine?.name }}</div>
    <div class="page-subtitle">{{ machine?.machineId }} · Role: {{ userRole }} · All changes are logged</div>
  </div>
  <div class="page-actions">
    <div style="background:var(--status-info-bg); color:var(--status-info); font-size:11px; padding:6px 12px; border-radius:6px; display:flex; align-items:center; gap:6px;">
      <mat-icon style="font-size:14px;width:14px;height:14px;">security</mat-icon>
      Changes require confirmation and are audit-logged
    </div>
  </div>
</div>

<!-- Command result toast -->
<div *ngIf="commandResult" [style.background]="commandResult.success ? 'var(--status-online-bg)' : 'var(--status-offline-bg)'"
  style="padding:10px 16px; border-radius:8px; margin-bottom:16px; font-size:13px; display:flex; align-items:center; gap:8px;"
  [style.color]="commandResult.success ? 'var(--status-online)' : 'var(--status-offline)'">
  <mat-icon style="font-size:16px;width:16px;height:16px;">{{ commandResult.success ? 'check_circle' : 'error' }}</mat-icon>
  {{ commandResult.message }}
</div>

<!-- Tab nav -->
<div class="filter-chips mb-6">
  <div class="filter-chip" *ngFor="let tab of tabs" [class.active]="activeTab===tab.id" (click)="activeTab=tab.id">
    <mat-icon style="font-size:13px;width:13px;height:13px;">{{ tab.icon }}</mat-icon> {{ tab.label }}
  </div>
</div>

<!-- Temperature & Hysteresis -->
<ng-container *ngIf="activeTab==='temperature'">
  <div class="grid-2">
    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>thermostat</mat-icon> Temperature setpoints</div></div>
      <div class="sc-card-body">
        <form [formGroup]="tempForm">
          <ng-container *ngFor="let ctrl of tempControls">
            <div style="margin-bottom:20px;">
              <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
                <span>{{ ctrl.label }}</span>
                <span style="font-weight:600; color:var(--brand-primary);">{{ tempForm.get(ctrl.key)?.value }}{{ ctrl.unit }}</span>
              </div>
              <input type="range" class="sc-range" [formControlName]="ctrl.key" [min]="ctrl.min" [max]="ctrl.max">
              <div style="display:flex; justify-content:space-between; font-size:10px; color:var(--text-tertiary); margin-top:2px;">
                <span>{{ ctrl.min }}{{ ctrl.unit }}</span><span>{{ ctrl.max }}{{ ctrl.unit }}</span>
              </div>
            </div>
          </ng-container>
          <button mat-raised-button color="primary" (click)="applyTemp()" style="width:100%">
            Apply temperature settings
          </button>
        </form>
      </div>
    </div>

    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>tune</mat-icon> Hysteresis settings</div></div>
      <div class="sc-card-body">
        <form [formGroup]="hysteresisForm">
          <div style="margin-bottom:20px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
              <span>Internal hysteresis</span>
              <span style="font-weight:600; color:var(--brand-primary);">± {{ hysteresisForm.get('internalHysteresis')?.value }}°C</span>
            </div>
            <input type="range" class="sc-range" formControlName="internalHysteresis" min="1" max="10">
          </div>
          <div style="margin-bottom:20px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
              <span>Surface hysteresis</span>
              <span style="font-weight:600; color:var(--brand-primary);">± {{ hysteresisForm.get('surfaceHysteresis')?.value }}°C</span>
            </div>
            <input type="range" class="sc-range" formControlName="surfaceHysteresis" min="1" max="10">
          </div>
          <button mat-raised-button color="primary" (click)="applyHysteresis()" style="width:100%">
            Apply hysteresis
          </button>
        </form>
      </div>
    </div>
  </div>
</ng-container>

<!-- Power mode parameters -->
<ng-container *ngIf="activeTab==='powermode'">
  <div class="grid-2">
    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>bolt</mat-icon> Power mode parameters</div></div>
      <div class="sc-card-body">
        <form [formGroup]="powerModeForm">
          <ng-container *ngFor="let ctrl of powerModeControls">
            <div style="margin-bottom:20px;">
              <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
                <span>{{ ctrl.label }}</span>
                <span style="font-weight:600; color:var(--brand-primary);">{{ powerModeForm.get(ctrl.key)?.value }}{{ ctrl.unit }}</span>
              </div>
              <input type="range" class="sc-range" [formControlName]="ctrl.key" [min]="ctrl.min" [max]="ctrl.max" [step]="ctrl.step||1">
            </div>
          </ng-container>
          <!-- Blower toggle -->
          <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 0; border-top:1px solid var(--card-border);">
            <span style="font-size:13px;">Blower on in power mode</span>
            <div class="sc-toggle" [class.on]="powerModeForm.get('powerModeBlowerOn')?.value"
              (click)="toggleFormBool(powerModeForm, 'powerModeBlowerOn')"></div>
          </div>
          <button mat-raised-button color="primary" (click)="applyPowerMode()" style="width:100%; margin-top:12px;">
            Apply power mode settings
          </button>
        </form>
      </div>
    </div>

    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>battery_saver</mat-icon> Power save mode parameters</div></div>
      <div class="sc-card-body">
        <form [formGroup]="powerSaveForm">
          <ng-container *ngFor="let ctrl of powerSaveControls">
            <div style="margin-bottom:20px;">
              <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
                <span>{{ ctrl.label }}</span>
                <span style="font-weight:600; color:var(--brand-primary);">{{ powerSaveForm.get(ctrl.key)?.value }}{{ ctrl.unit }}</span>
              </div>
              <input type="range" class="sc-range" [formControlName]="ctrl.key" [min]="ctrl.min" [max]="ctrl.max">
            </div>
          </ng-container>
          <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 0; border-top:1px solid var(--card-border);">
            <span style="font-size:13px;">Blower on in power save</span>
            <div class="sc-toggle" [class.on]="powerSaveForm.get('powerSaveModeBlowerOn')?.value"
              (click)="toggleFormBool(powerSaveForm, 'powerSaveModeBlowerOn')"></div>
          </div>
          <button mat-raised-button color="primary" (click)="applyPowerSave()" style="width:100%; margin-top:12px;">
            Apply power save settings
          </button>
        </form>
      </div>
    </div>
  </div>
</ng-container>

<!-- Moisture & agitator -->
<ng-container *ngIf="activeTab==='moisture'">
  <div class="grid-2">
    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>water_drop</mat-icon> Moisture & agitator loading params</div></div>
      <div class="sc-card-body">
        <form [formGroup]="moistureForm">
          <div style="margin-bottom:20px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
              <span>Power save moisture trigger</span>
              <span style="font-weight:600; color:var(--brand-primary);">{{ moistureForm.get('powerSaveMoisture')?.value }}%</span>
            </div>
            <input type="range" class="sc-range" formControlName="powerSaveMoisture" min="20" max="70">
          </div>
          <div style="margin-bottom:20px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
              <span>Agitator forward time while loading</span>
              <span style="font-weight:600; color:var(--brand-primary);">{{ moistureForm.get('agitatorForwardTimeWhileLoading')?.value }}s</span>
            </div>
            <input type="range" class="sc-range" formControlName="agitatorForwardTimeWhileLoading" min="5" max="60">
          </div>
          <div style="margin-bottom:20px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
              <span>Agitator reverse time while loading</span>
              <span style="font-weight:600; color:var(--brand-primary);">{{ moistureForm.get('agitatorReverseTimeWhileLoading')?.value }}s</span>
            </div>
            <input type="range" class="sc-range" formControlName="agitatorReverseTimeWhileLoading" min="5" max="30">
          </div>
          <button mat-raised-button color="primary" (click)="applyMoisture()" style="width:100%;">Apply</button>
        </form>
      </div>
    </div>

    <div class="sc-card">
      <div class="sc-card-header"><div class="sc-card-title"><mat-icon>autorenew</mat-icon> Auto reverse & sensor bypass</div></div>
      <div class="sc-card-body">
        <ng-container *ngFor="let ctrl of bypassControls">
          <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 0; border-bottom:1px solid var(--card-border);">
            <div>
              <div style="font-size:13px; font-weight:500;">{{ ctrl.label }}</div>
              <div class="text-xs text-tertiary" [style.color]="ctrl.warning ? 'var(--warning-light)' : 'var(--text-tertiary)'">
                {{ ctrl.warning ? '⚠ Safety critical' : ctrl.sub }}
              </div>
            </div>
            <div class="sc-toggle" [class.on]="ctrl.value" [class.warning]="ctrl.warning && ctrl.value"
              (click)="toggleBypass(ctrl)"></div>
          </div>
        </ng-container>
        <button mat-raised-button color="primary" (click)="applyBypass()" style="width:100%; margin-top:12px;">
          Apply bypass & auto-reverse settings
        </button>
      </div>
    </div>
  </div>
</ng-container>

<!-- Command history -->
<div class="sc-card mt-6">
  <div class="sc-card-header"><div class="sc-card-title"><mat-icon>history</mat-icon> Command history</div></div>
  <div style="overflow-x:auto;">
    <table class="sc-table">
      <thead><tr><th>Time</th><th>Command</th><th>Issued by</th><th>Status</th><th>Payload</th></tr></thead>
      <tbody>
        <tr *ngFor="let cmd of commandHistory">
          <td class="text-xs text-tertiary">{{ cmd.issuedAt | date:'dd/MM HH:mm:ss' }}</td>
          <td style="font-weight:500;">{{ cmd.commandType }}</td>
          <td>{{ cmd.issuedBy?.name || 'System' }}</td>
          <td><span class="status-badge" [ngClass]="cmd.status==='sent'?'online':'offline'">{{ cmd.status }}</span></td>
          <td class="td-mono text-xs">{{ cmd.payload | json }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
  `,
})
export class ControlComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  machineId = 'CM-042';
  machine: Machine | null = null;
  commandResult: { success: boolean; message: string } | null = null;
  commandHistory: any[] = [];
  activeTab = 'temperature';
  userRole = 'Admin';

  tabs = [
    { id:'temperature', label:'Temperature', icon:'thermostat' },
    { id:'powermode',   label:'Power mode',  icon:'bolt' },
    { id:'moisture',    label:'Moisture & agitator', icon:'water_drop' },
  ];

  tempControls = [
    { key:'internalTempMin', label:'Min internal temp',  unit:'°C', min:35, max:65 },
    { key:'internalTempMax', label:'Max internal temp',  unit:'°C', min:60, max:90 },
    { key:'surfaceTempMin',  label:'Min surface temp',   unit:'°C', min:25, max:45 },
    { key:'surfaceTempMax',  label:'Max surface temp',   unit:'°C', min:40, max:70 },
  ];

  powerModeControls = [
    { key:'powerModeForwardTime',  label:'Forward time',  unit:'s', min:10, max:120 },
    { key:'powerModeReverseTime',  label:'Reverse time',  unit:'s', min:5,  max:60  },
    { key:'powerModeIntervalTime', label:'Interval time', unit:'s', min:30, max:300 },
    { key:'powerModeDelayTime',    label:'Delay time',    unit:'s', min:1,  max:30  },
  ];

  powerSaveControls = [
    { key:'powerSaveModeForwardTime',  label:'Forward time',  unit:'s', min:10, max:120 },
    { key:'powerSaveModeReverseTime',  label:'Reverse time',  unit:'s', min:5,  max:60  },
    { key:'powerSaveModeIntervalTime', label:'Interval time', unit:'s', min:30, max:300 },
    { key:'powerSaveModeDelayTime',    label:'Delay time',    unit:'s', min:1,  max:30  },
  ];

  bypassControls: any[] = [];

  tempForm!: FormGroup;
  hysteresisForm!: FormGroup;
  powerModeForm!: FormGroup;
  powerSaveForm!: FormGroup;
  moistureForm!: FormGroup;

  constructor(
    private route: ActivatedRoute,
    private fb: FormBuilder,
    private machineService: MachineService
  ) {}

  ngOnInit(): void {
    this.machineId = this.route.snapshot.params['machineId'] || 'CM-042';
    this.buildForms();
    this.loadMachine();
    this.loadCommandHistory();
  }

  buildForms(): void {
    this.tempForm = this.fb.group({ internalTempMin:[55], internalTempMax:[70], surfaceTempMin:[35], surfaceTempMax:[50] });
    this.hysteresisForm = this.fb.group({ internalHysteresis:[3], surfaceHysteresis:[4] });
    this.powerModeForm = this.fb.group({ powerModeForwardTime:[45], powerModeReverseTime:[15], powerModeIntervalTime:[120], powerModeDelayTime:[5], powerModeBlowerOn:[true] });
    this.powerSaveForm = this.fb.group({ powerSaveModeForwardTime:[30], powerSaveModeReverseTime:[10], powerSaveModeIntervalTime:[180], powerSaveModeDelayTime:[8], powerSaveModeBlowerOn:[false] });
    this.moistureForm = this.fb.group({ powerSaveMoisture:[40], agitatorForwardTimeWhileLoading:[20], agitatorReverseTimeWhileLoading:[10] });
    this.bypassControls = [
      { key:'shredderDoorSensorBypass', label:'Shredder door sensor bypass', sub:'Bypass sensor reading', value:false, warning:true },
      { key:'unloadingDoorSensorBypass', label:'Unloading door sensor bypass', sub:'Bypass sensor reading', value:false, warning:true },
      { key:'shredderAutoReverseEnabled', label:'Shredder auto-reverse', sub:'On jam detection', value:true, warning:false },
      { key:'agitatorAutoReverseEnabled', label:'Agitator auto-reverse', sub:'On overload detection', value:true, warning:false },
      { key:'binLifterEnabled', label:'Bin lifter enabled', sub:'Allow bin lift commands', value:true, warning:false },
    ];
  }

  loadMachine(): void {
    this.machineService.getMachine(this.machineId).subscribe(m => {
      this.machine = m;
      if (m.config) {
        this.tempForm.patchValue(m.config as any);
        this.hysteresisForm.patchValue(m.config as any);
        this.powerModeForm.patchValue(m.config as any);
        this.powerSaveForm.patchValue(m.config as any);
        this.moistureForm.patchValue(m.config as any);
      }
    });
  }

  loadCommandHistory(): void {
    this.machineService.getCommandHistory(this.machineId).subscribe(h => this.commandHistory = h);
  }

  sendCommand(type: string, payload: any): void {
    this.machineService.sendCommand(this.machineId, type, payload).subscribe({
      next: () => {
        this.commandResult = { success: true, message: `${type} applied successfully` };
        this.loadCommandHistory();
        setTimeout(() => this.commandResult = null, 4000);
      },
      error: (err) => {
        this.commandResult = { success: false, message: `Failed: ${err.message}` };
      }
    });
  }

  applyTemp(): void { this.sendCommand('SET_CONFIG', this.tempForm.value); }
  applyHysteresis(): void { this.sendCommand('SET_CONFIG', this.hysteresisForm.value); }
  applyPowerMode(): void { this.sendCommand('SET_CONFIG', this.powerModeForm.value); }
  applyPowerSave(): void { this.sendCommand('SET_CONFIG', this.powerSaveForm.value); }
  applyMoisture(): void { this.sendCommand('SET_CONFIG', this.moistureForm.value); }
  applyBypass(): void {
    const payload = Object.fromEntries(this.bypassControls.map(c => [c.key, c.value]));
    this.sendCommand('SET_BYPASS', payload);
  }

  toggleFormBool(form: FormGroup, key: string): void {
    form.get(key)?.setValue(!form.get(key)?.value);
  }

  toggleBypass(ctrl: any): void { ctrl.value = !ctrl.value; }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
