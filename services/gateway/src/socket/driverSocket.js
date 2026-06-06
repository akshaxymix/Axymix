const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const logger = require('../utils/logger');

// Tracks currently connected drivers: serviceAccountId → Set of { driverId, name }
const onlineDrivers = new Map();

// ── /driver namespace — mobile driver connections ─────────────────────────────

function initDriverSocket(driverNamespace, mainIo) {
  driverNamespace.use((socket, next) => {
    const { driverJwt } = socket.handshake.auth || {};
    if (!driverJwt) return next(new Error('Unauthorized'));
    try {
      const decoded = jwt.verify(driverJwt, config.jwt.secret);
      if (decoded.role !== 'driver') return next(new Error('Driver access only'));
      socket.data = {
        driverId: decoded.sub,
        serviceAccountId: decoded.serviceAccountId,
        name: decoded.name,
        email: decoded.email,
      };
      next();
    } catch {
      next(new Error('Invalid driver token'));
    }
  });

  driverNamespace.on('connection', (socket) => {
    const { driverId, serviceAccountId, name } = socket.data;
    logger.info(`[driver-socket] connected: ${name}`);
    console.log(`[driver-socket] CONNECTED: ${name} | driverId=${driverId} | socketId=${socket.id}`);

    // Personal room to receive dispatcher replies
    socket.join(`driver:${driverId}`);
    console.log(`[driver-socket] joined room: driver:${driverId}`);

    // Track in memory and notify dispatchers
    if (!onlineDrivers.has(serviceAccountId)) onlineDrivers.set(serviceAccountId, new Map());
    onlineDrivers.get(serviceAccountId).set(driverId, { driverId, name });
    mainIo.to(`dispatcher:${serviceAccountId}`).emit('driver_online', { driverId, name, serviceAccountId });

    // ── driver sends a message ──────────────────────────────────────────────
    socket.on('driver_message', async ({ content, routeId, isEmergency = false }) => {
      if (!content?.trim()) return;
      try {
        const result = await db.query(
          `INSERT INTO driver_messages
             (service_account_id, driver_id, route_id, sender_type, sender_id, sender_name, content, is_emergency)
           VALUES ($1, $2, $3, 'driver', $2, $4, $5, $6)
           RETURNING *`,
          [serviceAccountId, driverId, routeId || null, name, content.trim(), isEmergency]
        );
        const msg = result.rows[0];

        // Echo back to the driver so the message appears immediately
        socket.emit('message_sent', msg);

        // Push to all dispatchers watching this service
        mainIo.to(`dispatcher:${serviceAccountId}`).emit('driver_message', msg);

        if (isEmergency) {
          mainIo.to(`dispatcher:${serviceAccountId}`).emit('driver_emergency', {
            message: msg, driverName: name, driverId,
          });
        }
      } catch (err) {
        logger.error({ err }, '[driver-socket] driver_message error');
        socket.emit('message_error', { message: 'Failed to send message' });
      }
    });

    // ── typing indicator ────────────────────────────────────────────────────
    socket.on('driver_typing', ({ isTyping }) => {
      mainIo.to(`dispatcher:${serviceAccountId}`).emit('driver_typing', {
        driverId, driverName: name, isTyping,
      });
    });

    // ── Call signaling (driver side) ────────────────────────────────────────
    socket.on('call_accepted', ({ dispatcherId, roomName }) => {
      mainIo.to(`staff:${dispatcherId}`).emit('driver_call_accepted', { roomName, driverName: name, driverId });
    });

    socket.on('call_rejected', ({ dispatcherId, roomName }) => {
      mainIo.to(`staff:${dispatcherId}`).emit('driver_call_rejected', { roomName, driverName: name });
    });

    socket.on('call_ended', ({ dispatcherId, roomName }) => {
      mainIo.to(`staff:${dispatcherId}`).emit('driver_call_ended', { roomName, driverName: name });
    });

    socket.on('disconnect', () => {
      logger.info(`[driver-socket] disconnected: ${name}`);
      onlineDrivers.get(serviceAccountId)?.delete(driverId);
      mainIo.to(`dispatcher:${serviceAccountId}`).emit('driver_offline', { driverId, name });
    });
  });
}

// ── Dispatcher events on the main namespace ───────────────────────────────────
// Staff (dispatchers) use the main io namespace. These events let them:
//   - join a dispatcher room for a logistics service
//   - send replies to individual drivers
//   - see typing indicators from drivers

function initDispatcherEvents(mainIo) {
  // Re-use the connection handler already set up by chatSocket.js — we listen
  // for new events on sockets that are already connected as staff.
  mainIo.on('connection', (socket) => {
    const { type } = socket.data || {};
    if (type !== 'staff' && type !== 'customer') return;

    // Staff joins dispatcher room for a specific logistics service
    socket.on('dispatcher_join', ({ serviceAccountId }) => {
      if (!serviceAccountId) return;
      socket.join(`dispatcher:${serviceAccountId}`);
      socket.join(`staff:${socket.data.customerId}`);
      logger.info(`[dispatcher] ${socket.data.name} joined dispatcher:${serviceAccountId}`);

      // Send back whoever is already online so the page doesn't need to wait
      const current = onlineDrivers.get(serviceAccountId);
      const online = current ? [...current.values()] : [];
      socket.emit('dispatcher_joined', { serviceAccountId, onlineDrivers: online });
    });

    // Staff leaves dispatcher room
    socket.on('dispatcher_leave', ({ serviceAccountId }) => {
      socket.leave(`dispatcher:${serviceAccountId}`);
    });

    // Dispatcher sends a reply to a specific driver
    socket.on('dispatcher_reply', async ({ driverId, serviceAccountId, content, routeId }) => {
      if (!driverId || !content?.trim() || !serviceAccountId) return;
      try {
        const result = await db.query(
          `INSERT INTO driver_messages
             (service_account_id, driver_id, route_id, sender_type, sender_id, sender_name, content)
           VALUES ($1, $2, $3, 'dispatcher', $4, $5, $6)
           RETURNING *`,
          [
            serviceAccountId, driverId, routeId || null,
            socket.data.customerId, socket.data.name, content.trim(),
          ]
        );
        const msg = result.rows[0];

        // Push to the specific driver
        mainIo.of('/driver').to(`driver:${driverId}`).emit('dispatcher_message', msg);

        // Echo to all dispatchers watching this service so other dispatchers see it too
        mainIo.to(`dispatcher:${serviceAccountId}`).emit('dispatcher_sent', msg);
      } catch (err) {
        logger.error({ err }, '[dispatcher] dispatcher_reply error');
        socket.emit('error', { message: 'Failed to send reply' });
      }
    });

    // ── Call signaling (dispatcher side) ───────────────────────────────────
    socket.on('driver_call_invite', ({ driverId, roomName, callType }) => {
      if (!driverId || !roomName) return;
      logger.info(`[call] dispatcher ${socket.data.name} → driver:${driverId}`);
      mainIo.of('/driver').to(`driver:${driverId}`).emit('call_incoming', {
        roomName,
        callType: callType || 'video',
        from: { id: socket.data.customerId, name: socket.data.name },
      });
    });

    socket.on('driver_call_ended', ({ driverId, roomName }) => {
      if (!driverId) return;
      mainIo.of('/driver').to(`driver:${driverId}`).emit('call_ended', { roomName, by: socket.data.name });
    });

    // Dispatcher typing indicator → driver
    socket.on('dispatcher_typing', ({ driverId, isTyping }) => {
      if (!driverId) return;
      mainIo.of('/driver').to(`driver:${driverId}`).emit('dispatcher_typing', {
        dispatcherName: socket.data.name, isTyping,
      });
    });

    // Dispatcher requests list of messages for a driver
    socket.on('dispatcher_load_messages', async ({ driverId, serviceAccountId, limit = 50 }) => {
      if (!driverId || !serviceAccountId) return;
      try {
        const result = await db.query(
          `SELECT * FROM driver_messages
           WHERE driver_id = $1 AND service_account_id = $2
           ORDER BY created_at DESC LIMIT $3`,
          [driverId, serviceAccountId, limit]
        );
        socket.emit('driver_message_history', {
          driverId,
          messages: result.rows.reverse(),
        });
      } catch (err) {
        logger.error({ err }, '[dispatcher] load_messages error');
      }
    });
  });
}

module.exports = { initDriverSocket, initDispatcherEvents };
