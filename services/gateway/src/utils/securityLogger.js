const db = require('../db');

let _io = null;

const setIo = (io) => { _io = io; };

const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0].trim()
    || req.headers['x-real-ip']
    || req.socket?.remoteAddress
    || null;
};

const logEvent = async (eventType, ip, { email = null, userId = null, details = {} } = {}) => {
  try {
    const result = await db.query(
      `INSERT INTO security_events (event_type, ip_address, email, user_id, details)
       VALUES ($1, $2::inet, $3, $4, $5)
       RETURNING *`,
      [eventType, ip || null, email || null, userId || null, JSON.stringify(details)]
    );
    const event = result.rows[0];
    _io?.to('security_monitor').emit('security_event', event);
    return event;
  } catch (err) {
    console.error('[security] log failed:', err.message);
  }
};

module.exports = { logEvent, getClientIp, setIo };
