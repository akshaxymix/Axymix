const Sentry = require('@sentry/node');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const { Server: SocketIOServer } = require('socket.io');
require('dotenv').config();
const config = require('./config');
const logger = require('./utils/logger');

if (config.sentry.dsn) {
  Sentry.init({ dsn: config.sentry.dsn, environment: process.env.NODE_ENV || 'development', tracesSampleRate: 0.2 });
  logger.info('Sentry error tracking enabled');
}

const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customers');
const serviceRoutes = require('./routes/services');
const proxyRoutes = require('./routes/proxy');
const leadRoutes = require('./routes/leads');
const adminRoutes = require('./routes/admin');
const logisticsRoutes = require('./routes/logistics');
const chatRoutes = require('./routes/chat');
const taskRoutes = require('./routes/tasks');
const staffChatRoutes = require('./routes/staffChat');
const infraRoutes = require('./routes/infra');
const driverAppRoutes = require('./routes/driverApp');
const dispatcherRoutes = require('./routes/dispatcher');
const callRoutes = require('./routes/calls');
const securityRoutes = require('./routes/security');
const demoRequestRoutes = require('./routes/demoRequests');
const calendarRoutes = require('./routes/calendar');
const phoneRoutes = require('./routes/phone');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createAdapterClients } = require('./utils/redis');
const { initChatSocket } = require('./socket/chatSocket');
const { initStaffChatSocket } = require('./socket/staffChatSocket');
const { initDriverSocket, initDispatcherEvents } = require('./socket/driverSocket');
const { setIo: setSecurityIo } = require('./utils/securityLogger');
const { ipBlocklistMiddleware } = require('./middleware/ipBlocklist');
require('./emails'); // boots BullMQ email worker
const { errorHandler } = require('./middleware/errorHandler');
const { rateLimiter } = require('./middleware/rateLimiter');
const { metricsMiddleware } = require('./middleware/metrics');

const app = express();
const server = http.createServer(app);
const PORT = config.server.port;

// Matches any http/https request coming from a 192.168.x.x device on any port.
// Covers the local network range so staff on the same LAN can reach the UI.
const LOCAL_NETWORK_ORIGIN = /^https?:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/;

function isAllowedOrigin(origin) {
  if (!origin) return true; // server-to-server / curl
  if (config.server.frontendUrls.includes(origin)) return true;
  if (LOCAL_NETWORK_ORIGIN.test(origin)) return true;
  return false;
}

// Socket.io — allow same origins as the REST API
const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
    credentials: true,
  },
  path: '/socket.io',
});
app.set('io', io);

// Middleware
app.use(helmet({
  hsts: {
    maxAge: 31536000,        // 1 year
    includeSubDomains: true,
    preload: true,
  },
  contentSecurityPolicy: false, // set by Nginx for frontend assets; API only serves JSON
  crossOriginEmbedderPolicy: false,
}));
// In production, all traffic arrives via Nginx over HTTPS; redirect any plain-HTTP stragglers
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.url === '/health') return next(); // health check is always HTTP internally
    if (req.headers['x-forwarded-proto'] !== 'https') {
      return res.redirect(301, `https://${req.headers.host}${req.url}`);
    }
    next();
  });
}
app.use(cors({
  origin: (origin, cb) => {
    if (isAllowedOrigin(origin)) return cb(null, true);
    cb(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true
}));
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(metricsMiddleware);
app.use(ipBlocklistMiddleware);
app.use(rateLimiter);

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: 'axymix-gateway',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/logistics', logisticsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/staff-chat', staffChatRoutes);
app.use('/api/admin/infrastructure', infraRoutes);
app.use('/api/driver', driverAppRoutes);
app.use('/api/dispatcher', dispatcherRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/admin/security', securityRoutes);
app.use('/api/demo-requests', demoRequestRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/phone', phoneRoutes);
app.use('/api', proxyRoutes);

// Sentry must capture errors before the custom handler
if (config.sentry.dsn) Sentry.setupExpressErrorHandler(app);

// Error handling
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    message: `Cannot ${req.method} ${req.originalUrl}`
  });
});

// Start server — async so we can connect the Redis adapter before accepting sockets
(async () => {
  try {
    const { pub, sub } = createAdapterClients();
    await Promise.all([pub.connect(), sub.connect()]);
    io.adapter(createAdapter(pub, sub));
    logger.info('[redis] Socket.io Redis adapter connected');
  } catch (err) {
    logger.warn({ err }, '[redis] Socket.io Redis adapter unavailable — falling back to in-memory');
  }

  setSecurityIo(io);

  const staffNamespace = io.of('/staff-chat');
  const driverNamespace = io.of('/driver');
  initChatSocket(io);
  initStaffChatSocket(staffNamespace);
  initDriverSocket(driverNamespace, io);
  initDispatcherEvents(io);

  // Security monitor room — staff join/leave to receive live events
  io.on('connection', (socket) => {
    socket.on('join_security_monitor', () => {
      if (socket.data?.type === 'staff') socket.join('security_monitor');
    });
    socket.on('leave_security_monitor', () => socket.leave('security_monitor'));
  });

  server.listen(PORT, () => {
    logger.info(`Axymix Gateway running on port ${PORT}`);
    logger.info(`Health check: http://localhost:${PORT}/health`);
  });
})();

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => logger.info('Process terminated'));
});

module.exports = app;
