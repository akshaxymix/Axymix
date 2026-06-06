const express = require('express');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');
const { requestOtp, verifyOtp, listConversations, getConversationMessages } = require('../controllers/chatController');

const router = express.Router();

// Public — no auth needed; rate limiting is inside the controller
router.post('/request-otp', requestOtp);
router.post('/verify-otp', verifyOtp);

// Admin — list + inspect conversations
router.get('/conversations', authenticateToken, requireAxymixStaff, requirePermission('view_customers'), listConversations);
router.get('/conversations/:id/messages', authenticateToken, requireAxymixStaff, requirePermission('view_customers'), getConversationMessages);

module.exports = router;
