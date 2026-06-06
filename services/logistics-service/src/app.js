require('express-async-errors');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const http = require('http');
const socketIo = require('socket.io');
const { createClient } = require('redis');
const { createAdapter } = require('@socket.io/redis-adapter');
require('dotenv').config();

const vehicleRoutes = require('./routes/vehicles');
const driverRoutes = require('./routes/drivers');
const routeRoutes = require('./routes/routes');
const trackingRoutes = require('./routes/tracking');
const driverHoursRoutes = require('./routes/driver-hours');
const internalRoutes = require('./routes/internal');
const { errorHandler } = require('./middleware/errorHandler');
const { authenticateService } = require('./middleware/auth');
const { metricsMiddleware } = require('./middleware/metrics');
const { initializeDatabase } = require('./database/init');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.SERVICE_PORT || 3002;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(metricsMiddleware);

// Internal routes (gateway → logistics, authenticated via shared internal secret)
app.use('/internal', internalRoutes);

// Health check — public, no auth required
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: 'axymix-logistics-service',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    database: 'connected'
  });
});

// Customer-facing routes — all require valid JWT below this line
app.use(authenticateService);

// API Routes
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/driver-hours', driverHoursRoutes);

// Socket.io for real-time tracking
io.on('connection', (socket) => {
  console.log('Client connected to logistics service:', socket.id);
  
  // Join service-specific room
  const serviceAccountId = socket.handshake.headers['x-service-account-id'];
  if (serviceAccountId) {
    socket.join(`service-${serviceAccountId}`);
    console.log(`Socket ${socket.id} joined service room: ${serviceAccountId}`);
  }
  
  // Handle location updates
  socket.on('location_update', (data) => {
    // Broadcast to service room
    socket.to(`service-${serviceAccountId}`).emit('location_update', data);
  });
  
  // Handle route updates
  socket.on('route_update', (data) => {
    socket.to(`service-${serviceAccountId}`).emit('route_update', data);
  });
  
  socket.on('disconnect', () => {
    console.log('Client disconnected from logistics service:', socket.id);
  });
});

// Error handling
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    message: `Cannot ${req.method} ${req.originalUrl}`,
    service: 'logistics-service'
  });
});

// Initialize database and start server
async function startServer() {
  try {
    await initializeDatabase();

    try {
      const pub = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
      const sub = pub.duplicate();
      pub.on('error', err => console.error('[redis:pub] error:', err.message));
      sub.on('error', err => console.error('[redis:sub] error:', err.message));
      await Promise.all([pub.connect(), sub.connect()]);
      io.adapter(createAdapter(pub, sub));
      console.log('[redis] Socket.io Redis adapter connected');
    } catch (err) {
      console.warn('[redis] Socket.io Redis adapter unavailable — falling back to in-memory:', err.message);
    }

    server.listen(PORT, () => {
      console.log(`Axymix Logistics Service running on port ${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/health`);
    });

  } catch (error) {
    console.error('Failed to start logistics service:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Logistics service terminated');
  });
});

// Make io available to routes
app.set('io', io);

startServer();

module.exports = app;
