exports.up = (pgm) => {
  pgm.createTable('security_events', {
    id:         { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    event_type: { type: 'varchar(64)', notNull: true },
    ip_address: { type: 'inet', notNull: false },
    email:      { type: 'varchar(255)', notNull: false },
    user_id:    { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    details:    { type: 'jsonb', default: pgm.func("'{}'::jsonb") },
    created_at: { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });
  pgm.createIndex('security_events', 'event_type');
  pgm.createIndex('security_events', 'ip_address');
  pgm.createIndex('security_events', 'created_at');
  pgm.createIndex('security_events', 'email');

  pgm.createTable('ip_blocklist', {
    id:         { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    ip_address: { type: 'inet', notNull: true, unique: true },
    reason:     { type: 'text', notNull: false },
    blocked_by: { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    blocked_at: { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
    expires_at: { type: 'timestamptz', notNull: false },
    is_active:  { type: 'boolean', notNull: true, default: true },
  });
  pgm.createIndex('ip_blocklist', 'ip_address');
  pgm.createIndex('ip_blocklist', 'is_active');
};

exports.down = (pgm) => {
  pgm.dropTable('ip_blocklist');
  pgm.dropTable('security_events');
};
