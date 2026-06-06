const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');
const logger = require('../utils/logger');

async function authenticateStaffSocket(socket) {
  const { jwt: jwtToken } = socket.handshake.auth || {};
  if (!jwtToken) return null;

  try {
    const decoded = jwt.verify(jwtToken, config.jwt.secret);
    if (!decoded.axymixRole) return null;

    const sessionResult = await db.query(`
      SELECT c.id, c.first_name, c.last_name, c.email
      FROM service_sessions ss
      JOIN customers c ON ss.customer_id = c.id
      WHERE ss.session_token = $1 AND ss.expires_at > NOW()
    `, [jwtToken]);

    if (sessionResult.rows.length === 0) return null;
    const c = sessionResult.rows[0];
    return {
      id: c.id,
      name: `${c.first_name} ${c.last_name}`.trim() || c.email,
      email: c.email,
    };
  } catch {
    return null;
  }
}

// staffId → Set<socketId>  (module-level so it persists across reconnects)
const onlineStaff = new Map();

function initStaffChatSocket(namespace) {
  namespace.use(async (socket, next) => {
    try {
      const staff = await authenticateStaffSocket(socket);
      if (!staff) return next(new Error('Unauthorized'));
      socket.data = staff;
      next();
    } catch {
      next(new Error('Auth failed'));
    }
  });

  namespace.on('connection', async (socket) => {
    const staff = socket.data;
    logger.info(`[staff-chat] connected: ${staff.name}`);

    // ── Presence: mark online ─────────────────────────────────────────────────
    if (!onlineStaff.has(staff.id)) onlineStaff.set(staff.id, new Set());
    onlineStaff.get(staff.id).add(socket.id);

    // Tell everyone else this staff just came online (only on first socket)
    if (onlineStaff.get(staff.id).size === 1) {
      socket.broadcast.emit('staff_online', { staffId: staff.id });
    }

    // Send the full online list to the connecting socket
    socket.emit('staff_online_list', { staffIds: [...onlineStaff.keys()] });

    // Auto-join all channel rooms this staff member belongs to
    try {
      const channels = await db.query(
        `SELECT channel_id FROM staff_channel_members WHERE staff_id = $1`,
        [staff.id]
      );
      for (const row of channels.rows) {
        socket.join(`ch:${row.channel_id}`);
      }
      socket.join(`staff:${staff.id}`);
    } catch (err) {
      logger.error('[staff-chat] auto-join error:', err.message);
    }

    // ── Send message ──────────────────────────────────────────────────────────
    socket.on('staff_send_message', async ({ channelId, content }) => {
      if (!channelId || !content?.trim()) return;
      try {
        const member = await db.query(
          `SELECT 1 FROM staff_channel_members WHERE channel_id = $1 AND staff_id = $2`,
          [channelId, staff.id]
        );
        if (member.rows.length === 0) return;

        const result = await db.query(
          `INSERT INTO staff_messages (channel_id, sender_id, sender_name, content, message_type)
           VALUES ($1, $2, $3, $4, 'text') RETURNING *`,
          [channelId, staff.id, staff.name, content.trim()]
        );
        namespace.to(`ch:${channelId}`).emit('staff_message', { ...result.rows[0], files: [] });
      } catch (err) {
        logger.error('[staff-chat] send_message error:', err.message);
      }
    });

    // ── Typing indicator ──────────────────────────────────────────────────────
    socket.on('staff_typing', ({ channelId, isTyping }) => {
      if (!channelId) return;
      socket.to(`ch:${channelId}`).emit('staff_typing_status', {
        channelId, staffId: staff.id, staffName: staff.name, isTyping,
      });
    });

    // ── Edit message ──────────────────────────────────────────────────────────
    socket.on('staff_edit_message', async ({ messageId, content }) => {
      if (!messageId || !content?.trim()) return;
      try {
        const result = await db.query(
          `UPDATE staff_messages SET content = $1, edited_at = NOW()
           WHERE id = $2 AND sender_id = $3 AND deleted_at IS NULL RETURNING *`,
          [content.trim(), messageId, staff.id]
        );
        if (result.rows.length === 0) return;
        namespace.to(`ch:${result.rows[0].channel_id}`).emit('staff_message_edited', result.rows[0]);
      } catch (err) {
        logger.error('[staff-chat] edit_message error:', err.message);
      }
    });

    // ── Delete message ────────────────────────────────────────────────────────
    socket.on('staff_delete_message', async ({ messageId }) => {
      if (!messageId) return;
      try {
        const result = await db.query(
          `UPDATE staff_messages SET deleted_at = NOW()
           WHERE id = $1 AND sender_id = $2 RETURNING channel_id, id`,
          [messageId, staff.id]
        );
        if (result.rows.length === 0) return;
        const { channel_id, id } = result.rows[0];
        namespace.to(`ch:${channel_id}`).emit('staff_message_deleted', { messageId: id, channelId: channel_id });
      } catch (err) {
        logger.error('[staff-chat] delete_message error:', err.message);
      }
    });

    // ── Join channel room (when user joins a new channel via HTTP then connects) ─
    socket.on('staff_join_channel', ({ channelId }) => {
      if (channelId) socket.join(`ch:${channelId}`);
    });

    // ── Leave channel room ────────────────────────────────────────────────────
    socket.on('staff_leave_channel', ({ channelId }) => {
      if (channelId) socket.leave(`ch:${channelId}`);
    });

    // ── Call signaling ────────────────────────────────────────────────────────
    socket.on('call_invite', ({ targetStaffId, roomName, callType }) => {
      logger.info(`[call] ${staff.name} → staff:${targetStaffId} (${callType}, room: ${roomName})`);
      namespace.to(`staff:${targetStaffId}`).emit('call_incoming', {
        roomName,
        callType: callType || 'video',
        from: { id: staff.id, name: staff.name },
      });
    });

    socket.on('call_accepted', ({ targetStaffId, roomName }) => {
      namespace.to(`staff:${targetStaffId}`).emit('call_accepted', { roomName, by: staff.name });
    });

    socket.on('call_rejected', ({ targetStaffId, roomName }) => {
      namespace.to(`staff:${targetStaffId}`).emit('call_rejected', { roomName, by: staff.name });
    });

    socket.on('call_ended', ({ targetStaffId, roomName }) => {
      namespace.to(`staff:${targetStaffId}`).emit('call_ended', { roomName, by: staff.name });
    });

    socket.on('disconnect', () => {
      logger.info(`[staff-chat] disconnected: ${staff.name}`);
      const sockets = onlineStaff.get(staff.id);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineStaff.delete(staff.id);
          namespace.emit('staff_offline', { staffId: staff.id });
        }
      }
    });
  });
}

module.exports = { initStaffChatSocket };
