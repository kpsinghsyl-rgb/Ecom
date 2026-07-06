// frontend/src/app/app.module.ts
import { NgModule, ErrorHandler, APP_INITIALIZER } from '@angular/core';
import { BrowserModule }            from '@angular/platform-browser';
import { BrowserAnimationsModule }  from '@angular/platform-browser/animations';
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { RouterModule, Routes }     from '@angular/router';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CommonModule }             from '@angular/common';

// Angular Material
import { MatButtonModule }         from '@angular/material/button';
import { MatIconModule }           from '@angular/material/icon';
import { MatSelectModule }         from '@angular/material/select';
import { MatInputModule }          from '@angular/material/input';
import { MatFormFieldModule }      from '@angular/material/form-field';
import { MatTabsModule }           from '@angular/material/tabs';
import { MatCardModule }           from '@angular/material/card';
import { MatTableModule }          from '@angular/material/table';
import { MatPaginatorModule }      from '@angular/material/paginator';
import { MatSnackBarModule, MatSnackBar } from '@angular/material/snack-bar';
import { MatDialogModule }         from '@angular/material/dialog';
import { MatTooltipModule }        from '@angular/material/tooltip';
import { MatSidenavModule }        from '@angular/material/sidenav';
import { MatProgressSpinnerModule }from '@angular/material/progress-spinner';
import { MatProgressBarModule }    from '@angular/material/progress-bar';
import { MatChipsModule }          from '@angular/material/chips';
import { MatSlideToggleModule }    from '@angular/material/slide-toggle';
import { MatSliderModule }         from '@angular/material/slider';
import { MatMenuModule }           from '@angular/material/menu';
import { MatBadgeModule }          from '@angular/material/badge';
import { MatDividerModule }        from '@angular/material/divider';
import { MatDatepickerModule }     from '@angular/material/datepicker';
import { MatNativeDateModule }     from '@angular/material/core';
import { MatCheckboxModule }       from '@angular/material/checkbox';

// NgRx
import { StoreModule }       from '@ngrx/store';
import { EffectsModule }     from '@ngrx/effects';
import { StoreDevtoolsModule } from '@ngrx/store-devtools';

// App
import { AppComponent }         from './app.component';
import { DashboardComponent }   from './modules/dashboard/dashboard.component';
import { LiveMonitoringComponent } from './modules/live-monitoring/live-monitoring.component';
import { AnalyticsComponent }   from './modules/analytics/analytics.component';
import { ControlComponent }     from './modules/control/control.component';
import { AlarmsComponent }      from './modules/alarms/alarms.component';
import { ConfigComponent }      from './modules/config/config.component';
import {
  BiComponent, PredictiveComponent, AiComponent, MapComponent,
  ReportsComponent, GatewayComponent, LicensingComponent,
  LoginComponent, UsersManagementComponent,
} from './modules/others.component';

// ─── HTTP Interceptor — attaches JWT and handles 401 globally ─────────────────
import { Injectable }                        from '@angular/core';
import { HttpInterceptor, HttpRequest, HttpHandler, HttpErrorResponse } from '@angular/common/http';
import { Router }                            from '@angular/router';
import { throwError }                        from 'rxjs';
import { catchError }                        from 'rxjs/operators';

@Injectable()
export class JwtInterceptor implements HttpInterceptor {
  constructor(private router: Router, private snackBar: MatSnackBar) {}

  intercept(req: HttpRequest<any>, next: HttpHandler) {
    const token = localStorage.getItem('sc_token');
    const authReq = token
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    return next.handle(authReq).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status === 401) {
          localStorage.removeItem('sc_token');
          localStorage.removeItem('sc_user');
          this.router.navigate(['/login']);
          this.snackBar.open('Session expired. Please sign in again.', 'Dismiss', { duration: 5000 });
        } else if (err.status === 403) {
          this.snackBar.open('Access denied. Insufficient permissions.', 'Dismiss', { duration: 4000 });
        } else if (err.status === 0) {
          this.snackBar.open('Cannot connect to server. Check your connection.', 'Dismiss', { duration: 5000 });
        }
        return throwError(() => err);
      })
    );
  }
}

// ─── Global error handler ─────────────────────────────────────────────────────
import { Injectable as Inj2 } from '@angular/core';

@Inj2()
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: any): void {
    // Don't log chunk load errors (lazy loading race conditions)
    if (error?.message?.includes('ChunkLoadError')) { window.location.reload(); return; }
    console.error('[GlobalError]', error);
    // In production: send to Sentry / error tracking service
  }
}

// ─── Auth Guard ───────────────────────────────────────────────────────────────
import { Injectable as Inj3, CanActivate, CanActivateChild } from '@angular/core';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

@Inj3({ providedIn: 'root' })
export class AuthGuard implements CanActivate, CanActivateChild {
  constructor(private router: Router) {}

  canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
    const token = localStorage.getItem('sc_token');
    if (!token) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: state.url } });
      return false;
    }
    // Basic expiry check without library
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.exp * 1000 < Date.now()) {
        localStorage.removeItem('sc_token');
        localStorage.removeItem('sc_user');
        this.router.navigate(['/login'], { queryParams: { returnUrl: state.url, expired: 1 } });
        return false;
      }
    } catch {
      this.router.navigate(['/login']);
      return false;
    }
    return true;
  }

  canActivateChild(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
    return this.canActivate(route, state);
  }
}

// ─── Role guard — for admin-only routes ───────────────────────────────────────
@Inj3({ providedIn: 'root' })
export class AdminGuard implements CanActivate {
  constructor(private router: Router, private snackBar: MatSnackBar) {}
  canActivate(): boolean {
    const user = JSON.parse(localStorage.getItem('sc_user') || '{}');
    if (['superadmin','admin'].includes(user?.role)) return true;
    this.snackBar.open('Access denied. Admin role required.', 'Dismiss', { duration: 4000 });
    this.router.navigate(['/dashboard']);
    return false;
  }
}

// ─── Routes ───────────────────────────────────────────────────────────────────
const routes: Routes = [
  { path: '',         redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'login',   component: LoginComponent },
  { path: 'dashboard',  component: DashboardComponent,      canActivate: [AuthGuard] },
  { path: 'live',       component: LiveMonitoringComponent, canActivate: [AuthGuard] },
  { path: 'live/:machineId', component: LiveMonitoringComponent, canActivate: [AuthGuard] },
  { path: 'analytics',  component: AnalyticsComponent,      canActivate: [AuthGuard] },
  { path: 'bi',         component: BiComponent,             canActivate: [AuthGuard] },
  { path: 'predictive', component: PredictiveComponent,     canActivate: [AuthGuard] },
  { path: 'ai',         component: AiComponent,             canActivate: [AuthGuard] },
  { path: 'alarms',     component: AlarmsComponent,         canActivate: [AuthGuard] },
  { path: 'control',    component: ControlComponent,        canActivate: [AuthGuard] },
  { path: 'control/:machineId', component: ControlComponent, canActivate: [AuthGuard] },
  { path: 'reports',    component: ReportsComponent,        canActivate: [AuthGuard] },
  { path: 'map',        component: MapComponent,            canActivate: [AuthGuard] },
  { path: 'machines',   component: DashboardComponent,      canActivate: [AuthGuard] },
  { path: 'gateway',    component: GatewayComponent,        canActivate: [AuthGuard] },
  { path: 'config',     component: ConfigComponent,         canActivate: [AuthGuard, AdminGuard] },
  { path: 'licensing',  component: LicensingComponent,      canActivate: [AuthGuard, AdminGuard] },
  { path: 'users',      component: UsersManagementComponent,canActivate: [AuthGuard, AdminGuard] },
  { path: '**',         redirectTo: 'dashboard' },
];

// ─── Material modules list ────────────────────────────────────────────────────
const MAT = [
  MatButtonModule, MatIconModule, MatSelectModule, MatInputModule, MatFormFieldModule,
  MatTabsModule, MatCardModule, MatTableModule, MatPaginatorModule, MatSnackBarModule,
  MatDialogModule, MatTooltipModule, MatSidenavModule, MatProgressSpinnerModule,
  MatProgressBarModule, MatChipsModule, MatSlideToggleModule, MatSliderModule,
  MatMenuModule, MatBadgeModule, MatDividerModule, MatDatepickerModule,
  MatNativeDateModule, MatCheckboxModule,
];

@NgModule({
  declarations: [
    AppComponent,
    DashboardComponent, LiveMonitoringComponent, AnalyticsComponent,
    ControlComponent, AlarmsComponent, ConfigComponent,
    BiComponent, PredictiveComponent, AiComponent,
    MapComponent, ReportsComponent, GatewayComponent, LicensingComponent,
    LoginComponent, UsersManagementComponent,
  ],
  imports: [
    BrowserModule, BrowserAnimationsModule, HttpClientModule,
    FormsModule, ReactiveFormsModule, CommonModule,
    RouterModule.forRoot(routes, {
      scrollPositionRestoration: 'top',
      anchorScrolling: 'enabled',
      onSameUrlNavigation: 'reload',
    }),
    StoreModule.forRoot({}, { runtimeChecks: { strictStateImmutability: true, strictActionImmutability: true } }),
    EffectsModule.forRoot([]),
    StoreDevtoolsModule.instrument({ maxAge: 25, logOnly: true }),
    ...MAT,
  ],
  providers: [
    { provide: HTTP_INTERCEPTORS, useClass: JwtInterceptor, multi: true },
    { provide: ErrorHandler,      useClass: GlobalErrorHandler },
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
