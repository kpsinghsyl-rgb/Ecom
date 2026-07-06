# sylCloud CompostIQ — IoT Platform

Enterprise-grade IIoT web platform for automatic food waste composting machine fleet monitoring.

**SYL Technologies Pvt. Ltd.** · Navi Mumbai, India

---

## Architecture

```
┌────────────────────────────────────────────────────────┐
│  Frontend: Angular 18 + Material + NgRx + Chart.js     │
│  Dark nav │ White content │ Card-based IIoT layout      │
├────────────────────────────────────────────────────────┤
│  Backend: Node.js + Express + JWT + WebSockets          │
│  REST APIs │ 47 endpoints │ Real-time WS broadcasts     │
├────────────────────────────────────────────────────────┤
│  MongoDB (timeseries) │ Scalable to 1000+ machines      │
└────────────────────────────────────────────────────────┘
```

## Modules

| Module | Description |
|--------|-------------|
| **Dashboard** | Fleet overview, live KPIs, machine table, carbon strip |
| **Live Monitoring** | All 52 parameters, heater zones, actuators, door sensors, modes |
| **Analytics** | Hourly trends: Temp, Moisture, Material in Tank, Energy, Run Hours, Batches |
| **Business Intelligence** | ROI, carbon chain, tariff slider, fleet benchmark |
| **Predictive Maintenance** | Health index per component, maintenance forecast, anomaly detection |
| **AI Insights** | Rule-based + ML recommendations with energy/cost savings |
| **Alarm Management** | Multi-filter, acknowledge/resolve, pagination, CSV export |
| **Remote Control** | All sensor bypasses, temp setpoints, power mode params, agitator, shredder, bin lifter, load cell |
| **Location Map** | Leaflet / Google Maps integration |
| **Reports** | Generate + download JSON/CSV, scheduled report config |
| **IoT Gateway** | Gateway status, ingest endpoints, live log |
| **License Management** | Tier comparison, license activation |
| **Users** | Role-based: superadmin > admin > operator > viewer |

## 52 Parameters

All parameters stored in MongoDB timeseries collection with compound indexes for fast queries.

**Sensors (7):** Internal Temp, Surface Temp, Moisture, Compost Weight, Energy Consumption, Loaded Material, Unloaded Material  
**Actuators (8):** Shredder Fwd/Rev, Agitator Fwd/Rev, Heater, Blower, Scrubber Pump, Bin Lifter  
**Heater zones (6):** H1–H6 individual status  
**Doors/sensors (5):** Shredder Door Open/Close/Sensor, Unloading Door Sensor, Safety Door  
**Control (4):** Control On, Shredder Auto-Reverse, Agitator Auto-Reverse, Bin Lifter Connected  
**DataLog (2):** Load Bit, Unload Bit  
**Config/settings (20):** Hysteresis, power mode params (×5), power save params (×5), min/max temps, agitator loading times, moisture threshold

## Quick Start

### Prerequisites
- Node.js 20+, npm, MongoDB 7+

### Backend
```bash
cd backend
npm install
cp .env.example .env        # Configure MONGODB_URI, JWT_SECRET
npm run seed                 # Seed demo data
npm run dev                  # Start on :3000
```

### Frontend
```bash
cd frontend
npm install
# Edit src/environments/environment.ts if needed
ng serve                     # Start on :4200
```

### Docker (full stack)
```bash
docker-compose up -d
# Frontend: http://localhost
# Backend API: http://localhost:3000/api
```

## Login credentials
- **Email:** `admin@sylcloud.com`
- **Password:** `admin123`

## WebSocket events
| Event | Topic | Description |
|-------|-------|-------------|
| `TELEMETRY_UPDATE` | telemetry | New 52-param telemetry from machine |
| `ALARM_TRIGGERED` | alarms | New alarm raised |
| `ALARM_UPDATED` | alarms | Alarm acknowledged |
| `ALARM_RESOLVED` | alarms | Alarm resolved |
| `CONTROL_COMMAND` | control | Command sent to machine |
| `LOCATION_UPDATE` | location | Machine GPS update |

## Carbon calculation
- **Scope 2 (machine):** kWh consumed × 0.71 kg CO₂/kWh (MSEDCL CEA 2023-24)
- **Landfill methane avoided:** loaded_kg × 0.18 kg CH₄/kg (IPCC Tier 1) × 25 GWP100
- **Net benefit per batch:** ~884 kg CO₂e per 200 kg food waste batch

## API structure
```
POST /api/auth/login
GET  /api/machines
GET  /api/machines/map
GET  /api/machines/stats
GET  /api/machines/:id
POST /api/machines/:id/telemetry      ← IoT gateway ingest
GET  /api/telemetry/:id/latest
GET  /api/telemetry/:id/history
GET  /api/telemetry/:id/hourly
GET  /api/analytics/:id/kpis
GET  /api/analytics/fleet/summary
GET  /api/alarms
POST /api/alarms
PATCH /api/alarms/:id/acknowledge
PATCH /api/alarms/:id/resolve
POST /api/control/:id/command
GET  /api/control/:id/history
GET  /api/ai/insights/:id
GET  /api/reports/generate
GET  /api/batches
GET  /api/licenses
POST /api/licenses/activate
GET  /api/users
```

## Scalability
- MongoDB compound indexes on `machineId + timestamp`
- Timeseries collection with `granularity: minutes`
- WebSocket client registry with per-machine + per-topic subscriptions
- JWT-based RBAC with `canAccessMachine` middleware
- Pagination on all list endpoints
- Frontend lazy-loaded modules (add `loadChildren` for code splitting)

## Tech stack
- **Frontend:** Angular 18, Angular Material, NgRx 18, Chart.js 4, RxJS 7, SCSS
- **Backend:** Node.js 20, Express 4, Mongoose 8, ws 8, JWT, bcryptjs, helmet
- **Database:** MongoDB 7 (timeseries collections)
- **DevOps:** Docker, Nginx, Docker Compose

---
*SYL Technologies Pvt. Ltd. · 239 Satra Plaza, Sector 19D, Vashi, Navi Mumbai 400705*  
*+91-9820133192 · sales@syltechnologies.in · sylcloud.com*

---

## Configuration Manager — Dynamic Parameter / Alarm / Graph / KPI Management

### New module: `/config`

| Tab | What you can do |
|-----|----------------|
| **Parameters** | Add, edit, delete, show/hide any of the 52 built-in parameters or custom ones. Set units, data type, category, icon, color, min/max ranges, warning/critical thresholds. |
| **Alarm Rules** | Add, edit, delete, enable/disable alarm triggers. Pick any parameter, set operator (>, ≥, <, ≤, =, ≠, Δ change), threshold, severity (critical/warning/info), cooldown period, message template with live {{value}} substitution. Test button evaluates rule against latest telemetry. |
| **Analytics Graphs** | Add, edit, delete, pin, show/hide charts. Configure chart type (line/bar/area/scatter), time range, granularity, multiple data series per chart (each with parameter, label, color, y-axis assignment, aggregation method). Mini live preview rendered in each card. |
| **KPI Widgets** | Add, edit, delete, show/hide KPI cards for any page (dashboard/live/analytics/BI). Configure parameter, aggregation (latest/avg/max/min/sum), period (realtime/today/week/month), icon, color, unit, progress bar range. Live preview shown while editing. |

### New backend routes: `/api/config`

```
GET/POST/PUT/DELETE /api/config/parameters
PATCH /api/config/parameters/:id/toggle      — show/hide
PATCH /api/config/parameters/reorder         — bulk reorder

GET/POST/PUT/DELETE /api/config/alarm-rules
PATCH /api/config/alarm-rules/:id/toggle     — enable/disable
POST  /api/config/alarm-rules/:id/test       — evaluate against live telemetry

GET/POST/PUT/DELETE /api/config/graphs
PATCH /api/config/graphs/:id/pin             — pin to analytics
PATCH /api/config/graphs/reorder

GET/POST/PUT/DELETE /api/config/kpis
PATCH /api/config/kpis/:id/toggle

POST /api/config/seed-defaults               — seeds all 52 params + default alarm rules + KPIs + graphs
```

### New MongoDB models: `DynamicConfig.js`

- **Parameter** — describes any telemetry field (built-in or custom), with threshold metadata
- **AlarmRule** — configurable trigger: parameter × operator × threshold × severity × cooldown
- **AnalyticsGraph** — multi-series chart definition with aggregation and time-range config
- **KPI** — KPI card widget definition tied to a telemetry parameter and aggregation method

### Users module: `/users`

Full user management UI:
- List all users with role badge, assigned machines, organization, last login, active status
- **Invite user** panel: name, email, role, assigned machine IDs (creates user via `/api/auth/register`)
- Filter by role (superadmin/admin/operator/viewer) + free-text search
- Activate / deactivate any user
- Role legend with permission descriptions

### Seed: 9 users, 3 organizations, 3 license tiers

| Login | Password | Role | Access |
|-------|----------|------|--------|
| superadmin@sylcloud.com | super123 | Superadmin | All orgs / all machines |
| admin@sylcloud.com | admin123 | Admin | SYL Tech — CM-042/041/043/038 |
| priya@sylcloud.com | priya123 | Operator | CM-042, CM-041 only |
| amit@sylcloud.com | amit123 | Operator | CM-043, CM-038 only |
| neha@sylcloud.com | neha123 | Viewer | CM-042 read-only |
| admin@greenearth.in | green123 | Admin | GE-001, GE-002 |
| admin@metrofood.in | metro123 | Admin | MF-001, MF-002, MF-003 |
