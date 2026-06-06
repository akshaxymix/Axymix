#!/bin/bash

echo "🚀 Starting Axymix Platform Services..."

# Navigate to project root
cd /Users/universal/Documents/personal/projects/startup/Axymix

# Start Gateway Service
echo "📡 Starting Gateway Service..."
cd services/gateway
npm start &
GATEWAY_PID=$!

# Wait a moment for gateway to start
sleep 3

# Start Logistics Service
echo "🚚 Starting Logistics Service..."
cd ../logistics-service
npm start &
LOGISTICS_PID=$!

# Wait for services to start
sleep 5

# Test services
echo "🧪 Testing Services..."

# Test Gateway Health
echo "📊 Testing Gateway Health..."
curl -s http://localhost:3001/health || echo "❌ Gateway not responding"

# Test Logistics Health  
echo "📊 Testing Logistics Health..."
curl -s http://localhost:3002/health || echo "❌ Logistics service not responding"

# Test Lead Registration
echo "📝 Testing Lead Registration..."
curl -s -X POST http://localhost:3001/api/leads \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Test Company",
    "contactName": "John Doe", 
    "contactEmail": "john@test.com",
    "fleetSize": 5
  }' || echo "❌ Lead registration failed"

# Test Service Catalog
echo "📋 Testing Service Catalog..."
curl -s http://localhost:3001/api/services || echo "❌ Service catalog failed"

echo ""
echo "✅ Services started!"
echo "🌐 Frontend: http://localhost:3000"
echo "📡 Gateway: http://localhost:3001/health"
echo "🚚 Logistics: http://localhost:3002/health"
echo ""
echo "📝 To test the new features:"
echo "   curl -X POST http://localhost:3001/api/leads -H 'Content-Type: application/json' -d '{\"companyName\":\"Test Co\",\"contactName\":\"John Doe\",\"contactEmail\":\"john@test.com\"}'"
echo ""
echo "🛑 To stop services:"
echo "   kill $GATEWAY_PID $LOGISTICS_PID"
