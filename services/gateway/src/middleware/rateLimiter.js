const rateLimit = require('express-rate-limit');
const { RedisRateLimitStore } = require('../utils/redis');
const { logEvent, getClientIp } = require('../utils/securityLogger');

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const AUTH_WINDOW_MS = 15 * 60 * 1000;

const rateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 100,
  message: { error: 'Too many requests', message: 'Rate limit exceeded. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisRateLimitStore('rl:general:', WINDOW_MS),
  skip: (req) => !!(req.headers.authorization || req.query.token),
  handler: (req, res, next, options) => {
    logEvent('rate_limit_hit', getClientIp(req), { details: { path: req.path, type: 'general' } }).catch(() => {});
    res.status(options.statusCode).json(options.message);
  },
});

const authRateLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: 5,
  message: { error: 'Too many authentication attempts', message: 'Too many failed attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisRateLimitStore('rl:auth:', AUTH_WINDOW_MS),
  handler: (req, res, next, options) => {
    logEvent('rate_limit_hit', getClientIp(req), { details: { path: req.path, type: 'auth' } }).catch(() => {});
    res.status(options.statusCode).json(options.message);
  },
});

module.exports = { rateLimiter, authRateLimiter };
