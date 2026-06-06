const { createClient } = require('redis');

const SERVICE = 'logistics-service';
const TTL = 180;

// Lazy singleton — created on first request, reuses the process-level Redis URL
let redisClient = null;

function getClient() {
  if (redisClient) return redisClient;
  redisClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
  redisClient.on('error', () => {}); // silent — metrics are best-effort
  redisClient.connect().catch(() => {});
  return redisClient;
}

function minuteKey(metric, minuteTs) {
  return `metrics:${SERVICE}:${metric}:${minuteTs}`;
}

const metricsMiddleware = (req, res, next) => {
  if (req.path === '/health') return next();

  const startMs = Date.now();
  const rc = getClient();

  if (rc.isOpen) {
    rc.incr(`metrics:${SERVICE}:active`).catch(() => {});
  }

  res.on('finish', () => {
    const duration = Date.now() - startMs;
    const minute = Math.floor(Date.now() / 60000);

    if (!rc.isOpen) return;

    const pipe = rc.multi();
    pipe.incr(minuteKey('req', minute));
    pipe.expire(minuteKey('req', minute), TTL);
    pipe.incrBy(minuteKey('lat_sum', minute), duration);
    pipe.expire(minuteKey('lat_sum', minute), TTL);
    pipe.incr(minuteKey('lat_cnt', minute));
    pipe.expire(minuteKey('lat_cnt', minute), TTL);
    if (res.statusCode >= 500) {
      pipe.incr(minuteKey('err', minute));
      pipe.expire(minuteKey('err', minute), TTL);
    }
    pipe.decr(`metrics:${SERVICE}:active`);
    pipe.exec().catch(() => {});
  });

  next();
};

module.exports = { metricsMiddleware };
