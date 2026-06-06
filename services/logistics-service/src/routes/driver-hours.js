const express = require('express');
const { body, validationResult } = require('express-validator');
const { 
  getDriverHours, 
  clockIn, 
  clockOut, 
  startBreak, 
  endBreak,
  getComplianceReport,
  getWeeklySummary
} = require('../controllers/driverHoursController');

const router = express.Router();

// Get driver hours history
router.get('/history/:driverId', async (req, res, next) => {
  try {
    await getDriverHours(req, res);
  } catch (error) {
    next(error);
  }
});

// Clock in driver
router.post('/clock-in/:driverId', [
  body('location').optional().isObject(),
  body('location.lat').optional().isFloat({ min: -90, max: 90 }),
  body('location.lng').optional().isFloat({ min: -180, max: 180 }),
  body('notes').optional().isLength({ max: 500 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await clockIn(req, res);
  } catch (error) {
    next(error);
  }
});

// Clock out driver
router.post('/clock-out/:driverId', [
  body('location').optional().isObject(),
  body('location.lat').optional().isFloat({ min: -90, max: 90 }),
  body('location.lng').optional().isFloat({ min: -180, max: 180 }),
  body('notes').optional().isLength({ max: 500 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await clockOut(req, res);
  } catch (error) {
    next(error);
  }
});

// Start break
router.post('/break-start/:driverId', [
  body('location').optional().isObject(),
  body('location.lat').optional().isFloat({ min: -90, max: 90 }),
  body('location.lng').optional().isFloat({ min: -180, max: 180 }),
  body('notes').optional().isLength({ max: 500 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await startBreak(req, res);
  } catch (error) {
    next(error);
  }
});

// End break
router.post('/break-end/:driverId', [
  body('location').optional().isObject(),
  body('location.lat').optional().isFloat({ min: -90, max: 90 }),
  body('location.lng').optional().isFloat({ min: -180, max: 180 }),
  body('notes').optional().isLength({ max: 500 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await endBreak(req, res);
  } catch (error) {
    next(error);
  }
});

// Get compliance report
router.get('/compliance/:driverId', async (req, res, next) => {
  try {
    await getComplianceReport(req, res);
  } catch (error) {
    next(error);
  }
});

// Get weekly summary
router.get('/weekly/:driverId', async (req, res, next) => {
  try {
    await getWeeklySummary(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
