// frontend/src/app/app.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router, NavigationEnd, NavigationStart } from '@angular/router';
import { Subject, interval } from 'rxjs';
import { filter, takeUntil, startWith, switchMap } from 'rxjs/operators';
import { ApiService } from './core/services/core.services';

interface NavItem {
  label: string; icon: string; route: string; badge?: number; section?: string;
}

@Component({
  selector: 'app-root',
  template: `
<div class="app-shell" *ngIf="isAuthenticated; else loginTemplate">
  <!-- Dark left navigation -->
  <nav class="app-nav" [class.collapsed]="navCollapsed" role="navigation" aria-label="Main navigation">
    <!-- Brand -->
    <div class="nav-brand">
      <div class="brand-icon" aria-hidden="true">S</div>
      <div class="brand-text">
        <div class="brand-name">sylCloud</div>
        <div class="brand-sub">CompostIQ</div>
      </div>
    </div>

    <!-- Scrollable nav body -->
    <div style="flex:1;overflow-y:auto;overflow-x:hidden;">

      <div class="nav-section">
        <div class="nav-section-label">Overview</div>
        <a class="nav-item" [class.active]="isActive('/dashboard')" routerLink="/dashboard" aria-label="Dashboard">
          <mat-icon aria-hidden="true">dashboard</mat-icon>
          <span class="nav-label">Dashboard</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/live')" routerLink="/live" aria-label="Live monitoring">
          <mat-icon aria-hidden="true">sensors</mat-icon>
          <span class="nav-label">Live Monitoring</span>
          <span aria-hidden="true" style="width:6px;height:6px;border-radius:50%;background:#1A7F37;animation:pulse 1.5s infinite;flex-shrink:0;"></span>
        </a>
        <a class="nav-item" [class.active]="isActive('/map')" routerLink="/map">
          <mat-icon aria-hidden="true">map</mat-icon>
          <span class="nav-label">Location Map</span>
        </a>
      </div>

      <div class="nav-section">
        <div class="nav-section-label">Intelligence</div>
        <a class="nav-item" [class.active]="isActive('/analytics')" routerLink="/analytics">
          <mat-icon aria-hidden="true">bar_chart</mat-icon>
          <span class="nav-label">Analytics</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/bi')" routerLink="/bi">
          <mat-icon aria-hidden="true">insights</mat-icon>
          <span class="nav-label">Business Intelligence</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/predictive')" routerLink="/predictive">
          <mat-icon aria-hidden="true">build_circle</mat-icon>
          <span class="nav-label">Predictive Maintenance</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/ai')" routerLink="/ai">
          <mat-icon aria-hidden="true">psychology</mat-icon>
          <span class="nav-label">AI Insights</span>
        </a>
      </div>

      <div class="nav-section">
        <div class="nav-section-label">Operations</div>
        <a class="nav-item" [class.active]="isActive('/alarms')" routerLink="/alarms" [attr.aria-label]="'Alarm management' + (activeAlarmCount > 0 ? ', ' + activeAlarmCount + ' active alarms' : '')">
          <mat-icon aria-hidden="true">notifications_active</mat-icon>
          <span class="nav-label">Alarm Management</span>
          <span class="nav-badge" *ngIf="activeAlarmCount > 0" aria-hidden="true">{{ activeAlarmCount }}</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/control')" routerLink="/control">
          <mat-icon aria-hidden="true">settings_remote</mat-icon>
          <span class="nav-label">Remote Control</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/reports')" routerLink="/reports">
          <mat-icon aria-hidden="true">assessment</mat-icon>
          <span class="nav-label">Reports</span>
        </a>
      </div>

      <div class="nav-section">
        <div class="nav-section-label">Administration</div>
        <a class="nav-item" [class.active]="isActive('/machines')" routerLink="/machines">
          <mat-icon aria-hidden="true">precision_manufacturing</mat-icon>
          <span class="nav-label">Machines</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/gateway')" routerLink="/gateway">
          <mat-icon aria-hidden="true">router</mat-icon>
          <span class="nav-label">IoT Gateway</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/config')" routerLink="/config" *ngIf="canAdmin">
          <mat-icon aria-hidden="true">tune</mat-icon>
          <span class="nav-label">Configuration</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/licensing')" routerLink="/licensing" *ngIf="canAdmin">
          <mat-icon aria-hidden="true">verified</mat-icon>
          <span class="nav-label">License Management</span>
        </a>
        <a class="nav-item" [class.active]="isActive('/users')" routerLink="/users" *ngIf="canAdmin">
          <mat-icon aria-hidden="true">manage_accounts</mat-icon>
          <span class="nav-label">Users</span>
        </a>
      </div>
    </div>

    <!-- Bottom nav -->
    <div style="border-top:1px solid var(--nav-border);padding:6px 0;">
      <!-- Current user pill -->
      <div style="padding:8px 14px;display:flex;align-items:center;gap:8px;overflow:hidden;">
        <div style="width:28px;height:28px;border-radius:50%;background:var(--brand-primary);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:white;flex-shrink:0;">
          {{ userInitials }}
        </div>
        <div class="nav-label" style="min-width:0;">
          <div style="font-size:12px;font-weight:500;color:var(--nav-text-active);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ currentUser?.name }}</div>
          <div style="font-size:10px;color:var(--nav-text);text-transform:uppercase;letter-spacing:.3px;">{{ currentUser?.role }}</div>
        </div>
      </div>
      <button class="nav-item" (click)="toggleNav()" [attr.aria-label]="navCollapsed ? 'Expand navigation' : 'Collapse navigation'" style="width:100%;border:none;background:none;cursor:pointer;text-align:left;">
        <mat-icon aria-hidden="true">{{ navCollapsed ? 'chevron_right' : 'chevron_left' }}</mat-icon>
        <span class="nav-label">Collapse</span>
      </button>
      <button class="nav-item" (click)="logout()" aria-label="Sign out" style="width:100%;border:none;background:none;cursor:pointer;text-align:left;color:var(--nav-text);">
        <mat-icon aria-hidden="true">logout</mat-icon>
        <span class="nav-label">Sign out</span>
      </button>
    </div>
  </nav>

  <!-- Main content area -->
  <div class="app-main">
    <!-- Top header -->
    <header class="app-header" role="banner">
      <!-- Page title -->
      <div style="flex:1;min-width:0;">
        <div style="font-size:14px;font-weight:600;color:var(--text-primary);line-height:1.2;">{{ pageTitle }}</div>
        <div style="font-size:11px;color:var(--text-tertiary);">{{ breadcrumb }}</div>
      </div>

      <!-- Machine selector -->
      <mat-select [(ngModel)]="selectedMachineId" placeholder="All machines"
        style="width:190px;font-size:13px;" aria-label="Select machine"
        (selectionChange)="onMachineSelect($event.value)">
        <mat-option value="">All machines</mat-option>
        <mat-option *ngFor="let m of machines" [value]="m.machineId">
          <span class="status-dot" [ngClass]="m.status"></span> {{ m.name }}
        </mat-option>
      </mat-select>

      <!-- WS live indicator -->
      <div class="live-indicator" *ngIf="wsConnected" role="status" aria-live="polite">Live</div>
      <div style="font-size:11px;color:var(--text-tertiary);" *ngIf="!wsConnected" role="status">Connecting...</div>

      <!-- Alarm bell -->
      <a routerLink="/alarms" mat-icon-button style="position:relative;display:flex;align-items:center;" [attr.aria-label]="activeAlarmCount + ' active alarms'">
        <mat-icon [style.color]="activeAlarmCount > 0 ? 'var(--critical)' : 'var(--text-secondary)'">
          {{ activeAlarmCount > 0 ? 'notifications_active' : 'notifications' }}
        </mat-icon>
        <span *ngIf="activeAlarmCount > 0" aria-hidden="true"
          style="position:absolute;top:4px;right:4px;width:8px;height:8px;border-radius:50%;background:var(--critical);border:2px solid white;"></span>
      </a>

      <!-- User avatar + menu trigger -->
      <button mat-icon-button [matMenuTriggerFor]="userMenu" aria-label="User menu"
        style="width:34px;height:34px;border-radius:50%;background:var(--brand-primary);color:white;font-size:13px;font-weight:700;border:none;">
        {{ userInitials }}
      </button>
      <mat-menu #userMenu="matMenu">
        <div style="padding:12px 16px;border-bottom:1px solid var(--card-border);pointer-events:none;">
          <div style="font-size:13px;font-weight:500;">{{ currentUser?.name }}</div>
          <div style="font-size:11px;color:var(--text-secondary);">{{ currentUser?.email }}</div>
          <span class="status-badge info" style="margin-top:4px;display:inline-flex;">{{ currentUser?.role | titlecase }}</span>
        </div>
        <button mat-menu-item routerLink="/users" *ngIf="canAdmin">
          <mat-icon>manage_accounts</mat-icon> Manage users
        </button>
        <button mat-menu-item routerLink="/config" *ngIf="canAdmin">
          <mat-icon>tune</mat-icon> Configuration
        </button>
        <mat-divider></mat-divider>
        <button mat-menu-item (click)="logout()">
          <mat-icon>logout</mat-icon> Sign out
        </button>
      </mat-menu>
    </header>

    <!-- Page loading indicator -->
    <div *ngIf="pageLoading" style="height:2px;background:var(--content-bg-deep);overflow:hidden;">
      <div style="height:100%;background:var(--brand-primary);animation:slide-progress 1.5s ease-in-out infinite;"></div>
    </div>

    <!-- Routed content -->
    <main class="app-content" role="main" id="main-content">
      <router-outlet></router-outlet>
    </main>
  </div>
</div>

<ng-template #loginTemplate>
  <router-outlet></router-outlet>
</ng-template>
  `,
  styles: [`
    :host { display:block; height:100vh; }
    .status-dot { display:inline-block; width:6px; height:6px; border-radius:50%; margin-right:5px; background:#9ca3af; }
    .status-dot.composting { background:#00796B; }
    .status-dot.online     { background:#1A7F37; }
    .status-dot.offline    { background:#CF222E; }
    .status-dot.power_save { background:#F57C00; }
    .status-dot.alarm      { background:#CF222E; }
    .status-dot.feeding    { background:#2E7D32; }
    @keyframes slide-progress { 0%{transform:translateX(-100%)} 100%{transform:translateX(400%)} }
  `]
})
export class AppComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  navCollapsed   = false;
  pageTitle      = 'Dashboard';
  breadcrumb     = 'sylCloud CompostIQ';
  pageLoading    = false;
  machines: any[] = [];
  selectedMachineId = '';
  activeAlarmCount  = 0;
  wsConnected       = false;
  currentUser: any  = null;

  get isAuthenticated(): boolean { return !!localStorage.getItem('sc_token'); }
  get canAdmin(): boolean { return ['superadmin','admin'].includes(this.currentUser?.role); }
  get userInitials(): string {
    const name = this.currentUser?.name || '';
    return name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase() || 'U';
  }

  private readonly routeTitles: Record<string, [string, string]> = {
    '/dashboard':  ['Dashboard', 'Fleet overview'],
    '/live':       ['Live Monitoring', 'Real-time parameters'],
    '/map':        ['Location Map', 'Machine locations'],
    '/analytics':  ['Analytics', 'Trends & data'],
    '/bi':         ['Business Intelligence', 'ROI & sustainability'],
    '/predictive': ['Predictive Maintenance', 'Component health'],
    '/ai':         ['AI Insights', 'Recommendations'],
    '/alarms':     ['Alarm Management', 'Active & historical alarms'],
    '/control':    ['Remote Control', 'Device commands'],
    '/reports':    ['Reports', 'Export & schedule'],
    '/machines':   ['Machine Fleet', 'Device management'],
    '/gateway':    ['IoT Gateway', 'Connectivity'],
    '/config':     ['Configuration', 'Parameters · Alarms · Graphs · KPIs'],
    '/licensing':  ['License Management', 'Subscriptions'],
    '/users':      ['Users', 'Access management'],
  };

  constructor(private router: Router, private api: ApiService) {}

  ngOnInit(): void {
    // Load current user
    const stored = localStorage.getItem('sc_user');
    if (stored) { try { this.currentUser = JSON.parse(stored); } catch { this.logout(); } }

    // Navigation events
    this.router.events.pipe(takeUntil(this.destroy$)).subscribe(e => {
      if (e instanceof NavigationStart) this.pageLoading = true;
      if (e instanceof NavigationEnd) {
        this.pageLoading = false;
        this.updatePageMeta(e.url);
      }
    });

    // Load machine list for header selector (if authenticated)
    if (this.isAuthenticated) {
      this.api.get<any[]>('/machines', { limit: 200 }).subscribe({
        next: (r: any) => this.machines = r.data || [],
        error: () => {}
      });

      // Poll alarm count every 30s
      interval(30000).pipe(startWith(0), takeUntil(this.destroy$)).subscribe(() => {
        this.api.get<any>('/alarms', { status: 'active', limit: 1 }).subscribe({
          next: (r: any) => this.activeAlarmCount = r.total || 0,
          error: () => {}
        });
      });

      // Refresh token 1 hour before expiry (poll every 60s)
      interval(60000).pipe(takeUntil(this.destroy$)).subscribe(() => this.checkTokenExpiry());
    }
  }

  updatePageMeta(url: string): void {
    const found = Object.entries(this.routeTitles).find(([path]) => url.startsWith(path));
    if (found) {
      this.pageTitle  = found[1][0];
      this.breadcrumb = found[1][1];
      document.title  = `${found[1][0]} — sylCloud CompostIQ`;
    }
  }

  checkTokenExpiry(): void {
    const token = localStorage.getItem('sc_token');
    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const expiresIn = payload.exp * 1000 - Date.now();
      if (expiresIn < 3600000) { // Refresh if < 1 hour left
        this.api.post('/auth/refresh', {}).subscribe({
          next: (r: any) => { if (r.token) localStorage.setItem('sc_token', r.token); },
          error: () => {}
        });
      }
      if (expiresIn <= 0) this.logout();
    } catch { this.logout(); }
  }

  isActive(path: string): boolean { return this.router.url.startsWith(path); }
  toggleNav(): void { this.navCollapsed = !this.navCollapsed; }
  onMachineSelect(_id: string): void { /* child components subscribe to route params or a shared service */ }

  logout(): void {
    localStorage.removeItem('sc_token');
    localStorage.removeItem('sc_user');
    this.currentUser = null;
    this.router.navigate(['/login']);
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
