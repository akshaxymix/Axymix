-- Leads Table for Manual Sales Process
-- This table is public (no tenant isolation) for tracking customer registrations

CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  fleet_size INT,
  current_challenges TEXT,
  status TEXT DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'proposed', 'activated', 'rejected')),
  notes TEXT,
  assigned_to TEXT, -- Axymix staff member assigned to this lead
  proposed_plan TEXT, -- Plan that was proposed
  proposed_price DECIMAL(10,2),
  follow_up_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(contact_email);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_follow_up_date ON leads(follow_up_date);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_leads_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_leads_updated_at
    BEFORE UPDATE ON leads
    FOR EACH ROW
    EXECUTE FUNCTION update_leads_updated_at();

-- Comments for documentation
COMMENT ON TABLE leads IS 'Customer registration leads for manual sales process';
COMMENT ON COLUMN leads.status IS 'Lead status: new, contacted, proposed, activated, rejected';
COMMENT ON COLUMN leads.assigned_to IS 'Axymix staff member assigned to handle this lead';
COMMENT ON COLUMN leads.proposed_plan IS 'Plan proposed to the customer (starter, professional, enterprise)';
COMMENT ON COLUMN leads.proposed_price IS 'Custom pricing if applicable';
COMMENT ON COLUMN leads.follow_up_date IS 'Next scheduled follow-up date';
