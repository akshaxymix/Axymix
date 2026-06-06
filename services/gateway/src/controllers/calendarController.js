const { AccessToken, RoomServiceClient } = require('livekit-server-sdk');
const db = require('../db');
const config = require('../config');
const emailService = require('../emails');

// ── Helpers ───────────────────────────────────────────────────────────────────

const fetchEventWithAttendees = async (id) => {
  const result = await db.query(`
    SELECT ce.*,
           c.first_name || ' ' || c.last_name AS created_by_name,
           COALESCE(
             json_agg(
               json_build_object(
                 'staffId', cea.staff_id,
                 'name', c2.first_name || ' ' || c2.last_name,
                 'status', cea.status
               )
             ) FILTER (WHERE cea.staff_id IS NOT NULL),
             '[]'
           ) AS attendees
    FROM calendar_events ce
    JOIN customers c ON ce.created_by = c.id
    LEFT JOIN calendar_event_attendees cea ON cea.event_id = ce.id
    LEFT JOIN customers c2 ON c2.id = cea.staff_id
    WHERE ce.id = $1
    GROUP BY ce.id, c.first_name, c.last_name
  `, [id]);
  return result.rows[0] || null;
};

// ── Controllers ───────────────────────────────────────────────────────────────

const getEvents = async (req, res) => {
  const { start, end } = req.query;
  const staffId = req.customer.customerId;

  try {
    const result = await db.query(`
      SELECT ce.*,
             c.first_name || ' ' || c.last_name AS created_by_name,
             COALESCE(
               json_agg(
                 json_build_object(
                   'staffId', cea.staff_id,
                   'name', c2.first_name || ' ' || c2.last_name,
                   'status', cea.status
                 )
               ) FILTER (WHERE cea.staff_id IS NOT NULL),
               '[]'
             ) AS attendees
      FROM calendar_events ce
      JOIN customers c ON ce.created_by = c.id
      LEFT JOIN calendar_event_attendees cea ON cea.event_id = ce.id
      LEFT JOIN customers c2 ON c2.id = cea.staff_id
      WHERE (
        ce.created_by = $1
        OR EXISTS (
          SELECT 1 FROM calendar_event_attendees a
          WHERE a.event_id = ce.id AND a.staff_id = $1
        )
      )
      AND ($2::timestamptz IS NULL OR ce.end_at >= $2::timestamptz)
      AND ($3::timestamptz IS NULL OR ce.start_at <= $3::timestamptz)
      GROUP BY ce.id, c.first_name, c.last_name
      ORDER BY ce.start_at ASC
    `, [staffId, start || null, end || null]);

    res.json({ events: result.rows });
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
};

const createEvent = async (req, res) => {
  const { title, description, eventType, startAt, endAt, attendeeIds, demoRequestId } = req.body;
  const staffId = req.customer.customerId;

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const result = await client.query(`
      INSERT INTO calendar_events (title, description, event_type, start_at, end_at, created_by, demo_request_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [title, description, eventType, startAt, endAt, staffId, demoRequestId || null]);

    const event = result.rows[0];

    const ids = attendeeIds || [];
    for (const aId of ids) {
      await client.query(`
        INSERT INTO calendar_event_attendees (event_id, staff_id)
        VALUES ($1, $2)
        ON CONFLICT (event_id, staff_id) DO NOTHING
      `, [event.id, aId]);
    }

    await client.query('COMMIT');

    const full = await fetchEventWithAttendees(event.id);
    res.status(201).json({ event: full });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create event error:', error);
    res.status(500).json({ error: 'Failed to create event' });
  } finally {
    client.release();
  }
};

const updateEvent = async (req, res) => {
  const { id } = req.params;
  const { title, description, startAt, endAt, attendeeIds } = req.body;
  const staffId = req.customer.customerId;

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT id, created_by FROM calendar_events WHERE id = $1', [id]
    );
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Event not found' });
    }
    if (existing.rows[0].created_by !== staffId) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Only the event creator can edit it' });
    }

    const fields = [];
    const values = [];
    let i = 1;
    if (title !== undefined) { fields.push(`title = $${i++}`); values.push(title); }
    if (description !== undefined) { fields.push(`description = $${i++}`); values.push(description); }
    if (startAt !== undefined) { fields.push(`start_at = $${i++}`); values.push(startAt); }
    if (endAt !== undefined) { fields.push(`end_at = $${i++}`); values.push(endAt); }

    if (fields.length > 0) {
      values.push(id);
      await client.query(
        `UPDATE calendar_events SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${i}`,
        values
      );
    }

    if (attendeeIds !== undefined) {
      await client.query('DELETE FROM calendar_event_attendees WHERE event_id = $1', [id]);
      for (const aId of attendeeIds) {
        await client.query(`
          INSERT INTO calendar_event_attendees (event_id, staff_id) VALUES ($1, $2)
          ON CONFLICT (event_id, staff_id) DO NOTHING
        `, [id, aId]);
      }
    }

    await client.query('COMMIT');

    const full = await fetchEventWithAttendees(id);
    res.json({ event: full });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update event error:', error);
    res.status(500).json({ error: 'Failed to update event' });
  } finally {
    client.release();
  }
};

const deleteEvent = async (req, res) => {
  const { id } = req.params;
  const staffId = req.customer.customerId;

  try {
    const result = await db.query(
      'DELETE FROM calendar_events WHERE id = $1 AND created_by = $2 RETURNING id',
      [id, staffId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found or permission denied' });
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({ error: 'Failed to delete event' });
  }
};

const respondToEvent = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const staffId = req.customer.customerId;

  try {
    const result = await db.query(`
      UPDATE calendar_event_attendees
      SET status = $1, responded_at = NOW()
      WHERE event_id = $2 AND staff_id = $3
      RETURNING *
    `, [status, id, staffId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Invite not found' });
    }
    res.json({ attendee: result.rows[0] });
  } catch (error) {
    console.error('Respond to event error:', error);
    res.status(500).json({ error: 'Failed to respond to event' });
  }
};

const getAvailability = async (req, res) => {
  const { staffIds, start, end } = req.query;

  try {
    const ids = staffIds ? staffIds.split(',').filter(Boolean) : [];
    if (ids.length === 0) return res.json({ busySlots: [] });

    const result = await db.query(`
      SELECT ce.start_at, ce.end_at, ce.created_by AS staff_id
      FROM calendar_events ce
      WHERE ce.created_by = ANY($1::uuid[])
        AND ce.start_at < $3::timestamptz
        AND ce.end_at > $2::timestamptz
      UNION
      SELECT ce.start_at, ce.end_at, cea.staff_id
      FROM calendar_events ce
      JOIN calendar_event_attendees cea ON ce.id = cea.event_id
      WHERE cea.staff_id = ANY($1::uuid[])
        AND ce.start_at < $3::timestamptz
        AND ce.end_at > $2::timestamptz
    `, [ids, start, end]);

    res.json({ busySlots: result.rows });
  } catch (error) {
    console.error('Get availability error:', error);
    res.status(500).json({ error: 'Failed to fetch availability' });
  }
};

const startMeeting = async (req, res) => {
  const { id } = req.params;
  const staffId = req.customer.customerId;

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const eventResult = await client.query(`
      SELECT ce.*, s.first_name || ' ' || s.last_name AS created_by_name
      FROM calendar_events ce
      LEFT JOIN axymix_staff s ON ce.created_by = s.id
      WHERE ce.id = $1
    `, [id]);

    if (eventResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Event not found' });
    }

    const event = eventResult.rows[0];
    let roomName = event.livekit_room_name;

    if (!event.livekit_room_created) {
      roomName = `meeting-${id}`;
      try {
        const svc = new RoomServiceClient(config.livekit.apiUrl, config.livekit.apiKey, config.livekit.apiSecret);
        await svc.createRoom({ name: roomName, emptyTimeout: 3600, maxParticipants: 20 });
      } catch (livekitErr) {
        console.warn('LiveKit room pre-creation failed (will be created on first join):', livekitErr.message);
      }

      await client.query(`
        UPDATE calendar_events
        SET livekit_room_name = $1, livekit_room_created = true, updated_at = NOW()
        WHERE id = $2
      `, [roomName, id]);
    }

    const token = new AccessToken(config.livekit.apiKey, config.livekit.apiSecret, {
      identity: staffId,
      name: event.created_by_name || req.customer.email,
      ttl: '4h',
    });
    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    const jwt = await token.toJwt();

    await client.query('COMMIT');

    // Email attendees with join link (non-blocking)
    const attendeesResult = await db.query(`
      SELECT s.email, s.first_name
      FROM calendar_event_attendees cea
      JOIN axymix_staff s ON cea.staff_id = s.id
      WHERE cea.event_id = $1
    `, [id]);

    const joinUrl = `${config.server.frontendUrls[0]}/meeting/${roomName}`;
    attendeesResult.rows.forEach(a => {
      emailService.sendMeetingInvite(a.email, a.first_name, event.title, joinUrl).catch(err =>
        console.error('Meeting invite email failed:', err.message)
      );
    });

    res.json({ token: jwt, wsUrl: config.livekit.wsUrl, roomName, joinUrl });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Start meeting error:', error);
    res.status(500).json({ error: 'Failed to start meeting' });
  } finally {
    client.release();
  }
};

// Public join — visitor clicks email link, provides name, gets a token
const joinMeeting = async (req, res) => {
  const { roomName } = req.params;
  const { participantName } = req.body;

  if (!participantName?.trim()) {
    return res.status(400).json({ error: 'participantName is required' });
  }

  try {
    const token = new AccessToken(config.livekit.apiKey, config.livekit.apiSecret, {
      identity: `guest-${Date.now()}`,
      name: participantName.trim(),
      ttl: '4h',
    });
    token.addGrant({ room: roomName, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
    const jwt = await token.toJwt();

    res.json({ token: jwt, wsUrl: config.livekit.wsUrl, roomName });
  } catch (error) {
    console.error('Join meeting error:', error);
    res.status(500).json({ error: 'Failed to join meeting' });
  }
};

module.exports = {
  getEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  respondToEvent,
  getAvailability,
  startMeeting,
  joinMeeting,
};
