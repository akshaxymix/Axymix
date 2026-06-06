# Axymix Platform

A comprehensive multi-service platform with microservices architecture, featuring customer management, service subscriptions, and real-time logistics tracking.

## 🏗️ Architecture

### **Monorepo Structure**
```
Axymix/
├── package.json                 # Root workspace configuration
├── docker-compose.yml          # Multi-service orchestration
├── .env.example                 # Environment configuration template
├── README.md                    # This file
├── shared/
│   └── database/
│       └── schema.sql           # Shared database schema
├── services/
│   ├── gateway/                 # API Gateway & Authentication
│   └── logistics-service/       # Logistics Management Microservice
└── Website/                     # React Frontend
```

### **Services Overview**

| Service | Port | Description |
|---------|------|-------------|
| **Website** | 3000 | React frontend with customer portal |
| **Gateway** | 3001 | API Gateway, authentication, and routing |
| **Logistics** | 3002 | Vehicle, driver, and route management |
| **PostgreSQL** | 5432 | Shared database for all services |
| **Redis** | 6379 | Caching and session management |

## 🚀 Quick Start

### **Prerequisites**
- Docker & Docker Compose
- Node.js 18+ (for local development)
- PostgreSQL client (optional)

### **1. Environment Setup**
```bash
# Copy environment template
cp .env.example .env

# Edit environment variables
nano .env
```

### **2. Start with Docker**
```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### **3. Access the Platform**
- **Frontend**: http://localhost:3000
- **API Gateway**: http://localhost:3001/health
- **Logistics Service**: http://localhost:3002/health

## 📋 Features

### **Customer Management**
- ✅ Multi-step registration with service selection
- ✅ JWT-based authentication with refresh tokens
- ✅ Customer dashboard with subscription management
- ✅ Role-based access control per service

### **Service Architecture**
- ✅ Shared customer database
- ✅ Independent service databases
- ✅ Microservice communication via API Gateway
- ✅ Real-time updates with Socket.io
- ✅ Plan-based resource limits

### **Logistics Service**
- ✅ Vehicle management with tracking
- ✅ Driver management and assignment
- ✅ Route planning and monitoring
- ✅ Real-time location updates
- ✅ Maintenance scheduling
- ✅ Plan-based limits (vehicles, drivers)

### **Security Features**
- ✅ JWT authentication with expiration
- ✅ Rate limiting per endpoint
- ✅ Request validation and sanitization
- ✅ Secure session management
- ✅ Database connection encryption

## 🛠️ Development

### **Local Development Setup**
```bash
# Install dependencies for all workspaces
npm install

# Start development servers
npm run dev

# Build all services
npm run build

# Run tests
npm test
```

### **Database Management**
```bash
# Initialize database (runs automatically with Docker)
docker-compose exec postgres psql -U axymix_user -d axymix_platform -f /docker-entrypoint-initdb.d/schema.sql

# Connect to database
docker-compose exec postgres psql -U axymix_user -d axymix_platform
```

### **Service-Specific Development**
```bash
# Gateway service
cd services/gateway
npm run dev

# Logistics service
cd services/logistics-service
npm run dev

# Frontend
cd Website
npm start
```

## 📊 API Documentation

### **Authentication Endpoints**
```
POST /api/auth/register     # Customer registration
POST /api/auth/login        # Customer login
POST /api/auth/refresh      # Token refresh
POST /api/auth/logout       # Logout
GET  /api/auth/verify       # Token verification
```

### **Customer Management**
```
GET  /api/customers/profile        # Customer profile
GET  /api/customers/subscriptions  # Active subscriptions
```

### **Services Catalog**
```
GET  /api/services                 # All available services
GET  /api/services/:id            # Service details with plans
GET  /api/services/:id/plans       # Service pricing plans
```

### **Logistics Service**
```
GET  /api/vehicles                 # List vehicles
POST /api/vehicles                 # Create vehicle
PUT  /api/vehicles/:id             # Update vehicle
POST /api/vehicles/:id/location    # Update location

GET  /api/drivers                   # List drivers
POST /api/drivers                   # Create driver
PUT  /api/drivers/:id               # Update driver

GET  /api/routes                    # List routes
POST /api/routes                    # Create route
PUT  /api/routes/:id                # Update route

GET  /api/tracking/live             # Live tracking
GET  /api/tracking/stats            # Tracking statistics
```

## 🔧 Configuration

### **Environment Variables**
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_URL`: Redis connection string
- `JWT_SECRET`: JWT signing secret
- `FRONTEND_URL`: Frontend URL for CORS
- `GOOGLE_MAPS_API_KEY`: Maps integration (optional)

### **Service Plans**
Logistics service plans include:
- **Starter**: 10 vehicles, 20 drivers
- **Professional**: 50 vehicles, 100 drivers
- **Enterprise**: Unlimited vehicles and drivers

## 🚦 Deployment

### **Production Deployment**
```bash
# Set production environment
export NODE_ENV=production

# Use production Docker Compose
docker-compose -f docker-compose.prod.yml up -d

# Scale services
docker-compose up -d --scale gateway=2 --scale logistics-service=3
```

### **Health Checks**
All services include health check endpoints:
- Gateway: `/health`
- Logistics: `/health`
- Frontend: Available via HTTP status

## 🔍 Monitoring & Logging

### **Log Management**
```bash
# View all service logs
docker-compose logs

# View specific service logs
docker-compose logs gateway
docker-compose logs logistics-service
docker-compose logs website
docker-compose logs postgres
```

### **Health Monitoring**
```bash
# Check service health
curl http://localhost:3001/health
curl http://localhost:3002/health
```

## 🧪 Testing

### **Run Tests**
```bash
# Run all tests
npm test

# Run specific service tests
cd services/gateway && npm test
cd services/logistics-service && npm test
```

### **API Testing**
```bash
# Test gateway health
curl http://localhost:3001/health

# Test service catalog
curl http://localhost:3001/api/services

# Test authentication
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License.

## 🆘 Support

For issues and questions:
1. Check the [Issues](https://github.com/akshaxymix/Axymix/issues) page
2. Create a new issue with detailed description
3. Include logs and environment details

## 🔄 Version History

- **v1.0.0** - Initial platform release
  - Customer registration and authentication
  - Logistics service with vehicle/driver management
  - Real-time tracking and updates
  - Docker containerization

---

**Built with ❤️ by the Axymix Team**
