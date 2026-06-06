const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');

const authenticateService = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  const serviceAccountId = req.headers['x-service-account-id'];

  if (!token) {
    return res.status(401).json({ error: 'Access token required', service: 'logistics-service' });
  }
  if (!serviceAccountId) {
    return res.status(401).json({ error: 'Service account ID required', service: 'logistics-service' });
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret);

    // Verify this service account belongs to this customer in logistics_db only
    const result = await db.query(
      `SELECT service_account_id, customer_id, max_vehicles, max_drivers, status
       FROM logistics_accounts
       WHERE service_account_id = $1 AND customer_id = $2`,
      [serviceAccountId, decoded.customerId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Service access denied', service: 'logistics-service' });
    }

    const account = result.rows[0];

    if (account.status !== 'active') {
      return res.status(403).json({ error: 'Logistics subscription inactive', service: 'logistics-service' });
    }

    req.customer = {
      customerId: decoded.customerId,
      email: decoded.email,
      customerAccountNumber: decoded.customerAccountNumber,
    };
    req.serviceContext = {
      serviceAccountId: account.service_account_id,
      maxVehicles: account.max_vehicles,
      maxDrivers: account.max_drivers,
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', service: 'logistics-service' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token', service: 'logistics-service' });
    }
    console.error('Auth error:', error);
    res.status(500).json({ error: 'Authentication failed', service: 'logistics-service' });
  }
};

const checkPlanLimits = (resourceType) => async (req, res, next) => {
  const { serviceAccountId, maxVehicles, maxDrivers } = req.serviceContext;
  const maxLimit = resourceType === 'vehicles' ? maxVehicles : maxDrivers;

  if (!maxLimit) return next();

  try {
    const table = resourceType === 'vehicles' ? 'logistics_vehicles' : 'logistics_drivers';
    const result = await db.query(
      `SELECT COUNT(*) AS count FROM ${table} WHERE service_account_id = $1`,
      [serviceAccountId]
    );

    if (parseInt(result.rows[0].count) >= maxLimit) {
      return res.status(403).json({
        error: 'Plan limit reached',
        message: `Your plan allows a maximum of ${maxLimit} ${resourceType}`,
        service: 'logistics-service',
      });
    }
    next();
  } catch (error) {
    console.error('Plan limit check error:', error);
    res.status(500).json({ error: 'Plan check failed', service: 'logistics-service' });
  }
};

module.exports = { authenticateService, checkPlanLimits };
