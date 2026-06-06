const { Router } = require('express');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');
const {
  getEvents, getStats, getBlockedIps, blockIp, unblockIp,
  getSessions, revokeSession, revokeAllUserSessions,
} = require('../controllers/securityController');

const router = Router();
const guard = [authenticateToken, requireAxymixStaff, requirePermission('manage_security')];

router.get('/events',              ...guard, getEvents);
router.get('/stats',               ...guard, getStats);
router.get('/blocked-ips',         ...guard, getBlockedIps);
router.post('/blocked-ips',        ...guard, blockIp);
router.delete('/blocked-ips/:ip',  ...guard, unblockIp);
router.get('/sessions',            ...guard, getSessions);
router.delete('/sessions/:sessionId',       ...guard, revokeSession);
router.delete('/sessions/user/:userId',     ...guard, revokeAllUserSessions);

module.exports = router;
