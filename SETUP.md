# Quick Setup Guide

## Prerequisites
- Node.js v18+
- PostgreSQL v12+
- npm or yarn

## Step-by-Step Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Database
Create a `.env` file:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/identity_reconciliation?schema=public"
PORT=3000
```

### 3. Initialize Database
```bash
# Generate Prisma Client
npm run prisma:generate

# Create database and run migrations
npm run prisma:migrate
```

### 4. Start Server
```bash
# Development
npm run dev

# Production
npm run build
npm start
```

## Verify Installation

### Health Check
```bash
curl http://localhost:3000/health
```

### Test Identify Endpoint
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "phoneNumber": "1234567890"}'
```

## Troubleshooting

### Database Connection Issues
- Verify PostgreSQL is running
- Check DATABASE_URL in `.env` file
- Ensure database exists: `CREATE DATABASE identity_reconciliation;`

### Migration Issues
- Reset database: `npx prisma migrate reset`
- Regenerate Prisma Client: `npm run prisma:generate`

### Port Already in Use
- Change PORT in `.env` file
- Or kill the process using port 3000

## Next Steps
- Review the main README.md for API documentation
- Test the endpoint with various scenarios
- Deploy to production (e.g., Render.com)

