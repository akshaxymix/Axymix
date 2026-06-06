require('dotenv').config();

const required = (key) => {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
};

const optional = (key, fallback) => process.env[key] || fallback;

module.exports = {
  db: { url: required('DATABASE_URL') },
  jwt: { secret: required('JWT_SECRET') },
  internal: { secret: required('INTERNAL_SERVICE_SECRET') },
  server: {
    port: optional('SERVICE_PORT', '3002'),
    frontendUrl: optional('FRONTEND_URL', 'http://localhost:5173'),
    gatewayUrl: optional('GATEWAY_URL', 'http://localhost:3001'),
  },
};
