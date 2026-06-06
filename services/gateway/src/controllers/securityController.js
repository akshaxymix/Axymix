const db = require('../db');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { blacklistToken } = require('../utils/redis');
const { invalidateCache } = require('../middleware/ipBlocklist');
const { logEvent } = require('../utils/securityLogger');

const getEvents = async (req, res) => {
  const { type, ip, limit = 100, offset = 0 } = req.query;
  const conditions = [];
  const params = [];

  if (type) { params.push(type); conditions.push(`event_type = $${params.length}`); }
  if (ip)   { params.push(ip);   conditions.push(`ip_address = $${params.length}::inet`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(Number(limit), Number(offset));

  const result = await db.query(
    `SELECT * FROM security_events
     ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ events: result.rows });
};

const getStats = async (req, res) => {
  const result = await db.query(`
    SELECT
      COUNT(*)                                                          AS total_events,
      COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24h')      AS events_24h,
      COUNT(*) FILTER (WHERE event_type = 'failed_login'
                         AND created_at > NOW() - INTERVAL '24h')      AS failed_logins_24h,
      COUNT(*) FILTER (WHERE event_type = 'rate_limit_hit'
                         AND created_at > NOW() - INTERVAL '24h')      AS rate_limit_hits_24h,
      COUNT(*) FILTER (WHERE event_type = 'blocked_ip_attempt'
                         AND created_at > NOW() - INTERVAL '24h')      AS blocked_attempts_24h,
      COUNT(DISTINCT ip_address) FILTER (
        WHERE event_type = 'failed_login'
          AND created_at > NOW() - INTERVAL '24h'
      )                                                                 AS suspicious_ips_24h
    FROM security_events
  `);

  const blockedCount = await db.query(
    `SELECT COUNT(*) FROM ip_blocklist
     WHERE is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW())`
  );

  const sessionCount = await db.query(
    `SELECT COUNT(*) FROM service_sessions WHERE expires_at > NOW()`
  );

  const topOffenders = await db.query(`
    SELECT ip_address::text, COUNT(*) AS attempts
    FROM security_events
    WHERE event_type = 'failed_login' AND created_at > NOW() - INTERVAL '24h'
      AND ip_address IS NOT NULL
    GROUP BY ip_address
    ORDER BY attempts DESC
    LIMIT 10
  `);

  res.json({
    ...result.rows[0],
    blocked_ips: Number(blockedCount.rows[0].count),
    active_sessions: Number(sessionCount.rows[0].count),
    top_offenders: topOffenders.rows,
  });
};

const getBlockedIps = async (req, res) => {
  const result = await db.query(`
    SELECT b.*, c.email AS blocked_by_email
    FROM ip_blocklist b
    LEFT JOIN customers c ON b.blocked_by = c.id
    WHERE b.is_active = TRUE
    ORDER BY b.blocked_at DESC
  `);
  res.json({ blocked_ips: result.rows });
};

const blockIp = async (req, res) => {
  const { ip, reason, expires_at } = req.body;
  if (!ip) return res.status(400).json({ error: 'ip is required' });

  await db.query(
    `INSERT INTO ip_blocklist (ip_address, reason, blocked_by, expires_at)
     VALUES ($1::inet, $2, $3, $4)
     ON CONFLICT (ip_address)
     DO UPDATE SET is_active = TRUE, reason = EXCLUDED.reason,
                   blocked_by = EXCLUDED.blocked_by, expires_at = EXCLUDED.expires_at,
                   blocked_at = NOW()`,
    [ip, reason || null, req.customer.customerId, expires_at || null]
  );
  await invalidateCache(ip);
  logEvent('ip_blocked', ip, { details: { reason, blocked_by: req.customer.email } }).catch(() => {});
  res.json({ message: `${ip} has been blocked` });
};

const unblockIp = async (req, res) => {
  const { ip } = req.params;
  await db.query(
    `UPDATE ip_blocklist SET is_active = FALSE WHERE ip_address = $1::inet`,
    [ip]
  );
  await invalidateCache(ip);
  logEvent('ip_unblocked', ip, { details: { unblocked_by: req.customer.email } }).catch(() => {});
  res.json({ message: `${ip} has been unblocked` });
};

const getSessions = async (req, res) => {
  const { userId } = req.query;
  const conditions = ['ss.expires_at > NOW()'];
  const params = [];

  if (userId) { params.push(userId); conditions.push(`ss.customer_id = $${params.length}`); }

  const result = await db.query(
    `SELECT ss.id, ss.customer_id, ss.created_at, ss.expires_at,
            c.email, c.first_name, c.last_name
     FROM service_sessions ss
     JOIN customers c ON ss.customer_id = c.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY ss.created_at DESC
     LIMIT 200`,
    params
  );
  res.json({ sessions: result.rows });
};

const revokeSession = async (req, res) => {
  const { sessionId } = req.params;

  const session = await db.query(
    `SELECT session_token, refresh_token FROM service_sessions WHERE id = $1`,
    [sessionId]
  );
  if (session.rows.length === 0) return res.status(404).json({ error: 'Session not found' });

  const { session_token, refresh_token } = session.rows[0];
  await db.query(`DELETE FROM service_sessions WHERE id = $1`, [sessionId]);

  const now = Math.floor(Date.now() / 1000);
  if (session_token) {
    const dec = jwt.decode(session_token);
    blacklistToken(session_token, dec?.exp ? dec.exp - now : 3600).catch(() => {});
  }
  if (refresh_token) {
    const dec = jwt.decode(refresh_token);
    blacklistToken(refresh_token, dec?.exp ? dec.exp - now : 7 * 24 * 3600).catch(() => {});
  }

  logEvent('session_revoked', null, { details: { session_id: sessionId, by: req.customer.email } }).catch(() => {});
  res.json({ message: 'Session revoked' });
};

const revokeAllUserSessions = async (req, res) => {
  const { userId } = req.params;

  const sessions = await db.query(
    `SELECT session_token, refresh_token FROM service_sessions WHERE customer_id = $1`,
    [userId]
  );
  await db.query(`DELETE FROM service_sessions WHERE customer_id = $1`, [userId]);

  const now = Math.floor(Date.now() / 1000);
  for (const s of sessions.rows) {
    if (s.session_token) {
      const dec = jwt.decode(s.session_token);
      blacklistToken(s.session_token, dec?.exp ? dec.exp - now : 3600).catch(() => {});
    }
    if (s.refresh_token) {
      const dec = jwt.decode(s.refresh_token);
      blacklistToken(s.refresh_token, dec?.exp ? dec.exp - now : 7 * 24 * 3600).catch(() => {});
    }
  }

  logEvent('all_sessions_revoked', null, {
    details: { target_user_id: userId, by: req.customer.email, count: sessions.rows.length },
  }).catch(() => {});
  res.json({ message: `${sessions.rows.length} session(s) revoked` });
};

module.exports = { getEvents, getStats, getBlockedIps, blockIp, unblockIp, getSessions, revokeSession, revokeAllUserSessions };
