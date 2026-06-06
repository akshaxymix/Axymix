-- Axymix Platform Database Schema
-- Shared database for all services and customer management

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Main customers table (shared across all services)
CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_account_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    company_name VARCHAR(255),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Services catalog
CREATE TABLE services (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    type VARCHAR(50) NOT NULL CHECK (type IN ('software', 'hardware', 'combo')),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'coming_soon')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Service plans/pricing
CREATE TABLE service_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_id UUID REFERENCES services(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly', 'onetime')),
    features JSONB, -- Store features as JSON
    is_popular BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Customer service subscriptions
CREATE TABLE customer_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    service_id UUID REFERENCES services(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES service_plans(id) ON DELETE CASCADE,
    service_account_id VARCHAR(20) UNIQUE NOT NULL, -- Unique ID for this service instance
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended', 'cancelled')),
    subscription_start_date TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    subscription_end_date TIMESTAMPTZ,
    auto_renew BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(customer_id, service_id) -- One subscription per customer per service
);

-- Service-specific user roles (for invited users)
CREATE TABLE service_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    service_id UUID REFERENCES services(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('admin', 'user', 'viewer', 'manager')),
    permissions JSONB, -- Store specific permissions as JSON
    invited_by UUID REFERENCES customers(id),
    invited_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    accepted_at TIMESTAMPTZ,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'removed')),
    UNIQUE(customer_id, service_id, email)
);

-- Service sessions for authentication
CREATE TABLE service_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    service_id UUID REFERENCES services(id) ON DELETE CASCADE,
    session_token TEXT UNIQUE NOT NULL,
    refresh_token TEXT UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_address INET,
    user_agent TEXT
);

-- Indexes for performance
CREATE INDEX idx_customers_email ON customers(email);
CREATE INDEX idx_customers_account_number ON customers(customer_account_number);
CREATE INDEX idx_customer_subscriptions_customer ON customer_subscriptions(customer_id);
CREATE INDEX idx_customer_subscriptions_service ON customer_subscriptions(service_id);
CREATE INDEX idx_service_users_customer ON service_users(customer_id);
CREATE INDEX idx_service_users_service ON service_users(service_id);
CREATE INDEX idx_service_sessions_token ON service_sessions(session_token);
CREATE INDEX idx_service_sessions_customer ON service_sessions(customer_id);

-- Insert initial services
INSERT INTO services (name, display_name, description, type) VALUES
('logistics-service', 'Logistics Management', 'Complete logistics and supply chain management solution', 'software');

-- Insert sample plans for logistics service
INSERT INTO service_plans (service_id, name, description, price, billing_cycle, features, is_popular) VALUES
((SELECT id FROM services WHERE name = 'logistics-service'), 'Starter', 'Perfect for small businesses starting with logistics', 99.99, 'monthly', '{"max_vehicles": 10, "max_drivers": 20, "tracking": "basic", "reports": "standard"}', FALSE),
((SELECT id FROM services WHERE name = 'logistics-service'), 'Professional', 'Comprehensive solution for growing businesses', 299.99, 'monthly', '{"max_vehicles": 50, "max_drivers": 100, "tracking": "real_time", "reports": "advanced", "api_access": true, "support": "priority"}', TRUE),
((SELECT id FROM services WHERE name = 'logistics-service'), 'Enterprise', 'Full-featured solution for large enterprises', 999.99, 'monthly', '{"max_vehicles": "unlimited", "max_drivers": "unlimited", "tracking": "advanced", "reports": "custom", "api_access": true, "support": "24/7", "dedicated_account_manager": true}', FALSE);

-- Function to generate customer account numbers
CREATE OR REPLACE FUNCTION generate_customer_account_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.customer_account_number IS NULL THEN
        NEW.customer_account_number := 'AXY' || LPAD(nextval('customer_account_seq')::TEXT, 8, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create sequence for account numbers
CREATE SEQUENCE IF NOT EXISTS customer_account_seq START 10000001;

-- Trigger to generate account numbers
CREATE TRIGGER generate_customer_account_number_trigger
    BEFORE INSERT ON customers
    FOR EACH ROW
    EXECUTE FUNCTION generate_customer_account_number();

-- Function to generate service account IDs
CREATE OR REPLACE FUNCTION generate_service_account_id()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.service_account_id IS NULL THEN
        NEW.service_account_id := UPPER(SUBSTRING(NEW.service_id::TEXT, 1, 3)) || LPAD(nextval('service_account_seq')::TEXT, 6, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create sequence for service account IDs
CREATE SEQUENCE IF NOT EXISTS service_account_seq START 100001;

-- Trigger to generate service account IDs
CREATE TRIGGER generate_service_account_id_trigger
    BEFORE INSERT ON customer_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION generate_service_account_id();

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Axymix staff roles (for Axymix employees — separate from customer-company roles)
CREATE TABLE axymix_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) UNIQUE NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]',
  is_system_role BOOLEAN DEFAULT false,
  created_by UUID REFERENCES customers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Axymix staff membership (links a customer account to an Axymix role)
CREATE TABLE axymix_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID UNIQUE NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES axymix_roles(id) ON DELETE RESTRICT,
  is_active BOOLEAN DEFAULT true,
  invited_by UUID REFERENCES customers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_axymix_staff_customer ON axymix_staff(customer_id);

-- Seed system roles
INSERT INTO axymix_roles (name, display_name, permissions, is_system_role) VALUES
  ('superadmin', 'Super Administrator', '["view_customers","edit_customers","suspend_customers","view_sessions","kill_sessions","view_service_stats","manage_staff","manage_roles","manage_security"]', true),
  ('admin',      'Administrator',       '["view_customers","edit_customers","suspend_customers","view_sessions","kill_sessions","view_service_stats"]', true),
  ('support',    'Support Staff',       '["view_customers","view_sessions","view_service_stats"]', true)
ON CONFLICT (name) DO NOTHING;

-- Sales leads / contact form submissions
CREATE TABLE leads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_name VARCHAR(255) NOT NULL,
    contact_name VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255) UNIQUE NOT NULL,
    contact_phone VARCHAR(50),
    fleet_size INTEGER,
    current_challenges TEXT,
    status VARCHAR(20) DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'proposed', 'activated', 'rejected')),
    assigned_to VARCHAR(255),
    proposed_plan TEXT,
    proposed_price DECIMAL(10,2),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_leads_status ON leads(status);
CREATE INDEX idx_leads_contact_email ON leads(contact_email);
CREATE INDEX idx_leads_assigned_to ON leads(assigned_to);

-- Apply update triggers
CREATE TRIGGER update_customers_updated_at BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_services_updated_at BEFORE UPDATE ON services FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_service_plans_updated_at BEFORE UPDATE ON service_plans FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_customer_subscriptions_updated_at BEFORE UPDATE ON customer_subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_leads_updated_at BEFORE UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
