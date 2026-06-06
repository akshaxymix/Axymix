const db = require('../db');
const config = require('../config');

// Returns the UCM WebRTC connection URL and the staff member's SIP extension credentials.
// The browser uses these to register JsSIP directly to the UCM6204.
const getPhoneConfig = async (req, res) => {
  const staffId = req.customer.customerId;

  try {
    const result = await db.query(`
      SELECT s.sip_extension, s.sip_password
      FROM axymix_staff s
      WHERE s.customer_id = $1 AND s.is_active = true
    `, [staffId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'No active staff record found' });
    }

    const { sip_extension, sip_password } = result.rows[0];

    if (!sip_extension) {
      return res.status(404).json({ error: 'No SIP extension configured for this account. Ask your admin to assign one.' });
    }

    if (!config.ucm.host) {
      return res.status(503).json({ error: 'PBX not configured on this server. Set UCM_HOST env var.' });
    }

    res.json({
      wsUrl: `wss://${config.ucm.host}:${config.ucm.webrtcPort}/ws`,
      extension: sip_extension,
      password: sip_password,
      domain: config.ucm.host,
    });
  } catch (error) {
    console.error('Get phone config error:', error);
    res.status(500).json({ error: 'Failed to get phone config' });
  }
};

// Superadmin — set or update a staff member's SIP extension
const setExtension = async (req, res) => {
  const { staffId } = req.params;
  const { extension, password } = req.body;

  try {
    const result = await db.query(`
      UPDATE axymix_staff
      SET sip_extension = $1, sip_password = $2
      WHERE customer_id = $3
      RETURNING customer_id, sip_extension
    `, [extension, password, staffId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Staff member not found' });
    }

    res.json({ success: true, extension: result.rows[0].sip_extension });
  } catch (error) {
    console.error('Set extension error:', error);
    res.status(500).json({ error: 'Failed to set extension' });
  }
};

module.exports = { getPhoneConfig, setExtension };
