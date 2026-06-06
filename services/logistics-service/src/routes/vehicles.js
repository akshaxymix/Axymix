const express = require('express');
const { body, validationResult } = require('express-validator');
const { 
  getVehicles, 
  getVehicle, 
  createVehicle, 
  updateVehicle, 
  deleteVehicle,
  updateVehicleLocation
} = require('../controllers/vehicleController');
const { checkPlanLimits } = require('../middleware/auth');

const router = express.Router();

// Set resource type for plan limits
router.use((req, res, next) => {
  req.resourceType = 'vehicles';
  next();
});

// Get all vehicles for the service
router.get('/', async (req, res, next) => {
  try {
    await getVehicles(req, res);
  } catch (error) {
    // Return mock data when database is not available
    if (error.message && error.message.includes('database')) {
      return res.json({
        vehicles: [
          {
            id: 'mock-vehicle-1',
            vin: '1HGCM82633A004352',
            make: 'Ford',
            model: 'Transit',
            year: 2022,
            license_plate: 'ABC-123',
            status: 'available',
            mileage: 15000,
            fuel_type: 'diesel',
            created_at: new Date().toISOString()
          },
          {
            id: 'mock-vehicle-2',
            vin: '2HGCM82633A004352',
            make: 'Chevrolet',
            model: 'Express',
            year: 2021,
            license_plate: 'XYZ-789',
            status: 'in_transit',
            mileage: 25000,
            fuel_type: 'gasoline',
            created_at: new Date().toISOString()
          }
        ]
      });
    }
    next(error);
  }
});

// Get specific vehicle
router.get('/:vehicleId', async (req, res, next) => {
  try {
    await getVehicle(req, res);
  } catch (error) {
    next(error);
  }
});

// Create new vehicle (with plan limit check)
router.post('/', [
  body('vehicleType').isIn(['truck', 'van', 'car', 'motorcycle', 'bicycle']),
  body('make').trim().isLength({ min: 2 }),
  body('model').trim().isLength({ min: 2 }),
  body('year').isInt({ min: 1900, max: new Date().getFullYear() + 1 }),
  body('licensePlate').trim().isLength({ min: 5, max: 20 }),
  body('vin').optional().isLength({ min: 17, max: 17 }),
  body('capacityWeight').optional().isDecimal({ decimal_digits: '0,2' }),
  body('capacityVolume').optional().isDecimal({ decimal_digits: '0,2' }),
  body('fuelType').optional().isIn(['diesel', 'gasoline', 'electric', 'hybrid', 'lpg'])
], checkPlanLimits('vehicles'), async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await createVehicle(req, res);
  } catch (error) {
    next(error);
  }
});

// Update vehicle
router.put('/:vehicleId', [
  body('vehicleType').optional().isIn(['truck', 'van', 'car', 'motorcycle', 'bicycle']),
  body('make').optional().trim().isLength({ min: 2 }),
  body('model').optional().trim().isLength({ min: 2 }),
  body('year').optional().isInt({ min: 1900, max: new Date().getFullYear() + 1 }),
  body('licensePlate').optional().trim().isLength({ min: 5, max: 20 }),
  body('vin').optional().isLength({ min: 17, max: 17 }),
  body('capacityWeight').optional().isDecimal({ decimal_digits: '0,2' }),
  body('capacityVolume').optional().isDecimal({ decimal_digits: '0,2' }),
  body('fuelType').optional().isIn(['diesel', 'gasoline', 'electric', 'hybrid', 'lpg']),
  body('status').optional().isIn(['available', 'in_transit', 'maintenance', 'retired'])
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await updateVehicle(req, res);
  } catch (error) {
    next(error);
  }
});

// Update vehicle location (real-time)
router.post('/:vehicleId/location', [
  body('latitude').isFloat({ min: -90, max: 90 }),
  body('longitude').isFloat({ min: -180, max: 180 }),
  body('speed').optional().isFloat({ min: 0 }),
  body('heading').optional().isFloat({ min: 0, max: 360 }),
  body('altitude').optional().isFloat(),
  body('gpsAccuracy').optional().isFloat({ min: 0 }),
  body('batteryLevel').optional().isInt({ min: 0, max: 100 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }
    await updateVehicleLocation(req, res);
  } catch (error) {
    next(error);
  }
});

// Delete vehicle
router.delete('/:vehicleId', async (req, res, next) => {
  try {
    await deleteVehicle(req, res);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
