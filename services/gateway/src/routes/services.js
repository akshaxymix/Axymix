const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { getServices, getServiceById, getServicePlans } = require('../controllers/servicesController');

const router = express.Router();

// Get all available services
router.get('/', async (req, res, next) => {
  try {
    await getServices(req, res);
  } catch (error) {
    next(error);
  }
});

// Get service details with plans
router.get('/:serviceId', async (req, res, next) => {
  try {
    await getServiceById(req, res);
  } catch (error) {
    next(error);
  }
});

// Get service plans only
router.get('/:serviceId/plans', async (req, res, next) => {
  try {
    await getServicePlans(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
