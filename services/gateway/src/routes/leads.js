const express = require('express');
const { body, validationResult } = require('express-validator');
const { 
  createLead, 
  getLeads, 
  getLead, 
  updateLead, 
  assignLead,
  proposePlan,
  activateCustomer
} = require('../controllers/leadController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// Public endpoint for customer registration (creates lead)
router.post('/', [
  body('companyName').trim().isLength({ min: 2 }),
  body('contactName').trim().isLength({ min: 2 }),
  body('contactEmail').isEmail().normalizeEmail(),
  body('contactPhone').optional().isMobilePhone(),
  body('fleetSize').optional().isInt({ min: 1 }),
  body('currentChallenges').optional().isLength({ max: 1000 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await createLead(req, res);
  } catch (error) {
    next(error);
  }
});

// Get all leads (admin only)
router.get('/', authenticateToken, requireAdmin, async (req, res, next) => {
  try {
    await getLeads(req, res);
  } catch (error) {
    next(error);
  }
});

// Get specific lead (admin only)
router.get('/:leadId', authenticateToken, requireAdmin, async (req, res, next) => {
  try {
    await getLead(req, res);
  } catch (error) {
    next(error);
  }
});

// Update lead (admin only)
router.put('/:leadId', [
  authenticateToken, 
  requireAdmin,
  body('status').optional().isIn(['new', 'contacted', 'proposed', 'activated', 'rejected']),
  body('notes').optional().isLength({ max: 2000 }),
  body('followUpDate').optional().isISO8601().toDate()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await updateLead(req, res);
  } catch (error) {
    next(error);
  }
});

// Assign lead to staff member (admin only)
router.post('/:leadId/assign', [
  authenticateToken,
  requireAdmin,
  body('assignedTo').trim().isLength({ min: 2 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await assignLead(req, res);
  } catch (error) {
    next(error);
  }
});

// Propose plan to lead (admin only)
router.post('/:leadId/propose', [
  authenticateToken,
  requireAdmin,
  body('proposedPlan').isIn(['starter', 'professional', 'enterprise']),
  body('proposedPrice').optional().isDecimal({ decimal_digits: '0,2' }),
  body('notes').optional().isLength({ max: 1000 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await proposePlan(req, res);
  } catch (error) {
    next(error);
  }
});

// Activate customer from lead (admin only)
router.post('/:leadId/activate', [
  authenticateToken,
  requireAdmin,
  body('customerEmail').isEmail().normalizeEmail(),
  body('customerPassword').isLength({ min: 8 }),
  body('customerFirstName').trim().isLength({ min: 2 }),
  body('customerLastName').trim().isLength({ min: 2 }),
  body('customerPhone').optional().isMobilePhone(),
  body('selectedServices').isArray(),
  body('selectedServices.*.serviceId').isUUID(),
  body('selectedServices.*.planId').isUUID()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await activateCustomer(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
