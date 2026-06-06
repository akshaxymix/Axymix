const crypto = require('crypto');
const db = require('../db');
const { sendOtpEmail, isDevMode } = require('../emails');

// ── OTP ───────────────────────────────────────────────────────────────────────

const requestOtp = async (req, res) => {
  const { email, name } = req.body;

  if (!email || !name) {
    return res.status(400).json({ error: 'Validation error', message: 'email and name are required' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Validation error', message: 'Invalid email address' });
  }

  try {
    // Rate-limit: max 3 OTPs per email in the last 10 minutes
    const recent = await db.query(
      `SELECT COUNT(*) FROM email_verifications
       WHERE email = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
      [email.toLowerCase()]
    );
    if (parseInt(recent.rows[0].count, 10) >= 3) {
      return res.status(429).json({ error: 'Too many requests', message: 'Too many OTP requests. Please wait a few minutes.' });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await db.query(
      `INSERT INTO email_verifications (email, name, code, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [email.toLowerCase(), name.trim(), code, expiresAt]
    );

    await sendOtpEmail(email, name.trim(), code);

    const response = { message: 'Verification code sent to your email' };
    if (isDevMode()) response.devCode = code;
    res.json(response);
  } catch (err) {
    console.error('requestOtp error:', err);
    res.status(500).json({ error: 'Server error', message: 'Failed to send verification code' });
  }
};

const verifyOtp = async (req, res) => {
  const { email, code } = req.body;

  if (!email || !code) {
    return res.status(400).json({ error: 'Validation error', message: 'email and code are required' });
  }

  try {
    const result = await db.query(
      `SELECT id, name FROM email_verifications
       WHERE email = $1 AND code = $2 AND expires_at > NOW() AND verified_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [email.toLowerCase(), code]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid code', message: 'The code is incorrect or has expired' });
    }

    const row = result.rows[0];
    const chatToken = crypto.randomBytes(48).toString('hex');
    const chatTokenExpiry = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours

    await db.query(
      `UPDATE email_verifications
       SET verified_at = NOW(), chat_token = $1, expires_at = $2
       WHERE id = $3`,
      [chatToken, chatTokenExpiry, row.id]
    );

    res.json({ chatToken, name: row.name, email: email.toLowerCase() });
  } catch (err) {
    console.error('verifyOtp error:', err);
    res.status(500).json({ error: 'Server error', message: 'Verification failed' });
  }
};

// ── Conversations (admin REST) ────────────────────────────────────────────────

const listConversations = async (req, res) => {
  const { status } = req.query;
  try {
    const params = [];
    let where = '';
    if (status) {
      params.push(status);
      where = `WHERE cc.status = $1`;
    }

    const result = await db.query(`
      SELECT cc.*,
             c.first_name || ' ' || c.last_name AS assigned_to_name,
             (SELECT COUNT(*) FROM chat_messages cm WHERE cm.conversation_id = cc.id) AS message_count,
             (SELECT cm2.content FROM chat_messages cm2 WHERE cm2.conversation_id = cc.id ORDER BY cm2.created_at DESC LIMIT 1) AS last_message
      FROM chat_conversations cc
      LEFT JOIN customers c ON cc.assigned_to = c.id
      ${where}
      ORDER BY
        CASE cc.status WHEN 'waiting' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
        cc.updated_at DESC
      LIMIT 100
    `, params);

    res.json({ conversations: result.rows });
  } catch (err) {
    console.error('listConversations error:', err);
    res.status(500).json({ error: 'Server error', message: 'Failed to load conversations' });
  }
};

const getConversationMessages = async (req, res) => {
  const { id } = req.params;
  try {
    const conv = await db.query(
      `SELECT * FROM chat_conversations WHERE id = $1`, [id]
    );
    if (conv.rows.length === 0) {
      return res.status(404).json({ error: 'Not found', message: 'Conversation not found' });
    }

    const messages = await db.query(
      `SELECT * FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    res.json({ conversation: conv.rows[0], messages: messages.rows });
  } catch (err) {
    console.error('getConversationMessages error:', err);
    res.status(500).json({ error: 'Server error', message: 'Failed to load messages' });
  }
};

module.exports = { requestOtp, verifyOtp, listConversations, getConversationMessages };
