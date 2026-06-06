const db = require('../db');
const bcrypt = require('bcryptjs');
const config = require('../config');
const emailService = require('../emails');
const { audit } = require('../utils/audit');

// ── Stats ─────────────────────────────────────────────────────────────────────

const getStats = async (req, res) => {
  try {
    const [customers, sessions, subscriptions, staff, avgSessions, mrr, recentCustomers, recentSubs, chatQueue] = await Promise.all([
      db.query(`
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE status = 'active') AS active,
          COUNT(*) FILTER (WHERE status = 'suspended') AS suspended,
          COUNT(*) FILTER (WHERE created_at >= date_trunc('month', NOW())) AS new_this_month
        FROM customers
      `),
      db.query(`SELECT COUNT(*) AS total FROM service_sessions WHERE expires_at > NOW()`),
      db.query(`SELECT COUNT(*) AS total FROM customer_subscriptions WHERE status = 'active'`),
      db.query(`SELECT COUNT(*) AS total FROM axymix_staff WHERE is_active = true`),
      db.query(`
        SELECT ROUND(COUNT(*) / GREATEST(EXTRACT(DAY FROM (NOW() - MIN(created_at))), 1)) AS avg
        FROM service_sessions WHERE created_at > NOW() - INTERVAL '30 days'
      `),
      db.query(`
        SELECT COALESCE(SUM(sp.price), 0) AS mrr, COUNT(DISTINCT cs.customer_id) AS paying_customers
        FROM customer_subscriptions cs
        JOIN service_plans sp ON sp.id = cs.plan_id
        WHERE cs.status = 'active' AND sp.billing_cycle = 'monthly'
      `),
      db.query(`
        SELECT first_name, last_name, email, customer_account_number, created_at
        FROM customers ORDER BY created_at DESC LIMIT 5
      `),
      db.query(`
        SELECT cs.created_at, c.customer_account_number, s.display_name
        FROM customer_subscriptions cs
        JOIN customers c ON c.id = cs.customer_id
        JOIN services s ON s.id = cs.service_id
        ORDER BY cs.created_at DESC LIMIT 5
      `),
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'waiting') AS waiting,
          COUNT(*) FILTER (WHERE status = 'active') AS in_progress,
          COUNT(*) FILTER (WHERE status = 'closed' AND updated_at >= NOW() - INTERVAL '24h') AS resolved_today
        FROM chat_conversations
      `),
    ]);

    const [redisStatus, logisticsStatus, securityStats] = await Promise.all([
      checkRedisHealth(config.redis.url),
      checkServiceHealth(config.services.logisticsUrl),
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE event_type = 'failed_login'   AND created_at > NOW() - INTERVAL '24h') AS failed_logins_24h,
          COUNT(*) FILTER (WHERE event_type = 'rate_limit_hit' AND created_at > NOW() - INTERVAL '24h') AS rate_limit_hits_24h,
          COUNT(DISTINCT ip_address) FILTER (WHERE event_type = 'failed_login' AND created_at > NOW() - INTERVAL '24h' AND ip_address IS NOT NULL) AS suspicious_ips_24h
        FROM security_events
      `).then(async (r) => {
        const blocked = await db.query(`SELECT COUNT(*) FROM ip_blocklist WHERE is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW())`);
        return { ...r.rows[0], blocked_ips: +blocked.rows[0].count };
      }).catch(() => null),
    ]);

    const mrrVal = +mrr.rows[0].mrr;
    const activeCount = +customers.rows[0].active;

    const recentActivity = [
      ...recentCustomers.rows.map(c => ({
        type: 'registration',
        title: 'New customer registered',
        detail: `${c.email} · ${c.customer_account_number}`,
        time: c.created_at,
      })),
      ...recentSubs.rows.map(s => ({
        type: 'subscription',
        title: 'New subscription',
        detail: `${s.customer_account_number} → ${s.display_name}`,
        time: s.created_at,
      })),
    ].sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 8);

    res.json({
      customers: {
        total: +customers.rows[0].total,
        active: activeCount,
        suspended: +customers.rows[0].suspended,
        newThisMonth: +customers.rows[0].new_this_month,
      },
      activeSessions: +sessions.rows[0].total,
      activeSubscriptions: +subscriptions.rows[0].total,
      staffMembers: +staff.rows[0].total,
      avgSessionsPerDay: +avgSessions.rows[0].avg || 0,
      monthlyRevenue: mrrVal,
      recentActivity,
      security: securityStats ? {
        failed_logins_24h:   +securityStats.failed_logins_24h,
        rate_limit_hits_24h: +securityStats.rate_limit_hits_24h,
        suspicious_ips_24h:  +securityStats.suspicious_ips_24h,
        blocked_ips:          securityStats.blocked_ips,
      } : null,
      supportQueue: {
        waiting: +chatQueue.rows[0].waiting,
        inProgress: +chatQueue.rows[0].in_progress,
        resolvedToday: +chatQueue.rows[0].resolved_today,
      },
      revenue: {
        mrr: mrrVal,
        arr: Math.round(mrrVal * 12),
        avgPerCustomer: activeCount > 0 ? Math.round(mrrVal / activeCount) : 0,
      },
      platformHealth: {
        database: 'online',
        redis: redisStatus,
        logistics: logisticsStatus,
        email: config.email.brevoApiKey ? 'online' : 'not configured',
      },
    });
  } catch (error) {
    console.error('Admin stats error:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

async function checkRedisHealth(url) {
  const { createClient } = require('redis');
  const client = createClient({ url, socket: { connectTimeout: 2000 } });
  try {
    await client.connect();
    await client.ping();
    await client.disconnect();
    return 'online';
  } catch {
    try { await client.disconnect(); } catch {}
    return 'offline';
  }
}

async function checkServiceHealth(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok ? 'online' : 'degraded';
  } catch {
    return 'offline';
  }
}

// ── Customers ─────────────────────────────────────────────────────────────────

const listCustomers = async (req, res) => {
  const { page = 1, limit = 20, search, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const params = [];
  const where = [];
  let i = 1;

  if (search) {
    where.push(`(c.email ILIKE $${i} OR c.first_name ILIKE $${i} OR c.last_name ILIKE $${i} OR c.company_name ILIKE $${i} OR c.customer_account_number ILIKE $${i})`);
    params.push(`%${search}%`);
    i++;
  }
  if (status) {
    where.push(`c.status = $${i}`);
    params.push(status);
    i++;
  }

  // Exclude Axymix staff accounts from the customer list
  where.push(`NOT EXISTS (SELECT 1 FROM axymix_staff ast2 WHERE ast2.customer_id = c.id AND ast2.is_active = true)`);
  const whereClause = `WHERE ${where.join(' AND ')}`;

  try {
    const [rows, count] = await Promise.all([
      db.query(`
        SELECT c.id, c.customer_account_number, c.email, c.first_name, c.last_name,
               c.company_name, c.phone, c.status, c.created_at,
               COUNT(DISTINCT cs.id) FILTER (WHERE cs.status = 'active') AS active_subscriptions
        FROM customers c
        LEFT JOIN customer_subscriptions cs ON cs.customer_id = c.id
        ${whereClause}
        GROUP BY c.id
        ORDER BY c.created_at DESC
        LIMIT $${i} OFFSET $${i + 1}
      `, [...params, parseInt(limit), offset]),
      db.query(`SELECT COUNT(*) AS total FROM customers c ${whereClause}`, params),
    ]);

    res.json({
      customers: rows.rows,
      pagination: { page: +page, limit: +limit, total: +count.rows[0].total },
    });
  } catch (error) {
    console.error('List customers error:', error);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
};

const getCustomer = async (req, res) => {
  const { id } = req.params;
  try {
    const [customerResult, subscriptionsResult, sessionsResult] = await Promise.all([
      db.query(`
        SELECT c.id, c.customer_account_number, c.email, c.first_name, c.last_name,
               c.company_name, c.phone, c.status, c.created_at, c.updated_at,
               ar.name AS axymix_role, ar.display_name AS axymix_role_display
        FROM customers c
        LEFT JOIN axymix_staff ast ON ast.customer_id = c.id AND ast.is_active = true
        LEFT JOIN axymix_roles ar ON ar.id = ast.role_id
        WHERE c.id = $1
      `, [id]),
      db.query(`
        SELECT cs.id, cs.service_account_id, cs.status, cs.subscription_start_date,
               s.name AS service_name, s.display_name,
               sp.name AS plan_name, sp.price, sp.billing_cycle
        FROM customer_subscriptions cs
        JOIN services s ON s.id = cs.service_id
        JOIN service_plans sp ON sp.id = cs.plan_id
        WHERE cs.customer_id = $1
        ORDER BY cs.subscription_start_date DESC
      `, [id]),
      db.query(`
        SELECT id, session_token, created_at, expires_at, ip_address, user_agent, last_accessed_at
        FROM service_sessions
        WHERE customer_id = $1 AND expires_at > NOW()
        ORDER BY created_at DESC
      `, [id]),
    ]);

    if (customerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    res.json({
      customer: customerResult.rows[0],
      subscriptions: subscriptionsResult.rows,
      activeSessions: sessionsResult.rows,
    });
  } catch (error) {
    console.error('Get customer error:', error);
    res.status(500).json({ error: 'Failed to fetch customer' });
  }
};

const updateCustomer = async (req, res) => {
  const { id } = req.params;
  const { firstName, lastName, email, phone, companyName } = req.body;
  try {
    const result = await db.query(`
      UPDATE customers
      SET first_name = COALESCE($1, first_name),
          last_name  = COALESCE($2, last_name),
          email      = COALESCE($3, email),
          phone      = COALESCE($4, phone),
          company_name = COALESCE($5, company_name)
      WHERE id = $6
      RETURNING id, customer_account_number, email, first_name, last_name, phone, company_name, status
    `, [firstName, lastName, email, phone, companyName, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    res.json({ customer: result.rows[0] });
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ error: 'Failed to update customer' });
  }
};

const setCustomerStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const allowed = ['active', 'inactive', 'suspended'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
  }
  try {
    const result = await db.query(
      `UPDATE customers SET status = $1 WHERE id = $2 RETURNING id, email, status`,
      [status, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    audit(req, `set_customer_${status}`, 'customer', id, { status });
    res.json({ customer: result.rows[0] });
  } catch (error) {
    console.error('Set customer status error:', error);
    res.status(500).json({ error: 'Failed to update customer status' });
  }
};

const forceLogout = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(
      `DELETE FROM service_sessions WHERE customer_id = $1 RETURNING id`,
      [id]
    );
    audit(req, 'force_logout', 'customer', id, { sessions_terminated: result.rowCount });
    res.json({ message: `Terminated ${result.rowCount} session(s)` });
  } catch (error) {
    console.error('Force logout error:', error);
    res.status(500).json({ error: 'Failed to terminate sessions' });
  }
};

const resetPassword = async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  try {
    const hash = await bcrypt.hash(newPassword, config.bcrypt.rounds);
    const result = await db.query(
      `UPDATE customers SET password_hash = $1 WHERE id = $2 RETURNING id, email`,
      [hash, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    await db.query(`DELETE FROM service_sessions WHERE customer_id = $1`, [id]);
    audit(req, 'admin_reset_password', 'customer', id, { target_email: result.rows[0].email });
    res.json({ message: 'Password reset successfully. All sessions have been terminated.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
};

// ── Sessions ──────────────────────────────────────────────────────────────────

const listSessions = async (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  try {
    const [rows, count] = await Promise.all([
      db.query(`
        SELECT ss.id, ss.created_at, ss.expires_at, ss.ip_address, ss.user_agent, ss.last_accessed_at,
               c.id AS customer_id, c.email, c.first_name, c.last_name, c.customer_account_number
        FROM service_sessions ss
        JOIN customers c ON c.id = ss.customer_id
        WHERE ss.expires_at > NOW()
        ORDER BY ss.created_at DESC
        LIMIT $1 OFFSET $2
      `, [parseInt(limit), offset]),
      db.query(`SELECT COUNT(*) AS total FROM service_sessions WHERE expires_at > NOW()`),
    ]);
    res.json({
      sessions: rows.rows,
      pagination: { page: +page, limit: +limit, total: +count.rows[0].total },
    });
  } catch (error) {
    console.error('List sessions error:', error);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
};

const killSession = async (req, res) => {
  const { sessionId } = req.params;
  try {
    const result = await db.query(`DELETE FROM service_sessions WHERE id = $1 RETURNING id`, [sessionId]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Session not found' });
    audit(req, 'kill_session', 'session', sessionId);
    res.json({ message: 'Session terminated' });
  } catch (error) {
    console.error('Kill session error:', error);
    res.status(500).json({ error: 'Failed to terminate session' });
  }
};

// ── Staff ─────────────────────────────────────────────────────────────────────

const listStaff = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT ast.id, ast.is_active, ast.created_at,
             c.id AS customer_id, c.email, c.first_name, c.last_name, c.customer_account_number,
             ar.id AS role_id, ar.name AS role_name, ar.display_name AS role_display_name,
             inv.email AS invited_by_email
      FROM axymix_staff ast
      JOIN customers c ON c.id = ast.customer_id
      JOIN axymix_roles ar ON ar.id = ast.role_id
      LEFT JOIN customers inv ON inv.id = ast.invited_by
      ORDER BY ast.created_at ASC
    `);
    res.json({ staff: result.rows });
  } catch (error) {
    console.error('List staff error:', error);
    res.status(500).json({ error: 'Failed to fetch staff' });
  }
};

const inviteStaff = async (req, res) => {
  const { email, roleId } = req.body;
  const invitedBy = req.customer.id;

  if (!email || !roleId) {
    return res.status(400).json({ error: 'email and roleId are required' });
  }

  try {
    const customerResult = await db.query(`SELECT id FROM customers WHERE email = $1`, [email]);
    if (customerResult.rows.length === 0) {
      return res.status(404).json({ error: 'No account found with that email. The person must register first.' });
    }

    const roleResult = await db.query(`SELECT id, display_name FROM axymix_roles WHERE id = $1`, [roleId]);
    if (roleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const customerId = customerResult.rows[0].id;

    const result = await db.query(`
      INSERT INTO axymix_staff (customer_id, role_id, invited_by)
      VALUES ($1, $2, $3)
      ON CONFLICT (customer_id) DO UPDATE SET role_id = $2, is_active = true, invited_by = $3
      RETURNING id
    `, [customerId, roleId, invitedBy]);

    // Notify the invited person — fire and forget
    const inviterResult = await db.query(`SELECT first_name, last_name FROM customers WHERE id = $1`, [invitedBy]);
    const inviterName = inviterResult.rows[0]
      ? `${inviterResult.rows[0].first_name} ${inviterResult.rows[0].last_name}`
      : 'Axymix';
    emailService.sendStaffInviteEmail(email, roleResult.rows[0].display_name, inviterName)
      .catch(err => console.error('[email] staff invite send failed:', err.message));

    // Auto-enrol new staff member into all default channels
    await db.query(`
      INSERT INTO staff_channel_members (channel_id, staff_id, role)
      SELECT id, $1, 'member' FROM staff_channels WHERE is_default = true
      ON CONFLICT DO NOTHING
    `, [customerId]);

    audit(req, 'invite_staff', 'staff', customerId, { email, role_id: roleId });
    res.status(201).json({ message: `Staff member added successfully`, staffId: result.rows[0].id });
  } catch (error) {
    console.error('Invite staff error:', error);
    res.status(500).json({ error: 'Failed to invite staff member' });
  }
};

const updateStaffRole = async (req, res) => {
  const { staffId } = req.params;
  const { roleId } = req.body;
  try {
    const result = await db.query(
      `UPDATE axymix_staff SET role_id = $1 WHERE id = $2 RETURNING id`,
      [roleId, staffId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Staff record not found' });
    audit(req, 'update_staff_role', 'staff', staffId, { new_role_id: roleId });
    res.json({ message: 'Role updated' });
  } catch (error) {
    console.error('Update staff role error:', error);
    res.status(500).json({ error: 'Failed to update staff role' });
  }
};

const removeStaff = async (req, res) => {
  const { staffId } = req.params;
  // Prevent superadmin from removing themselves
  try {
    const staffResult = await db.query(`SELECT customer_id FROM axymix_staff WHERE id = $1`, [staffId]);
    if (staffResult.rows.length === 0) return res.status(404).json({ error: 'Staff record not found' });
    if (staffResult.rows[0].customer_id === req.customer.id) {
      return res.status(400).json({ error: 'You cannot remove yourself from staff' });
    }

    await db.query(`UPDATE axymix_staff SET is_active = false WHERE id = $1`, [staffId]);
    await db.query(`DELETE FROM service_sessions WHERE customer_id = $1`, [staffResult.rows[0].customer_id]);
    audit(req, 'remove_staff', 'staff', staffId, { customer_id: staffResult.rows[0].customer_id });
    res.json({ message: 'Staff member removed' });
  } catch (error) {
    console.error('Remove staff error:', error);
    res.status(500).json({ error: 'Failed to remove staff member' });
  }
};

// ── Roles ─────────────────────────────────────────────────────────────────────

const listRoles = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT r.id, r.name, r.display_name, r.permissions, r.is_system_role, r.created_at,
             c.email AS created_by_email,
             COUNT(ast.id) AS staff_count
      FROM axymix_roles r
      LEFT JOIN customers c ON c.id = r.created_by
      LEFT JOIN axymix_staff ast ON ast.role_id = r.id AND ast.is_active = true
      GROUP BY r.id, c.email
      ORDER BY r.is_system_role DESC, r.created_at ASC
    `);
    res.json({ roles: result.rows });
  } catch (error) {
    console.error('List roles error:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
};

const createRole = async (req, res) => {
  const { name, displayName, permissions } = req.body;
  if (!name || !displayName || !Array.isArray(permissions)) {
    return res.status(400).json({ error: 'name, displayName, and permissions array are required' });
  }

  const validPerms = ['view_customers','edit_customers','suspend_customers','view_sessions','kill_sessions','view_service_stats','manage_staff','manage_roles'];
  const invalid = permissions.filter(p => !validPerms.includes(p));
  if (invalid.length) {
    return res.status(400).json({ error: `Unknown permissions: ${invalid.join(', ')}` });
  }

  try {
    const result = await db.query(`
      INSERT INTO axymix_roles (name, display_name, permissions, created_by)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, display_name, permissions, is_system_role, created_at
    `, [name, displayName, JSON.stringify(permissions), req.customer.id]);
    res.status(201).json({ role: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'A role with that name already exists' });
    console.error('Create role error:', error);
    res.status(500).json({ error: 'Failed to create role' });
  }
};

const updateRole = async (req, res) => {
  const { roleId } = req.params;
  const { displayName, permissions } = req.body;

  try {
    const existing = await db.query(`SELECT is_system_role FROM axymix_roles WHERE id = $1`, [roleId]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    if (existing.rows[0].is_system_role) {
      return res.status(403).json({ error: 'System roles cannot be modified' });
    }

    const result = await db.query(`
      UPDATE axymix_roles
      SET display_name = COALESCE($1, display_name),
          permissions  = COALESCE($2, permissions)
      WHERE id = $3
      RETURNING id, name, display_name, permissions
    `, [displayName, permissions ? JSON.stringify(permissions) : null, roleId]);

    res.json({ role: result.rows[0] });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
};

const deleteRole = async (req, res) => {
  const { roleId } = req.params;
  try {
    const existing = await db.query(`SELECT is_system_role FROM axymix_roles WHERE id = $1`, [roleId]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    if (existing.rows[0].is_system_role) {
      return res.status(403).json({ error: 'System roles cannot be deleted' });
    }

    const inUse = await db.query(`SELECT COUNT(*) AS c FROM axymix_staff WHERE role_id = $1 AND is_active = true`, [roleId]);
    if (+inUse.rows[0].c > 0) {
      return res.status(409).json({ error: 'Cannot delete a role that is assigned to active staff members' });
    }

    await db.query(`DELETE FROM axymix_roles WHERE id = $1`, [roleId]);
    res.json({ message: 'Role deleted' });
  } catch (error) {
    console.error('Delete role error:', error);
    res.status(500).json({ error: 'Failed to delete role' });
  }
};

// ── Service Stats ─────────────────────────────────────────────────────────────

const getServiceStats = async (req, res) => {
  const serviceUrls = { 'logistics-service': config.services.logisticsUrl };

  try {
    const [servicesResult, plansResult] = await Promise.all([
      db.query(`
        SELECT s.id, s.name, s.display_name, s.status,
               COUNT(DISTINCT cs.id) FILTER (WHERE cs.status = 'active') AS active_subscriptions,
               COUNT(DISTINCT cs.id) AS total_subscriptions
        FROM services s
        LEFT JOIN customer_subscriptions cs ON cs.service_id = s.id
        GROUP BY s.id
        ORDER BY s.display_name
      `),
      db.query(`
        SELECT sp.service_id, sp.name AS plan_name, sp.price, sp.billing_cycle,
               COUNT(cs.id) FILTER (WHERE cs.status = 'active') AS active_count,
               COUNT(cs.id) AS total_count
        FROM service_plans sp
        LEFT JOIN customer_subscriptions cs ON cs.plan_id = sp.id
        GROUP BY sp.service_id, sp.id, sp.name, sp.price, sp.billing_cycle
        ORDER BY sp.price ASC
      `),
    ]);

    // Group plan breakdowns by service id
    const plansByService = {};
    for (const row of plansResult.rows) {
      if (!plansByService[row.service_id]) plansByService[row.service_id] = [];
      plansByService[row.service_id].push({
        plan: row.plan_name,
        price: row.price,
        billing_cycle: row.billing_cycle,
        active: +row.active_count,
        total: +row.total_count,
      });
    }

    const services = await Promise.all(servicesResult.rows.map(async (svc) => {
      const url = serviceUrls[svc.name];
      const deployed = Boolean(url);
      let serviceStats = null;
      let serviceOnline = false;

      if (url) {
        try {
          const r = await fetch(`${url}/internal/stats`, {
            headers: { 'x-internal-secret': config.services.internalSecret },
            signal: AbortSignal.timeout(3000),
          });
          if (r.ok) {
            serviceStats = (await r.json()).stats;
            serviceOnline = true;
          }
        } catch (_) {
          // service unreachable
        }
      }

      return {
        ...svc,
        deployed,
        serviceOnline,
        serviceStats,
        planBreakdown: plansByService[svc.id] || [],
      };
    }));

    res.json({ services });
  } catch (error) {
    console.error('Service stats error:', error);
    res.status(500).json({ error: 'Failed to fetch service stats' });
  }
};

module.exports = {
  getStats,
  listCustomers, getCustomer, updateCustomer, setCustomerStatus, forceLogout, resetPassword,
  listSessions, killSession,
  listStaff, inviteStaff, updateStaffRole, removeStaff,
  listRoles, createRole, updateRole, deleteRole,
  getServiceStats,
};
