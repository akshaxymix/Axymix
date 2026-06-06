const express = require('express');
const { body, validationResult } = require('express-validator');
const { 
  getRoutes, 
  getRoute, 
  createRoute, 
  updateRoute, 
  deleteRoute 
} = require('../controllers/routeController');

const router = express.Router();

// Get all routes for the service
router.get('/', async (req, res, next) => {
  try {
    await getRoutes(req, res);
  } catch (error) {
    next(error);
  }
});

// Get specific route
router.get('/:routeId', async (req, res, next) => {
  try {
    await getRoute(req, res);
  } catch (error) {
    next(error);
  }
});

// Create new route
router.post('/', [
  body('name').trim().isLength({ min: 2 }),
  body('originAddress').trim().isLength({ min: 5 }),
  body('originLat').isFloat({ min: -90, max: 90 }),
  body('originLng').isFloat({ min: -180, max: 180 }),
  body('destinationAddress').trim().isLength({ min: 5 }),
  body('destinationLat').isFloat({ min: -90, max: 90 }),
  body('destinationLng').isFloat({ min: -180, max: 180 }),
  body('distanceKm').isFloat({ min: 0 }),
  body('estimatedDurationMinutes').isInt({ min: 1 }),
  body('priority').isIn(['low', 'normal', 'high', 'urgent']),
  body('plannedStartTime').optional().isISO8601().toDate(),
  body('plannedEndTime').optional().isISO8601().toDate()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await createRoute(req, res);
  } catch (error) {
    next(error);
  }
});

// Update route
router.put('/:routeId', [
  body('name').optional().trim().isLength({ min: 2 }),
  body('originAddress').optional().trim().isLength({ min: 5 }),
  body('originLat').optional().isFloat({ min: -90, max: 90 }),
  body('originLng').optional().isFloat({ min: -180, max: 180 }),
  body('destinationAddress').optional().trim().isLength({ min: 5 }),
  body('destinationLat').optional().isFloat({ min: -90, max: 90 }),
  body('destinationLng').optional().isFloat({ min: -180, max: 180 }),
  body('distanceKm').optional().isFloat({ min: 0 }),
  body('estimatedDurationMinutes').optional().isInt({ min: 1 }),
  body('priority').optional().isIn(['low', 'normal', 'high', 'urgent']),
  body('status').optional().isIn(['planned', 'in_progress', 'completed', 'cancelled']),
  body('plannedStartTime').optional().isISO8601().toDate(),
  body('plannedEndTime').optional().isISO8601().toDate()
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await updateRoute(req, res);
  } catch (error) {
    next(error);
  }
});

// Delete route
router.delete('/:routeId', async (req, res, next) => {
  try {
    await deleteRoute(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
