require('dotenv').config();

const required = (key) => {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
};

const optional = (key, fallback) => process.env[key] || fallback;

module.exports = {
  db: {
    url: required('DATABASE_URL'),
  },
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: optional('JWT_EXPIRES_IN', '1h'),
    refreshSecret: required('REFRESH_TOKEN_SECRET'),
    refreshExpiresIn: optional('REFRESH_TOKEN_EXPIRES_IN', '7d'),
  },
  server: {
    port: optional('SERVICE_PORT', '3001'),
    frontendUrls: optional('FRONTEND_URL', 'http://localhost:5173').split(',').map(s => s.trim()),
  },
  bcrypt: {
    rounds: parseInt(optional('BCRYPT_ROUNDS', '12'), 10),
  },
  admin: {
    domain: optional('ADMIN_EMAIL_DOMAIN', '@axymix.com'),
  },
  services: {
    logisticsUrl: optional('LOGISTICS_SERVICE_URL', 'http://localhost:3002'),
    internalSecret: required('INTERNAL_SERVICE_SECRET'),
  },
  redis: {
    url: optional('REDIS_URL', 'redis://localhost:6379'),
  },
  email: {
    brevoApiKey:  optional('BREVO_API_KEY', ''),
    senderEmail:  optional('BREVO_SENDER_EMAIL', 'support@axymix.com'),
    senderName:   optional('BREVO_SENDER_NAME', 'Axymix'),
    salesEmail:   optional('SALES_EMAIL', 'sales@axymix.com'),
  },
  sentry: {
    dsn: optional('SENTRY_DSN', ''),
  },
  livekit: {
    wsUrl:    optional('LIVEKIT_WS_URL',  'wss://rtc.axymix.com'), // sent to browsers
    apiUrl:   optional('LIVEKIT_API_URL', optional('LIVEKIT_WS_URL', 'wss://rtc.axymix.com')), // server-side RoomServiceClient
    apiKey:    required('LIVEKIT_API_KEY'),
    apiSecret: required('LIVEKIT_API_SECRET'),
  },
  ucm: {
    host:        optional('UCM_HOST', ''),
    webrtcPort:  optional('UCM_WEBRTC_PORT', '8089'),
  },
};
