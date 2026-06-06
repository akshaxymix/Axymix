const db = require('../db');


// Get all drivers for the service
const getDrivers = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;

  try {
    const result = await db.query(`
      SELECT d.*, 
             COALESCE(v.make || ' ' || v.model, 'Unassigned') as vehicle_info,
             v.license_plate as vehicle_plate,
             v.id as vehicle_id
      FROM logistics_drivers d
      LEFT JOIN logistics_vehicles v ON d.current_vehicle_id = v.id
      WHERE d.service_account_id = $1
      ORDER BY d.created_at DESC
    `, [serviceAccountId]);

    res.status(200).json({
      drivers: result.rows,
      count: result.rows.length
    });

  } catch (error) {
    console.error('Get drivers error:', error);
    res.status(500).json({
      error: 'Failed to fetch drivers',
      message: 'An error occurred while fetching drivers',
      service: 'logistics-service'
    });
  }
};

// Get specific driver
const getDriver = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;

  try {
    const result = await db.query(`
      SELECT d.*, 
             COALESCE(v.make || ' ' || v.model, 'Unassigned') as vehicle_info,
             v.license_plate as vehicle_plate,
             v.id as vehicle_id,
             v.status as vehicle_status
      FROM logistics_drivers d
      LEFT JOIN logistics_vehicles v ON d.current_vehicle_id = v.id
      WHERE d.service_account_id = $1 AND d.id = $2
    `, [serviceAccountId, driverId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Driver not found',
        message: 'The requested driver does not exist',
        service: 'logistics-service'
      });
    }

    // Get driver's active routes
    const routesResult = await db.query(`
      SELECT id, name, origin_address, destination_address, status, planned_start_time, actual_start_time
      FROM logistics_routes
      WHERE driver_id = $1 AND status IN ('planned', 'in_progress')
      ORDER BY planned_start_time ASC
    `, [driverId]);

    const driver = result.rows[0];
    driver.active_routes = routesResult.rows;

    res.status(200).json({
      driver
    });

  } catch (error) {
    console.error('Get driver error:', error);
    res.status(500).json({
      error: 'Failed to fetch driver',
      message: 'An error occurred while fetching driver',
      service: 'logistics-service'
    });
  }
};

// Create new driver
const createDriver = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { customerId } = req.customer;
  const {
    firstName,
    lastName,
    email,
    phone,
    licenseNumber,
    licenseType,
    licenseExpiry,
    hireDate
  } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if email already exists
    const existingDriver = await client.query(
      'SELECT id FROM logistics_drivers WHERE email = $1',
      [email]
    );

    if (existingDriver.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Email already exists',
        message: 'A driver with this email is already registered',
        service: 'logistics-service'
      });
    }

    // Check if license number already exists
    const existingLicense = await client.query(
      'SELECT id FROM logistics_drivers WHERE license_number = $1',
      [licenseNumber]
    );

    if (existingLicense.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'License number already exists',
        message: 'A driver with this license number is already registered',
        service: 'logistics-service'
      });
    }

    // Create driver
    const driverResult = await client.query(`
      INSERT INTO logistics_drivers (
        service_account_id, first_name, last_name, email, phone, license_number,
        license_type, license_expiry, hire_date, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [
      serviceAccountId, firstName, lastName, email, phone, licenseNumber,
      licenseType, licenseExpiry, hireDate, customerId
    ]);

    await client.query('COMMIT');

    const driver = driverResult.rows[0];

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_created', {
      driver,
      timestamp: new Date().toISOString()
    });

    res.status(201).json({
      message: 'Driver created successfully',
      driver
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create driver error:', error);
    res.status(500).json({
      error: 'Failed to create driver',
      message: 'An error occurred while creating driver',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Update driver
const updateDriver = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const updates = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if driver exists and belongs to service
    const existingDriver = await client.query(
      'SELECT id FROM logistics_drivers WHERE id = $1 AND service_account_id = $2',
      [driverId, serviceAccountId]
    );

    if (existingDriver.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Driver not found',
        message: 'The requested driver does not exist',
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
    updateValues.push(driverId, serviceAccountId);

    const updateQuery = `
      UPDATE logistics_drivers 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex} AND service_account_id = $${paramIndex + 1}
      RETURNING *
    `;

    const result = await client.query(updateQuery, updateValues);

    await client.query('COMMIT');

    const updatedDriver = result.rows[0];

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_updated', {
      driver: updatedDriver,
      timestamp: new Date().toISOString()
    });

    res.status(200).json({
      message: 'Driver updated successfully',
      driver: updatedDriver
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update driver error:', error);
    res.status(500).json({
      error: 'Failed to update driver',
      message: 'An error occurred while updating driver',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Delete driver
const deleteDriver = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if driver exists and belongs to service
    const existingDriver = await client.query(
      'SELECT id FROM logistics_drivers WHERE id = $1 AND service_account_id = $2',
      [driverId, serviceAccountId]
    );

    if (existingDriver.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Driver not found',
        message: 'The requested driver does not exist',
        service: 'logistics-service'
      });
    }

    // Check if driver is currently assigned to active route
    const activeRoute = await client.query(
      'SELECT id FROM logistics_routes WHERE driver_id = $1 AND status = $2',
      [driverId, 'in_progress']
    );

    if (activeRoute.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Driver in use',
        message: 'Cannot delete driver that is currently on an active route',
        service: 'logistics-service'
      });
    }

    // Unassign from any vehicle
    await client.query(
      'UPDATE logistics_vehicles SET driver_id = NULL WHERE driver_id = $1',
      [driverId]
    );

    // Delete driver (cascade will handle related records)
    await client.query(
      'DELETE FROM logistics_drivers WHERE id = $1 AND service_account_id = $2',
      [driverId, serviceAccountId]
    );

    await client.query('COMMIT');

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_deleted', {
      driverId,
      timestamp: new Date().toISOString()
    });

    res.status(200).json({
      message: 'Driver deleted successfully'
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Delete driver error:', error);
    res.status(500).json({
      error: 'Failed to delete driver',
      message: 'An error occurred while deleting driver',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getDrivers,
  getDriver,
  createDriver,
  updateDriver,
  deleteDriver
};
