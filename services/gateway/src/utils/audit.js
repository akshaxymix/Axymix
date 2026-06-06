const db = require('../db');

/**
 * Records an admin action to audit_log.
 * Fire-and-forget — never throws so it can't break the main request.
 *
 * @param {object} req        - Express request (provides actor + IP)
 * @param {string} action     - e.g. 'suspend_customer', 'reset_password', 'remove_staff'
 * @param {string} resource   - e.g. 'customer', 'staff', 'session'
 * @param {string} resourceId - UUID or identifier of the affected record
 * @param {object} [details]  - Any extra context to store as JSONB
 */
const audit = (req, action, resource, resourceId, details = {}) => {
  const actorId    = req.customer?.id || req.customer?.customerId || null;
  const actorEmail = req.customer?.email || null;
  const ip         = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.ip || null;

  db.query(
    `INSERT INTO audit_log (actor_id, actor_email, action, resource, resource_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [actorId, actorEmail, action, resource, resourceId, JSON.stringify(details), ip]
  ).catch(err => console.error('[audit] write failed:', err.message));
};

module.exports = { audit };
