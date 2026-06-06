#!/usr/bin/env node
/**
 * Create a driver mobile account (password login for the Axymix Driver app).
 * Usage:
 *   node scripts/createDriverAccount.js \
 *     --driverId <logistics_drivers.id UUID> \
 *     --serviceAccountId <e.g. LOG-00001> \
 *     --email driver@company.com \
 *     --password SecurePassword123!
 */
require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter(a => a.startsWith('--'))
    .map(a => a.slice(2).split('='))
    .map(([k, ...v]) => [k, v.join('=')])
);

// Also support positional --key value format
for (let i = 2; i < process.argv.length - 1; i++) {
  if (process.argv[i].startsWith('--')) {
    const k = process.argv[i].slice(2);
    if (!process.argv[i + 1].startsWith('--')) {
      args[k] = process.argv[i + 1];
    }
  }
}

const { driverId, serviceAccountId, email, password } = args;

if (!driverId || !serviceAccountId || !email || !password) {
  console.error('Usage: node createDriverAccount.js --driverId <uuid> --serviceAccountId <id> --email <email> --password <pw>');
  process.exit(1);
}

(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const hash = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS || '12', 10));
    const result = await pool.query(
      `INSERT INTO driver_mobile_auth (driver_id, service_account_id, email, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (driver_id) DO UPDATE
         SET email = EXCLUDED.email,
             password_hash = EXCLUDED.password_hash,
             updated_at = NOW()
       RETURNING id, driver_id, email, service_account_id, created_at`,
      [driverId, serviceAccountId, email.toLowerCase().trim(), hash]
    );
    console.log('Driver account created/updated:', result.rows[0]);
  } finally {
    await pool.end();
  }
})();
