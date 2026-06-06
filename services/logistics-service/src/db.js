const { Pool, types } = require('pg');
const config = require('./config');

// Treat TIMESTAMP WITHOUT TIME ZONE as UTC
types.setTypeParser(1114, (val) => new Date(val + 'Z'));

const pool = new Pool({
  connectionString: config.db.url,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: 20,
});

pool.on('error', (err) => {
  console.error('Unexpected logistics DB pool error:', err.message);
});

const query = (text, params) => pool.query(text, params);
const getClient = () => pool.connect();

module.exports = { query, getClient };
