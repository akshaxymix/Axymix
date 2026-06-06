const db = require('../db');
const { v4: uuidv4 } = require('uuid');

// ── Profile ──────────────────────────────────────────────────────────────────

const getDriverProfile = async (req, res) => {
  const { driverId } = req.params;
  const serviceAccountId = req.headers['x-service-account-id'];

  try {
    const result = await db.query(`
      SELECT d.*,
             COALESCE(v.make || ' ' || v.model, 'Unassigned') AS vehicle_info,
             v.license_plate  AS vehicle_plate,
             v.id             AS vehicle_id,
             v.status         AS vehicle_status,
             v.capacity_weight,
             v.capacity_volume,
             v.fuel_type
      FROM   logistics_drivers d
      LEFT JOIN logistics_vehicles v ON d.current_vehicle_id = v.id
      WHERE  d.id = $1 AND d.service_account_id = $2
    `, [driverId, serviceAccountId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    res.json({ driver: result.rows[0] });
  } catch (err) {
    console.error('[driver-internal] getDriverProfile error:', err);
    res.status(500).json({ error: 'Failed to fetch driver profile' });
  }
};

// ── Assigned routes ───────────────────────────────────────────────────────────

const getAssignedRoutes = async (req, res) => {
  const { driverId } = req.params;
  const serviceAccountId = req.headers['x-service-account-id'];

  try {
    const result = await db.query(`
      SELECT r.*,
             COALESCE(v.make || ' ' || v.model, 'Unassigned') AS vehicle_name,
             v.license_plate  AS vehicle_plate,
             (
               SELECT JSON_AGG(
                 JSON_BUILD_OBJECT(
                   'id',               rc.id,
                   'address',          rc.address,
                   'latitude',         rc.latitude,
                   'longitude',        rc.longitude,
                   'sequence_order',   rc.sequence_order,
                   'estimated_arrival',rc.estimated_arrival,
                   'status',           rc.status,
                   'notes',            rc.notes
                 ) ORDER BY rc.sequence_order
               )
               FROM logistics_route_checkpoints rc
               WHERE rc.route_id = r.id
             ) AS checkpoints
      FROM   logistics_routes r
      LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id
      WHERE  r.driver_id = $1
        AND  r.service_account_id = $2
        AND  r.status IN ('planned', 'in_progress')
      ORDER BY r.planned_start_time ASC
    `, [driverId, serviceAccountId]);

    res.json({ routes: result.rows });
  } catch (err) {
    console.error('[driver-internal] getAssignedRoutes error:', err);
    res.status(500).json({ error: 'Failed to fetch routes' });
  }
};

const getRouteDetail = async (req, res) => {
  const { driverId, routeId } = req.params;
  const serviceAccountId = req.headers['x-service-account-id'];

  try {
    const result = await db.query(`
      SELECT r.*,
             COALESCE(v.make || ' ' || v.model, 'Unassigned') AS vehicle_name,
             v.license_plate  AS vehicle_plate,
             v.capacity_weight,
             v.capacity_volume,
             (
               SELECT JSON_AGG(
                 JSON_BUILD_OBJECT(
                   'id',               rc.id,
                   'address',          rc.address,
                   'latitude',         rc.latitude,
                   'longitude',        rc.longitude,
                   'sequence_order',   rc.sequence_order,
                   'estimated_arrival',rc.estimated_arrival,
                   'status',           rc.status,
                   'notes',            rc.notes
                 ) ORDER BY rc.sequence_order
               )
               FROM logistics_route_checkpoints rc
               WHERE rc.route_id = r.id
             ) AS checkpoints
      FROM   logistics_routes r
      LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id
      WHERE  r.id = $1
        AND  r.driver_id = $2
        AND  r.service_account_id = $3
    `, [routeId, driverId, serviceAccountId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Route not found' });
    }
    res.json({ route: result.rows[0] });
  } catch (err) {
    console.error('[driver-internal] getRouteDetail error:', err);
    res.status(500).json({ error: 'Failed to fetch route' });
  }
};

// ── Route status update ───────────────────────────────────────────────────────

const VALID_TRANSITIONS = {
  planned:     ['in_progress'],
  in_progress: ['completed'],
};

const updateRouteStatus = async (req, res) => {
  const { driverId, routeId } = req.params;
  const { status, checkpointId, checkpointStatus } = req.body;
  const serviceAccountId = req.headers['x-service-account-id'];

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT id, status FROM logistics_routes
       WHERE id = $1 AND driver_id = $2 AND service_account_id = $3`,
      [routeId, driverId, serviceAccountId]
    );
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Route not found' });
    }

    const currentStatus = existing.rows[0].status;
    if (status && !VALID_TRANSITIONS[currentStatus]?.includes(status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `Cannot transition route from '${currentStatus}' to '${status}'`,
      });
    }

    if (status) {
      const timeCol = status === 'in_progress' ? 'actual_start_time' : 'actual_end_time';
      await client.query(
        `UPDATE logistics_routes SET status = $1, ${timeCol} = NOW(), updated_at = NOW()
         WHERE id = $2`,
        [status, routeId]
      );
    }

    if (checkpointId && checkpointStatus) {
      await client.query(
        `UPDATE logistics_route_checkpoints
         SET status = $1, updated_at = NOW()
         WHERE id = $2 AND route_id = $3`,
        [checkpointStatus, checkpointId, routeId]
      );
    }

    await client.query('COMMIT');

    const updated = await db.query(
      `SELECT * FROM logistics_routes WHERE id = $1`,
      [routeId]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`service-${serviceAccountId}`).emit('route_update', {
        route: updated.rows[0],
        driverId,
      });
    }

    res.json({ route: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[driver-internal] updateRouteStatus error:', err);
    res.status(500).json({ error: 'Failed to update route status' });
  } finally {
    client.release();
  }
};

// ── Location ──────────────────────────────────────────────────────────────────

const updateLocation = async (req, res) => {
  const driverId = req.headers['x-driver-id'];
  const serviceAccountId = req.headers['x-service-account-id'];
  const { latitude, longitude, speed, heading, accuracy, vehicleId } = req.body;

  if (!latitude || !longitude) {
    return res.status(400).json({ error: 'latitude and longitude are required' });
  }

  try {
    // Resolve vehicleId from driver's current vehicle if not provided
    let vId = vehicleId;
    if (!vId) {
      const dr = await db.query(
        `SELECT current_vehicle_id FROM logistics_drivers WHERE id = $1`,
        [driverId]
      );
      vId = dr.rows[0]?.current_vehicle_id;
    }

    if (vId) {
      await db.query(
        `UPDATE logistics_vehicles
         SET current_location_lat = $1, current_location_lng = $2,
             last_location_update = NOW(), updated_at = NOW()
         WHERE id = $3 AND service_account_id = $4`,
        [latitude, longitude, vId, serviceAccountId]
      );
      await db.query(
        `INSERT INTO logistics_tracking_history
           (vehicle_id, driver_id, latitude, longitude, speed_kmh, heading_degrees, gps_accuracy_meters)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [vId, driverId, latitude, longitude, speed || null, heading || null, accuracy || null]
      );
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`service-${serviceAccountId}`).emit('location_update', {
        driverId, vehicleId: vId, latitude, longitude, speed, heading,
        timestamp: new Date().toISOString(),
      });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[driver-internal] updateLocation error:', err);
    res.status(500).json({ error: 'Failed to update location' });
  }
};

// ── HOS ───────────────────────────────────────────────────────────────────────

const ACTIVE_SHIFT_QUERY = `
  SELECT * FROM driver_hours_logs
  WHERE service_account_id = $1 AND driver_id = $2
    AND event_type = 'clock_in'
    AND NOT EXISTS (
      SELECT 1 FROM driver_hours_logs dh2
      WHERE dh2.service_account_id = $1 AND dh2.driver_id = $2
        AND dh2.shift_id = driver_hours_logs.shift_id
        AND dh2.event_type = 'clock_out'
    )
  ORDER BY occurred_at DESC LIMIT 1
`;

const sumShiftHours = (rows, since) => {
  let total = 0;
  for (const row of rows) {
    const start = new Date(row.clock_in_time);
    const end = row.clock_out_time ? new Date(row.clock_out_time) : new Date();
    if (start >= since) total += (end - start) / 3600000;
  }
  return total;
};

const getHosStatus = async (req, res) => {
  const { driverId } = req.params;
  const serviceAccountId = req.headers['x-service-account-id'];

  try {
    const activeShift = await db.query(ACTIVE_SHIFT_QUERY, [serviceAccountId, driverId]);
    const session = activeShift.rows[0] || null;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Fetch completed + active shift pairs for the week
    const shifts = await db.query(`
      SELECT
        ci.occurred_at AS clock_in_time,
        co.occurred_at AS clock_out_time
      FROM driver_hours_logs ci
      LEFT JOIN driver_hours_logs co
        ON co.shift_id = ci.shift_id AND co.event_type = 'clock_out'
      WHERE ci.service_account_id = $1 AND ci.driver_id = $2
        AND ci.event_type = 'clock_in'
        AND ci.occurred_at >= $3
    `, [serviceAccountId, driverId, weekStart.toISOString()]);

    const weeklyDrivingHours = parseFloat(sumShiftHours(shifts.rows, weekStart).toFixed(2));
    const todayDrivingHours = parseFloat(sumShiftHours(shifts.rows, todayStart).toFixed(2));

    res.json({
      activeSession: session,
      status: session ? 'on_duty' : 'off_duty',
      todayDrivingHours,
      weeklyDrivingHours,
      remainingDailyHours: Math.max(0, 11 - todayDrivingHours),
      remainingWeeklyHours: Math.max(0, 70 - weeklyDrivingHours),
      canDrive: todayDrivingHours < 11 && weeklyDrivingHours < 70,
    });
  } catch (err) {
    console.error('[driver-internal] getHosStatus error:', err);
    res.status(500).json({ error: 'Failed to fetch HOS status' });
  }
};

const clockIn = async (req, res) => {
  const { driverId } = req.params;
  const serviceAccountId = req.headers['x-service-account-id'];

  try {
    const existing = await db.query(ACTIVE_SHIFT_QUERY, [serviceAccountId, driverId]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Driver is already clocked in' });
    }

    const shiftId = uuidv4();
    const result = await db.query(
      `INSERT INTO driver_hours_logs (service_account_id, driver_id, shift_id, event_type)
       VALUES ($1, $2, $3, 'clock_in') RETURNING *`,
      [serviceAccountId, driverId, shiftId]
    );

    await db.query(`UPDATE logistics_drivers SET status = 'available' WHERE id = $1`, [driverId]);

    res.json({ session: result.rows[0] });
  } catch (err) {
    console.error('[driver-internal] clockIn error:', err);
    res.status(500).json({ error: 'Clock-in failed' });
  }
};

const clockOut = async (req, res) => {
  const { driverId } = req.params;
  const serviceAccountId = req.headers['x-service-account-id'];

  try {
    const active = await db.query(ACTIVE_SHIFT_QUERY, [serviceAccountId, driverId]);
    if (active.rows.length === 0) {
      return res.status(404).json({ error: 'No active session found' });
    }

    const { shift_id } = active.rows[0];
    const result = await db.query(
      `INSERT INTO driver_hours_logs (service_account_id, driver_id, shift_id, event_type)
       VALUES ($1, $2, $3, 'clock_out') RETURNING *`,
      [serviceAccountId, driverId, shift_id]
    );

    await db.query(`UPDATE logistics_drivers SET status = 'available' WHERE id = $1`, [driverId]);

    res.json({ session: result.rows[0] });
  } catch (err) {
    console.error('[driver-internal] clockOut error:', err);
    res.status(500).json({ error: 'Clock-out failed' });
  }
};

module.exports = {
  getDriverProfile,
  getAssignedRoutes,
  getRouteDetail,
  updateRouteStatus,
  updateLocation,
  getHosStatus,
  clockIn,
  clockOut,
};
