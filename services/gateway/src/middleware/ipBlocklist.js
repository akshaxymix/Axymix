const db = require('../db');
const { getCache, setCache, delCache } = require('../utils/redis');
const { logEvent, getClientIp } = require('../utils/securityLogger');

const CACHE_TTL = 300; // 5 min
const cacheKey = (ip) => `blocklist:ip:${ip}`;

// Returns true if the IP is actively blocked (not expired)
const isBlocked = async (ip) => {
  const cached = await getCache(cacheKey(ip));
  if (cached !== null) return cached === true;

  try {
    const result = await db.query(
      `SELECT 1 FROM ip_blocklist
       WHERE ip_address = $1::inet
         AND is_active = TRUE
         AND (expires_at IS NULL OR expires_at > NOW())
       LIMIT 1`,
      [ip]
    );
    const blocked = result.rows.length > 0;
    await setCache(cacheKey(ip), blocked, CACHE_TTL);
    return blocked;
  } catch {
    return false; // fail open so a DB hiccup doesn't lock everyone out
  }
};

const invalidateCache = async (ip) => delCache(cacheKey(ip));

const ipBlocklistMiddleware = async (req, res, next) => {
  const ip = getClientIp(req);
  if (!ip) return next();

  if (await isBlocked(ip)) {
    logEvent('blocked_ip_attempt', ip, { details: { path: req.path, method: req.method } }).catch(() => {});
    return res.status(403).json({ error: 'Access denied', message: 'Your IP address has been blocked.' });
  }
  next();
};

module.exports = { ipBlocklistMiddleware, isBlocked, invalidateCache };
