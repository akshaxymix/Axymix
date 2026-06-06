#!/usr/bin/env node
/**
 * Seeds test driver data across both databases.
 * Run once: node services/gateway/scripts/seedTestDrivers.js
 */
require('dotenv').config({ path: 'services/gateway/.env' });
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const gwPool  = new Pool({ connectionString: process.env.DATABASE_URL });
const logPool = new Pool({
  connectionString: process.env.DATABASE_URL.replace('axymix_platform', 'logistics_db'),
});

const SERVICE_ACCOUNT_ID = '087100005';
const CUSTOMER_ID        = '7e352ddd-11c4-41d5-8169-19714603f71d';
const PASSWORD = 'Driver@123';

async function run() {
  console.log('\n=== Axymix Driver App — Test Seed ===\n');

  const hash = await bcrypt.hash(PASSWORD, 10);

  // ── 1. Vehicles ─────────────────────────────────────────────────────────────
  console.log('Creating test vehicles…');
  const vehicleRes = await logPool.query(`
    INSERT INTO logistics_vehicles
      (service_account_id, vehicle_type, make, model, year, license_plate, vin,
       capacity_weight, capacity_volume, fuel_type, status,
       current_location_lat, current_location_lng, created_by)
    VALUES
      ($1,'truck','Freightliner','Cascadia',2022,'TX-1234-AB','1FUJGBDV9NLAA1234',
       35000,100,'diesel','available', 32.8154,-96.8462,$2),
      ($1,'truck','Kenworth','T680',2021,'TX-5678-CD','2XKJB4TX9MK567890',
       28000,85,'diesel','available', 32.7941,-96.7831,$2)
    ON CONFLICT (license_plate) DO UPDATE
      SET status = 'available', updated_at = NOW()
    RETURNING id, make, model, license_plate
  `, [SERVICE_ACCOUNT_ID, CUSTOMER_ID]);

  const [vehicle1, vehicle2] = vehicleRes.rows;
  console.log('  ✓ Vehicle 1:', vehicle1.make, vehicle1.model, vehicle1.license_plate);
  console.log('  ✓ Vehicle 2:', vehicle2.make, vehicle2.model, vehicle2.license_plate);

  // ── 2. Drivers ───────────────────────────────────────────────────────────────
  console.log('\nCreating test drivers…');

  await logPool.query(
    `DELETE FROM logistics_drivers WHERE email IN ('john.miller@texasfreight.com','sarah.johnson@texasfreight.com')`
  ).catch(() => {});

  const driverRes = await logPool.query(`
    INSERT INTO logistics_drivers
      (service_account_id, first_name, last_name, email, phone,
       license_number, license_type, license_expiry, hire_date,
       status, current_vehicle_id, created_by)
    VALUES
      ($1,'John','Miller','john.miller@texasfreight.com','+1-214-555-0123',
       'TX-CDL-2019-0054321','commercial','2029-03-15','2019-06-01','available',$2,$4),
      ($1,'Sarah','Johnson','sarah.johnson@texasfreight.com','+1-214-555-0456',
       'TX-CDL-2021-0087654','commercial','2030-08-31','2021-02-15','available',$3,$4)
    RETURNING id, first_name, last_name, email
  `, [SERVICE_ACCOUNT_ID, vehicle1.id, vehicle2.id, CUSTOMER_ID]);

  const [driver1, driver2] = driverRes.rows;
  console.log('  ✓ Driver 1:', driver1.first_name, driver1.last_name, '/', driver1.email);
  console.log('  ✓ Driver 2:', driver2.first_name, driver2.last_name, '/', driver2.email);

  await logPool.query(`UPDATE logistics_vehicles SET driver_id=$1 WHERE id=$2`, [driver1.id, vehicle1.id]);
  await logPool.query(`UPDATE logistics_vehicles SET driver_id=$1 WHERE id=$2`, [driver2.id, vehicle2.id]);

  // ── 3. Routes ────────────────────────────────────────────────────────────────
  console.log('\nCreating test routes…');

  await logPool.query(
    `DELETE FROM logistics_routes WHERE name IN ('Dallas Intermodal Terminal → Fort Worth Alliance Gateway','Dallas Trade Center → Arlington Distribution Hub')`
  ).catch(() => {});

  const routeRes = await logPool.query(`
    INSERT INTO logistics_routes
      (service_account_id, name,
       origin_address, origin_lat, origin_lng,
       destination_address, destination_lat, destination_lng,
       distance_km, estimated_duration_minutes, priority,
       planned_start_time, planned_end_time,
       vehicle_id, driver_id, status, created_by)
    VALUES
      ($1, 'Dallas Intermodal Terminal → Fort Worth Alliance Gateway',
       'Dallas Intermodal Terminal, 4500 E Riverside Dr, Dallas, TX', 32.8154, -96.8462,
       'Fort Worth Alliance Gateway, 1000 Alliance Gateway Fwy, Fort Worth, TX', 32.9876, -97.2889,
       45.2, 60, 'high',
       NOW() + INTERVAL '30 minutes', NOW() + INTERVAL '2 hours',
       $2, $3, 'planned', $4),
      ($1, 'Dallas Trade Center → Arlington Distribution Hub',
       'Dallas Market Center, 2100 Stemmons Fwy, Dallas, TX', 32.7941, -96.8231,
       'Arlington Distribution Hub, 2400 E Division St, Arlington, TX', 32.7357, -97.1081,
       38.5, 50, 'normal',
       NOW() + INTERVAL '1 hour', NOW() + INTERVAL '2.5 hours',
       $5, $6, 'planned', $4)
    RETURNING id, name, status
  `, [
    SERVICE_ACCOUNT_ID,
    vehicle1.id, driver1.id, CUSTOMER_ID,
    vehicle2.id, driver2.id,
  ]);

  const [route1, route2] = routeRes.rows;
  console.log('  ✓ Route 1:', route1.name);
  console.log('  ✓ Route 2:', route2.name);

  // ── 4. Checkpoints ───────────────────────────────────────────────────────────
  console.log('\nCreating route checkpoints…');

  await logPool.query(`
    INSERT INTO logistics_route_checkpoints
      (route_id, address, latitude, longitude, sequence_order,
       estimated_arrival, status, notes)
    VALUES
      ($1, 'I-35E & I-30 Interchange, Dallas, TX', 32.7767, -96.8028, 1,
       NOW() + INTERVAL '20 minutes', 'pending', 'Check axle weight at weigh station'),
      ($1, 'Loop 820 Toll Plaza, Fort Worth, TX', 32.8743, -97.0892, 2,
       NOW() + INTERVAL '45 minutes', 'pending',
       'Contact receiving dock supervisor — call (817) 555-0100')
  `, [route1.id]);

  await logPool.query(`
    INSERT INTO logistics_route_checkpoints
      (route_id, address, latitude, longitude, sequence_order,
       estimated_arrival, status, notes)
    VALUES
      ($1, 'I-30 & TX-360 Junction, Grand Prairie, TX', 32.7469, -97.0208, 1,
       NOW() + INTERVAL '25 minutes', 'pending', NULL),
      ($1, 'Arlington Distribution Hub Receiving Bay', 32.7357, -97.1081, 2,
       NOW() + INTERVAL '50 minutes', 'pending',
       'Sign delivery manifest with warehouse manager')
  `, [route2.id]);

  console.log('  ✓ 2 checkpoints per route');

  // ── 5. Driver mobile auth (gateway DB) ───────────────────────────────────────
  console.log('\nCreating driver login accounts…');

  await gwPool.query(`
    INSERT INTO driver_mobile_auth
      (driver_id, service_account_id, email, password_hash)
    VALUES
      ($1, $2, 'john.miller@texasfreight.com', $3),
      ($4, $2, 'sarah.johnson@texasfreight.com', $3)
    ON CONFLICT (driver_id) DO UPDATE
      SET password_hash = EXCLUDED.password_hash, updated_at = NOW()
  `, [driver1.id, SERVICE_ACCOUNT_ID, hash, driver2.id]);

  console.log('  ✓ Login created for both drivers');

  // ── 6. Summary ───────────────────────────────────────────────────────────────
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║               TEST DRIVER ACCOUNTS READY                    ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log('║  Password for both accounts:  Driver@123                    ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log(`║  Driver 1:  john.miller@texasfreight.com                    ║`);
  console.log(`║    Vehicle: Freightliner Cascadia / ${vehicle1.license_plate}            ║`);
  console.log(`║    Route:   Dallas Intermodal → Fort Worth Alliance          ║`);
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log(`║  Driver 2:  sarah.johnson@texasfreight.com                  ║`);
  console.log(`║    Vehicle: Kenworth T680 / ${vehicle2.license_plate}                ║`);
  console.log(`║    Route:   Dallas Trade Center → Arlington Hub             ║`);
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log('║  API test:                                                   ║');
  console.log('║  curl -X POST http://localhost:3001/api/driver/auth/login    ║');
  console.log('║    -H "Content-Type: application/json"                       ║');
  console.log('║    -d \'{"email":"john.miller@texasfreight.com",              ║');
  console.log('║           "password":"Driver@123"}\'                          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  await gwPool.end();
  await logPool.end();
}

run().catch(err => {
  console.error('\n❌ Seed failed:', err.message);
  process.exit(1);
});
