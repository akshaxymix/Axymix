const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config');

// ── Auth helpers ──────────────────────────────────────────────────────────────

async function authenticateSocket(socket) {
  const { chatToken, jwt: jwtToken } = socket.handshake.auth || {};

  if (jwtToken) {
    try {
      const decoded = jwt.verify(jwtToken, config.jwt.secret);

      const sessionResult = await db.query(`
        SELECT c.id, c.first_name, c.last_name, c.email, c.status
        FROM service_sessions ss
        JOIN customers c ON ss.customer_id = c.id
        WHERE ss.session_token = $1 AND ss.expires_at > NOW()
      `, [jwtToken]);

      if (sessionResult.rows.length === 0) return null;

      const customer = sessionResult.rows[0];
      if (customer.status !== 'active') return null;

      return {
        type: decoded.axymixRole ? 'staff' : 'customer',
        customerId: customer.id,
        name: `${customer.first_name} ${customer.last_name}`,
        email: customer.email,
        axymixRole: decoded.axymixRole || null,
      };
    } catch {
      return null;
    }
  }

  if (chatToken) {
    const result = await db.query(
      `SELECT email, name FROM email_verifications
       WHERE chat_token = $1 AND verified_at IS NOT NULL AND expires_at > NOW()
       LIMIT 1`,
      [chatToken]
    );
    if (result.rows.length === 0) return null;
    return { type: 'visitor', email: result.rows[0].email, name: result.rows[0].name };
  }

  return null;
}

// ── Socket event handlers ─────────────────────────────────────────────────────

function initChatSocket(io) {
  io.use(async (socket, next) => {
    try {
      const identity = await authenticateSocket(socket);
      if (!identity) return next(new Error('Unauthorized'));
      socket.data = identity;
      next();
    } catch (err) {
      next(new Error('Auth failed'));
    }
  });

  io.on('connection', (socket) => {
    const { type, name, email, customerId, axymixRole } = socket.data;
    console.log(`[chat] connected — type=${type} name=${name}`);

    // Staff automatically join the admin room to receive all conversation events
    if (type === 'staff') {
      socket.join('admin_room');
    }

    // ── start_chat ────────────────────────────────────────────────────────────
    // Visitor or customer initiates a chat. Creates a conversation row and
    // joins the conversation room.
    socket.on('start_chat', async () => {
      if (socket.data.conversationId) return; // already started

      try {
        const result = await db.query(`
          INSERT INTO chat_conversations (visitor_name, visitor_email, customer_id, status)
          VALUES ($1, $2, $3, 'waiting')
          RETURNING *
        `, [name, email, customerId || null]);

        const conversation = result.rows[0];
        socket.data.conversationId = conversation.id;
        socket.join(`conv:${conversation.id}`);

        socket.emit('chat_ready', { conversation });
        io.to('admin_room').emit('new_conversation', conversation);
      } catch (err) {
        console.error('[chat] start_chat error:', err);
        socket.emit('error', { message: 'Failed to start conversation' });
      }
    });

    // ── send_message (visitor / customer) ─────────────────────────────────────
    socket.on('send_message', async ({ content }) => {
      const conversationId = socket.data.conversationId;
      if (!conversationId || !content?.trim()) return;

      try {
        const senderType = type === 'customer' ? 'customer' : 'visitor';
        const result = await db.query(`
          INSERT INTO chat_messages (conversation_id, sender_type, sender_id, sender_name, content)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *
        `, [conversationId, senderType, customerId || null, name, content.trim()]);

        const message = result.rows[0];
        io.to(`conv:${conversationId}`).emit('message', message);
        io.to('admin_room').emit('message', { ...message, conversationId });
      } catch (err) {
        console.error('[chat] send_message error:', err);
      }
    });

    // ── typing (visitor / customer) ────────────────────────────────────────────
    socket.on('typing', ({ isTyping }) => {
      const conversationId = socket.data.conversationId;
      if (!conversationId) return;
      socket.to(`conv:${conversationId}`).emit('typing_status', { senderName: name, isTyping });
      io.to('admin_room').emit('typing_status', { conversationId, senderName: name, isTyping });
    });

    // ── Staff events ──────────────────────────────────────────────────────────

    // Staff joins a specific conversation room (assigns themselves)
    socket.on('join_conversation', async ({ conversationId }) => {
      if (type !== 'staff') return;

      try {
        const result = await db.query(`
          UPDATE chat_conversations
          SET status = 'active', assigned_to = $1, updated_at = NOW()
          WHERE id = $2 AND status != 'closed'
          RETURNING *
        `, [customerId, conversationId]);

        if (result.rows.length === 0) return;

        const conversation = result.rows[0];
        socket.join(`conv:${conversationId}`);
        socket.data.activeConversationId = conversationId;

        io.to(`conv:${conversationId}`).emit('conversation_updated', conversation);
        io.to('admin_room').emit('conversation_updated', conversation);

        // Send message history to the joining staff member
        const messages = await db.query(
          `SELECT * FROM chat_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
          [conversationId]
        );
        socket.emit('conversation_history', { conversationId, messages: messages.rows });
      } catch (err) {
        console.error('[chat] join_conversation error:', err);
      }
    });

    // Staff sends a message to a conversation
    socket.on('staff_send_message', async ({ conversationId, content }) => {
      if (type !== 'staff' || !conversationId || !content?.trim()) return;

      try {
        const result = await db.query(`
          INSERT INTO chat_messages (conversation_id, sender_type, sender_id, sender_name, content)
          VALUES ($1, 'staff', $2, $3, $4)
          RETURNING *
        `, [conversationId, customerId, name, content.trim()]);

        const message = result.rows[0];
        io.to(`conv:${conversationId}`).emit('message', message);
        io.to('admin_room').emit('message', { ...message, conversationId });
      } catch (err) {
        console.error('[chat] staff_send_message error:', err);
      }
    });

    // Staff typing indicator
    socket.on('staff_typing', ({ conversationId, isTyping }) => {
      if (type !== 'staff' || !conversationId) return;
      socket.to(`conv:${conversationId}`).emit('typing_status', { senderName: name, isTyping });
    });

    // Staff closes a conversation
    socket.on('close_conversation', async ({ conversationId }) => {
      if (type !== 'staff' || !conversationId) return;

      try {
        const result = await db.query(`
          UPDATE chat_conversations
          SET status = 'closed', closed_at = NOW(), updated_at = NOW()
          WHERE id = $1
          RETURNING *
        `, [conversationId]);

        if (result.rows.length === 0) return;

        const conversation = result.rows[0];
        io.to(`conv:${conversationId}`).emit('conversation_updated', conversation);
        io.to('admin_room').emit('conversation_updated', conversation);
      } catch (err) {
        console.error('[chat] close_conversation error:', err);
      }
    });

    socket.on('disconnect', () => {
      console.log(`[chat] disconnected — type=${type} name=${name}`);
    });
  });
}

module.exports = { initChatSocket };
