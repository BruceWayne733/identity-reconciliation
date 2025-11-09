# Identity Reconciliation Service

A backend service for identity reconciliation that links customer contacts across multiple purchases using email and phone number matching.

## Overview

This service helps identify when different orders with different contact information belong to the same customer. It maintains a database of contacts and links them together when they share common email addresses or phone numbers.

## Features

- **Contact Linking**: Automatically links contacts that share email or phone number
- **Primary/Secondary Hierarchy**: Maintains a hierarchy where the oldest contact is primary
- **Identity Consolidation**: Returns consolidated contact information including all linked emails and phone numbers
- **Automatic Merging**: Merges primary contacts when they need to be linked

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL
- **ORM**: Prisma

## Prerequisites

- Node.js (v18 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

## Setup Instructions

### 1. Clone the repository

```bash
git clone <repository-url>
cd identity-reconciliation
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

Create a `.env` file in the root directory:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/identity_reconciliation?schema=public"
PORT=3000
```

Replace `user`, `password`, `localhost`, and `5432` with your PostgreSQL credentials.

### 4. Set up the database

```bash
# Generate Prisma Client
npm run prisma:generate

# Run database migrations
npm run prisma:migrate
```

This will create the `contacts` table in your database.

### 5. Start the server

**Development mode:**
```bash
npm run dev
```

**Production mode:**
```bash
npm run build
npm start
```

The server will start on port 3000 (or the port specified in your `.env` file).

## API Documentation

### Health Check

**Endpoint:** `GET /health`

**Response:**
```json
{
  "status": "ok",
  "message": "Identity Reconciliation Service is running"
}
```

### Identify Contact

**Endpoint:** `POST /identify`

**Request Body:**
```json
{
  "email": "user@example.com",
  "phoneNumber": "1234567890"
}
```

**Note:** At least one of `email` or `phoneNumber` must be provided. Both fields are optional but at least one is required.

**Response:**
```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["user@example.com", "another@example.com"],
    "phoneNumbers": ["1234567890"],
    "secondaryContactIds": [23, 45]
  }
}
```

**Response Fields:**
- `primaryContatctId`: ID of the primary contact (oldest contact in the chain)
- `emails`: Array of all unique emails (primary contact's email first)
- `phoneNumbers`: Array of all unique phone numbers (primary contact's phone first)
- `secondaryContactIds`: Array of IDs of all secondary contacts linked to the primary

## Examples

### Example 1: Creating a new contact

**Request:**
```json
{
  "email": "lorraine@hillvalley.edu",
  "phoneNumber": "123456"
}
```

**Response:**
```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": []
  }
}
```

### Example 2: Linking contacts with shared phone number

**Request (after Example 1):**
```json
{
  "email": "mcfly@hillvalley.edu",
  "phoneNumber": "123456"
}
```

**Response:**
```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu", "mcfly@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": [23]
  }
}
```

### Example 3: Merging two primary contacts

**Initial State:**
- Contact 11: email="george@hillvalley.edu", phone="919191" (primary)
- Contact 27: email="biffsucks@hillvalley.edu", phone="717171" (primary)

**Request:**
```json
{
  "email": "george@hillvalley.edu",
  "phoneNumber": "717171"
}
```

**Response:**
```json
{
  "contact": {
    "primaryContatctId": 11,
    "emails": ["george@hillvalley.edu", "biffsucks@hillvalley.edu"],
    "phoneNumbers": ["919191", "717171"],
    "secondaryContactIds": [27]
  }
}
```

Contact 27 is automatically converted to secondary and linked to Contact 11 (the older primary contact).

## Database Schema

### Contact Table

```sql
CREATE TABLE contacts (
  id SERIAL PRIMARY KEY,
  phoneNumber VARCHAR(255),
  email VARCHAR(255),
  linkedId INTEGER,
  linkPrecedence VARCHAR(20) DEFAULT 'primary',
  createdAt TIMESTAMP DEFAULT NOW(),
  updatedAt TIMESTAMP DEFAULT NOW(),
  deletedAt TIMESTAMP
);

CREATE INDEX idx_email ON contacts(email);
CREATE INDEX idx_phoneNumber ON contacts(phoneNumber);
CREATE INDEX idx_linkedId ON contacts(linkedId);
CREATE INDEX idx_email_phone ON contacts(email, phoneNumber);
```

## How It Works

1. **Contact Creation**: When a new contact is identified, it's created as a primary contact if no matching contacts exist.

2. **Contact Linking**: If a contact shares an email or phone number with an existing contact, they are linked together.

3. **Primary/Secondary Hierarchy**: The oldest contact (by `createdAt`) becomes the primary contact. All other linked contacts become secondary.

4. **Merging Primaries**: When two primary contacts need to be linked, the newer one is converted to secondary and linked to the older primary.

5. **Response Building**: The service returns consolidated information including all emails and phone numbers from linked contacts, with the primary contact's information listed first.

## Error Handling

The service returns appropriate HTTP status codes:

- `200`: Success
- `400`: Bad Request (missing required fields)
- `500`: Internal Server Error

## Testing

You can test the API using curl, Postman, or any HTTP client:

```bash
# Health check
curl http://localhost:3000/health

# Identify contact
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "phoneNumber": "1234567890"}'
```

## Deployment

### Using Render.com

1. Create a new PostgreSQL database on Render
2. Set the `DATABASE_URL` environment variable in your Render service
3. Set the `PORT` environment variable (Render provides this automatically)
4. Deploy your code to Render
5. Run migrations: `npm run prisma:migrate`

### Environment Variables for Production

- `DATABASE_URL`: PostgreSQL connection string
- `PORT`: Server port (optional, defaults to 3000)

## License

ISC

## Author

Built for Bitespeed Identity Reconciliation Task

