# Axymix Platform - Testing Guide & Walkthrough

This guide will walk you through testing the complete Axymix platform implementation.

## 🎯 **What Has Been Implemented**

### **1. Platform Architecture**
- ✅ **Monorepo structure** with npm workspaces
- ✅ **Docker Compose** orchestration for all services
- ✅ **Shared PostgreSQL database** with optimized schema
- ✅ **Redis** for caching and session management
- ✅ **API Gateway** for centralized routing and authentication

### **2. Customer Management System**
- ✅ **Multi-step registration** with service selection and plan pricing
- ✅ **JWT-based authentication** with secure refresh tokens
- ✅ **Customer dashboard** with subscription management
- ✅ **Role-based access control** per service
- ✅ **Account number generation** (AXY########) and service account IDs

### **3. Enhanced Website UI**
- ✅ **Modern landing page** with dynamic service showcase
- ✅ **Authentication-aware navigation** with user dropdown
- ✅ **Responsive design** optimized for all devices
- ✅ **Service catalog** with pricing and features
- ✅ **Customer registration flow** with progress indicators

### **4. Logistics Service Microservice**
- ✅ **Vehicle management** with real-time tracking
- ✅ **Driver management** with assignment capabilities
- ✅ **Route planning** and monitoring system
- ✅ **Real-time location updates** via Socket.io
- ✅ **Maintenance scheduling** and tracking
- ✅ **Plan-based resource limits** (vehicles, drivers)

### **5. Security & Performance**
- ✅ **Enterprise-grade authentication** with token expiration
- ✅ **Rate limiting** and request validation
- ✅ **Database connection encryption**
- ✅ **CORS configuration** and security headers
- ✅ **Error handling** and logging throughout

## 🚀 **Testing Instructions**

### **Option 1: Local Development (Recommended)**

#### **Step 1: Environment Setup**
```bash
# Navigate to project root
cd /Users/universal/Documents/personal/projects/startup/Axymix

# Copy environment template
cp .env.example .env

# Edit environment variables (optional for local testing)
nano .env
```

#### **Step 2: Install Dependencies**
```bash
# Install all workspace dependencies
npm install

# This will install dependencies for:
# - Root monorepo
# - Gateway service
# - Logistics service
# - Website frontend
```

#### **Step 3: Start Database Services**
```bash
# Start PostgreSQL and Redis (if you have Docker)
docker-compose up -d postgres redis

# Or use local PostgreSQL/Redis installations
```

#### **Step 4: Initialize Database**
```bash
# Create database and run schema
createdb axymix_platform
psql -d axymix_platform -f shared/database/schema.sql

# Or use Docker:
docker-compose exec postgres psql -U axymix_user -d axymix_platform -f /docker-entrypoint-initdb.d/schema.sql
```

#### **Step 5: Start Services**
```bash
# Start all services in development mode
npm run dev

# Or start services individually:
# Terminal 1 - Gateway:
cd services/gateway && npm run dev

# Terminal 2 - Logistics Service:
cd services/logistics-service && npm run dev

# Terminal 3 - Website:
cd Website && npm start
```

#### **Step 6: Test the Platform**
Open your browser and navigate to:
- **Frontend**: http://localhost:3000
- **API Gateway Health**: http://localhost:3001/health
- **Logistics Service Health**: http://localhost:3002/health

### **Option 2: Docker Testing**

#### **Step 1: Environment Setup**
```bash
cd /Users/universal/Documents/personal/projects/startup/Axymix
cp .env.example .env
```

#### **Step 2: Build and Start Services**
```bash
# Build all services
docker-compose build

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f
```

#### **Step 3: Access Services**
- **Frontend**: http://localhost:3000
- **Gateway**: http://localhost:3001/health
- **Logistics**: http://localhost:3002/health

## 🧪 **Testing Walkthrough**

### **Phase 1: Frontend Testing**

#### **1. Landing Page (http://localhost:3000)**
- ✅ Verify "Axymix" branding throughout
- ✅ Check service showcase displays correctly
- ✅ Test responsive design on different screen sizes
- ✅ Verify navigation links work

#### **2. Customer Registration**
1. Click "Get Started" or navigate to `/register`
2. **Step 1 - Account Creation**:
   - Enter email, password, confirm password
   - Test validation (password length, email format)
   - Click "Next"
3. **Step 2 - Personal Information**:
   - Enter first name, last name, phone, company
   - Click "Next"
4. **Step 3 - Service Selection**:
   - Select "Logistics Service"
   - Choose a plan (Starter, Professional, Enterprise)
   - Click "Create Account"
5. **Expected Result**: Redirect to dashboard

#### **3. Customer Login**
1. Navigate to `/login`
2. Enter credentials from registration
3. **Expected Result**: Redirect to dashboard

#### **4. Customer Dashboard**
1. Verify welcome message with customer name
2. Check account number display (AXY########)
3. View active subscriptions
4. Test logout functionality

### **Phase 2: API Testing**

#### **1. Gateway Health Check**
```bash
curl http://localhost:3001/health
# Expected: {"status":"healthy","service":"axymix-gateway",...}
```

#### **2. Service Catalog**
```bash
curl http://localhost:3001/api/services
# Expected: Array of available services
```

#### **3. Authentication Flow**
```bash
# Register customer
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123",
    "firstName": "Test",
    "lastName": "User",
    "selectedServices": [{"serviceId": "logistics-service", "planId": "starter"}]
  }'

# Login
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
```

#### **4. Customer Profile**
```bash
# Use token from login response
curl http://localhost:3001/api/customers/profile \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### **Phase 3: Logistics Service Testing**

#### **1. Service Health**
```bash
curl http://localhost:3002/health
# Expected: {"status":"healthy","service":"axymix-logistics-service",...}
```

#### **2. Vehicle Management**
```bash
# Create vehicle (requires auth token and service context)
curl -X POST http://localhost:3001/services/logistics-service/api/vehicles \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "x-service-account-id: YOUR_SERVICE_ACCOUNT_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "vehicleType": "truck",
    "make": "Ford",
    "model": "F-150",
    "year": 2023,
    "licensePlate": "ABC123"
  }'

# List vehicles
curl http://localhost:3001/services/logistics-service/api/vehicles \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "x-service-account-id: YOUR_SERVICE_ACCOUNT_ID"
```

#### **3. Real-time Tracking**
```bash
# Update vehicle location
curl -X POST http://localhost:3001/services/logistics-service/api/vehicles/VEHICLE_ID/location \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "x-service-account-id: YOUR_SERVICE_ACCOUNT_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "latitude": 40.7128,
    "longitude": -74.0060,
    "speed": 55.5
  }'
```

### **Phase 4: Integration Testing**

#### **1. End-to-End Customer Flow**
1. Register new customer
2. Select logistics service with professional plan
3. Login to dashboard
4. Verify subscription appears
5. Access logistics service through dashboard
6. Create vehicle and driver
7. Create route
8. Update vehicle location
9. Verify real-time updates

#### **2. Multi-Service Testing**
1. Register customer with multiple services
2. Verify each service gets unique account ID
3. Test service-specific authentication
4. Verify data isolation between services

#### **3. Security Testing**
1. Test JWT token expiration
2. Verify rate limiting on auth endpoints
3. Test unauthorized access attempts
4. Verify CORS configuration
5. Test input validation on all endpoints

## 🔍 **Troubleshooting**

### **Common Issues**

#### **Database Connection**
```bash
# Check PostgreSQL status
docker-compose ps postgres

# View database logs
docker-compose logs postgres

# Manual database connection
docker-compose exec postgres psql -U axymix_user -d axymix_platform
```

#### **Service Not Starting**
```bash
# Check service logs
docker-compose logs gateway
docker-compose logs logistics-service
docker-compose logs website

# Restart specific service
docker-compose restart gateway
```

#### **Frontend Issues**
```bash
# Clear build cache
cd Website && rm -rf dist && npm run build

# Check for port conflicts
lsof -i :3000
```

#### **Authentication Issues**
```bash
# Verify JWT secret is same in all services
grep JWT_SECRET .env services/gateway/.env services/logistics-service/.env

# Check token expiration
node -e "console.log(new Date(Date.now() + 24*60*60*1000))"
```

### **Debug Mode**

#### **Enable Debug Logging**
```bash
# Set debug environment
export DEBUG=*

# Start services with debug
npm run dev:debug
```

#### **Database Queries**
```bash
# Enable query logging
export PGPASSWORD=axymix_secure_password
psql -U axymix_user -d axymix_platform -c "ALTER SYSTEM SET log_statement = 'all';"
```

## 📊 **Expected Test Results**

### **Performance Metrics**
- **Frontend load time**: < 2 seconds
- **API response time**: < 500ms
- **Database queries**: < 100ms
- **Real-time updates**: < 100ms latency

### **Security Validation**
- ✅ JWT tokens expire correctly
- ✅ Rate limiting prevents abuse
- ✅ Input validation blocks malicious data
- ✅ CORS prevents cross-origin attacks
- ✅ Database connections are encrypted

### **Functional Requirements**
- ✅ Customers can register and select services
- ✅ Authentication works across all services
- ✅ Service data is properly isolated
- ✅ Real-time updates function correctly
- ✅ Plan limits are enforced

## 🎯 **Success Criteria**

The platform is working correctly when:

1. **Customer Registration**: Complete flow from signup to dashboard
2. **Service Access**: Customers can access subscribed services
3. **Real-time Features**: Location updates appear in real-time
4. **Security**: Authentication and authorization work properly
5. **Performance**: All services respond within acceptable time limits
6. **Error Handling**: Graceful error messages and recovery

## 📞 **Getting Help**

If you encounter issues:

1. **Check logs**: `docker-compose logs -f`
2. **Verify environment**: Ensure `.env` is configured correctly
3. **Check dependencies**: Run `npm install` in each service
4. **Database status**: Verify PostgreSQL is running and accessible
5. **Port conflicts**: Ensure ports 3000, 3001, 3002 are available

---

**Ready to test!** Follow these steps to experience the complete Axymix platform functionality.
