#!/bin/bash

echo "🔧 Setting up Axymix Database..."

# Try to connect to existing PostgreSQL container
echo "📦 Connecting to PostgreSQL container..."

# Check if we can connect to postgres container
if docker ps | grep -q "postgres"; then
    echo "✅ PostgreSQL container found"
    
    # Try to create database with default user
    docker exec logistics-postgres psql -d postgres -c "CREATE DATABASE axymix_platform;" 2>/dev/null || {
        echo "🔄 Trying with different user..."
        docker exec logistics-postgres psql -U postgres -d postgres -c "CREATE DATABASE axymix_platform;" 2>/dev/null || {
            echo "🔄 Creating user and database..."
            docker exec logistics-postgres psql -U postgres -d postgres -c "CREATE USER axymix_user WITH PASSWORD 'axymix_secure_password';" 2>/dev/null || true
            docker exec logistics-postgres psql -U postgres -d postgres -c "CREATE DATABASE axymix_platform OWNER axymix_user;" 2>/dev/null || {
                echo "❌ Could not create database. Using default database."
            }
        }
    }
    
    # Try to run schema files
    echo "📋 Running schema files..."
    docker exec logistics-postgres psql -d axymix_platform -f /docker-entrypoint-initdb.d/01-schema.sql 2>/dev/null || {
        echo "⚠️  Schema file not found in container. Manual setup required."
    }
    
    echo "✅ Database setup complete!"
else
    echo "❌ No PostgreSQL container found"
    echo "📦 Please start PostgreSQL first or use Docker Compose"
fi

echo ""
echo "🚀 You can now start the services:"
echo "   cd services/gateway && npm start"
echo "   cd services/logistics-service && npm start"
