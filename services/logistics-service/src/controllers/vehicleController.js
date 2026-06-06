const db = require('../db');


// Get all vehicles for the service
const getVehicles = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;

  try {
    const result = await db.query(`
      SELECT v.*, 
             COALESCE(d.first_name || ' ' || d.last_name, 'Unassigned') as driver_name,
             d.id as driver_id,
             d.email as driver_email
      FROM logistics_vehicles v
      LEFT JOIN logistics_drivers d ON v.driver_id = d.id
      WHERE v.service_account_id = $1
      ORDER BY v.created_at DESC
    `, [serviceAccountId]);

    res.status(200).json({
      vehicles: result.rows,
      count: result.rows.length
    });

  } catch (error) {
    console.error('Get vehicles error:', error);
    res.status(500).json({
      error: 'Failed to fetch vehicles',
      message: 'An error occurred while fetching vehicles',
      service: 'logistics-service'
    });
  }
};

// Get specific vehicle
const getVehicle = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { vehicleId } = req.params;

  try {
    const result = await db.query(`
      SELECT v.*, 
             COALESCE(d.first_name || ' ' || d.last_name, 'Unassigned') as driver_name,
             d.id as driver_id,
             d.email as driver_email,
             m.next_due_date as next_maintenance_date
      FROM logistics_vehicles v
      LEFT JOIN logistics_drivers d ON v.driver_id = d.id
      LEFT JOIN logistics_maintenance m ON v.id = m.vehicle_id AND m.status = 'completed'
      WHERE v.service_account_id = $1 AND v.id = $2
    `, [serviceAccountId, vehicleId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Vehicle not found',
        message: 'The requested vehicle does not exist',
        service: 'logistics-service'
      });
    }

    // Get recent tracking history
    const trackingResult = await db.query(`
      SELECT latitude, longitude, speed_kmh, heading_degrees, timestamp, gps_accuracy_meters, battery_level
      FROM logistics_tracking_history
      WHERE vehicle_id = $1
      ORDER BY timestamp DESC
      LIMIT 10
    `, [vehicleId]);

    const vehicle = result.rows[0];
    vehicle.recent_tracking = trackingResult.rows;

    res.status(200).json({
      vehicle
    });

  } catch (error) {
    console.error('Get vehicle error:', error);
    res.status(500).json({
      error: 'Failed to fetch vehicle',
      message: 'An error occurred while fetching vehicle',
      service: 'logistics-service'
    });
  }
};

// Create new vehicle
const createVehicle = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { customerId } = req.customer;
  const {
    vehicleType,
    make,
    model,
    year,
    licensePlate,
    vin,
    capacityWeight,
    capacityVolume,
    fuelType
  } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if license plate already exists
    const existingVehicle = await client.query(
      'SELECT id FROM logistics_vehicles WHERE license_plate = $1',
      [licensePlate]
    );

    if (existingVehicle.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'License plate already exists',
        message: 'A vehicle with this license plate is already registered',
        service: 'logistics-service'
      });
    }

    // Check if VIN already exists (if provided)
    if (vin) {
      const existingVin = await client.query(
        'SELECT id FROM logistics_vehicles WHERE vin = $1',
        [vin]
      );

      if (existingVin.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'VIN already exists',
          message: 'A vehicle with this VIN is already registered',
          service: 'logistics-service'
        });
      }
    }

    // Create vehicle
    const vehicleResult = await client.query(`
      INSERT INTO logistics_vehicles (
        service_account_id, vehicle_type, make, model, year, license_plate, vin,
        capacity_weight, capacity_volume, fuel_type, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [
      serviceAccountId, vehicleType, make, model, year, licensePlate, vin,
      capacityWeight, capacityVolume, fuelType || 'diesel', customerId
    ]);

    await client.query('COMMIT');

    const vehicle = vehicleResult.rows[0];

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('vehicle_created', {
      vehicle,
      timestamp: new Date().toISOString()
    });

    res.status(201).json({
      message: 'Vehicle created successfully',
      vehicle
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create vehicle error:', error);
    res.status(500).json({
      error: 'Failed to create vehicle',
      message: 'An error occurred while creating vehicle',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Update vehicle
const updateVehicle = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { vehicleId } = req.params;
  const updates = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if vehicle exists and belongs to service
    const existingVehicle = await client.query(
      'SELECT id FROM logistics_vehicles WHERE id = $1 AND service_account_id = $2',
      [vehicleId, serviceAccountId]
    );

    if (existingVehicle.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Vehicle not found',
        message: 'The requested vehicle does not exist',
        service: 'logistics-service'
      });
    }

    // Build dynamic update query
    const updateFields = [];
    const updateValues = [];
    let paramIndex = 1;

    Object.keys(updates).forEach(key => {
      if (updates[key] !== undefined && key !== 'id') {
        // Convert camelCase to snake_case for database columns
        const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        updateFields.push(`${dbKey} = $${paramIndex}`);
        updateValues.push(updates[key]);
        paramIndex++;
      }
    });

    if (updateFields.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'No valid fields to update',
        message: 'Please provide at least one field to update',
        service: 'logistics-service'
      });
    }

    // Add updated_at timestamp
    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    updateValues.push(vehicleId, serviceAccountId);

    const updateQuery = `
      UPDATE logistics_vehicles 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex} AND service_account_id = $${paramIndex + 1}
      RETURNING *
    `;

    const result = await client.query(updateQuery, updateValues);

    await client.query('COMMIT');

    const updatedVehicle = result.rows[0];

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('vehicle_updated', {
      vehicle: updatedVehicle,
      timestamp: new Date().toISOString()
    });

    res.status(200).json({
      message: 'Vehicle updated successfully',
      vehicle: updatedVehicle
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update vehicle error:', error);
    res.status(500).json({
      error: 'Failed to update vehicle',
      message: 'An error occurred while updating vehicle',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Update vehicle location (real-time tracking)
const updateVehicleLocation = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { vehicleId } = req.params;
  const {
    latitude,
    longitude,
    speed,
    heading,
    altitude,
    gpsAccuracy,
    batteryLevel
  } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if vehicle exists and belongs to service
    const existingVehicle = await client.query(
      'SELECT id FROM logistics_vehicles WHERE id = $1 AND service_account_id = $2',
      [vehicleId, serviceAccountId]
    );

    if (existingVehicle.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Vehicle not found',
        message: 'The requested vehicle does not exist',
        service: 'logistics-service'
      });
    }

    // Update vehicle current location
    await client.query(`
      UPDATE logistics_vehicles 
      SET current_location_lat = $1, current_location_lng = $2, last_location_update = CURRENT_TIMESTAMP
      WHERE id = $3 AND service_account_id = $4
    `, [latitude, longitude, vehicleId, serviceAccountId]);

    // Add to tracking history
    await client.query(`
      INSERT INTO logistics_tracking_history (
        vehicle_id, latitude, longitude, speed_kmh, heading_degrees, altitude_meters,
        gps_accuracy_meters, battery_level
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [vehicleId, latitude, longitude, speed, heading, altitude, gpsAccuracy, batteryLevel]);

    await client.query('COMMIT');

    // Emit real-time location update
    const io = req.app.get('io');
    const locationData = {
      vehicleId,
      latitude,
      longitude,
      speed,
      heading,
      altitude,
      gpsAccuracy,
      batteryLevel,
      timestamp: new Date().toISOString()
    };

    io.to(`service-${serviceAccountId}`).emit('location_update', locationData);

    res.status(200).json({
      message: 'Location updated successfully',
      location: locationData
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update location error:', error);
    res.status(500).json({
      error: 'Failed to update location',
      message: 'An error occurred while updating vehicle location',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Delete vehicle
const deleteVehicle = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { vehicleId } = req.params;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if vehicle exists and belongs to service
    const existingVehicle = await client.query(
      'SELECT id FROM logistics_vehicles WHERE id = $1 AND service_account_id = $2',
      [vehicleId, serviceAccountId]
    );

    if (existingVehicle.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Vehicle not found',
        message: 'The requested vehicle does not exist',
        service: 'logistics-service'
      });
    }

    // Check if vehicle is currently in transit
    const activeRoute = await client.query(
      'SELECT id FROM logistics_routes WHERE vehicle_id = $1 AND status = $2',
      [vehicleId, 'in_progress']
    );

    if (activeRoute.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Vehicle in use',
        message: 'Cannot delete vehicle that is currently in transit',
        service: 'logistics-service'
      });
    }

    // Delete vehicle (cascade will handle related records)
    await client.query(
      'DELETE FROM logistics_vehicles WHERE id = $1 AND service_account_id = $2',
      [vehicleId, serviceAccountId]
    );

    await client.query('COMMIT');

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('vehicle_deleted', {
      vehicleId,
      timestamp: new Date().toISOString()
    });

    res.status(200).json({
      message: 'Vehicle deleted successfully'
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Delete vehicle error:', error);
    res.status(500).json({
      error: 'Failed to delete vehicle',
      message: 'An error occurred while deleting vehicle',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  updateVehicleLocation,
  deleteVehicle
};
