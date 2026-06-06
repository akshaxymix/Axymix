const express = require('express');
const { authenticateToken, requireAxymixStaff } = require('../middleware/auth');
const {
  listChannels, createChannel, getChannel,
  joinChannel, leaveChannel,
  getOrCreateDm,
  getMessages, markRead,
  inviteToChannel,
} = require('../controllers/staffChatController');

const router = express.Router();
router.use(authenticateToken, requireAxymixStaff);

router.get('/channels',                              listChannels);
router.post('/channels',                             createChannel);
router.get('/channels/:channelId',                   getChannel);
router.post('/channels/:channelId/join',             joinChannel);
router.post('/channels/:channelId/leave',            leaveChannel);
router.post('/channels/:channelId/invite',           inviteToChannel);
router.get('/channels/:channelId/messages',          getMessages);
router.post('/channels/:channelId/read',             markRead);
router.post('/dm',                                   getOrCreateDm);

module.exports = router;
