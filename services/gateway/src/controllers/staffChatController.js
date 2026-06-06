const db = require('../db');

// ── List channels: mine + available public ones ───────────────────────────────
const listChannels = async (req, res, next) => {
  try {
    const staffId = req.customer.id;

    const [myChannels, availableChannels] = await Promise.all([
      db.query(`
        SELECT sc.*,
          scm.role AS my_role,
          scm.last_read_at,
          (SELECT COUNT(*) FROM staff_messages sm
           WHERE sm.channel_id = sc.id AND sm.deleted_at IS NULL
           AND (scm.last_read_at IS NULL OR sm.created_at > scm.last_read_at)
          ) AS unread_count,
          (SELECT row_to_json(sub) FROM (
            SELECT sm.id, sm.content, sm.sender_name, sm.created_at, sm.message_type
            FROM staff_messages sm
            WHERE sm.channel_id = sc.id AND sm.deleted_at IS NULL
            ORDER BY sm.created_at DESC LIMIT 1
          ) sub) AS last_message,
          (SELECT COUNT(*) FROM staff_channel_members WHERE channel_id = sc.id) AS member_count
        FROM staff_channels sc
        JOIN staff_channel_members scm ON scm.channel_id = sc.id AND scm.staff_id = $1
        ORDER BY sc.channel_type DESC, sc.is_default DESC, sc.name
      `, [staffId]),

      db.query(`
        SELECT sc.id, sc.name, sc.description, sc.channel_type, sc.is_default,
          (SELECT COUNT(*) FROM staff_channel_members WHERE channel_id = sc.id) AS member_count
        FROM staff_channels sc
        WHERE sc.channel_type = 'public'
          AND NOT EXISTS (
            SELECT 1 FROM staff_channel_members
            WHERE channel_id = sc.id AND staff_id = $1
          )
        ORDER BY sc.name
      `, [staffId]),
    ]);

    res.json({ myChannels: myChannels.rows, availableChannels: availableChannels.rows });
  } catch (err) { next(err); }
};

// ── Create channel ────────────────────────────────────────────────────────────
const createChannel = async (req, res, next) => {
  try {
    const { name, description, channel_type = 'public', members = [] } = req.body;
    const creatorId = req.customer.id;

    const result = await db.query(
      `INSERT INTO staff_channels (name, description, channel_type, created_by)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, description || null, channel_type, creatorId]
    );
    const channel = result.rows[0];

    await db.query(
      `INSERT INTO staff_channel_members (channel_id, staff_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`,
      [channel.id, creatorId]
    );

    for (const memberId of members) {
      if (memberId !== creatorId) {
        await db.query(
          `INSERT INTO staff_channel_members (channel_id, staff_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
          [channel.id, memberId]
        );
      }
    }

    res.status(201).json(channel);
  } catch (err) { next(err); }
};

// ── Get channel info + members ────────────────────────────────────────────────
const getChannel = async (req, res, next) => {
  try {
    const { channelId } = req.params;
    const staffId = req.customer.id;

    const [channelResult, membersResult] = await Promise.all([
      db.query(`
        SELECT sc.* FROM staff_channels sc
        JOIN staff_channel_members scm ON scm.channel_id = sc.id AND scm.staff_id = $2
        WHERE sc.id = $1
      `, [channelId, staffId]),
      db.query(`
        SELECT scm.staff_id, scm.role, scm.joined_at,
          COALESCE(c.first_name || ' ' || c.last_name, c.email) AS name, c.email
        FROM staff_channel_members scm
        JOIN customers c ON c.id = scm.staff_id
        WHERE scm.channel_id = $1
        ORDER BY c.first_name
      `, [channelId]),
    ]);

    if (channelResult.rows.length === 0) return res.status(403).json({ error: 'Not a member or channel not found' });
    res.json({ channel: channelResult.rows[0], members: membersResult.rows });
  } catch (err) { next(err); }
};

// ── Join public channel ───────────────────────────────────────────────────────
const joinChannel = async (req, res, next) => {
  try {
    const { channelId } = req.params;
    const staffId = req.customer.id;

    const channel = await db.query(`SELECT * FROM staff_channels WHERE id = $1`, [channelId]);
    if (channel.rows.length === 0) return res.status(404).json({ error: 'Channel not found' });
    if (channel.rows[0].channel_type === 'direct') return res.status(400).json({ error: 'Cannot join a direct channel' });
    if (channel.rows[0].channel_type === 'private') return res.status(403).json({ error: 'Invite required for private channels' });

    await db.query(
      `INSERT INTO staff_channel_members (channel_id, staff_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
      [channelId, staffId]
    );
    res.json({ success: true, channel: channel.rows[0] });
  } catch (err) { next(err); }
};

// ── Leave channel ─────────────────────────────────────────────────────────────
const leaveChannel = async (req, res, next) => {
  try {
    const { channelId } = req.params;
    const staffId = req.customer.id;

    const channel = await db.query(`SELECT * FROM staff_channels WHERE id = $1`, [channelId]);
    if (channel.rows[0]?.is_default) return res.status(400).json({ error: 'Cannot leave a default channel' });

    await db.query(`DELETE FROM staff_channel_members WHERE channel_id = $1 AND staff_id = $2`, [channelId, staffId]);
    res.json({ success: true });
  } catch (err) { next(err); }
};

// ── Get or create DM channel between two staff ────────────────────────────────
const getOrCreateDm = async (req, res, next) => {
  try {
    const { targetStaffId } = req.body;
    const myId = req.customer.id;

    if (targetStaffId === myId) return res.status(400).json({ error: 'Cannot DM yourself' });

    const existing = await db.query(`
      SELECT sc.* FROM staff_channels sc
      WHERE sc.channel_type = 'direct'
        AND EXISTS (SELECT 1 FROM staff_channel_members WHERE channel_id = sc.id AND staff_id = $1)
        AND EXISTS (SELECT 1 FROM staff_channel_members WHERE channel_id = sc.id AND staff_id = $2)
        AND (SELECT COUNT(*) FROM staff_channel_members WHERE channel_id = sc.id) = 2
      LIMIT 1
    `, [myId, targetStaffId]);

    if (existing.rows.length > 0) return res.json(existing.rows[0]);

    const targetResult = await db.query(
      `SELECT first_name, last_name, email FROM customers WHERE id = $1`, [targetStaffId]
    );
    if (targetResult.rows.length === 0) return res.status(404).json({ error: 'Staff member not found' });

    const result = await db.query(
      `INSERT INTO staff_channels (name, channel_type, created_by) VALUES ($1, 'direct', $2) RETURNING *`,
      [`dm:${myId}:${targetStaffId}`, myId]
    );
    const channel = result.rows[0];

    await db.query(
      `INSERT INTO staff_channel_members (channel_id, staff_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'owner')`,
      [channel.id, myId, targetStaffId]
    );

    const t = targetResult.rows[0];
    res.status(201).json({ ...channel, targetName: `${t.first_name} ${t.last_name}`.trim() || t.email });
  } catch (err) { next(err); }
};

// ── Get messages (paginated, newest first then reversed) ─────────────────────
const getMessages = async (req, res, next) => {
  try {
    const { channelId } = req.params;
    const { before, limit = 50 } = req.query;
    const staffId = req.customer.id;

    const member = await db.query(
      `SELECT 1 FROM staff_channel_members WHERE channel_id = $1 AND staff_id = $2`,
      [channelId, staffId]
    );
    if (member.rows.length === 0) return res.status(403).json({ error: 'Not a member of this channel' });

    const params = [channelId, parseInt(limit)];
    let beforeClause = '';
    if (before) {
      params.push(before);
      beforeClause = `AND sm.created_at < $${params.length}`;
    }

    const result = await db.query(`
      SELECT sm.*,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', smf.id, 'original_name', smf.original_name,
            'file_size', smf.file_size, 'mime_type', smf.mime_type
          )) FROM staff_message_files smf WHERE smf.message_id = sm.id
        ), '[]') AS files
      FROM staff_messages sm
      WHERE sm.channel_id = $1 AND sm.deleted_at IS NULL ${beforeClause}
      ORDER BY sm.created_at DESC
      LIMIT $2
    `, params);

    res.json(result.rows.reverse());
  } catch (err) { next(err); }
};

// ── Mark channel read ─────────────────────────────────────────────────────────
const markRead = async (req, res, next) => {
  try {
    const { channelId } = req.params;
    await db.query(
      `UPDATE staff_channel_members SET last_read_at = NOW() WHERE channel_id = $1 AND staff_id = $2`,
      [channelId, req.customer.id]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
};

// ── Invite staff to private channel ──────────────────────────────────────────
const inviteToChannel = async (req, res, next) => {
  try {
    const { channelId } = req.params;
    const { staffIds = [] } = req.body;

    for (const staffId of staffIds) {
      await db.query(
        `INSERT INTO staff_channel_members (channel_id, staff_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
        [channelId, staffId]
      );
    }
    res.json({ success: true });
  } catch (err) { next(err); }
};

module.exports = {
  listChannels, createChannel, getChannel,
  joinChannel, leaveChannel,
  getOrCreateDm,
  getMessages, markRead,
  inviteToChannel,
};
