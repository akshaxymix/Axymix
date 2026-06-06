const express = require('express');
const router = express.Router();
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { createToken, createRoom, listRooms, deleteRoom } = require('../controllers/callController');

// Any authenticated user can get a token to join a room they've been invited to
router.post('/token', authenticateToken, createToken);

// Staff-only: create/manage rooms
router.post('/rooms', authenticateToken, requireAdmin, createRoom);
router.get('/rooms', authenticateToken, requireAdmin, listRooms);
router.delete('/rooms/:roomName', authenticateToken, requireAdmin, deleteRoom);

module.exports = router;
