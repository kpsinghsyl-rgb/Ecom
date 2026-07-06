// frontend/src/app/core/services/machine.service.ts
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './core.services';
import { Machine, Telemetry, MachineKPIs, HourlyData, Alarm, Batch, AIInsight } from '../store/app.state';

@Injectable({ providedIn: 'root' })
export class MachineService {
  constructor(private api: ApiService) {}

  getMachines(params?: any): Observable<{ data: Machine[]; total: number }> {
    return this.api.get<Machine[]>('/machines', params).pipe(
      map((r: any) => ({ data: r.data, total: r.total }))
    );
  }

  getMachine(machineId: string): Observable<Machine> {
    return this.api.get<Machine>(`/machines/${machineId}`).pipe(map((r: any) => r.data));
  }

  createMachine(payload: Partial<Machine>): Observable<Machine> {
    return this.api.post<Machine>('/machines', payload).pipe(map((r: any) => r.data));
  }

  updateMachine(machineId: string, payload: Partial<Machine>): Observable<Machine> {
    return this.api.put<Machine>(`/machines/${machineId}`, payload).pipe(map((r: any) => r.data));
  }

  getMapData(): Observable<Machine[]> {
    return this.api.get<Machine[]>('/machines/map').pipe(map((r: any) => r.data));
  }

  getFleetStats(): Observable<any> {
    return this.api.get<any>('/machines/stats').pipe(map((r: any) => r.data));
  }

  // Telemetry
  getLatestTelemetry(machineId: string): Observable<Telemetry> {
    return this.api.get<Telemetry>(`/telemetry/${machineId}/latest`).pipe(map((r: any) => r.data));
  }

  getTelemetryHistory(machineId: string, from?: Date, to?: Date, limit = 500): Observable<Telemetry[]> {
    return this.api.get<Telemetry[]>(`/telemetry/${machineId}/history`, {
      from: from?.toISOString(), to: to?.toISOString(), limit
    }).pipe(map((r: any) => r.data));
  }

  getHourlyData(machineId: string, from?: Date, to?: Date): Observable<HourlyData[]> {
    return this.api.get<HourlyData[]>(`/telemetry/${machineId}/hourly`, {
      from: from?.toISOString(), to: to?.toISOString()
    }).pipe(map((r: any) => r.data));
  }

  // Analytics KPIs
  getMachineKPIs(machineId: string): Observable<MachineKPIs> {
    return this.api.get<MachineKPIs>(`/analytics/${machineId}/kpis`).pipe(map((r: any) => r.data));
  }

  getFleetSummary(): Observable<any[]> {
    return this.api.get<any[]>('/analytics/fleet/summary').pipe(map((r: any) => r.data));
  }

  // Alarms
  getAlarms(params?: any): Observable<{ data: Alarm[]; total: number }> {
    return this.api.get<Alarm[]>('/alarms', params).pipe(map((r: any) => ({ data: r.data, total: r.total })));
  }

  acknowledgeAlarm(alarmId: string, notes?: string): Observable<Alarm> {
    return this.api.patch<Alarm>(`/alarms/${alarmId}/acknowledge`, { notes }).pipe(map((r: any) => r.data));
  }

  resolveAlarm(alarmId: string): Observable<Alarm> {
    return this.api.patch<Alarm>(`/alarms/${alarmId}/resolve`).pipe(map((r: any) => r.data));
  }

  // Batches
  getBatches(params?: any): Observable<{ data: Batch[]; total: number }> {
    return this.api.get<Batch[]>('/batches', params).pipe(map((r: any) => ({ data: r.data, total: r.total })));
  }

  // Control commands
  sendCommand(machineId: string, commandType: string, payload: any): Observable<any> {
    return this.api.post(`/control/${machineId}/command`, { commandType, payload }).pipe(map((r: any) => r.data));
  }

  getCommandHistory(machineId: string): Observable<any[]> {
    return this.api.get<any[]>(`/control/${machineId}/history`).pipe(map((r: any) => r.data));
  }

  // AI Insights
  getAIInsights(machineId: string): Observable<{ insights: AIInsight[]; summary: any }> {
    return this.api.get<any>(`/ai/insights/${machineId}`).pipe(map((r: any) => r.data));
  }

  // Reports
  generateReport(params: any): Observable<any> {
    return this.api.get<any>('/reports/generate', params).pipe(map((r: any) => r.data));
  }

  // Licenses
  getLicenses(): Observable<any[]> {
    return this.api.get<any[]>('/licenses').pipe(map((r: any) => r.data));
  }

  activateLicense(licenseKey: string): Observable<any> {
    return this.api.post('/licenses/activate', { licenseKey }).pipe(map((r: any) => r.data));
  }

  // Users
  getUsers(): Observable<any[]> {
    return this.api.get<any[]>('/users').pipe(map((r: any) => r.data));
  }
}
