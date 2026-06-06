const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const db = require('../db');

const router = express.Router();

const resolveLogisticsAccount = async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT cs.service_account_id
      FROM customer_subscriptions cs
      JOIN services s ON s.id = cs.service_id
      WHERE cs.customer_id = $1 AND s.name = 'logistics-service' AND cs.status = 'active'
      LIMIT 1
    `, [req.customer.customerId]);
    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'No active logistics subscription' });
    }
    req.serviceAccountId = result.rows[0].service_account_id;
    next();
  } catch (err) {
    console.error('[dispatcher] resolveLogisticsAccount error:', err);
    res.status(500).json({ error: 'Account lookup failed' });
  }
};

// GET /api/dispatcher — list all drivers with last message + unread count
router.get('/', authenticateToken, resolveLogisticsAccount, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        dma.driver_id,
        dma.email,
        lm.content       AS last_message,
        lm.sender_type   AS last_sender_type,
        lm.sender_name   AS last_sender_name,
        lm.created_at    AS last_message_at,
        COALESCE((
          SELECT COUNT(*) FROM driver_messages dm2
          WHERE dm2.driver_id = dma.driver_id
            AND dm2.service_account_id = $1
            AND dm2.sender_type = 'driver'
            AND dm2.read_at IS NULL
        ), 0) AS unread_count
      FROM driver_mobile_auth dma
      LEFT JOIN LATERAL (
        SELECT content, sender_type, sender_name, created_at
        FROM driver_messages
        WHERE driver_id = dma.driver_id AND service_account_id = $1
        ORDER BY created_at DESC LIMIT 1
      ) lm ON true
      WHERE dma.service_account_id = $1
      ORDER BY lm.created_at DESC NULLS LAST
    `, [req.serviceAccountId]);

    res.json({ conversations: result.rows });
  } catch (err) {
    console.error('[dispatcher] list error:', err);
    res.status(500).json({ error: 'Failed to load conversations' });
  }
});

// GET /api/dispatcher/:driverId/messages — full message history
router.get('/:driverId/messages', authenticateToken, resolveLogisticsAccount, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT * FROM driver_messages
      WHERE driver_id = $1 AND service_account_id = $2
      ORDER BY created_at ASC
      LIMIT 200
    `, [req.params.driverId, req.serviceAccountId]);

    res.json({ messages: result.rows });
  } catch (err) {
    console.error('[dispatcher] messages error:', err);
    res.status(500).json({ error: 'Failed to load messages' });
  }
});

// POST /api/dispatcher/:driverId/messages — send a message to a driver
router.post('/:driverId/messages', authenticateToken, resolveLogisticsAccount, async (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });

  try {
    const result = await db.query(`
      INSERT INTO driver_messages
        (service_account_id, driver_id, sender_type, sender_id, sender_name, content)
      VALUES ($1, $2, 'dispatcher', $3, $4, $5)
      RETURNING *
    `, [
      req.serviceAccountId,
      req.params.driverId,
      req.customer.customerId,
      `${req.customer.first_name} ${req.customer.last_name}`,
      content.trim(),
    ]);

    const msg = result.rows[0];

    // Push to the driver's socket in real-time
    const io = req.app.get('io');
    console.log(`[dispatcher] io available: ${!!io}, emitting to driver:${req.params.driverId}`);
    if (io) {
      const driverNs = io.of('/driver');
      const room = driverNs.adapter.rooms?.get(`driver:${req.params.driverId}`);
      console.log(`[dispatcher] room driver:${req.params.driverId} has ${room ? room.size : 0} socket(s)`);
      driverNs.to(`driver:${req.params.driverId}`).emit('dispatcher_message', msg);
    }

    res.json({ message: msg });
  } catch (err) {
    console.error('[dispatcher] send error:', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// POST /api/dispatcher/:driverId/read — mark driver messages as read
router.post('/:driverId/read', authenticateToken, resolveLogisticsAccount, async (req, res) => {
  try {
    await db.query(`
      UPDATE driver_messages
      SET read_at = NOW()
      WHERE driver_id = $1 AND service_account_id = $2
        AND sender_type = 'driver' AND read_at IS NULL
    `, [req.params.driverId, req.serviceAccountId]);
    res.json({ success: true });
  } catch (err) {
    console.error('[dispatcher] read error:', err);
    res.status(500).json({ error: 'Failed to mark as read' });
  }
});

module.exports = router;
