const { createClient } = require('redis');
const config = require('../config');

const client = createClient({ url: config.redis.url });

client.on('error', (err) => console.error('[redis] error:', err.message));
client.on('connect', () => console.log('[redis] connected'));
client.on('reconnecting', () => console.log('[redis] reconnecting'));

// Non-blocking — app starts regardless; features degrade gracefully if Redis is down
client.connect().catch((err) => console.error('[redis] initial connect failed:', err.message));

// ── JWT blacklist ─────────────────────────────────────────────────────────────

const blacklistToken = async (token, ttlSeconds) => {
  if (ttlSeconds <= 0 || !client.isOpen) return;
  await client.set(`bl:${token}`, '1', { EX: ttlSeconds });
};

const isBlacklisted = async (token) => {
  if (!client.isOpen) return false;
  return (await client.get(`bl:${token}`)) === '1';
};

// ── Generic cache ─────────────────────────────────────────────────────────────

const getCache = async (key) => {
  if (!client.isOpen) return null;
  const raw = await client.get(key);
  return raw ? JSON.parse(raw) : null;
};

const setCache = async (key, value, ttlSeconds) => {
  if (!client.isOpen) return;
  await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
};

const delCache = async (key) => {
  if (!client.isOpen) return;
  await client.del(key);
};

// ── Rate-limit store (express-rate-limit compatible) ─────────────────────────

class RedisRateLimitStore {
  constructor(prefix = 'rl:', windowMs = 15 * 60 * 1000) {
    this.prefix = prefix;
    this.windowMs = windowMs;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  async increment(key) {
    const redisKey = `${this.prefix}${key}`;
    const ttlSec = Math.ceil(this.windowMs / 1000);

    if (!client.isOpen) {
      // Redis down — allow request (graceful degradation)
      return { totalHits: 1, resetTime: new Date(Date.now() + this.windowMs) };
    }

    const [totalHits] = await Promise.all([
      client.incr(redisKey),
      client.expire(redisKey, ttlSec, 'NX'), // set TTL only on first increment
    ]);

    const ttlRemaining = await client.ttl(redisKey);
    const resetTime = new Date(Date.now() + ttlRemaining * 1000);

    return { totalHits, resetTime };
  }

  async decrement(key) {
    if (!client.isOpen) return;
    await client.decr(`${this.prefix}${key}`);
  }

  async resetKey(key) {
    if (!client.isOpen) return;
    await client.del(`${this.prefix}${key}`);
  }
}

// Creates a dedicated pub + sub client pair for the Socket.io Redis adapter.
// These must be separate connections — a client in subscribe mode cannot also publish.
const createAdapterClients = () => {
  const pub = createClient({ url: config.redis.url });
  const sub = pub.duplicate();
  pub.on('error', err => console.error('[redis:pub] error:', err.message));
  sub.on('error', err => console.error('[redis:sub] error:', err.message));
  return { pub, sub };
};

module.exports = { client, blacklistToken, isBlacklisted, getCache, setCache, delCache, RedisRateLimitStore, createAdapterClients };
