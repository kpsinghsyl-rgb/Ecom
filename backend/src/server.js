// backend/src/server.js
'use strict';

require('dotenv').config();
const express    = require('express');
const mongoose   = require('mongoose');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
const http       = require('http');
const WebSocket  = require('ws');
const { v4: uuidv4 } = require('uuid');
const jwt        = require('jsonwebtoken');
const winston    = require('winston');

// ─── Logger ───────────────────────────────────────────────────────────────────
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    process.env.NODE_ENV === 'production'
      ? winston.format.json()
      : winston.format.combine(winston.format.colorize(), winston.format.simple())
  ),
  transports: [
    new winston.transports.Console(),
    ...(process.env.NODE_ENV === 'production' ? [
      new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
      new winston.transports.File({ filename: 'logs/combined.log' }),
    ] : []),
  ],
});

// Expose logger globally so routes can use it
global.logger = logger;

// ─── Uncaught exception guards ────────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { message: err.message, stack: err.stack });
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', { reason });
  process.exit(1);
});

// ─── Express setup ────────────────────────────────────────────────────────────
const app    = express();
const server = http.createServer(app);

// Security headers (CSP set to restrictive in prod)
const helmetOpts = process.env.NODE_ENV === 'production'
  ? { contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'https:'], connectSrc: ["'self'", 'wss:'] } } }
  : { contentSecurityPolicy: false };
app.use(helmet(helmetOpts));

// CORS — whitelist from env, support multiple origins
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:4200')
  .split(',').map(o => o.trim());
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) return cb(null, true);
    cb(new Error(`CORS policy: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// HTTP request logging via morgan → winston
const morgan = require('morgan');
const morganStream = { write: (msg) => logger.http(msg.trim()) };
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', { stream: morganStream }));

// Trust proxy (for rate limiter behind nginx/LB)
app.set('trust proxy', 1);

// Rate limiters
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 500,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later' },
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts, please try again later' },
});
app.use('/api/', apiLimiter);
app.use('/api/auth/login', authLimiter);

// ─── MongoDB ──────────────────────────────────────────────────────────────────
const mongoOpts = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: 50,
  minPoolSize: 5,
};
mongoose.connect(process.env.MONGODB_URI, mongoOpts)
  .then(() => logger.info('MongoDB connected', { uri: process.env.MONGODB_URI?.replace(/\/\/.*@/, '//***@') }))
  .catch(err => { logger.error('MongoDB connection failed', { message: err.message }); process.exit(1); });

mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected — retrying...'));
mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));

// ─── WebSocket Server ─────────────────────────────────────────────────────────
const wss = new WebSocket.Server({ server, path: '/ws', maxPayload: 64 * 1024 });
const clients = new Map(); // ws → { clientId, userId, role, orgId, machineIds, subscriptions, lastPing }

wss.on('connection', (ws, req) => {
  const clientId = uuidv4();
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  clients.set(ws, { clientId, machineIds: [], subscriptions: new Set(), lastPing: Date.now() });
  logger.debug('WS client connected', { clientId, ip, total: wss.clients.size });

  // Message timeout — close unauthenticated connections after 30s
  const authTimeout = setTimeout(() => {
    const c = clients.get(ws);
    if (!c?.userId) { ws.terminate(); logger.warn('WS closed — no auth within 30s', { clientId }); }
  }, 30000);

  ws.on('message', (rawMsg) => {
    try {
      const msg = JSON.parse(rawMsg.toString());
      const clientData = clients.get(ws);
      if (!clientData) return;
      clientData.lastPing = Date.now();

      switch (msg.type) {
        case 'AUTH': {
          try {
            const decoded = jwt.verify(msg.token, process.env.JWT_SECRET);
            clearTimeout(authTimeout);
            clientData.userId  = decoded.id;
            clientData.role    = decoded.role;
            clientData.orgId   = decoded.orgId;
            ws.send(JSON.stringify({ type: 'AUTH_OK', clientId }));
          } catch {
            ws.send(JSON.stringify({ type: 'AUTH_FAIL', message: 'Invalid token' }));
            ws.terminate();
          }
          break;
        }
        case 'SUBSCRIBE': {
          if (!clientData.userId) { ws.send(JSON.stringify({ type: 'ERROR', message: 'Not authenticated' })); return; }
          if (Array.isArray(msg.machineIds)) clientData.machineIds = msg.machineIds.slice(0, 100);
          if (Array.isArray(msg.topics))    msg.topics.forEach(t => clientData.subscriptions.add(String(t)));
          ws.send(JSON.stringify({ type: 'SUBSCRIBED', machineIds: clientData.machineIds }));
          break;
        }
        case 'UNSUBSCRIBE':
          clientData.machineIds = [];
          clientData.subscriptions.clear();
          break;
        case 'PING':
          ws.send(JSON.stringify({ type: 'PONG', ts: Date.now() }));
          break;
        default:
          logger.debug('Unknown WS message type', { type: msg.type, clientId });
      }
    } catch (e) {
      logger.warn('WS message parse error', { clientId, error: e.message });
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimeout);
    clients.delete(ws);
    logger.debug('WS client disconnected', { clientId, total: wss.clients.size });
  });
  ws.on('error', (err) => {
    logger.error('WS client error', { clientId, error: err.message });
    clients.delete(ws);
  });

  ws.send(JSON.stringify({ type: 'CONNECTED', clientId, ts: Date.now() }));
});

// Stale connection cleanup — ping every 30s, drop if no pong within 60s
const wsHeartbeat = setInterval(() => {
  const now = Date.now();
  clients.forEach((data, ws) => {
    if (now - data.lastPing > 60000) {
      logger.debug('Terminating stale WS connection', { clientId: data.clientId });
      ws.terminate();
      clients.delete(ws);
    }
  });
}, 30000);
server.on('close', () => clearInterval(wsHeartbeat));

// Broadcast helper — scoped to organization if orgId is set
const broadcast = (machineId, type, data, topic = 'telemetry', orgId = null) => {
  const payload = JSON.stringify({ type, machineId, topic, data, ts: Date.now() });
  clients.forEach((cd, ws) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (!cd.userId) return; // only authenticated clients
    if (orgId && cd.orgId && cd.orgId !== String(orgId)) return; // org isolation
    const machineOk = cd.machineIds.length === 0 || cd.machineIds.includes(machineId) || cd.machineIds.includes('*');
    const topicOk   = cd.subscriptions.size === 0 || cd.subscriptions.has(topic) || cd.subscriptions.has('*');
    if (machineOk && topicOk) {
      try { ws.send(payload); } catch (e) { clients.delete(ws); }
    }
  });
};

app.locals.broadcast = broadcast;
app.locals.wss = wss;

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',      require('./routes/auth'));
app.use('/api/machines',  require('./routes/machines'));
app.use('/api/telemetry', require('./routes/telemetry'));
app.use('/api/alarms',    require('./routes/alarms'));
app.use('/api/batches',   require('./routes/batches'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/control',   require('./routes/control'));
app.use('/api/licenses',  require('./routes/licenses'));
app.use('/api/reports',   require('./routes/reports'));
app.use('/api/ai',        require('./routes/ai'));
app.use('/api/config',    require('./routes/config'));
app.use('/api/users',     require('./routes/users'));

// ─── Health / readiness ───────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const ok = dbState === 1;
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    version: process.env.npm_package_version || '1.0.0',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    wsClients: wss.clients.size,
    mongodb: ['disconnected','connected','connecting','disconnecting'][dbState] || 'unknown',
    environment: process.env.NODE_ENV,
  });
});
app.get('/api/ready', (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ ready: false });
  }
  res.json({ ready: true });
});

// ─── 404 handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found` });
});

// ─── Global error handler ─────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  logger.error('Unhandled API error', {
    method: req.method, path: req.path,
    status, message: err.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
  res.status(status).json({
    success: false,
    message: process.env.NODE_ENV === 'production' && status === 500
      ? 'Internal server error'
      : err.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  });
});

// ─── Telemetry simulator (dev only) ──────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  const { startSimulator } = require('./services/simulator');
  mongoose.connection.once('open', () => {
    setTimeout(() => startSimulator(broadcast), 3000);
    logger.info('Dev simulator scheduled');
  });
}

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT, 10) || 3000;
server.listen(PORT, '0.0.0.0', () => {
  logger.info(`sylCloud CompostIQ server started`, { port: PORT, env: process.env.NODE_ENV });
});

// Graceful shutdown
const gracefulShutdown = (signal) => {
  logger.info(`${signal} received — shutting down gracefully`);
  server.close(async () => {
    try {
      await mongoose.connection.close();
      logger.info('MongoDB connection closed');
    } catch (e) { /* ignore */ }
    process.exit(0);
  });
  setTimeout(() => { logger.error('Forced shutdown after timeout'); process.exit(1); }, 15000);
};
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT',  () => gracefulShutdown('SIGINT'));

module.exports = { app, server, broadcast };
