#!/usr/bin/env node
// Run with:  node database/migrate.js [up|down]
// Requires DATABASE_URL env var.

require('dotenv').config({ path: 'services/gateway/.env' });

const { runner } = require('node-pg-migrate');

const direction = process.argv[2] || 'up';

runner({
  databaseUrl: process.env.DATABASE_URL,
  migrationsTable: 'schema_migrations',
  dir: `${__dirname}/migrations`,
  direction,
  verbose: true,
}).then(() => {
  console.log(`Migration ${direction} complete`);
  process.exit(0);
}).catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
