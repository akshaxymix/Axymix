const express = require('express');
const axios = require('axios');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('crypto');
const { authenticateToken } = require('../middleware/auth');
const db = require('../db');
const config = require('../config');
const { sendDriverWelcomeEmail } = require('../emails');

const router = express.Router();

const LOGISTICS_URL = config.services?.logisticsUrl || process.env.LOGISTICS_SERVICE_URL || 'http://localhost:3002';

// Resolve the customer's logistics service_account_id from their subscription
const resolveLogisticsAccount = async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT cs.service_account_id, cs.status
      FROM customer_subscriptions cs
      JOIN services s ON s.id = cs.service_id
      WHERE cs.customer_id = $1 AND s.name = 'logistics-service' AND cs.status = 'active'
      LIMIT 1
    `, [req.customer.customerId]);

    if (result.rows.length === 0) {
      return res.status(403).json({
        error: 'No logistics subscription',
        message: 'You do not have an active logistics subscription',
      });
    }

    req.logisticsAccountId = result.rows[0].service_account_id;
    next();
  } catch (err) {
    console.error('Logistics account lookup error:', err);
    res.status(500).json({ error: 'Logistics access check failed' });
  }
};

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  let pwd = '';
  for (const b of bytes) pwd += chars[b % chars.length];
  return pwd;
}

async function provisionDriverCredentials(driver, serviceAccountId) {
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, config.bcrypt.rounds);
  await db.query(
    `INSERT INTO driver_mobile_auth (driver_id, service_account_id, email, password_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (driver_id) DO NOTHING`,
    [driver.id, serviceAccountId, driver.email.toLowerCase().trim(), passwordHash]
  );
  sendDriverWelcomeEmail(driver.email, driver.first_name, tempPassword, null).catch(() => {});
}

// Forward every request under /api/logistics/* to the logistics service
router.all('*', authenticateToken, resolveLogisticsAccount, async (req, res) => {
  // req.url is the path relative to where this router is mounted (/api/logistics)
  // Forward to logistics-service which serves /api/vehicles, /api/drivers, etc.
  const targetUrl = `${LOGISTICS_URL}/api${req.url}`;

  try {
    const response = await axios({
      method: req.method,
      url: targetUrl,
      headers: {
        'authorization': req.headers.authorization,
        'x-service-account-id': req.logisticsAccountId,
        'content-type': req.headers['content-type'] || 'application/json',
      },
      data: ['GET', 'DELETE'].includes(req.method) ? undefined : req.body,
      params: req.query,
      validateStatus: () => true, // forward all status codes
      timeout: 10000,
    });

    // Auto-provision driver app credentials when a new driver is created
    if (req.method === 'POST' && req.url === '/drivers' && response.status === 201 && response.data?.driver) {
      provisionDriverCredentials(response.data.driver, req.logisticsAccountId).catch((err) => {
        console.error('[driver-provision] Failed to create driver_mobile_auth:', err.message);
      });
    }

    res.status(response.status).json(response.data);
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      return res.status(502).json({ error: 'Logistics service unavailable' });
    }
    console.error('Logistics proxy error:', err.message);
    res.status(500).json({ error: 'Logistics proxy failed' });
  }
});

module.exports = router;
