const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const { isBlacklisted } = require('../utils/redis');

const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  // Fall back to ?token= query param for SSE connections (EventSource can't set headers)
  const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;

  if (!token) {
    return res.status(401).json({ error: 'Access token required', message: 'No access token provided' });
  }

  try {
    if (await isBlacklisted(token)) {
      return res.status(401).json({ error: 'Token revoked', message: 'This token has been revoked' });
    }

    const decoded = jwt.verify(token, config.jwt.secret);

    const sessionResult = await db.query(`
      SELECT c.id, c.customer_account_number, c.email, c.first_name, c.last_name, c.status
      FROM service_sessions sc
      JOIN customers c ON sc.customer_id = c.id
      WHERE sc.session_token = $1 AND sc.expires_at > NOW()
    `, [token]);

    if (sessionResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid token', message: 'Token is invalid or expired' });
    }

    const customer = sessionResult.rows[0];

    if (customer.status !== 'active') {
      return res.status(403).json({ error: 'Account inactive', message: 'Your account is not active' });
    }

    req.customer = {
      ...customer,
      customerId: customer.id,
      axymixRole: decoded.axymixRole || null,
      axymixPermissions: decoded.axymixPermissions || [],
    };
    next();

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token', message: 'Token is malformed' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', message: 'Token has expired' });
    }
    console.error('Authentication error:', error);
    return res.status(500).json({ error: 'Authentication failed', message: 'An error occurred during authentication' });
  }
};

// Require the caller to be an active Axymix staff member
const requireAxymixStaff = (req, res, next) => {
  if (!req.customer?.axymixRole) {
    return res.status(403).json({ error: 'Admin access required', message: 'You do not have admin privileges' });
  }
  next();
};

// Require one or more specific permissions
const requirePermission = (...permissions) => (req, res, next) => {
  const held = req.customer?.axymixPermissions || [];
  if (!permissions.every(p => held.includes(p))) {
    return res.status(403).json({ error: 'Insufficient permissions', message: 'You do not have the required permissions for this action' });
  }
  next();
};

// Backwards-compatible alias used by leads routes
const requireAdmin = [requireAxymixStaff, requirePermission('view_customers')];

const requireServiceAccess = async (req, res, next) => {
  const { customerId } = req.customer;
  const { serviceId } = req.params;

  try {
    const result = await db.query(`
      SELECT cs.service_account_id, cs.status, s.name, s.display_name
      FROM customer_subscriptions cs
      JOIN services s ON cs.service_id = s.id
      WHERE cs.customer_id = $1 AND cs.service_id = $2
    `, [customerId, serviceId]);

    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Service access denied', message: 'You do not have access to this service' });
    }

    if (result.rows[0].status !== 'active') {
      return res.status(403).json({ error: 'Service inactive', message: 'Your subscription to this service is not active' });
    }

    req.serviceSubscription = result.rows[0];
    next();
  } catch (error) {
    console.error('Service access check error:', error);
    res.status(500).json({ error: 'Service access check failed', message: 'An error occurred while checking service access' });
  }
};

const requireServiceAdmin = async (req, res, next) => {
  const { customerId } = req.customer;
  const { serviceId } = req.params;

  try {
    const result = await db.query(`
      SELECT cs.service_account_id, cs.status
      FROM customer_subscriptions cs
      WHERE cs.customer_id = $1 AND cs.service_id = $2
    `, [customerId, serviceId]);

    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Service access denied', message: 'You do not have access to this service' });
    }

    if (result.rows[0].status !== 'active') {
      return res.status(403).json({ error: 'Service inactive', message: 'Your subscription to this service is not active' });
    }

    req.serviceSubscription = result.rows[0];
    req.isServiceAdmin = true;
    next();
  } catch (error) {
    console.error('Service admin check error:', error);
    res.status(500).json({ error: 'Service admin check failed', message: 'An error occurred while checking service admin access' });
  }
};

module.exports = {
  authenticateToken,
  requireAxymixStaff,
  requirePermission,
  requireAdmin,
  requireServiceAccess,
  requireServiceAdmin,
};
