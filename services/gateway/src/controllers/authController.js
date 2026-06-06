const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const { blacklistToken, isBlacklisted, client: redis } = require('../utils/redis');
const emailService = require('../emails');
const { logEvent, getClientIp } = require('../utils/securityLogger');

const LOGIN_ATTEMPTS_PREFIX = 'login_attempts:';
const LOGIN_LOCKOUT_PREFIX  = 'login_lockout:';
const MAX_ATTEMPTS  = 5;
const LOCKOUT_SECS  = 15 * 60; // 15 minutes
const ATTEMPTS_SECS = 15 * 60; // reset attempt counter after 15 min of no failures

async function recordFailedLogin(email) {
  if (!redis.isOpen) return;
  const key = `${LOGIN_ATTEMPTS_PREFIX}${email}`;
  const count = await redis.incr(key);
  await redis.expire(key, ATTEMPTS_SECS, 'NX');
  if (count >= MAX_ATTEMPTS) {
    await redis.set(`${LOGIN_LOCKOUT_PREFIX}${email}`, '1', { EX: LOCKOUT_SECS });
  }
}

async function clearLoginAttempts(email) {
  if (!redis.isOpen) return;
  await redis.del(`${LOGIN_ATTEMPTS_PREFIX}${email}`);
  await redis.del(`${LOGIN_LOCKOUT_PREFIX}${email}`);
}

async function isLockedOut(email) {
  if (!redis.isOpen) return false;
  return (await redis.get(`${LOGIN_LOCKOUT_PREFIX}${email}`)) === '1';
}

const provisionServiceAccount = async (serviceName, serviceAccountId, customerId, planFeatures) => {
  const serviceUrls = { 'logistics-service': config.services.logisticsUrl };
  const url = serviceUrls[serviceName];
  if (!url) return;

  try {
    await fetch(`${url}/internal/provision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': config.services.internalSecret,
      },
      body: JSON.stringify({
        serviceAccountId,
        customerId,
        maxVehicles: planFeatures?.max_vehicles === 'unlimited' ? 999999 : (planFeatures?.max_vehicles || 10),
        maxDrivers:  planFeatures?.max_drivers  === 'unlimited' ? 999999 : (planFeatures?.max_drivers  || 20),
        deploymentMode: 'cloud',
      }),
    });
  } catch (err) {
    console.error(`Failed to provision ${serviceName} account ${serviceAccountId}:`, err.message);
  }
};

// Fetch Axymix staff info for a customer (null if they're not staff)
const fetchStaffInfo = async (client, customerId) => {
  const result = await client.query(`
    SELECT ar.name AS role_name, ar.permissions
    FROM axymix_staff ast
    JOIN axymix_roles ar ON ast.role_id = ar.id
    WHERE ast.customer_id = $1 AND ast.is_active = true
  `, [customerId]);
  return result.rows[0] || null;
};

const generateTokens = (customer, staffInfo = null) => {
  const payload = {
    customerId: customer.id,
    email: customer.email,
    customerAccountNumber: customer.customer_account_number,
    name: `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email,
  };

  if (staffInfo) {
    payload.axymixRole = staffInfo.role_name;
    payload.axymixPermissions = staffInfo.permissions;
  }

  const accessToken = jwt.sign(payload, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
  const refreshToken = jwt.sign({ customerId: customer.id }, config.jwt.refreshSecret, { expiresIn: config.jwt.refreshExpiresIn });

  return { accessToken, refreshToken };
};

const registerCustomer = async (req, res) => {
  const { email, password, firstName, lastName, phone, companyName, selectedServices } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const existingCustomer = await client.query(
      'SELECT id FROM customers WHERE email = $1',
      [email]
    );

    if (existingCustomer.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Customer already exists', message: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, config.bcrypt.rounds);

    const customerResult = await client.query(`
      INSERT INTO customers (email, password_hash, first_name, last_name, phone, company_name)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, customer_account_number, email, first_name, last_name, phone, company_name, created_at
    `, [email, passwordHash, firstName, lastName, phone, companyName]);

    const customer = customerResult.rows[0];

    const subscriptions = [];
    for (const service of selectedServices) {
      const subscriptionResult = await client.query(`
        INSERT INTO customer_subscriptions (customer_id, service_id, plan_id)
        VALUES ($1, $2, $3)
        RETURNING id, service_account_id, service_id, plan_id, status, subscription_start_date
      `, [customer.id, service.serviceId, service.planId]);

      const sub = subscriptionResult.rows[0];

      const svcResult = await client.query(
        `SELECT s.name AS service_name, sp.features
         FROM services s
         JOIN service_plans sp ON sp.id = $1
         WHERE s.id = $2`,
        [service.planId, service.serviceId]
      );
      sub._provision = svcResult.rows[0] || {};
      subscriptions.push(sub);
    }

    // New registrations are never Axymix staff
    const { accessToken, refreshToken } = generateTokens(customer, null);

    await client.query(`
      INSERT INTO service_sessions (customer_id, service_id, session_token, refresh_token, expires_at)
      VALUES ($1, $2, $3, $4, $5)
    `, [customer.id, null, accessToken, refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)]);

    await client.query('COMMIT');

    for (const sub of subscriptions) {
      if (sub._provision.service_name) {
        await provisionServiceAccount(sub._provision.service_name, sub.service_account_id, customer.id, sub._provision.features);
      }
      delete sub._provision;
    }

    emailService.sendActivationEmail(customer, subscriptions)
      .catch(err => console.error('[email] registration welcome email failed:', err.message));

    res.status(201).json({
      message: 'Customer registered successfully',
      customer: {
        id: customer.id,
        customerAccountNumber: customer.customer_account_number,
        email: customer.email,
        firstName: customer.first_name,
        lastName: customer.last_name,
        phone: customer.phone,
        companyName: customer.company_name,
        createdAt: customer.created_at,
      },
      subscriptions,
      tokens: { accessToken, refreshToken, expiresIn: config.jwt.expiresIn },
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed', message: 'An error occurred during registration' });
  } finally {
    client.release();
  }
};

const loginCustomer = async (req, res) => {
  const { email, password } = req.body;

  if (await isLockedOut(email)) {
    const ip = getClientIp(req);
    logEvent('account_locked', ip, { email }).catch(() => {});
    return res.status(429).json({ error: 'Account locked', message: 'Too many failed attempts. Try again in 15 minutes.' });
  }

  const client = await db.getClient();

  try {
    const customerResult = await client.query(`
      SELECT id, customer_account_number, email, password_hash, first_name, last_name, phone, company_name, status
      FROM customers WHERE email = $1
    `, [email]);

    if (customerResult.rows.length === 0) {
      await recordFailedLogin(email);
      logEvent('failed_login', getClientIp(req), { email, details: { reason: 'user_not_found' } }).catch(() => {});
      return res.status(401).json({ error: 'Invalid credentials', message: 'Email or password is incorrect' });
    }

    const customer = customerResult.rows[0];

    if (customer.status !== 'active') {
      return res.status(403).json({ error: 'Account inactive', message: 'Your account is not active' });
    }

    const isValidPassword = await bcrypt.compare(password, customer.password_hash);
    if (!isValidPassword) {
      await recordFailedLogin(email);
      logEvent('failed_login', getClientIp(req), { email, userId: customer.id, details: { reason: 'wrong_password' } }).catch(() => {});
      return res.status(401).json({ error: 'Invalid credentials', message: 'Email or password is incorrect' });
    }

    await clearLoginAttempts(email);

    const [subscriptionsResult, staffInfo] = await Promise.all([
      client.query(`
        SELECT cs.id, cs.service_account_id, cs.service_id, cs.plan_id, cs.status,
               s.name as service_name, s.display_name, s.type,
               sp.name as plan_name, sp.price, sp.billing_cycle
        FROM customer_subscriptions cs
        JOIN services s ON cs.service_id = s.id
        JOIN service_plans sp ON cs.plan_id = sp.id
        WHERE cs.customer_id = $1 AND cs.status = 'active'
      `, [customer.id]),
      fetchStaffInfo(client, customer.id),
    ]);

    const { accessToken, refreshToken } = generateTokens(customer, staffInfo);

    await client.query(`
      INSERT INTO service_sessions (customer_id, service_id, session_token, refresh_token, expires_at)
      VALUES ($1, $2, $3, $4, $5)
    `, [customer.id, null, accessToken, refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)]);

    const responsePayload = {
      message: 'Login successful',
      customer: {
        id: customer.id,
        customerAccountNumber: customer.customer_account_number,
        email: customer.email,
        firstName: customer.first_name,
        lastName: customer.last_name,
        phone: customer.phone,
        companyName: customer.company_name,
      },
      subscriptions: subscriptionsResult.rows,
      tokens: { accessToken, refreshToken, expiresIn: config.jwt.expiresIn },
    };

    if (staffInfo) {
      responsePayload.axymixStaff = {
        role: staffInfo.role_name,
        permissions: staffInfo.permissions,
      };
    }

    res.status(200).json(responsePayload);

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed', message: 'An error occurred during login' });
  } finally {
    client.release();
  }
};

const refreshToken = async (req, res) => {
  const { refreshToken: token } = req.body;

  try {
    if (await isBlacklisted(token)) {
      return res.status(401).json({ error: 'Token revoked', message: 'Refresh token has been revoked' });
    }

    jwt.verify(token, config.jwt.refreshSecret);

    const client = await db.getClient();

    try {
      const sessionResult = await client.query(`
        SELECT c.id, c.customer_account_number, c.email, c.first_name, c.last_name
        FROM service_sessions sc
        JOIN customers c ON sc.customer_id = c.id
        WHERE sc.refresh_token = $1 AND sc.expires_at > NOW()
      `, [token]);

      if (sessionResult.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid refresh token', message: 'Refresh token is invalid or expired' });
      }

      const customer = sessionResult.rows[0];
      const staffInfo = await fetchStaffInfo(client, customer.id);
      const tokens = generateTokens(customer, staffInfo);

      await client.query(`
        UPDATE service_sessions
        SET session_token = $1, refresh_token = $2, expires_at = $3
        WHERE refresh_token = $4
      `, [tokens.accessToken, tokens.refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), token]);

      res.status(200).json({
        message: 'Token refreshed successfully',
        tokens: { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, expiresIn: config.jwt.expiresIn },
      });

    } finally {
      client.release();
    }

  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(401).json({ error: 'Invalid refresh token', message: 'Refresh token is invalid or expired' });
  }
};

const logout = async (req, res) => {
  const { customerId } = req.customer;
  const token = req.headers.authorization?.replace('Bearer ', '');

  const client = await db.getClient();

  try {
    // Fetch the refresh token before deleting the session so we can blacklist it too
    const sessionResult = await client.query(
      'SELECT refresh_token FROM service_sessions WHERE customer_id = $1 AND session_token = $2',
      [customerId, token]
    );
    const refreshTokenValue = sessionResult.rows[0]?.refresh_token;

    await client.query(
      'DELETE FROM service_sessions WHERE customer_id = $1 AND session_token = $2',
      [customerId, token]
    );

    const now = Math.floor(Date.now() / 1000);

    if (token) {
      const decoded = jwt.decode(token);
      const ttl = decoded?.exp ? decoded.exp - now : 0;
      blacklistToken(token, ttl).catch(err => console.error('[redis] access token blacklist failed:', err.message));
    }

    if (refreshTokenValue) {
      const decoded = jwt.decode(refreshTokenValue);
      const ttl = decoded?.exp ? decoded.exp - now : 7 * 24 * 3600;
      blacklistToken(refreshTokenValue, ttl).catch(err => console.error('[redis] refresh token blacklist failed:', err.message));
    }

    res.status(200).json({ message: 'Logout successful' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed', message: 'An error occurred during logout' });
  } finally {
    client.release();
  }
};

const PWD_RESET_PREFIX = 'pwd_reset:';
const PWD_RESET_TTL    = 60 * 60; // 1 hour

const forgotPassword = async (req, res) => {
  const { email } = req.body;

  // Always respond 200 so we don't reveal whether the email exists
  res.status(200).json({ message: 'If that email is registered you will receive a reset link shortly.' });

  try {
    const result = await db.query(
      `SELECT id, first_name, last_name FROM customers WHERE email = $1 AND status = 'active'`,
      [email]
    );
    if (result.rows.length === 0) return;

    const customer = result.rows[0];
    const token = crypto.randomBytes(32).toString('hex');

    if (redis.isOpen) {
      await redis.set(`${PWD_RESET_PREFIX}${token}`, email, { EX: PWD_RESET_TTL });
    }

    emailService.sendPasswordResetEmail(email, `${customer.first_name} ${customer.last_name}`, token)
      .catch(err => console.error('[email] password reset send failed:', err.message));
  } catch (err) {
    console.error('forgotPassword background error:', err.message);
  }
};

const resetPassword = async (req, res) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'Invalid request', message: 'Token and a password of at least 8 characters are required.' });
  }

  try {
    if (!redis.isOpen) {
      return res.status(503).json({ error: 'Service unavailable', message: 'Password reset is temporarily unavailable.' });
    }

    const email = await redis.get(`${PWD_RESET_PREFIX}${token}`);
    if (!email) {
      return res.status(400).json({ error: 'Invalid or expired token', message: 'This reset link is invalid or has expired.' });
    }

    const hash = await bcrypt.hash(newPassword, config.bcrypt.rounds);
    const result = await db.query(
      `UPDATE customers SET password_hash = $1 WHERE email = $2 AND status = 'active' RETURNING id`,
      [hash, email]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({ error: 'Account not found', message: 'No active account found for this reset link.' });
    }

    // Consume the token and invalidate all existing sessions
    await redis.del(`${PWD_RESET_PREFIX}${token}`);
    await db.query(`DELETE FROM service_sessions WHERE customer_id = $1`, [result.rows[0].id]);

    res.status(200).json({ message: 'Password reset successfully. Please log in with your new password.' });
  } catch (err) {
    console.error('resetPassword error:', err.message);
    res.status(500).json({ error: 'Reset failed', message: 'An error occurred. Please try again.' });
  }
};

module.exports = { registerCustomer, loginCustomer, refreshToken, logout, forgotPassword, resetPassword };
