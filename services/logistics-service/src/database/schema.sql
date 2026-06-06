-- Driver Hours Compliance Schema
-- Extends the existing logistics database with FMCSA compliance features

-- Driver Hours Logs (critical for compliance)
CREATE TABLE IF NOT EXISTS driver_hours_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_account_id VARCHAR(20) NOT NULL,
  driver_id UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL, -- Groups events into one shift
  event_type VARCHAR(20) NOT NULL CHECK (event_type IN ('clock_in', 'clock_out', 'break_start', 'break_end')),
  occurred_at TIMESTAMPTZ DEFAULT NOW(),
  location_lat DECIMAL(10,8),
  location_lng DECIMAL(11,8),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Shifts (calculated from logs for reporting)
CREATE TABLE IF NOT EXISTS driver_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_account_id VARCHAR(20) NOT NULL,
  driver_id UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL UNIQUE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  total_hours DECIMAL(5,2),
  driving_hours DECIMAL(5,2),
  break_minutes DECIMAL(5,2),
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'completed', 'violated')),
  violations JSONB, -- Store any compliance violations
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Compliance Alerts (for supervisors)
CREATE TABLE IF NOT EXISTS compliance_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_account_id VARCHAR(20) NOT NULL,
  driver_id UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
  shift_id UUID,
  alert_type VARCHAR(50) NOT NULL, -- 'daily_limit', 'weekly_limit', 'break_required', 'rest_required'
  severity VARCHAR(20) DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'critical')),
  message TEXT NOT NULL,
  limit_value DECIMAL(5,2),
  actual_value DECIMAL(5,2),
  is_acknowledged BOOLEAN DEFAULT false,
  acknowledged_by UUID, -- User who acknowledged
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Weekly Compliance Summary (aggregated data)
CREATE TABLE IF NOT EXISTS weekly_compliance_summary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_account_id VARCHAR(20) NOT NULL,
  driver_id UUID NOT NULL REFERENCES logistics_drivers(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  total_shifts INTEGER DEFAULT 0,
  total_on_duty_hours DECIMAL(5,2) DEFAULT 0,
  total_driving_hours DECIMAL(5,2) DEFAULT 0,
  total_break_hours DECIMAL(5,2) DEFAULT 0,
  violations_count INTEGER DEFAULT 0,
  compliance_score DECIMAL(5,2), -- 0-100 score
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(service_account_id, driver_id, week_start)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_driver_hours_service_account ON driver_hours_logs(service_account_id);
CREATE INDEX IF NOT EXISTS idx_driver_hours_driver ON driver_hours_logs(driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_hours_shift ON driver_hours_logs(shift_id);
CREATE INDEX IF NOT EXISTS idx_driver_hours_event_type ON driver_hours_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_driver_hours_occurred_at ON driver_hours_logs(occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_driver_shifts_service_account ON driver_shifts(service_account_id);
CREATE INDEX IF NOT EXISTS idx_driver_shifts_driver ON driver_shifts(driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_shifts_status ON driver_shifts(status);
CREATE INDEX IF NOT EXISTS idx_driver_shifts_start_time ON driver_shifts(start_time DESC);

CREATE INDEX IF NOT EXISTS idx_compliance_alerts_service_account ON compliance_alerts(service_account_id);
CREATE INDEX IF NOT EXISTS idx_compliance_alerts_driver ON compliance_alerts(driver_id);
CREATE INDEX IF NOT EXISTS idx_compliance_alerts_type ON compliance_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_compliance_alerts_severity ON compliance_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_compliance_alerts_acknowledged ON compliance_alerts(is_acknowledged);

CREATE INDEX IF NOT EXISTS idx_weekly_summary_service_account ON weekly_compliance_summary(service_account_id);
CREATE INDEX IF NOT EXISTS idx_weekly_summary_driver ON weekly_compliance_summary(driver_id);
CREATE INDEX IF NOT EXISTS idx_weekly_summary_week ON weekly_compliance_summary(week_start DESC);

-- Triggers for automated calculations

-- Function to update shift when clock_out occurs
CREATE OR REPLACE FUNCTION update_shift_on_clock_out()
RETURNS TRIGGER AS $$
BEGIN
  -- Update the shift with calculated values
  UPDATE driver_shifts 
  SET 
    end_time = NEW.occurred_at,
    total_hours = EXTRACT(EPOCH FROM (NEW.occurred_at - start_time)) / 3600,
    status = 'completed',
    updated_at = CURRENT_TIMESTAMP
  WHERE shift_id = NEW.shift_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update shift on clock_out
CREATE TRIGGER update_shift_trigger
AFTER INSERT ON driver_hours_logs
FOR EACH ROW
WHEN (NEW.event_type = 'clock_out')
EXECUTE FUNCTION update_shift_on_clock_out();

-- Function to calculate weekly compliance summary
CREATE OR REPLACE FUNCTION calculate_weekly_compliance()
RETURNS TRIGGER AS $$
BEGIN
  -- This would be called by a scheduled job to update weekly summaries
  -- For now, it's a placeholder for the scheduled task
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON TABLE driver_hours_logs IS 'FMCSA compliance tracking for driver hours and breaks';
COMMENT ON COLUMN driver_hours_logs.event_type IS 'Event types: clock_in, clock_out, break_start, break_end';
COMMENT ON COLUMN driver_hours_logs.shift_id IS 'Groups multiple events into a single work shift';

COMMENT ON TABLE driver_shifts IS 'Calculated shift summaries for reporting and compliance';
COMMENT ON COLUMN driver_shifts.violations IS 'JSON array of any compliance violations during the shift';

COMMENT ON TABLE compliance_alerts IS 'Real-time alerts for supervisors when drivers approach limits';
COMMENT ON COLUMN compliance_alerts.alert_type IS 'Types: daily_limit, weekly_limit, break_required, rest_required';

COMMENT ON TABLE weekly_compliance_summary IS 'Aggregated weekly compliance data for reporting';
COMMENT ON COLUMN weekly_compliance_summary.compliance_score IS '0-100 score based on violations and adherence';
