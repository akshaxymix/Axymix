const express = require('express');
const { body, validationResult } = require('express-validator');
const { 
  getDrivers, 
  getDriver, 
  createDriver, 
  updateDriver, 
  deleteDriver 
} = require('../controllers/driverController');
const { checkPlanLimits } = require('../middleware/auth');

const router = express.Router();

// Set resource type for plan limits
router.use((req, res, next) => {
  req.resourceType = 'drivers';
  next();
});

// Get all drivers for the service
router.get('/', async (req, res, next) => {
  try {
    await getDrivers(req, res);
  } catch (error) {
    next(error);
  }
});

// Get specific driver
router.get('/:driverId', async (req, res, next) => {
  try {
    await getDriver(req, res);
  } catch (error) {
    next(error);
  }
});

// Create new driver (with plan limit check)
router.post('/', [
  body('firstName').trim().isLength({ min: 2 }),
  body('lastName').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('phone').optional().isMobilePhone(),
  body('licenseNumber').trim().isLength({ min: 5 }),
  body('licenseType').isIn(['commercial', 'standard', 'motorcycle']),
  body('licenseExpiry').isISO8601().toDate(),
  body('hireDate').optional().isISO8601().toDate()
], checkPlanLimits('drivers'), async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await createDriver(req, res);
  } catch (error) {
    next(error);
  }
});

// Update driver
router.put('/:driverId', [
  body('firstName').optional().trim().isLength({ min: 2 }),
  body('lastName').optional().trim().isLength({ min: 2 }),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().isMobilePhone(),
  body('licenseNumber').optional().trim().isLength({ min: 5 }),
  body('licenseType').optional().isIn(['commercial', 'standard', 'motorcycle']),
  body('licenseExpiry').optional().isISO8601().toDate(),
  body('hireDate').optional().isISO8601().toDate(),
  body('status').optional().isIn(['active', 'on_leave', 'suspended', 'terminated'])
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await updateDriver(req, res);
  } catch (error) {
    next(error);
  }
});

// Delete driver
router.delete('/:driverId', async (req, res, next) => {
  try {
    await deleteDriver(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
