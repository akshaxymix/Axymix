const db = require('../db');


// Get all routes for the service
const getRoutes = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;

  try {
    const result = await db.query(`
      SELECT r.*, 
             COALESCE(v.make || ' ' || v.model, 'Unassigned') as vehicle_name,
             v.id as vehicle_id,
             COALESCE(d.first_name || ' ' || d.last_name, 'Unassigned') as driver_name,
             d.id as driver_id
      FROM logistics_routes r
      LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id
      LEFT JOIN logistics_drivers d ON r.driver_id = d.id
      WHERE r.service_account_id = $1
      ORDER BY r.created_at DESC
    `, [serviceAccountId]);

    res.status(200).json({
      routes: result.rows,
      count: result.rows.length
    });

  } catch (error) {
    console.error('Get routes error:', error);
    res.status(500).json({
      error: 'Failed to fetch routes',
      message: 'An error occurred while fetching routes',
      service: 'logistics-service'
    });
  }
};

// Get specific route
const getRoute = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { routeId } = req.params;

  try {
    const result = await db.query(`
      SELECT r.*, 
             COALESCE(v.make || ' ' || v.model, 'Unassigned') as vehicle_name,
             v.id as vehicle_id,
             COALESCE(d.first_name || ' ' || d.last_name, 'Unassigned') as driver_name,
             d.id as driver_id,
             (SELECT JSON_AGG(
               JSON_BUILD_OBJECT(
                 'id', rc.id,
                 'address', rc.address,
                 'latitude', rc.latitude,
                 'longitude', rc.longitude,
                 'sequence_order', rc.sequence_order,
                 'estimated_arrival', rc.estimated_arrival,
                 'status', rc.status
               )
             ) FROM logistics_route_checkpoints rc WHERE rc.route_id = r.id) as checkpoints
      FROM logistics_routes r
      LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id
      LEFT JOIN logistics_drivers d ON r.driver_id = d.id
      WHERE r.id = $1 AND r.service_account_id = $2
    `, [routeId, serviceAccountId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Route not found',
        message: 'The specified route does not exist or you do not have access to it'
      });
    }

    res.status(200).json({
      route: result.rows[0]
    });

  } catch (error) {
    console.error('Get route error:', error);
    res.status(500).json({
      error: 'Failed to fetch route',
      message: 'An error occurred while fetching the route',
      service: 'logistics-service'
    });
  }
};

// Create new route
const createRoute = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const {
    name,
    originAddress,
    originLat,
    originLng,
    destinationAddress,
    destinationLat,
    destinationLng,
    distanceKm,
    estimatedDurationMinutes,
    priority = 'normal',
    plannedStartTime,
    plannedEndTime,
    vehicleId,
    driverId
  } = req.body;

  try {
    const result = await db.query(`
      INSERT INTO logistics_routes (
        service_account_id, name, origin_address, origin_lat, origin_lng,
        destination_address, destination_lat, destination_lng, distance_km,
        estimated_duration_minutes, priority, planned_start_time, planned_end_time,
        vehicle_id, driver_id, status, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'planned', $16
      ) RETURNING *
    `, [
      serviceAccountId, name, originAddress, originLat, originLng,
      destinationAddress, destinationLat, destinationLng, distanceKm,
      estimatedDurationMinutes, priority, plannedStartTime, plannedEndTime,
      vehicleId, driverId, req.customer.customerId
    ]);

    res.status(201).json({
      message: 'Route created successfully',
      route: result.rows[0]
    });

  } catch (error) {
    console.error('Create route error:', error);
    res.status(500).json({
      error: 'Failed to create route',
      message: 'An error occurred while creating the route',
      service: 'logistics-service'
    });
  }
};

// Update route
const updateRoute = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { routeId } = req.params;
  const updates = req.body;

  try {
    // Build dynamic update query
    const updateFields = [];
    const updateValues = [];
    let paramIndex = 1;

    const allowedFields = [
      'name', 'origin_address', 'origin_lat', 'origin_lng',
      'destination_address', 'destination_lat', 'destination_lng',
      'distance_km', 'estimated_duration_minutes', 'priority',
      'planned_start_time', 'planned_end_time', 'vehicle_id', 'driver_id', 'status'
    ];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        updateFields.push(`${key} = $${paramIndex}`);
        updateValues.push(value);
        paramIndex++;
      }
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        error: 'No valid fields to update',
        message: 'Please provide at least one valid field to update'
      });
    }

    updateValues.push(routeId, serviceAccountId);

    const query = `
      UPDATE logistics_routes 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramIndex} AND service_account_id = $${paramIndex + 1}
      RETURNING *
    `;

    const result = await db.query(query, updateValues);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Route not found',
        message: 'The specified route does not exist or you do not have access to it'
      });
    }

    res.status(200).json({
      message: 'Route updated successfully',
      route: result.rows[0]
    });

  } catch (error) {
    console.error('Update route error:', error);
    res.status(500).json({
      error: 'Failed to update route',
      message: 'An error occurred while updating the route',
      service: 'logistics-service'
    });
  }
};

// Delete route
const deleteRoute = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { routeId } = req.params;

  try {
    // First delete related checkpoints
    await db.query(
      'DELETE FROM logistics_route_checkpoints WHERE route_id = $1',
      [routeId]
    );

    // Then delete the route
    const result = await db.query(
      'DELETE FROM logistics_routes WHERE id = $1 AND service_account_id = $2 RETURNING *',
      [routeId, serviceAccountId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Route not found',
        message: 'The specified route does not exist or you do not have access to it'
      });
    }

    res.status(200).json({
      message: 'Route deleted successfully',
      route: result.rows[0]
    });

  } catch (error) {
    console.error('Delete route error:', error);
    res.status(500).json({
      error: 'Failed to delete route',
      message: 'An error occurred while deleting the route',
      service: 'logistics-service'
    });
  }
};

module.exports = {
  getRoutes,
  getRoute,
  createRoute,
  updateRoute,
  deleteRoute
};
