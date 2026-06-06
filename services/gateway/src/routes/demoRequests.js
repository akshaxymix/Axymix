const express = require('express');
const { body, validationResult } = require('express-validator');
const {
  createDemoRequest,
  getDemoRequests,
  getDemoRequest,
  updateDemoRequest,
  assignDemoRequest,
} = require('../controllers/demoRequestController');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');

const router = express.Router();

const isStaff = [authenticateToken, requireAxymixStaff, requirePermission('view_customers')];

// Public — contact page form submission
router.post('/', [
  body('name').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('phone').trim().isLength({ min: 7 }),
  body('company').trim().isLength({ min: 2 }),
  body('servicesInterested').optional().isArray(),
  body('preferredTime').optional().isString(),
  body('message').optional().isLength({ max: 2000 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await createDemoRequest(req, res);
  } catch (err) { next(err); }
});

// Staff — list all
router.get('/', isStaff, async (req, res, next) => {
  try { await getDemoRequests(req, res); } catch (err) { next(err); }
});

// Staff — single
router.get('/:id', isStaff, async (req, res, next) => {
  try { await getDemoRequest(req, res); } catch (err) { next(err); }
});

// Staff — update status/notes/scheduledAt
router.patch('/:id', [
  ...isStaff,
  body('status').optional().isIn(['new', 'assigned', 'scheduled', 'completed', 'cancelled']),
  body('notes').optional().isLength({ max: 2000 }),
  body('scheduledAt').optional({ nullable: true }).isISO8601(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await updateDemoRequest(req, res);
  } catch (err) { next(err); }
});

// Staff — assign to staff member
router.post('/:id/assign', [
  ...isStaff,
  body('staffId').isUUID(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await assignDemoRequest(req, res);
  } catch (err) { next(err); }
});

module.exports = router;
