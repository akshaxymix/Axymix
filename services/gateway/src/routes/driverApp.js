const router = require('express').Router();
const { authenticateDriver } = require('../middleware/driverAuth');
const ctrl = require('../controllers/driverAppController');

// Public
router.post('/auth/login', ctrl.driverLogin);

// Protected — requires valid driver JWT
router.post('/auth/fcm', authenticateDriver, ctrl.registerFcmToken);
router.get('/me', authenticateDriver, ctrl.getDriverProfile);

// Routes
router.get('/routes', authenticateDriver, ctrl.getAssignedRoutes);
router.get('/routes/:routeId', authenticateDriver, ctrl.getRouteDetail);
router.post('/routes/:routeId/status', authenticateDriver, ctrl.updateRouteStatus);

// Location
router.post('/location', authenticateDriver, ctrl.updateLocation);

// HOS
router.get('/hos', authenticateDriver, ctrl.getHosStatus);
router.post('/hos/clock-in', authenticateDriver, ctrl.clockIn);
router.post('/hos/clock-out', authenticateDriver, ctrl.clockOut);

// Calls
router.post('/calls/token', authenticateDriver, ctrl.getDriverCallToken);

// Messages
router.get('/messages', authenticateDriver, ctrl.getMessages);
router.post('/messages', authenticateDriver, ctrl.sendMessage);
router.get('/messages/unread', authenticateDriver, ctrl.getUnreadCount);

module.exports = router;
