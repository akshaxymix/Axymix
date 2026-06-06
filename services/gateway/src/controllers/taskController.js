const db = require('../db');
const path = require('path');
const fs = require('fs');

const getActorName = (req) =>
  `${req.customer.first_name || ''} ${req.customer.last_name || ''}`.trim() || req.customer.email;

const logActivity = (taskId, actorId, actorName, action, oldValue, newValue, details = {}) =>
  db.query(
    `INSERT INTO task_activity (task_id, actor_id, actor_name, action, old_value, new_value, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [taskId, actorId, actorName, action, oldValue?.toString() ?? null, newValue?.toString() ?? null, JSON.stringify(details)]
  ).catch(err => console.error('[task] activity log failed:', err.message));

// ── List tasks ────────────────────────────────────────────────────────────────
const listTasks = async (req, res, next) => {
  try {
    const { status, task_type, priority, assignee, reporter, search, mine, page = 1, limit = 100 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const where = [];
    const params = [];

    if (status) { params.push(status); where.push(`st.status = $${params.length}`); }
    if (task_type) { params.push(task_type); where.push(`st.task_type = $${params.length}`); }
    if (priority) { params.push(priority); where.push(`st.priority = $${params.length}`); }
    if (reporter) { params.push(reporter); where.push(`st.reporter_id = $${params.length}`); }
    if (assignee || mine === 'true') {
      const id = mine === 'true' ? req.customer.id : assignee;
      params.push(id);
      where.push(`EXISTS (SELECT 1 FROM task_assignees ta2 WHERE ta2.task_id = st.id AND ta2.staff_id = $${params.length})`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(st.title ILIKE $${params.length} OR st.description ILIKE $${params.length})`);
    }

    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [tasksResult, countResult] = await Promise.all([
      db.query(`
        SELECT st.*,
          COALESCE(json_agg(DISTINCT jsonb_build_object(
            'id', ta.staff_id,
            'name', COALESCE(c_a.first_name || ' ' || c_a.last_name, c_a.email)
          )) FILTER (WHERE ta.staff_id IS NOT NULL), '[]') AS assignees,
          (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = st.id AND tc.deleted_at IS NULL) AS comment_count,
          (SELECT COUNT(*) FROM task_files tf WHERE tf.task_id = st.id) AS file_count
        FROM staff_tasks st
        LEFT JOIN task_assignees ta ON ta.task_id = st.id
        LEFT JOIN customers c_a ON c_a.id = ta.staff_id
        ${whereClause}
        GROUP BY st.id
        ORDER BY
          CASE st.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 END,
          st.updated_at DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `, [...params, parseInt(limit), offset]),
      db.query(`SELECT COUNT(*) AS total FROM staff_tasks st ${whereClause}`, params),
    ]);

    res.json({
      tasks: tasksResult.rows,
      total: parseInt(countResult.rows[0].total),
      page: parseInt(page),
      pages: Math.ceil(parseInt(countResult.rows[0].total) / parseInt(limit)),
    });
  } catch (err) { next(err); }
};

// ── Create task ───────────────────────────────────────────────────────────────
const createTask = async (req, res, next) => {
  try {
    const { title, description, task_type = 'task', priority = 'medium', due_date, tags = [], estimated_hours, assignees = [] } = req.body;
    const actor = req.customer;
    const name = getActorName(req);

    const result = await db.query(
      `INSERT INTO staff_tasks (title, description, task_type, priority, due_date, tags, estimated_hours, reporter_id, reporter_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [title, description || null, task_type, priority, due_date || null, tags, estimated_hours || null, actor.id, name]
    );
    const task = result.rows[0];

    if (assignees.length > 0) {
      for (const staffId of assignees) {
        await db.query(
          `INSERT INTO task_assignees (task_id, staff_id, assigned_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [task.id, staffId, actor.id]
        );
      }
    }

    await db.query(
      `INSERT INTO task_watchers (task_id, staff_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [task.id, actor.id]
    );

    await logActivity(task.id, actor.id, name, 'created', null, null, { title, task_type, priority });

    res.status(201).json(task);
  } catch (err) { next(err); }
};

// ── Get single task ───────────────────────────────────────────────────────────
const getTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    const [taskResult, commentsResult, filesResult, activityResult, assigneesResult, watchersResult] = await Promise.all([
      db.query(`
        SELECT st.*,
          EXISTS (SELECT 1 FROM task_watchers tw WHERE tw.task_id = st.id AND tw.staff_id = $2) AS is_watching
        FROM staff_tasks st WHERE st.id = $1
      `, [taskId, req.customer.id]),

      db.query(`
        SELECT tc.*,
          COALESCE((
            SELECT json_agg(json_build_object(
              'id', tf.id, 'original_name', tf.original_name,
              'file_size', tf.file_size, 'mime_type', tf.mime_type
            )) FROM task_files tf WHERE tf.comment_id = tc.id
          ), '[]') AS files
        FROM task_comments tc
        WHERE tc.task_id = $1 AND tc.deleted_at IS NULL
        ORDER BY tc.created_at ASC
      `, [taskId]),

      db.query(`
        SELECT id, original_name, file_size, mime_type, uploader_name, created_at, comment_id
        FROM task_files WHERE task_id = $1 ORDER BY created_at ASC
      `, [taskId]),

      db.query(`SELECT * FROM task_activity WHERE task_id = $1 ORDER BY created_at ASC`, [taskId]),

      db.query(`
        SELECT ta.staff_id, COALESCE(c.first_name || ' ' || c.last_name, c.email) AS name, c.email
        FROM task_assignees ta JOIN customers c ON c.id = ta.staff_id
        WHERE ta.task_id = $1
      `, [taskId]),

      db.query(`
        SELECT tw.staff_id, COALESCE(c.first_name || ' ' || c.last_name, c.email) AS name
        FROM task_watchers tw JOIN customers c ON c.id = tw.staff_id
        WHERE tw.task_id = $1
      `, [taskId]),
    ]);

    if (taskResult.rows.length === 0) return res.status(404).json({ error: 'Task not found' });

    res.json({
      task: taskResult.rows[0],
      comments: commentsResult.rows,
      files: filesResult.rows,
      activity: activityResult.rows,
      assignees: assigneesResult.rows,
      watchers: watchersResult.rows,
    });
  } catch (err) { next(err); }
};

// ── Update task ───────────────────────────────────────────────────────────────
const updateTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const actor = req.customer;
    const name = getActorName(req);

    const taskResult = await db.query(`SELECT * FROM staff_tasks WHERE id = $1`, [taskId]);
    if (taskResult.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    const task = taskResult.rows[0];

    const updatable = ['title', 'description', 'task_type', 'priority', 'status', 'due_date', 'tags', 'estimated_hours', 'actual_hours'];
    const updates = [];
    const params = [];
    const activities = [];

    for (const field of updatable) {
      if (req.body[field] === undefined) continue;
      const oldVal = task[field];
      const newVal = req.body[field];
      if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue;
      params.push(newVal);
      updates.push(`${field} = $${params.length}`);
      activities.push({ action: `changed_${field}`, old: oldVal, new_val: newVal });
    }

    if (updates.length === 0) return res.json(task);

    params.push(taskId);
    const updated = await db.query(
      `UPDATE staff_tasks SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${params.length} RETURNING *`,
      params
    );

    for (const act of activities) {
      await logActivity(taskId, actor.id, name, act.action, act.old, act.new_val);
    }

    res.json(updated.rows[0]);
  } catch (err) { next(err); }
};

// ── Delete task ───────────────────────────────────────────────────────────────
const deleteTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const result = await db.query(`SELECT id FROM staff_tasks WHERE id = $1`, [taskId]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    await db.query(`DELETE FROM staff_tasks WHERE id = $1`, [taskId]);
    res.status(204).send();
  } catch (err) { next(err); }
};

// ── Update assignees ──────────────────────────────────────────────────────────
const updateAssignees = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { assignees = [] } = req.body;
    const actor = req.customer;
    const name = getActorName(req);

    const current = await db.query(`SELECT staff_id FROM task_assignees WHERE task_id = $1`, [taskId]);
    const currentIds = new Set(current.rows.map(r => r.staff_id));
    const newIds = new Set(assignees);

    for (const id of newIds) {
      if (!currentIds.has(id)) {
        await db.query(`INSERT INTO task_assignees (task_id, staff_id, assigned_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [taskId, id, actor.id]);
        await logActivity(taskId, actor.id, name, 'assignee_added', null, id);
      }
    }
    for (const id of currentIds) {
      if (!newIds.has(id)) {
        await db.query(`DELETE FROM task_assignees WHERE task_id = $1 AND staff_id = $2`, [taskId, id]);
        await logActivity(taskId, actor.id, name, 'assignee_removed', id, null);
      }
    }

    await db.query(`UPDATE staff_tasks SET updated_at = NOW() WHERE id = $1`, [taskId]);
    res.json({ success: true });
  } catch (err) { next(err); }
};

// ── Comments ──────────────────────────────────────────────────────────────────
const addComment = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { content } = req.body;
    const actor = req.customer;
    const name = getActorName(req);

    const result = await db.query(
      `INSERT INTO task_comments (task_id, author_id, author_name, content) VALUES ($1, $2, $3, $4) RETURNING *`,
      [taskId, actor.id, name, content]
    );
    await db.query(`UPDATE staff_tasks SET updated_at = NOW() WHERE id = $1`, [taskId]);
    await logActivity(taskId, actor.id, name, 'comment_added', null, null, { comment_id: result.rows[0].id });
    res.status(201).json(result.rows[0]);
  } catch (err) { next(err); }
};

const editComment = async (req, res, next) => {
  try {
    const { taskId, commentId } = req.params;
    const { content } = req.body;

    const result = await db.query(
      `UPDATE task_comments SET content = $1, edited_at = NOW()
       WHERE id = $2 AND task_id = $3 AND author_id = $4 AND deleted_at IS NULL RETURNING *`,
      [content, commentId, taskId, req.customer.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Comment not found or not yours' });
    res.json(result.rows[0]);
  } catch (err) { next(err); }
};

const deleteComment = async (req, res, next) => {
  try {
    const { taskId, commentId } = req.params;
    await db.query(
      `UPDATE task_comments SET deleted_at = NOW()
       WHERE id = $1 AND task_id = $2 AND author_id = $3 AND deleted_at IS NULL`,
      [commentId, taskId, req.customer.id]
    );
    res.status(204).send();
  } catch (err) { next(err); }
};

// ── Files ─────────────────────────────────────────────────────────────────────
const uploadFile = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { commentId } = req.body;
    const actor = req.customer;
    const name = getActorName(req);

    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const result = await db.query(
      `INSERT INTO task_files (task_id, comment_id, uploaded_by, uploader_name, original_name, stored_name, file_path, file_size, mime_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [taskId, commentId || null, actor.id, name, req.file.originalname, req.file.filename, req.file.path, req.file.size, req.file.mimetype]
    );

    await db.query(`UPDATE staff_tasks SET updated_at = NOW() WHERE id = $1`, [taskId]);
    await logActivity(taskId, actor.id, name, 'file_uploaded', null, req.file.originalname, { file_id: result.rows[0].id });
    res.status(201).json(result.rows[0]);
  } catch (err) { next(err); }
};

const deleteFile = async (req, res, next) => {
  try {
    const { taskId, fileId } = req.params;
    const result = await db.query(`SELECT * FROM task_files WHERE id = $1 AND task_id = $2`, [fileId, taskId]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'File not found' });

    await db.query(`DELETE FROM task_files WHERE id = $1`, [fileId]);
    try { fs.unlinkSync(result.rows[0].file_path); } catch {}
    res.status(204).send();
  } catch (err) { next(err); }
};

const downloadFile = async (req, res, next) => {
  try {
    const { taskId, fileId } = req.params;
    const result = await db.query(`SELECT * FROM task_files WHERE id = $1 AND task_id = $2`, [fileId, taskId]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'File not found' });

    const file = result.rows[0];
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.original_name)}"`);
    res.setHeader('Content-Type', file.mime_type);
    res.sendFile(path.resolve(file.file_path));
  } catch (err) { next(err); }
};

// ── Watch ─────────────────────────────────────────────────────────────────────
const toggleWatch = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { watching } = req.body;
    const staffId = req.customer.id;

    if (watching) {
      await db.query(`INSERT INTO task_watchers (task_id, staff_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [taskId, staffId]);
    } else {
      await db.query(`DELETE FROM task_watchers WHERE task_id = $1 AND staff_id = $2`, [taskId, staffId]);
    }
    res.json({ watching: !!watching });
  } catch (err) { next(err); }
};

// ── List all staff (for assignee dropdown) ────────────────────────────────────
const listStaffMembers = async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT ast.id AS staff_record_id, c.id AS customer_id, c.first_name, c.last_name, c.email, ar.display_name AS role
      FROM axymix_staff ast
      JOIN customers c ON c.id = ast.customer_id
      JOIN axymix_roles ar ON ar.id = ast.role_id
      WHERE ast.is_active = true
      ORDER BY c.first_name, c.last_name
    `);
    res.json(result.rows);
  } catch (err) { next(err); }
};

module.exports = {
  listTasks, createTask, getTask, updateTask, deleteTask,
  updateAssignees,
  addComment, editComment, deleteComment,
  uploadFile, deleteFile, downloadFile,
  toggleWatch,
  listStaffMembers,
};
