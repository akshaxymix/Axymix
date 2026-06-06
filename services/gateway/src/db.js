const { Pool, types } = require('pg');
const config = require('./config');

// pg reads TIMESTAMP WITHOUT TIME ZONE as local machine time by default,
// which adds a timezone offset when serialized. Force UTC interpretation.
types.setTypeParser(1114, (val) => new Date(val + 'Z'));

const pool = new Pool({ connectionString: config.db.url });

pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err.message);
});

const query = (text, params) => pool.query(text, params);

const getClient = () => pool.connect();

module.exports = { query, getClient };
