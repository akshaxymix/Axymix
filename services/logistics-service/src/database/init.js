const db = require('../db');

const initializeDatabase = async () => {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    // ── Accounts (subscription registry for this service) ──────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_accounts (
        id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) UNIQUE NOT NULL,
        customer_id        UUID NOT NULL,
        max_vehicles       INTEGER NOT NULL DEFAULT 10,
        max_drivers        INTEGER NOT NULL DEFAULT 20,
        status             VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive','suspended')),
        deployment_mode    VARCHAR(20) DEFAULT 'cloud' CHECK (deployment_mode IN ('cloud','onpremise')),
        created_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // ── Roles (company owner creates custom roles) ──────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_roles (
        id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL REFERENCES logistics_accounts(service_account_id) ON DELETE CASCADE,
        name               VARCHAR(100) NOT NULL,
        display_name       VARCHAR(100) NOT NULL,
        permissions        JSONB NOT NULL DEFAULT '[]',
        is_system_role     BOOLEAN DEFAULT FALSE,
        created_by         UUID,
        created_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(service_account_id, name)
      );
    `);

    // ── Sub-users (employees invited by company owner) ──────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_users (
        id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL REFERENCES logistics_accounts(service_account_id) ON DELETE CASCADE,
        user_id            UUID,
        email              VARCHAR(255) NOT NULL,
        first_name         VARCHAR(100),
        last_name          VARCHAR(100),
        role_id            UUID REFERENCES logistics_roles(id) ON DELETE SET NULL,
        invited_by         UUID NOT NULL,
        invited_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        accepted_at        TIMESTAMPTZ,
        status             VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','active','removed')),
        UNIQUE(service_account_id, email)
      );
    `);

    // ── Vehicles (no driver FK yet — added after drivers table) ────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_vehicles (
        id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id    VARCHAR(20) NOT NULL REFERENCES logistics_accounts(service_account_id) ON DELETE CASCADE,
        vehicle_type          VARCHAR(50) NOT NULL CHECK (vehicle_type IN ('truck','van','car','motorcycle','bicycle','other')),
        make                  VARCHAR(100) NOT NULL,
        model                 VARCHAR(100) NOT NULL,
        year                  INTEGER,
        license_plate         VARCHAR(20) UNIQUE NOT NULL,
        vin                   VARCHAR(17) UNIQUE,
        capacity_weight       DECIMAL(10,2),
        capacity_volume       DECIMAL(10,2),
        fuel_type             VARCHAR(20) DEFAULT 'diesel' CHECK (fuel_type IN ('diesel','gasoline','electric','hybrid','lpg','other')),
        status                VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available','in_transit','maintenance','inactive')),
        current_location_lat  DECIMAL(10,8),
        current_location_lng  DECIMAL(11,8),
        last_location_update  TIMESTAMPTZ,
        driver_id             UUID,
        created_by            UUID NOT NULL,
        created_at            TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at            TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // ── Drivers ─────────────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_drivers (
        id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL REFERENCES logistics_accounts(service_account_id) ON DELETE CASCADE,
        first_name         VARCHAR(100) NOT NULL,
        last_name          VARCHAR(100) NOT NULL,
        email              VARCHAR(255) NOT NULL,
        phone              VARCHAR(20),
        license_number     VARCHAR(50) NOT NULL,
        license_type       VARCHAR(20) NOT NULL CHECK (license_type IN ('commercial','standard','motorcycle')),
        license_expiry     DATE NOT NULL,
        hire_date          DATE,
        status             VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available','on_route','off_duty','inactive')),
        current_vehicle_id UUID REFERENCES logistics_vehicles(id) ON DELETE SET NULL,
        created_by         UUID NOT NULL,
        created_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(service_account_id, email),
        UNIQUE(service_account_id, license_number)
      );
    `);

    // ── Close the circular FK: vehicles → drivers ───────────────────────────
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'fk_vehicle_driver'
        ) THEN
          ALTER TABLE logistics_vehicles
            ADD CONSTRAINT fk_vehicle_driver
            FOREIGN KEY (driver_id) REFERENCES logistics_drivers(id) ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    // ── Routes ───────────────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_routes (
        id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id          VARCHAR(20) NOT NULL REFERENCES logistics_accounts(service_account_id) ON DELETE CASCADE,
        name                        VARCHAR(255),
        vehicle_id                  UUID REFERENCES logistics_vehicles(id) ON DELETE SET NULL,
        driver_id                   UUID REFERENCES logistics_drivers(id) ON DELETE SET NULL,
        origin_address              TEXT NOT NULL,
        origin_lat                  DECIMAL(10,8),
        origin_lng                  DECIMAL(11,8),
        destination_address         TEXT NOT NULL,
        destination_lat             DECIMAL(10,8),
        destination_lng             DECIMAL(11,8),
        waypoints                   JSONB DEFAULT '[]',
        distance_km                 DECIMAL(10,2),
        estimated_duration_minutes  INTEGER,
        priority                    VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
        status                      VARCHAR(20) DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','cancelled')),
        planned_start_time          TIMESTAMPTZ,
        actual_start_time           TIMESTAMPTZ,
        planned_end_time            TIMESTAMPTZ,
        actual_end_time             TIMESTAMPTZ,
        notes                       TEXT,
        created_by                  UUID NOT NULL,
        created_at                  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at                  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // ── Route checkpoints ────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_route_checkpoints (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        route_id          UUID NOT NULL REFERENCES logistics_routes(id) ON DELETE CASCADE,
        sequence_order    INTEGER NOT NULL,
        address           TEXT NOT NULL,
        latitude          DECIMAL(10,8) NOT NULL,
        longitude         DECIMAL(11,8) NOT NULL,
        estimated_arrival TIMESTAMPTZ,
        actual_arrival    TIMESTAMPTZ,
        status            VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','reached','skipped')),
        notes             TEXT,
        created_at        TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // ── Tracking history ─────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_tracking_history (
        id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        vehicle_id          UUID NOT NULL REFERENCES logistics_vehicles(id) ON DELETE CASCADE,
        driver_id           UUID REFERENCES logistics_drivers(id) ON DELETE SET NULL,
        route_id            UUID REFERENCES logistics_routes(id) ON DELETE SET NULL,
        latitude            DECIMAL(10,8) NOT NULL,
        longitude           DECIMAL(11,8) NOT NULL,
        speed_kmh           DECIMAL(6,2),
        heading_degrees     DECIMAL(5,2),
        altitude_meters     DECIMAL(8,2),
        gps_accuracy_meters DECIMAL(6,2),
        battery_level       INTEGER CHECK (battery_level BETWEEN 0 AND 100),
        recorded_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // ── Maintenance records ───────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS logistics_maintenance (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL REFERENCES logistics_accounts(service_account_id) ON DELETE CASCADE,
        vehicle_id        UUID NOT NULL REFERENCES logistics_vehicles(id) ON DELETE CASCADE,
        maintenance_type  VARCHAR(50) NOT NULL CHECK (maintenance_type IN ('oil_change','tire_rotation','brake_service','engine_service','general','inspection')),
        description       TEXT,
        cost              DECIMAL(10,2),
        scheduled_date    DATE,
        completed_date    DATE,
        next_due_date     DATE,
        next_due_km       DECIMAL(10,2),
        odometer_km       DECIMAL(10,2),
        performed_by      VARCHAR(200),
        status            VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled','in_progress','completed','cancelled')),
        notes             TEXT,
        created_by        UUID NOT NULL,
        created_at        TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at        TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // ── FMCSA compliance tables ───────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS driver_hours_logs (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL,
        driver_id    UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
        shift_id     UUID NOT NULL,
        event_type   VARCHAR(20) NOT NULL CHECK (event_type IN ('clock_in','clock_out','break_start','break_end')),
        occurred_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        location_lat DECIMAL(10,8),
        location_lng DECIMAL(11,8),
        notes        TEXT,
        created_at   TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS driver_shifts (
        id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL,
        driver_id      UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
        shift_id       UUID NOT NULL UNIQUE,
        start_time     TIMESTAMPTZ NOT NULL,
        end_time       TIMESTAMPTZ,
        total_hours    DECIMAL(5,2),
        driving_hours  DECIMAL(5,2),
        break_minutes  DECIMAL(5,2),
        status         VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','completed','violated')),
        violations     JSONB,
        created_at     TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at     TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS compliance_alerts (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id VARCHAR(20) NOT NULL,
        driver_id         UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
        shift_id          UUID,
        alert_type        VARCHAR(50) NOT NULL,
        severity          VARCHAR(20) DEFAULT 'warning' CHECK (severity IN ('info','warning','critical')),
        message           TEXT NOT NULL,
        limit_value       DECIMAL(5,2),
        actual_value      DECIMAL(5,2),
        is_acknowledged   BOOLEAN DEFAULT FALSE,
        acknowledged_by   UUID,
        acknowledged_at   TIMESTAMPTZ,
        created_at        TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS weekly_compliance_summary (
        id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_account_id    VARCHAR(20) NOT NULL,
        driver_id             UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
        week_start            DATE NOT NULL,
        week_end              DATE NOT NULL,
        total_shifts          INTEGER DEFAULT 0,
        total_on_duty_hours   DECIMAL(5,2) DEFAULT 0,
        total_driving_hours   DECIMAL(5,2) DEFAULT 0,
        total_break_hours     DECIMAL(5,2) DEFAULT 0,
        violations_count      INTEGER DEFAULT 0,
        compliance_score      DECIMAL(5,2),
        created_at            TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(service_account_id, driver_id, week_start)
      );
    `);

    // ── Indexes ───────────────────────────────────────────────────────────────
    // Create indexes individually with error handling
    const indexes = [
      'idx_vehicles_service_account    ON logistics_vehicles(service_account_id)',
      'idx_vehicles_status             ON logistics_vehicles(status)',
      'idx_drivers_service_account     ON logistics_drivers(service_account_id)',
      'idx_drivers_status              ON logistics_drivers(status)',
      'idx_routes_service_account      ON logistics_routes(service_account_id)',
      'idx_routes_status               ON logistics_routes(status)',
      'idx_tracking_vehicle_time       ON logistics_tracking_history(vehicle_id, recorded_at DESC)',
      'idx_tracking_route              ON logistics_tracking_history(route_id)',
      'idx_maintenance_vehicle         ON logistics_maintenance(vehicle_id)',
      'idx_driver_hours_driver         ON driver_hours_logs(driver_id, occurred_at DESC)',
      'idx_compliance_alerts_driver    ON compliance_alerts(driver_id, is_acknowledged)',
      'idx_weekly_summary_service       ON weekly_compliance_summary(service_account_id)',
      'idx_weekly_summary_driver       ON weekly_compliance_summary(driver_id)',
      'idx_weekly_summary_week         ON weekly_compliance_summary(week_start)'
    ];

    for (const index of indexes) {
      try {
        // Use individual transaction for each index to prevent cascade failures
        const indexClient = await db.getClient();
        try {
          await indexClient.query('BEGIN');
          await indexClient.query(`CREATE INDEX IF NOT EXISTS ${index}`);
          await indexClient.query('COMMIT');
        } catch (indexError) {
          await indexClient.query('ROLLBACK');
          console.warn(`⚠️  Failed to create index ${index}:`, indexError.message);
        } finally {
          indexClient.release();
        }
      } catch (error) {
        console.warn(`⚠️  Failed to create index ${index}:`, error.message);
      }
    }

    // ── System roles trigger ───────────────────────────────────────────────────
    await client.query(`
      CREATE OR REPLACE FUNCTION seed_system_roles()
      RETURNS TRIGGER AS $$
      BEGIN
        INSERT INTO logistics_roles (service_account_id, name, display_name, permissions, is_system_role)
        VALUES 
          (NEW.service_account_id, 'admin',             'Administrator',    '["*"]', TRUE),
          (NEW.service_account_id, 'dispatcher',        'Dispatcher',       '["manage_routes","view_vehicles","view_drivers","view_reports"]', TRUE),
          (NEW.service_account_id, 'driver',            'Driver',            '["view_own_routes","update_location","view_own_hours"]', TRUE),
          (NEW.service_account_id, 'warehouse_manager', 'Warehouse Manager', '["manage_routes","view_vehicles","view_drivers","view_reports"]', TRUE),
          (NEW.service_account_id, 'viewer',            'Viewer',            '["view_vehicles","view_drivers","view_routes","view_reports"]', TRUE);
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_seed_system_roles'
        ) THEN
          CREATE TRIGGER trigger_seed_system_roles
            AFTER INSERT ON logistics_accounts
            FOR EACH ROW EXECUTE FUNCTION seed_system_roles();
        END IF;
      END $$;
    `);

    // ── updated_at trigger ────────────────────────────────────────────────────
    await client.query(`
      CREATE OR REPLACE FUNCTION update_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN NEW.updated_at = CURRENT_TIMESTAMP; RETURN NEW; END;
      $$ LANGUAGE plpgsql;
    `);

    for (const tbl of ['logistics_accounts','logistics_roles','logistics_vehicles','logistics_drivers','logistics_routes','logistics_maintenance','driver_shifts']) {
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_trigger WHERE tgname = 'trg_${tbl}_updated_at'
          ) THEN
            CREATE TRIGGER trg_${tbl}_updated_at
              BEFORE UPDATE ON ${tbl}
              FOR EACH ROW EXECUTE FUNCTION update_updated_at();
          END IF;
        END $$;
      `);
    }

    await client.query('COMMIT');
    console.log('✅ logistics_db schema initialised');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ logistics_db init failed:', err);
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { initializeDatabase };
