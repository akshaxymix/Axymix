const express = require('express');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');
const { listServices, getSystemStats, restartService, stopService, startService, scaleService, streamLogs } = require('../controllers/infraController');

const router = express.Router();

// Requires a valid JWT + Axymix staff + manage_staff permission (infrastructure control is high-privilege)
router.use(authenticateToken, requireAxymixStaff, requirePermission('manage_staff'));

router.get('/system', getSystemStats);
router.get('/services', listServices);
router.post('/services/:name/restart', restartService);
router.post('/services/:name/stop', stopService);
router.post('/services/:name/start', startService);
router.post('/services/:name/scale', scaleService);
router.get('/logs/:name', streamLogs);

module.exports = router;
