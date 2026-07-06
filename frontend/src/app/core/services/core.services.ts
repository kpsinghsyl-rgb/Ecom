// frontend/src/app/core/services/api.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  total?: number;
  page?: number;
  pages?: number;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  private url(path: string) { return `${this.base}${path}`; }

  get<T>(path: string, params?: any): Observable<ApiResponse<T>> {
    let httpParams = new HttpParams();
    if (params) Object.entries(params).forEach(([k,v]) => { if (v != null) httpParams = httpParams.set(k, String(v)); });
    return this.http.get<ApiResponse<T>>(this.url(path), { params: httpParams });
  }

  post<T>(path: string, body: any): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(this.url(path), body);
  }

  put<T>(path: string, body: any): Observable<ApiResponse<T>> {
    return this.http.put<ApiResponse<T>>(this.url(path), body);
  }

  patch<T>(path: string, body?: any): Observable<ApiResponse<T>> {
    return this.http.patch<ApiResponse<T>>(this.url(path), body || {});
  }

  delete<T>(path: string): Observable<ApiResponse<T>> {
    return this.http.delete<ApiResponse<T>>(this.url(path));
  }
}

// ─── WebSocket Service ────────────────────────────────────────────────────────
// frontend/src/app/core/services/websocket.service.ts
import { Injectable, OnDestroy } from '@angular/core';
import { Subject, BehaviorSubject, interval, Subscription } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { WebSocketMessage } from '../store/app.state';

@Injectable({ providedIn: 'root' })
export class WebSocketService implements OnDestroy {
  private ws: WebSocket | null = null;
  private destroy$ = new Subject<void>();
  private reconnectAttempts = 0;
  private maxReconnects = 5;
  private pingInterval?: Subscription;

  public messages$ = new Subject<WebSocketMessage>();
  public connected$ = new BehaviorSubject<boolean>(false);

  connect(token: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    // Derive WS URL at runtime (handles prod proxy correctly)
    const wsUrl = environment.wsUrl ||
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.connected$.next(true);
      this.reconnectAttempts = 0;
      // Authenticate
      this.send({ type: 'AUTH', token });
      // Subscribe to all machines and topics
      this.send({ type: 'SUBSCRIBE', machineIds: ['*'], topics: ['*'] });
      // Setup ping
      this.pingInterval = interval(30000).pipe(takeUntil(this.destroy$))
        .subscribe(() => this.send({ type: 'PING' }));
    };

    this.ws.onmessage = (event) => {
      try {
        const msg: WebSocketMessage = JSON.parse(event.data);
        this.messages$.next(msg);
      } catch (e) { /* ignore parse errors */ }
    };

    this.ws.onclose = () => {
      this.connected$.next(false);
      this.pingInterval?.unsubscribe();
      if (this.reconnectAttempts < this.maxReconnects) {
        this.reconnectAttempts++;
        const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
        setTimeout(() => this.connect(token), delay);
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  send(msg: any): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  onType(type: string): Subject<WebSocketMessage> {
    const filtered = new Subject<WebSocketMessage>();
    this.messages$.pipe(
      filter(m => m.type === type),
      takeUntil(this.destroy$)
    ).subscribe(m => filtered.next(m));
    return filtered;
  }

  onMachine(machineId: string): Subject<WebSocketMessage> {
    const filtered = new Subject<WebSocketMessage>();
    this.messages$.pipe(
      filter(m => !m.machineId || m.machineId === machineId),
      takeUntil(this.destroy$)
    ).subscribe(m => filtered.next(m));
    return filtered;
  }

  disconnect(): void {
    this.destroy$.next();
    this.pingInterval?.unsubscribe();
    this.ws?.close();
    this.ws = null;
  }

  ngOnDestroy(): void { this.disconnect(); }
}

// ─── Auth Service ─────────────────────────────────────────────────────────────
// frontend/src/app/core/services/auth.service.ts
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { ApiService } from './api.service';
import { User } from '../store/app.state';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  constructor(private api: ApiService, private router: Router, private ws: WebSocketService) {
    const stored = localStorage.getItem('sc_user');
    if (stored) {
      try { this.currentUserSubject.next(JSON.parse(stored)); } catch {}
    }
  }

  get token(): string | null { return localStorage.getItem('sc_token'); }
  get currentUser(): User | null { return this.currentUserSubject.value; }
  get isAuthenticated(): boolean { return !!this.token; }

  login(email: string, password: string): Observable<any> {
    return this.api.post<{ token: string; user: User }>('/auth/login', { email, password }).pipe(
      tap((res: any) => {
        if (res.success) {
          localStorage.setItem('sc_token', res.token);
          localStorage.setItem('sc_user', JSON.stringify(res.user));
          this.currentUserSubject.next(res.user);
          this.ws.connect(res.token);
        }
      })
    );
  }

  logout(): void {
    localStorage.removeItem('sc_token');
    localStorage.removeItem('sc_user');
    this.currentUserSubject.next(null);
    this.ws.disconnect();
    this.router.navigate(['/login']);
  }

  refreshUser(): Observable<any> {
    return this.api.get<User>('/auth/me').pipe(
      tap((res: any) => {
        if (res.success) {
          this.currentUserSubject.next(res.user);
          localStorage.setItem('sc_user', JSON.stringify(res.user));
        }
      })
    );
  }

  hasRole(...roles: string[]): boolean {
    return roles.includes(this.currentUser?.role || '');
  }
}
