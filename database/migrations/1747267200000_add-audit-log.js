exports.up = (pgm) => {
  pgm.createTable('audit_log', {
    id:           { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    actor_id:     { type: 'uuid', references: 'customers(id)', onDelete: 'SET NULL', notNull: false },
    actor_email:  { type: 'varchar(255)', notNull: false },
    action:       { type: 'varchar(100)', notNull: true },
    resource:     { type: 'varchar(100)', notNull: true },
    resource_id:  { type: 'varchar(255)', notNull: false },
    details:      { type: 'jsonb', default: '{}' },
    ip_address:   { type: 'inet', notNull: false },
    created_at:   { type: 'timestamptz', default: pgm.func('current_timestamp'), notNull: true },
  });

  pgm.createIndex('audit_log', 'actor_id');
  pgm.createIndex('audit_log', 'action');
  pgm.createIndex('audit_log', 'resource');
  pgm.createIndex('audit_log', 'created_at');
};

exports.down = (pgm) => {
  pgm.dropTable('audit_log');
};
