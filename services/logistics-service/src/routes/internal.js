const express = require('express');
const db = require('../db');
const config = require('../config');
const driverCtrl = require('../controllers/driverInternalController');

const router = express.Router();

// Verify caller is the gateway via shared internal secret
const requireInternalSecret = (req, res, next) => {
  if (req.headers['x-internal-secret'] !== config.internal.secret) {
    return res.status(401).json({ error: 'Unauthorized', service: 'logistics-service' });
  }
  next();
};

// Called by gateway when a customer subscribes to logistics
router.post('/provision', requireInternalSecret, async (req, res) => {
  const { serviceAccountId, customerId, maxVehicles, maxDrivers, deploymentMode } = req.body;

  if (!serviceAccountId || !customerId) {
    return res.status(400).json({ error: 'serviceAccountId and customerId are required' });
  }

  try {
    const result = await db.query(`
      INSERT INTO logistics_accounts (service_account_id, customer_id, max_vehicles, max_drivers, deployment_mode)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (service_account_id) DO UPDATE
        SET max_vehicles = EXCLUDED.max_vehicles,
            max_drivers  = EXCLUDED.max_drivers,
            updated_at   = CURRENT_TIMESTAMP
      RETURNING *
    `, [serviceAccountId, customerId, maxVehicles || 10, maxDrivers || 20, deploymentMode || 'cloud']);

    res.status(201).json({ account: result.rows[0] });
  } catch (error) {
    console.error('Provision error:', error);
    res.status(500).json({ error: 'Failed to provision logistics account', service: 'logistics-service' });
  }
});

// Called by gateway when a subscription is cancelled/suspended
router.patch('/accounts/:serviceAccountId/status', requireInternalSecret, async (req, res) => {
  const { serviceAccountId } = req.params;
  const { status } = req.body;

  try {
    await db.query(
      `UPDATE logistics_accounts SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE service_account_id = $2`,
      [status, serviceAccountId]
    );
    res.status(200).json({ message: 'Account status updated' });
  } catch (error) {
    console.error('Account status update error:', error);
    res.status(500).json({ error: 'Failed to update account status', service: 'logistics-service' });
  }
});

// Called by gateway admin panel to fetch aggregate stats
router.get('/stats', requireInternalSecret, async (_req, res) => {
  try {
    const result = await db.query(`
      SELECT
        COUNT(DISTINCT la.id)                                                                   AS total_accounts,
        COUNT(DISTINCT lv.id)                                                                   AS total_vehicles,
        COUNT(DISTINCT ld.id)                                                                   AS total_drivers,
        COUNT(DISTINCT ld.id) FILTER (WHERE ld.status = 'on_route')                            AS on_duty_drivers,
        COUNT(DISTINCT lr.id) FILTER (WHERE lr.status = 'in_progress')                        AS active_routes,
        COUNT(DISTINCT lt.id) FILTER (WHERE lt.recorded_at > NOW() - INTERVAL '15 minutes')   AS live_tracking_points,
        COUNT(DISTINCT lt.vehicle_id) FILTER (WHERE lt.recorded_at > NOW() - INTERVAL '5 minutes')  AS live_gps_vehicles,
        COUNT(DISTINCT lv.id) FILTER (WHERE lv.status = 'in_transit')                         AS in_transit_vehicles,
        COUNT(DISTINCT lv.id) FILTER (WHERE lv.status = 'available')                          AS available_vehicles,
        COUNT(DISTINCT lv.id) FILTER (WHERE lv.status = 'maintenance')                        AS maintenance_vehicles
      FROM logistics_accounts la
      LEFT JOIN logistics_vehicles lv ON lv.service_account_id = la.service_account_id
      LEFT JOIN logistics_drivers ld ON ld.service_account_id = la.service_account_id
      LEFT JOIN logistics_routes lr ON lr.service_account_id = la.service_account_id
      LEFT JOIN logistics_tracking_history lt ON lt.vehicle_id = lv.id
    `);
    res.json({ stats: result.rows[0] });
  } catch (error) {
    console.error('Logistics stats error:', error);
    res.status(500).json({ error: 'Failed to fetch logistics stats' });
  }
});

// ── Driver mobile app endpoints (called by gateway on behalf of drivers) ─────
// All require x-internal-secret + x-service-account-id + x-driver-id headers.

router.get('/driver/profile/:driverId',               requireInternalSecret, driverCtrl.getDriverProfile);
router.get('/driver/routes/:driverId',                requireInternalSecret, driverCtrl.getAssignedRoutes);
router.get('/driver/routes/:driverId/:routeId',       requireInternalSecret, driverCtrl.getRouteDetail);
router.post('/driver/routes/:driverId/:routeId/status', requireInternalSecret, driverCtrl.updateRouteStatus);
router.post('/driver/location',                       requireInternalSecret, driverCtrl.updateLocation);
router.get('/driver/hos/:driverId',                   requireInternalSecret, driverCtrl.getHosStatus);
router.post('/driver/hos/:driverId/clock-in',         requireInternalSecret, driverCtrl.clockIn);
router.post('/driver/hos/:driverId/clock-out',        requireInternalSecret, driverCtrl.clockOut);

module.exports = router;
