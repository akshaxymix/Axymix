const { AccessToken, RoomServiceClient, TrackSource } = require('livekit-server-sdk');
const config = require('../config');
const logger = require('../utils/logger');
const db = require('../db');

const roomService = () => new RoomServiceClient(
  config.livekit.apiUrl,
  config.livekit.apiKey,
  config.livekit.apiSecret
);

async function createToken(req, res) {
  const { roomName, participantName } = req.body;
  if (!roomName) return res.status(400).json({ error: 'roomName is required' });

  const identity = req.customer?.id?.toString() || participantName;

  // Resolve display name: body → JWT name field → DB lookup → fallback to identity
  let displayName = participantName || req.customer?.name;
  if (!displayName && req.customer?.id) {
    const row = await db.query(
      'SELECT first_name, last_name FROM customers WHERE id = $1',
      [req.customer.id]
    ).then(r => r.rows[0]).catch(() => null);
    if (row) displayName = `${row.first_name || ''} ${row.last_name || ''}`.trim();
  }
  if (!displayName) displayName = identity;

  try {
    const token = new AccessToken(config.livekit.apiKey, config.livekit.apiSecret, {
      identity,
      name: displayName,
      ttl: '4h',
    });

    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO],
    });

    const jwt = await token.toJwt();
    res.json({ token: jwt, wsUrl: config.livekit.wsUrl });
  } catch (err) {
    logger.error({ err }, 'Failed to generate LiveKit token');
    res.status(500).json({ error: 'Failed to generate call token' });
  }
}

async function createRoom(req, res) {
  const { roomName, emptyTimeout = 300, maxParticipants = 50 } = req.body;
  if (!roomName) return res.status(400).json({ error: 'roomName is required' });

  try {
    const room = await roomService().createRoom({
      name: roomName,
      emptyTimeout,
      maxParticipants,
    });
    res.json({ room });
  } catch (err) {
    logger.error({ err }, 'Failed to create LiveKit room');
    res.status(500).json({ error: 'Failed to create room' });
  }
}

async function listRooms(req, res) {
  try {
    const rooms = await roomService().listRooms();
    res.json({ rooms });
  } catch (err) {
    logger.error({ err }, 'Failed to list LiveKit rooms');
    res.status(500).json({ error: 'Failed to list rooms' });
  }
}

async function deleteRoom(req, res) {
  const { roomName } = req.params;
  try {
    await roomService().deleteRoom(roomName);
    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, 'Failed to delete LiveKit room');
    res.status(500).json({ error: 'Failed to delete room' });
  }
}

module.exports = { createToken, createRoom, listRooms, deleteRoom };
