const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const logger = require('../utils/logger');

// ── Logistics proxy helper ───────────────────────────────────────────────────

async function logisticsRequest(driver, method, path, body) {
  const url = `${config.services.logisticsUrl}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-internal-secret': config.services.internalSecret,
      'x-service-account-id': driver.serviceAccountId,
      'x-driver-id': driver.sub,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Logistics error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// ── Auth ─────────────────────────────────────────────────────────────────────

const driverLogin = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const result = await db.query(
      `SELECT * FROM driver_mobile_auth WHERE email = $1 AND is_active = true`,
      [email.toLowerCase().trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const auth = result.rows[0];
    const valid = await bcrypt.compare(password, auth.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Fetch driver profile from logistics-service
    let driverProfile = null;
    try {
      const fakeDriver = { sub: auth.driver_id, serviceAccountId: auth.service_account_id, role: 'driver' };
      const data = await logisticsRequest(fakeDriver, 'GET', `/internal/driver/profile/${auth.driver_id}`);
      driverProfile = data.driver;
    } catch (err) {
      logger.warn({ err }, '[driver-login] Could not fetch driver profile from logistics');
    }

    const accessToken = jwt.sign(
      {
        sub: auth.driver_id,
        role: 'driver',
        serviceAccountId: auth.service_account_id,
        email: auth.email,
        name: driverProfile ? `${driverProfile.first_name} ${driverProfile.last_name}` : auth.email,
      },
      config.jwt.secret,
      { expiresIn: '24h' }
    );

    await db.query(
      `UPDATE driver_mobile_auth SET last_login_at = NOW() WHERE id = $1`,
      [auth.id]
    );

    res.json({ accessToken, driver: driverProfile });
  } catch (err) {
    logger.error({ err }, '[driver-login] Error');
    res.status(500).json({ error: 'Login failed' });
  }
};

const registerFcmToken = async (req, res) => {
  const { fcmToken } = req.body;
  if (!fcmToken) return res.status(400).json({ error: 'fcmToken is required' });

  try {
    await db.query(
      `UPDATE driver_mobile_auth SET fcm_token = $1, updated_at = NOW() WHERE driver_id = $2`,
      [fcmToken, req.driver.sub]
    );
    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, '[driver-fcm] Error');
    res.status(500).json({ error: 'Failed to register token' });
  }
};

// ── Driver profile + vehicle ──────────────────────────────────────────────────

const getDriverProfile = async (req, res) => {
  try {
    const data = await logisticsRequest(req.driver, 'GET', `/internal/driver/profile/${req.driver.sub}`);
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-profile] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

// ── Routes ───────────────────────────────────────────────────────────────────

const getAssignedRoutes = async (req, res) => {
  try {
    const data = await logisticsRequest(req.driver, 'GET', `/internal/driver/routes/${req.driver.sub}`);
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-routes] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

const getRouteDetail = async (req, res) => {
  try {
    const data = await logisticsRequest(
      req.driver, 'GET',
      `/internal/driver/routes/${req.driver.sub}/${req.params.routeId}`
    );
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-route-detail] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

const updateRouteStatus = async (req, res) => {
  try {
    const data = await logisticsRequest(
      req.driver, 'POST',
      `/internal/driver/routes/${req.driver.sub}/${req.params.routeId}/status`,
      req.body
    );
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-route-status] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

// ── Location ─────────────────────────────────────────────────────────────────

const updateLocation = async (req, res) => {
  try {
    const data = await logisticsRequest(req.driver, 'POST', '/internal/driver/location', req.body);
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-location] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

// ── HOS ──────────────────────────────────────────────────────────────────────

const getHosStatus = async (req, res) => {
  try {
    const data = await logisticsRequest(req.driver, 'GET', `/internal/driver/hos/${req.driver.sub}`);
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-hos] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

const clockIn = async (req, res) => {
  try {
    const data = await logisticsRequest(req.driver, 'POST', `/internal/driver/hos/${req.driver.sub}/clock-in`, req.body);
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-clock-in] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

const clockOut = async (req, res) => {
  try {
    const data = await logisticsRequest(req.driver, 'POST', `/internal/driver/hos/${req.driver.sub}/clock-out`, req.body);
    res.json(data);
  } catch (err) {
    logger.error({ err }, '[driver-clock-out] Error');
    res.status(err.status || 502).json({ error: err.message });
  }
};

// ── Messages ─────────────────────────────────────────────────────────────────

const getMessages = async (req, res) => {
  const driverId = req.driver.sub;
  const { routeId, limit = 50, before } = req.query;

  try {
    let query = `
      SELECT * FROM driver_messages
      WHERE driver_id = $1
    `;
    const params = [driverId];
    let idx = 2;

    if (routeId) {
      query += ` AND route_id = $${idx++}`;
      params.push(routeId);
    }
    if (before) {
      query += ` AND created_at < $${idx++}`;
      params.push(before);
    }

    query += ` ORDER BY created_at DESC LIMIT $${idx}`;
    params.push(Math.min(parseInt(limit) || 50, 100));

    const result = await db.query(query, params);
    const messages = result.rows.reverse();

    // Mark unread dispatcher messages as read
    await db.query(
      `UPDATE driver_messages
       SET read_at = NOW()
       WHERE driver_id = $1 AND sender_type = 'dispatcher' AND read_at IS NULL`,
      [driverId]
    );

    res.json({ messages });
  } catch (err) {
    logger.error({ err }, '[driver-messages-get] Error');
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

const sendMessage = async (req, res) => {
  const { content, routeId, isEmergency = false } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'Message content is required' });

  const driver = req.driver;

  try {
    const result = await db.query(
      `INSERT INTO driver_messages
         (service_account_id, driver_id, route_id, sender_type, sender_id, sender_name, content, is_emergency)
       VALUES ($1, $2, $3, 'driver', $2, $4, $5, $6)
       RETURNING *`,
      [driver.serviceAccountId, driver.sub, routeId || null, driver.name, content.trim(), isEmergency]
    );

    const message = result.rows[0];

    // Emit to dispatcher room via socket
    const io = req.app.get('io');
    if (io) {
      io.to(`dispatcher:${driver.serviceAccountId}`).emit('driver_message', message);
      if (isEmergency) {
        io.to(`dispatcher:${driver.serviceAccountId}`).emit('driver_emergency', {
          message,
          driverName: driver.name,
          driverId: driver.sub,
        });
      }
    }

    res.status(201).json({ message });
  } catch (err) {
    logger.error({ err }, '[driver-messages-send] Error');
    res.status(500).json({ error: 'Failed to send message' });
  }
};

const getUnreadCount = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT COUNT(*) AS count FROM driver_messages
       WHERE driver_id = $1 AND sender_type = 'dispatcher' AND read_at IS NULL`,
      [req.driver.sub]
    );
    res.json({ unread: parseInt(result.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch unread count' });
  }
};

// ── Calls ─────────────────────────────────────────────────────────────────────

const { AccessToken, TrackSource } = require('livekit-server-sdk');

const getDriverCallToken = async (req, res) => {
  const { roomName } = req.body;
  if (!roomName) return res.status(400).json({ error: 'roomName is required' });

  const driver = req.driver;
  try {
    const token = new AccessToken(config.livekit.apiKey, config.livekit.apiSecret, {
      identity: driver.sub,
      name: driver.name,
      ttl: '4h',
    });
    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE],
    });
    const jwt = await token.toJwt();
    res.json({ token: jwt, wsUrl: config.livekit.wsUrl });
  } catch (err) {
    logger.error({ err }, '[driver-call-token] Error');
    res.status(500).json({ error: 'Failed to generate call token' });
  }
};

module.exports = {
  driverLogin,
  registerFcmToken,
  getDriverProfile,
  getAssignedRoutes,
  getRouteDetail,
  updateRouteStatus,
  updateLocation,
  getHosStatus,
  clockIn,
  clockOut,
  getMessages,
  sendMessage,
  getUnreadCount,
  getDriverCallToken,
};
