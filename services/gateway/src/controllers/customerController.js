const db = require('../db');

// Get customer profile
const getCustomerProfile = async (req, res) => {
  const { customerId } = req.customer;

  try {
    const result = await db.query(`
      SELECT id, customer_account_number, email, first_name, last_name, phone, company_name, status, created_at
      FROM customers
      WHERE id = $1
    `, [customerId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    res.status(200).json({ customer: result.rows[0] });
  } catch (error) {
    console.error('Get customer profile error:', error);
    res.status(500).json({ error: 'Failed to fetch customer profile' });
  }
};

// Get customer subscriptions
const getCustomerSubscriptions = async (req, res) => {
  const { customerId } = req.customer;

  try {
    const result = await db.query(`
      SELECT cs.id, cs.service_account_id, cs.status, cs.subscription_start_date, cs.subscription_end_date,
             s.id as service_id, s.name as service_name, s.display_name, s.type,
             sp.id as plan_id, sp.name as plan_name, sp.price, sp.billing_cycle, sp.features
      FROM customer_subscriptions cs
      JOIN services s ON cs.service_id = s.id
      JOIN service_plans sp ON cs.plan_id = sp.id
      WHERE cs.customer_id = $1
      ORDER BY cs.subscription_start_date DESC
    `, [customerId]);

    res.status(200).json({ subscriptions: result.rows });
  } catch (error) {
    console.error('Get customer subscriptions error:', error);
    res.status(500).json({ error: 'Failed to fetch customer subscriptions' });
  }
};

// Get consolidated dashboard data (profile + subscriptions in one call)
const getDashboardData = async (req, res) => {
  const { customerId } = req.customer;

  try {
    const [profileResult, subsResult, teamResult] = await Promise.all([
      db.query(`
        SELECT id, customer_account_number, email, first_name, last_name, phone, company_name, status, created_at
        FROM customers WHERE id = $1
      `, [customerId]),
      db.query(`
        SELECT cs.id, cs.service_account_id, cs.status, cs.subscription_start_date,
               s.id as service_id, s.name as service_name, s.display_name, s.type,
               sp.name as plan_name, sp.price, sp.billing_cycle
        FROM customer_subscriptions cs
        JOIN services s ON cs.service_id = s.id
        JOIN service_plans sp ON cs.plan_id = sp.id
        WHERE cs.customer_id = $1
        ORDER BY cs.subscription_start_date DESC
      `, [customerId]),
      db.query(`
        SELECT su.id, su.email, su.role, su.status, su.invited_at, su.accepted_at,
               s.display_name as service_name
        FROM service_users su
        JOIN services s ON su.service_id = s.id
        WHERE su.customer_id = $1 AND su.status != 'removed'
        ORDER BY su.invited_at DESC
      `, [customerId]),
    ]);

    res.status(200).json({
      profile: profileResult.rows[0],
      subscriptions: subsResult.rows,
      teamMembers: teamResult.rows,
    });
  } catch (error) {
    console.error('Dashboard data error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
};

// List team members
const getTeamMembers = async (req, res) => {
  const { customerId } = req.customer;

  try {
    const result = await db.query(`
      SELECT su.id, su.email, su.role, su.permissions, su.status, su.invited_at, su.accepted_at,
             s.id as service_id, s.display_name as service_name
      FROM service_users su
      JOIN services s ON su.service_id = s.id
      WHERE su.customer_id = $1 AND su.status != 'removed'
      ORDER BY su.invited_at DESC
    `, [customerId]);

    res.status(200).json({ members: result.rows });
  } catch (error) {
    console.error('Get team members error:', error);
    res.status(500).json({ error: 'Failed to fetch team members' });
  }
};

// Invite team member
const inviteTeamMember = async (req, res) => {
  const { customerId } = req.customer;
  const { email, role, serviceId, permissions } = req.body;

  if (!email || !role || !serviceId) {
    return res.status(400).json({ error: 'email, role, and serviceId are required' });
  }

  const allowedRoles = ['admin', 'user', 'viewer', 'manager'];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${allowedRoles.join(', ')}` });
  }

  try {
    // Verify customer has this subscription
    const subCheck = await db.query(
      `SELECT id FROM customer_subscriptions WHERE customer_id = $1 AND service_id = $2 AND status = 'active'`,
      [customerId, serviceId]
    );
    if (subCheck.rows.length === 0) {
      return res.status(403).json({ error: 'No active subscription for this service' });
    }

    const result = await db.query(`
      INSERT INTO service_users (customer_id, service_id, email, role, permissions, invited_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (customer_id, service_id, email) DO UPDATE
        SET role = EXCLUDED.role, permissions = EXCLUDED.permissions, status = 'pending'
      RETURNING id, email, role, status, invited_at
    `, [customerId, serviceId, email.toLowerCase(), role, permissions ? JSON.stringify(permissions) : null, customerId]);

    res.status(201).json({ member: result.rows[0] });
  } catch (error) {
    console.error('Invite team member error:', error);
    res.status(500).json({ error: 'Failed to invite team member' });
  }
};

// Update team member role
const updateTeamMember = async (req, res) => {
  const { customerId } = req.customer;
  const { memberId } = req.params;
  const { role } = req.body;

  const allowedRoles = ['admin', 'user', 'viewer', 'manager'];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${allowedRoles.join(', ')}` });
  }

  try {
    const result = await db.query(`
      UPDATE service_users SET role = $1
      WHERE id = $2 AND customer_id = $3 AND status != 'removed'
      RETURNING id, email, role, status
    `, [role, memberId, customerId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Team member not found' });
    }

    res.status(200).json({ member: result.rows[0] });
  } catch (error) {
    console.error('Update team member error:', error);
    res.status(500).json({ error: 'Failed to update team member' });
  }
};

// Remove team member
const removeTeamMember = async (req, res) => {
  const { customerId } = req.customer;
  const { memberId } = req.params;

  try {
    const result = await db.query(`
      UPDATE service_users SET status = 'removed'
      WHERE id = $1 AND customer_id = $2
      RETURNING id
    `, [memberId, customerId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Team member not found' });
    }

    res.status(200).json({ message: 'Team member removed' });
  } catch (error) {
    console.error('Remove team member error:', error);
    res.status(500).json({ error: 'Failed to remove team member' });
  }
};

module.exports = {
  getCustomerProfile,
  getCustomerSubscriptions,
  getDashboardData,
  getTeamMembers,
  inviteTeamMember,
  updateTeamMember,
  removeTeamMember,
};
