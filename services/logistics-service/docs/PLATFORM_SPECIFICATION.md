# Axymix Logistics Service - Platform Specification

**Version:** 1.0.0  
**Last Updated:** 2026-05-02  
**Status:** Planning Phase

---

## 🎯 **Product Vision**

A subscription-based cloud platform where **any company** (retail, courier, last-mile delivery) can:
- Manage their drivers and trucks
- Track shipments and movements
- Monitor **driver hours** (logbook, compliance, overtime)
- Pay monthly per active driver or per vehicle

**Success Metric:** Reduce driver compliance violations by 80% for customers.

---

## 💰 **Subscription Plans & Pricing**

### Plan Tiers

| Plan | Price | Drivers | Trucks | Shipments/mo | Driver Hours | Live Tracking | API Access | Support |
|------|-------|---------|--------|--------------|--------------|---------------|------------|---------|
| **Starter** | $99/mo | Up to 5 | Up to 3 | 500 | ✓ Basic log | ✗ | ✗ | Email |
| **Professional** | $299/mo | Up to 20 | Up to 10 | 2,000 | ✓ Compliance reports | ✓ (15 sec) | ✓ Read-only | Chat + Email |
| **Enterprise** | $999/mo | Unlimited | Unlimited | 10,000 | ✓ Real-time alerts + API hooks | ✓ (5 sec) | ✓ Full CRUD | Priority + Phone |
| **Custom** | Negotiated | 100+ | 50+ | Custom | ✓ Custom rules | ✓ Real-time | ✓ + Webhooks | Dedicated CS |

### Plan Parameters (Machine-readable)

```yaml
Starter:
  max_drivers: 5
  max_trucks: 3
  monthly_shipments_limit: 500
  features:
    driver_hours: "basic"  # just logs, no alerts
    live_tracking_interval_seconds: null
    api_rate_limit_per_minute: 10
    data_retention_days: 30
    export_reports: false
    webhooks: false

Professional:
  max_drivers: 20
  max_trucks: 10
  monthly_shipments_limit: 2000
  features:
    driver_hours: "compliance"  # alerts, weekly limits
    live_tracking_interval_seconds: 15
    api_rate_limit_per_minute: 60
    data_retention_days: 90
    export_reports: true
    webhooks: false

Enterprise:
  max_drivers: null  # unlimited
  max_trucks: null
  monthly_shipments_limit: 10000
  features:
    driver_hours: "real_time"  # live supervisor alerts
    live_tracking_interval_seconds: 5
    api_rate_limit_per_minute: 300
    data_retention_days: 365
    export_reports: true
    webhooks: true
    custom_sla_hours: 4
```

---

## 🚀 **Core Features**

### 1. Multi-Tenant Foundation
- Every piece of data has `tenant_id` 
- Tenants register themselves (company name, admin email, subdomain)
- One Super Admin can view all tenants for support
- Row Level Security (RLS) automatically isolates tenants

### 2. Driver Hours Tracking (Priority #1)
- Driver logbook: shift start, break start/end, shift end
- Automatic calculation: daily driving hours, weekly total, overtime
- Rest period enforcement: block shift creation if insufficient rest
- Exportable reports: PDF for DOT/compliance audits
- Alert supervisor when driver nearing limit (e.g., 30 min left)

### 3. Fleet Management
- Truck entity: license plate, dimensions, status, default driver
- Driver entity: name, license number, phone, assigned truck
- Assign/unassign drivers to trucks
- Default driver per truck (automatic assignment)

### 4. Shipment Tracking (Phase 2)
- Order → shipment flow
- Pickup → destination with timestamps
- Proof of delivery (photo, signature, barcode scan)
- Idle time detection
- Supervisor reassignment mid-route

### 5. Self-Service Onboarding
1. Company signs up (email, password, company name)
2. System creates tenant & admin user
3. Admin invites drivers/supervisors via email
4. Admin enters trucks, assigns default drivers
5. Start assigning shipments

### 6. Subscription & Billing
- Stripe integration for payments
- Feature flags based on active plan
- Usage tracking (driver count, shipment count)
- Automated downgrade/upgrade on plan change

---

## 🗄️ **Database Schema**

### Core Tables

```sql
-- Tenants (companies)
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  subdomain TEXT UNIQUE,
  logo_url TEXT,
  stripe_customer_id TEXT,
  plan TEXT DEFAULT 'starter',
  status TEXT DEFAULT 'active', -- active, suspended, trial
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Users (belong to one tenant)
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT CHECK (role IN ('super_admin', 'company_admin', 'supervisor', 'driver')),
  name TEXT,
  phone TEXT,
  driver_license_number TEXT, -- only for drivers
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, email)
);

-- Plans (seed data)
CREATE TABLE plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE, -- 'starter', 'professional', 'enterprise'
  price_monthly_cents INT NOT NULL,
  price_yearly_cents INT,
  limits JSONB NOT NULL,
  features JSONB NOT NULL,
  is_active BOOLEAN DEFAULT true
);

-- Tenant Subscriptions
CREATE TABLE tenant_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES plans(id),
  stripe_subscription_id TEXT UNIQUE,
  status TEXT CHECK (status IN ('active', 'past_due', 'canceled', 'trialing')),
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Trucks (per tenant)
CREATE TABLE trucks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  license_plate TEXT NOT NULL,
  make TEXT,
  model TEXT,
  year INT,
  length_m DECIMAL(5,2),
  width_m DECIMAL(5,2),
  height_m DECIMAL(5,2),
  max_weight_kg DECIMAL(10,2),
  default_driver_id UUID REFERENCES users(id),
  status TEXT DEFAULT 'available', -- available, assigned, maintenance
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Drivers (extends users with driver-specific fields)
CREATE TABLE drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  current_truck_id UUID REFERENCES trucks(id),
  is_on_duty BOOLEAN DEFAULT false,
  total_hours_this_week DECIMAL(5,2) DEFAULT 0,
  last_rest_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Driver Hours Logs (critical for compliance)
CREATE TABLE driver_hours_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID REFERENCES drivers(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  shift_id UUID, -- groups events into one shift
  event_type TEXT CHECK (event_type IN ('clock_in', 'clock_out', 'break_start', 'break_end')),
  occurred_at TIMESTAMPTZ DEFAULT NOW(),
  location_lat DECIMAL(10,8),
  location_lng DECIMAL(11,8),
  notes TEXT
);

-- Shifts (calculated from logs)
CREATE TABLE shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID REFERENCES drivers(id) ON DELETE CASCADE,
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  total_hours DECIMAL(5,2),
  driving_hours DECIMAL(5,2),
  break_minutes DECIMAL(5,2),
  status TEXT DEFAULT 'active', -- active, completed
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Shipments
CREATE TABLE shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  driver_id UUID REFERENCES drivers(id),
  truck_id UUID REFERENCES trucks(id),
  pickup_address TEXT NOT NULL,
  pickup_lat DECIMAL(10,8),
  pickup_lng DECIMAL(11,8),
  delivery_address TEXT NOT NULL,
  delivery_lat DECIMAL(10,8),
  delivery_lng DECIMAL(11,8),
  status TEXT DEFAULT 'pending', -- pending, picked_up, in_transit, delivered, failed
  pickup_time TIMESTAMPTZ,
  delivery_time TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 🔧 **Technical Stack**

### Backend
- **Express.js** with TypeScript
- **PostgreSQL** with Row Level Security (RLS)
- **Redis** for caching and sessions
- **Socket.io** for real-time updates
- **JWT** for authentication
- **Stripe** for payments
- **Winston** for logging

### Frontend
- **React** with TypeScript
- **Material-UI** or **Tailwind CSS**
- **Socket.io client** for real-time
- **React Query** for data fetching
- **React Router** for navigation

### Infrastructure
- **Docker** containers
- **Nginx** for reverse proxy
- **SSL/TLS** certificates
- **CDN** for static assets

---

## 📋 **Compliance Requirements**

### FMCSA Regulations (US)
- **14-hour on-duty limit** per day
- **11-hour driving limit** per day
- **30-minute break** after 8 hours driving
- **10-hour off-duty requirement** between shifts
- **60-hour weekly limit** (7 consecutive days)
- **34-hour restart** requirement

### Data Retention
- **Driver logs**: 6 months minimum
- **Location data**: 90 days
- **Shipment records**: 2 years
- **Compliance reports**: 3 years

---

## 🚀 **Implementation Phases**

### Phase 1: Foundation (Week 1-2)
- [x] Database schema with RLS
- [x] Authentication system
- [x] Tenant management
- [ ] Driver hours logging
- [ ] Basic reporting

### Phase 2: Core Features (Week 3-4)
- [ ] Fleet management
- [ ] Shift management
- [ ] Compliance alerts
- [ ] Mobile app for drivers

### Phase 3: Advanced Features (Week 5-6)
- [ ] Shipment tracking
- [ ] Live GPS tracking
- [ ] Advanced reporting
- [ ] API for integrations

### Phase 4: Production (Week 7-8)
- [ ] Payment integration
- [ ] Performance optimization
- [ ] Security hardening
- [ ] Documentation

---

## 🎯 **Success Metrics**

### Technical Metrics
- **API response time** < 200ms
- **Database query time** < 50ms
- **Real-time latency** < 100ms
- **Uptime** > 99.9%

### Business Metrics
- **Customer acquisition** rate
- **Driver compliance** improvement
- **Customer retention** rate
- **Support ticket** reduction

---

## 📞 **Customer Support**

### Support Tiers
- **Starter**: Email support (24-48h response)
- **Professional**: Chat + Email (8-16h response)
- **Enterprise**: Priority + Phone (2-4h response)
- **Custom**: Dedicated account manager

### Self-Service
- **Comprehensive documentation**
- **Video tutorials**
- **FAQ section**
- **Community forum**

---

*This specification serves as the master document for the Axymix Logistics Service implementation.*
