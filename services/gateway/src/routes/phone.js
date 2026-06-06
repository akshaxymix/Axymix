const express = require('express');
const { body, validationResult } = require('express-validator');
const { getPhoneConfig, setExtension } = require('../controllers/phoneController');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');

const router = express.Router();

// Any active staff member can fetch their own SIP credentials
router.get('/config', authenticateToken, requireAxymixStaff, async (req, res, next) => {
  try { await getPhoneConfig(req, res); } catch (err) { next(err); }
});

// Superadmin — assign a SIP extension to a staff member
router.put('/extensions/:staffId', [
  authenticateToken,
  requireAxymixStaff,
  requirePermission('manage_staff'),
  body('extension').trim().isLength({ min: 1, max: 20 }),
  body('password').isLength({ min: 4 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await setExtension(req, res);
  } catch (err) { next(err); }
});

module.exports = router;
