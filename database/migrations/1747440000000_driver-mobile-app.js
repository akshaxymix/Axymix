exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS driver_mobile_auth (
      id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      driver_id         UUID        NOT NULL,
      service_account_id VARCHAR(50) NOT NULL,
      email             VARCHAR(255) NOT NULL,
      password_hash     VARCHAR(255) NOT NULL,
      fcm_token         TEXT,
      is_active         BOOLEAN NOT NULL DEFAULT true,
      last_login_at     TIMESTAMPTZ,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (email),
      UNIQUE (driver_id)
    );

    CREATE INDEX IF NOT EXISTS idx_driver_mobile_auth_service
      ON driver_mobile_auth (service_account_id);

    CREATE TABLE IF NOT EXISTS driver_messages (
      id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      service_account_id VARCHAR(50) NOT NULL,
      driver_id         UUID        NOT NULL,
      route_id          UUID,
      sender_type       VARCHAR(20) NOT NULL CHECK (sender_type IN ('driver', 'dispatcher')),
      sender_id         UUID        NOT NULL,
      sender_name       VARCHAR(255),
      content           TEXT        NOT NULL,
      is_emergency      BOOLEAN NOT NULL DEFAULT false,
      read_at           TIMESTAMPTZ,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_driver_messages_driver
      ON driver_messages (driver_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_driver_messages_service
      ON driver_messages (service_account_id, created_at DESC);

    CREATE OR REPLACE FUNCTION update_driver_mobile_auth_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
    $$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS trg_driver_mobile_auth_updated_at ON driver_mobile_auth;
    CREATE TRIGGER trg_driver_mobile_auth_updated_at
      BEFORE UPDATE ON driver_mobile_auth
      FOR EACH ROW EXECUTE FUNCTION update_driver_mobile_auth_updated_at();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS driver_messages;
    DROP TABLE IF EXISTS driver_mobile_auth;
    DROP FUNCTION IF EXISTS update_driver_mobile_auth_updated_at;
  `);
};
