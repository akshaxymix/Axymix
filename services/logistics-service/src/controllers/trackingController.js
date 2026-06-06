const db = require('../db');
const { v4: uuidv4 } = require('uuid');

// Get live tracking data for all vehicles
const getLiveTracking = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;

  try {
    const result = await db.query(`
      SELECT DISTINCT ON (v.id)
        v.id as vehicle_id,
        v.make,
        v.model,
        v.license_plate,
        v.status as vehicle_status,
        COALESCE(d.first_name || ' ' || d.last_name, 'Unassigned') as driver_name,
        d.id as driver_id,
        th.latitude,
        th.longitude,
        th.speed_kmh as speed,
        th.heading_degrees as heading,
        th.altitude_meters as altitude,
        th.recorded_at as last_update,
        r.name as current_route_name,
        r.id as current_route_id,
        r.status as route_status
      FROM logistics_vehicles v
      LEFT JOIN logistics_drivers d ON v.driver_id = d.id
      LEFT JOIN logistics_tracking_history th ON v.id = th.vehicle_id
      LEFT JOIN logistics_routes r ON v.id = r.vehicle_id AND r.status IN ('planned', 'in_progress')
      WHERE v.service_account_id = $1
        AND (th.recorded_at IS NULL OR th.recorded_at = (
          SELECT MAX(recorded_at) 
          FROM logistics_tracking_history th2 
          WHERE th2.vehicle_id = v.id
        ))
      ORDER BY v.id, th.recorded_at DESC
    `, [serviceAccountId]);

    res.status(200).json({
      tracking_data: result.rows,
      count: result.rows.length
    });

  } catch (error) {
    console.error('Get live tracking error:', error);
    res.status(500).json({
      error: 'Failed to fetch tracking data',
      message: 'An error occurred while fetching live tracking data',
      service: 'logistics-service'
    });
  }
};

// Get tracking history for a specific vehicle
const getVehicleTrackingHistory = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { vehicleId } = req.params;
  const { startDate, endDate, limit = 100 } = req.query;

  try {
    let query = `
      SELECT th.*, 
             v.make,
             v.model,
             v.license_plate,
             COALESCE(d.first_name || ' ' || d.last_name, 'Unassigned') as driver_name
      FROM logistics_tracking_history th
      JOIN logistics_vehicles v ON th.vehicle_id = v.id
      LEFT JOIN logistics_drivers d ON th.driver_id = d.id
      WHERE v.service_account_id = $1 AND th.vehicle_id = $2
    `;

    const params = [serviceAccountId, vehicleId];
    let paramIndex = 3;

    if (startDate) {
      query += ` AND th.recorded_at >= $${paramIndex}`;
      params.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      query += ` AND th.recorded_at <= $${paramIndex}`;
      params.push(endDate);
      paramIndex++;
    }

    query += ` ORDER BY th.recorded_at DESC LIMIT $${paramIndex}`;
    params.push(limit);

    const result = await db.query(query, params);

    res.status(200).json({
      tracking_history: result.rows,
      count: result.rows.length
    });

  } catch (error) {
    console.error('Get vehicle tracking history error:', error);
    res.status(500).json({
      error: 'Failed to fetch tracking history',
      message: 'An error occurred while fetching vehicle tracking history',
      service: 'logistics-service'
    });
  }
};

// Update vehicle location (used by mobile apps or GPS devices)
const updateVehicleLocation = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { vehicleId } = req.params;
  const {
    latitude,
    longitude,
    speed,
    heading,
    altitude,
    driverId
  } = req.body;

  try {
    // Verify vehicle belongs to the service
    const vehicleCheck = await db.query(
      'SELECT id FROM logistics_vehicles WHERE id = $1 AND service_account_id = $2',
      [vehicleId, serviceAccountId]
    );

    if (vehicleCheck.rows.length === 0) {
      return res.status(404).json({
        error: 'Vehicle not found',
        message: 'The specified vehicle does not exist or you do not have access to it'
      });
    }

    const trackingId = uuidv4();
    
    const result = await db.query(`
      INSERT INTO logistics_tracking_history (
        id, vehicle_id, driver_id, latitude, longitude,
        speed_kmh, heading_degrees, altitude_meters, recorded_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP
      ) RETURNING *
    `, [
      trackingId, vehicleId, driverId, latitude, longitude,
      speed, heading, altitude
    ]);

    // Update vehicle's last known location
    await db.query(`
      UPDATE logistics_vehicles 
      SET updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [vehicleId]);

    res.status(201).json({
      message: 'Location updated successfully',
      tracking_data: result.rows[0]
    });

  } catch (error) {
    console.error('Update vehicle location error:', error);
    res.status(500).json({
      error: 'Failed to update vehicle location',
      message: 'An error occurred while updating the vehicle location',
      service: 'logistics-service'
    });
  }
};

// Get tracking statistics
const getTrackingStats = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;

  try {
    const stats = await db.query(`
      SELECT 
        COUNT(DISTINCT v.id) as total_vehicles,
        COUNT(DISTINCT CASE WHEN v.status = 'available' THEN v.id END) as available_vehicles,
        COUNT(DISTINCT CASE WHEN v.status = 'in_transit' THEN v.id END) as in_transit_vehicles,
        COUNT(DISTINCT CASE WHEN v.status = 'maintenance' THEN v.id END) as maintenance_vehicles,
        COUNT(DISTINCT d.id) as total_drivers,
        COUNT(DISTINCT CASE WHEN d.status = 'active' THEN d.id END) as active_drivers,
        COUNT(DISTINCT r.id) as active_routes,
        COUNT(DISTINCT CASE WHEN r.status = 'in_progress' THEN r.id END) as routes_in_progress,
        COUNT(DISTINCT th.vehicle_id) as vehicles_with_recent_tracking
      FROM logistics_vehicles v
      LEFT JOIN logistics_drivers d ON v.service_account_id = d.service_account_id
      LEFT JOIN logistics_routes r ON v.service_account_id = r.service_account_id AND r.status IN ('planned', 'in_progress')
      LEFT JOIN logistics_tracking_history th ON v.id = th.vehicle_id 
        AND th.recorded_at > CURRENT_TIMESTAMP - INTERVAL '1 hour'
      WHERE v.service_account_id = $1
    `, [serviceAccountId]);

    res.status(200).json({
      stats: stats.rows[0]
    });

  } catch (error) {
    console.error('Get tracking stats error:', error);
    res.status(500).json({
      error: 'Failed to fetch tracking statistics',
      message: 'An error occurred while fetching tracking statistics',
      service: 'logistics-service'
    });
  }
};

module.exports = {
  getLiveTracking,
  getVehicleTrackingHistory,
  updateVehicleLocation,
  getTrackingStats
};
