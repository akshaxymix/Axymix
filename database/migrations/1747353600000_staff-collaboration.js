exports.up = (pgm) => {
  // ── Staff channels (public / private / direct) ──────────────────────────────
  pgm.createTable('staff_channels', {
    id:           { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    name:         { type: 'varchar(100)', notNull: true },
    description:  { type: 'text', notNull: false },
    channel_type: { type: 'varchar(20)', notNull: true, default: "'public'" },
    created_by:   { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    is_default:   { type: 'boolean', default: false },
    created_at:   { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
    updated_at:   { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.addConstraint('staff_channels', 'staff_channels_type_check',
    "CHECK (channel_type IN ('public','private','direct'))");

  // ── Channel membership ───────────────────────────────────────────────────────
  pgm.createTable('staff_channel_members', {
    id:           { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    channel_id:   { type: 'uuid', notNull: true, references: 'staff_channels(id)', onDelete: 'CASCADE' },
    staff_id:     { type: 'uuid', notNull: true, references: 'customers(id)', onDelete: 'CASCADE' },
    role:         { type: 'varchar(20)', default: "'member'" },
    last_read_at: { type: 'timestamptz', notNull: false },
    joined_at:    { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.addConstraint('staff_channel_members', 'staff_channel_members_unique', 'UNIQUE (channel_id, staff_id)');
  pgm.addConstraint('staff_channel_members', 'staff_channel_members_role_check',
    "CHECK (role IN ('owner','member'))");
  pgm.createIndex('staff_channel_members', 'staff_id');
  pgm.createIndex('staff_channel_members', 'channel_id');

  // ── Staff messages ───────────────────────────────────────────────────────────
  pgm.createTable('staff_messages', {
    id:           { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    channel_id:   { type: 'uuid', notNull: true, references: 'staff_channels(id)', onDelete: 'CASCADE' },
    sender_id:    { type: 'uuid', notNull: true, references: 'customers(id)', onDelete: 'CASCADE' },
    sender_name:  { type: 'varchar(255)', notNull: true },
    content:      { type: 'text', notNull: false },
    message_type: { type: 'varchar(20)', default: "'text'" },
    edited_at:    { type: 'timestamptz', notNull: false },
    deleted_at:   { type: 'timestamptz', notNull: false },
    created_at:   { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.addConstraint('staff_messages', 'staff_messages_type_check',
    "CHECK (message_type IN ('text','file','system','task_link'))");
  pgm.createIndex('staff_messages', 'channel_id');
  pgm.createIndex('staff_messages', 'sender_id');
  pgm.createIndex('staff_messages', 'created_at');

  // ── Message file attachments ─────────────────────────────────────────────────
  pgm.createTable('staff_message_files', {
    id:            { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    message_id:    { type: 'uuid', notNull: true, references: 'staff_messages(id)', onDelete: 'CASCADE' },
    uploaded_by:   { type: 'uuid', notNull: true, references: 'customers(id)', onDelete: 'CASCADE' },
    original_name: { type: 'varchar(500)', notNull: true },
    stored_name:   { type: 'varchar(500)', notNull: true },
    file_path:     { type: 'text', notNull: true },
    file_size:     { type: 'bigint', notNull: true },
    mime_type:     { type: 'varchar(200)', notNull: true },
    created_at:    { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.createIndex('staff_message_files', 'message_id');

  // ── Tasks ────────────────────────────────────────────────────────────────────
  pgm.createTable('staff_tasks', {
    id:              { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    task_number:     { type: 'serial', notNull: true, unique: true },
    title:           { type: 'varchar(500)', notNull: true },
    description:     { type: 'text', notNull: false },
    task_type:       { type: 'varchar(50)', notNull: true, default: "'task'" },
    priority:        { type: 'varchar(20)', notNull: true, default: "'medium'" },
    status:          { type: 'varchar(30)', notNull: true, default: "'backlog'" },
    reporter_id:     { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    reporter_name:   { type: 'varchar(255)', notNull: false },
    due_date:        { type: 'date', notNull: false },
    tags:            { type: 'text[]', default: pgm.func("'{}'") },
    estimated_hours: { type: 'decimal(8,2)', notNull: false },
    actual_hours:    { type: 'decimal(8,2)', notNull: false },
    created_at:      { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
    updated_at:      { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.addConstraint('staff_tasks', 'staff_tasks_type_check',
    "CHECK (task_type IN ('bug','feature','task','enhancement','question','documentation'))");
  pgm.addConstraint('staff_tasks', 'staff_tasks_priority_check',
    "CHECK (priority IN ('critical','high','medium','low'))");
  pgm.addConstraint('staff_tasks', 'staff_tasks_status_check',
    "CHECK (status IN ('backlog','todo','in_progress','in_review','done','wont_fix','duplicate'))");
  pgm.createIndex('staff_tasks', 'status');
  pgm.createIndex('staff_tasks', 'priority');
  pgm.createIndex('staff_tasks', 'task_type');
  pgm.createIndex('staff_tasks', 'reporter_id');
  pgm.createIndex('staff_tasks', 'created_at');

  // ── Task assignees (multiple per task) ───────────────────────────────────────
  pgm.createTable('task_assignees', {
    task_id:     { type: 'uuid', notNull: true, references: 'staff_tasks(id)', onDelete: 'CASCADE' },
    staff_id:    { type: 'uuid', notNull: true, references: 'customers(id)', onDelete: 'CASCADE' },
    assigned_by: { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    assigned_at: { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.addConstraint('task_assignees', 'task_assignees_pk', 'PRIMARY KEY (task_id, staff_id)');
  pgm.createIndex('task_assignees', 'staff_id');

  // ── Task comments ────────────────────────────────────────────────────────────
  pgm.createTable('task_comments', {
    id:          { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    task_id:     { type: 'uuid', notNull: true, references: 'staff_tasks(id)', onDelete: 'CASCADE' },
    author_id:   { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    author_name: { type: 'varchar(255)', notNull: false },
    content:     { type: 'text', notNull: true },
    edited_at:   { type: 'timestamptz', notNull: false },
    deleted_at:  { type: 'timestamptz', notNull: false },
    created_at:  { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.createIndex('task_comments', 'task_id');

  // ── Task file attachments ────────────────────────────────────────────────────
  pgm.createTable('task_files', {
    id:            { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    task_id:       { type: 'uuid', notNull: true, references: 'staff_tasks(id)', onDelete: 'CASCADE' },
    comment_id:    { type: 'uuid', references: 'task_comments(id)', onDelete: 'SET NULL', notNull: false },
    uploaded_by:   { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    uploader_name: { type: 'varchar(255)', notNull: false },
    original_name: { type: 'varchar(500)', notNull: true },
    stored_name:   { type: 'varchar(500)', notNull: true },
    file_path:     { type: 'text', notNull: true },
    file_size:     { type: 'bigint', notNull: true },
    mime_type:     { type: 'varchar(200)', notNull: true },
    created_at:    { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.createIndex('task_files', 'task_id');

  // ── Full task activity log ───────────────────────────────────────────────────
  pgm.createTable('task_activity', {
    id:         { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    task_id:    { type: 'uuid', notNull: true, references: 'staff_tasks(id)', onDelete: 'CASCADE' },
    actor_id:   { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    actor_name: { type: 'varchar(255)', notNull: false },
    action:     { type: 'varchar(100)', notNull: true },
    old_value:  { type: 'text', notNull: false },
    new_value:  { type: 'text', notNull: false },
    details:    { type: 'jsonb', default: '{}' },
    created_at: { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.createIndex('task_activity', 'task_id');
  pgm.createIndex('task_activity', 'created_at');

  // ── Task watchers ────────────────────────────────────────────────────────────
  pgm.createTable('task_watchers', {
    task_id:    { type: 'uuid', notNull: true, references: 'staff_tasks(id)', onDelete: 'CASCADE' },
    staff_id:   { type: 'uuid', notNull: true, references: 'customers(id)', onDelete: 'CASCADE' },
    created_at: { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.addConstraint('task_watchers', 'task_watchers_pk', 'PRIMARY KEY (task_id, staff_id)');

  // ── Seed default public channels ─────────────────────────────────────────────
  pgm.sql(`
    INSERT INTO staff_channels (name, description, channel_type, is_default) VALUES
      ('general',       'General team discussion',        'public', true),
      ('announcements', 'Important team announcements',   'public', true),
      ('bugs',          'Bug reports and tracking',       'public', true),
      ('features',      'Feature requests and ideas',     'public', true)
    ON CONFLICT DO NOTHING
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('task_watchers');
  pgm.dropTable('task_activity');
  pgm.dropTable('task_files');
  pgm.dropTable('task_comments');
  pgm.dropTable('task_assignees');
  pgm.dropTable('staff_tasks');
  pgm.dropTable('staff_message_files');
  pgm.dropTable('staff_messages');
  pgm.dropTable('staff_channel_members');
  pgm.dropTable('staff_channels');
};
