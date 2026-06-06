const express = require('express');
const { 
  getTrackingHistory, 
  getLiveTracking, 
  getTrackingStats 
} = require('../controllers/trackingController');

const router = express.Router();

// Get tracking history for a vehicle
router.get('/vehicle/:vehicleId/history', async (req, res, next) => {
  try {
    await getTrackingHistory(req, res);
  } catch (error) {
    next(error);
  }
});

// Get live tracking for all vehicles
router.get('/live', async (req, res, next) => {
  try {
    await getLiveTracking(req, res);
  } catch (error) {
    next(error);
  }
});

// Get tracking statistics
router.get('/stats', async (req, res, next) => {
  try {
    await getTrackingStats(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
