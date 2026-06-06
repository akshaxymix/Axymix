# Axymix Logistics Service - Development Notes

**Service:** Logistics SaaS Platform  
**Started:** 2026-05-02  
**Status:** Planning Phase  
**Version:** 1.0.0

---

## 🎯 **Key Decisions Made**

### Architecture
- **Modular Monolith** (not microservices initially)
- **PostgreSQL + Express.js** (100% open source)
- **Priority Feature**: Driver Hours Tracking (compliance-focused)
- **Tech Stack**: Express.js + TypeScript + PostgreSQL + Redis

### Customer Registration Flow
**Updated Process (Manual Sales)**

1. **Customer Registration Portal**
   - Public landing page with registration form
   - Collects: company name, contact info, fleet size, current challenges
   - Stores as "lead" status (not activated)

2. **Axymix Outreach**
   - Review registration leads
   - Contact customer to understand needs
   - Recommend appropriate plan and services

3. **Plan Selection & Pricing**
   - Axymix team selects plan (Starter/Professional/Enterprise)
   - May customize features or pricing
   - Send proposal to customer

4. **Manual Activation**
   - Customer accepts proposal
   - Axymix manually creates tenant account
   - Sends login credentials to customer
   - Customer can then add drivers, trucks, etc.

---

## 🗄️ **Database Enhancements Needed**

### Leads Table (Public, No Tenant Isolation)
```sql
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  fleet_size INT,
  current_challenges TEXT,
  status TEXT DEFAULT 'new', -- new, contacted, proposed, activated, rejected
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 📋 **Development Tasks**

### Sprint 0: Foundation (Week 1)
- [x] Set up PostgreSQL database (Docker/local)
- [x] Create database schema with tenant isolation
- [x] Implement authentication system (JWT + bcrypt)
- [x] Create project structure and package.json
- [ ] Install dependencies to fix TypeScript errors
- [ ] Build customer registration portal (landing page)
- [ ] Create lead management system for tracking registrations
- [ ] Build tenant creation flow (manual activation by Axymix)
- [ ] Create admin panel for managing leads and activations

### Sprint 1: Driver Hours MVP (Week 2-3)
- [ ] Driver CRUD operations
- [ ] Truck CRUD operations
- [ ] Driver clock in/out API
- [ ] Driver break tracking API
- [ ] Hours calculation engine
- [ ] Supervisor hours view
- [ ] Basic mobile app UI

---

## 🔧 **Environment Variables**

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/logistics_db
REDIS_URL=redis://localhost:6379

# Authentication
JWT_SECRET=your-super-secret-jwt-key
BCRYPT_ROUNDS=12

# External Services
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
MAPBOX_TOKEN=pk.eyJ1...

# App
NODE_ENV=development
PORT=3002
APP_NAME=LogisticsSaaS
APP_URL=http://localhost:3002
```

---

## 📊 **Compliance Rules**

### FMCSA Regulations
- **14-hour on-duty limit**
- **11-hour driving limit**
- **30-minute break** after 8 hours
- **10-hour off-duty requirement**

### Subscription Plans
- **Starter**: $99/mo (5 drivers, 3 trucks)
- **Professional**: $299/mo (20 drivers, 10 trucks)
- **Enterprise**: $999/mo (unlimited)

---

## 🏗️ **Multi-Tenant Architecture**

### Key Points
- Every table has `tenant_id`
- RLS policies enforce tenant isolation
- Super admin can bypass RLS with special key

### Extraction Criteria
- Extract module when CPU >10% for 7 days
- Or when team friction occurs
- Or when scaling requirements differ

---

## 🚀 **Next Steps**

1. Set up PostgreSQL project
2. Create database schema
3. Build tenant registration API
4. Implement driver hours tracking

---

## 💡 **Important Notes for Future Development**

### Code Organization
```
src/
├── modules/
│   ├── auth/
│   ├── driver-hours/
│   └── fleet/
├── shared/
│   ├── database/
│   └── middleware/
└── types/
```

### Key Services
- **Tenant Context**: `src/shared/database/rls.ts`
- **Hours Calculator**: `src/modules/driver-hours/calculator.ts`
- **Compliance Rules**: `src/modules/driver-hours/compliance.ts`

### Common Commands
```bash
# Development
npm run dev
npm run migrate
npm run test

# Database
psql -d logistics_db -f schema.sql

# Deployment
docker-compose up -d
```

---

*This document captures important development decisions and notes for the logistics service implementation.*
