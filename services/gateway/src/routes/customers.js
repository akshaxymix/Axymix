const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const {
  getCustomerProfile,
  getCustomerSubscriptions,
  getDashboardData,
  getTeamMembers,
  inviteTeamMember,
  updateTeamMember,
  removeTeamMember,
} = require('../controllers/customerController');

const router = express.Router();

router.use(authenticateToken);

router.get('/profile',       getCustomerProfile);
router.get('/subscriptions', getCustomerSubscriptions);
router.get('/dashboard',     getDashboardData);

router.get('/team',              getTeamMembers);
router.post('/team',             inviteTeamMember);
router.patch('/team/:memberId',  updateTeamMember);
router.delete('/team/:memberId', removeTeamMember);

module.exports = router;
