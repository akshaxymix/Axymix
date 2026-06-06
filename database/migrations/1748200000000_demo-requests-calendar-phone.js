exports.up = (pgm) => {
  // ── Demo Requests ─────────────────────────────────────────────────────────────
  pgm.sql(`
    CREATE TABLE demo_requests (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      company VARCHAR(255) NOT NULL,
      services_interested JSONB DEFAULT '[]',
      preferred_time VARCHAR(100),
      message TEXT,
      status VARCHAR(30) DEFAULT 'new'
        CHECK (status IN ('new', 'assigned', 'scheduled', 'completed', 'cancelled')),
      assigned_to UUID REFERENCES customers(id) ON DELETE SET NULL,
      scheduled_at TIMESTAMPTZ,
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX idx_demo_requests_status ON demo_requests(status);
    CREATE INDEX idx_demo_requests_assigned_to ON demo_requests(assigned_to);

    CREATE TRIGGER update_demo_requests_updated_at
      BEFORE UPDATE ON demo_requests
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  `);

  // ── Calendar Events ───────────────────────────────────────────────────────────
  pgm.sql(`
    CREATE TABLE calendar_events (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      title VARCHAR(255) NOT NULL,
      description TEXT,
      event_type VARCHAR(30) NOT NULL
        CHECK (event_type IN ('internal_meeting', 'customer_demo', 'personal_block', 'scheduled_call')),
      start_at TIMESTAMPTZ NOT NULL,
      end_at TIMESTAMPTZ NOT NULL,
      created_by UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      livekit_room_name VARCHAR(255),
      livekit_room_created BOOLEAN DEFAULT false,
      demo_request_id UUID REFERENCES demo_requests(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX idx_calendar_events_created_by ON calendar_events(created_by);
    CREATE INDEX idx_calendar_events_start_at ON calendar_events(start_at);

    CREATE TRIGGER update_calendar_events_updated_at
      BEFORE UPDATE ON calendar_events
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  `);

  // ── Calendar Event Attendees ──────────────────────────────────────────────────
  pgm.sql(`
    CREATE TABLE calendar_event_attendees (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      event_id UUID NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
      staff_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      status VARCHAR(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined')),
      responded_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(event_id, staff_id)
    );

    CREATE INDEX idx_calendar_attendees_event ON calendar_event_attendees(event_id);
    CREATE INDEX idx_calendar_attendees_staff ON calendar_event_attendees(staff_id);
  `);

  // ── SIP extension columns on axymix_staff ─────────────────────────────────────
  pgm.sql(`
    ALTER TABLE axymix_staff
      ADD COLUMN sip_extension VARCHAR(20),
      ADD COLUMN sip_password VARCHAR(100);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE axymix_staff DROP COLUMN IF EXISTS sip_extension;
    ALTER TABLE axymix_staff DROP COLUMN IF EXISTS sip_password;
    DROP TABLE IF EXISTS calendar_event_attendees;
    DROP TABLE IF EXISTS calendar_events;
    DROP TABLE IF EXISTS demo_requests;
  `);
};
