const { client } = require('../utils/redis');

const SERVICE = 'gateway';
const TTL = 180; // keep 3 minutes of buckets

function minuteKey(metric, minuteTs) {
  return `metrics:${SERVICE}:${metric}:${minuteTs}`;
}

const metricsMiddleware = (req, res, next) => {
  // Skip health checks — they'd drown out real traffic signals
  if (req.path === '/health') return next();

  const startMs = Date.now();

  if (client.isOpen) {
    client.incr(`metrics:${SERVICE}:active`).catch(() => {});
  }

  res.on('finish', () => {
    const duration = Date.now() - startMs;
    const minute = Math.floor(Date.now() / 60000);

    if (!client.isOpen) return;

    const pipe = client.multi();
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
