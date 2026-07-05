# Backend Ledger

Backend Ledger is a Node.js and MongoDB-based financial ledger API for managing users, accounts, balances, and money transfers with immutable ledger records and transaction safety.

## What It Does

- Lets users register, log in, and log out with JWT-based authentication.
- Lets authenticated users create accounts, list their accounts, and check balances.
- Supports account-to-account transfers with currency validation, idempotency keys, and MongoDB transactions.
- Keeps an immutable ledger history for every debit and credit entry.
- Optionally sends Gmail notifications for registration and transaction events.

## Tech Stack

- Node.js
- Express.js
- MongoDB with Mongoose
- JWT authentication
- bcryptjs for password hashing
- Nodemailer for email notifications
- Node test runner for automated tests

## Project Features

- User authentication with register, login, and logout endpoints.
- JWT stored in a cookie and also returned in the API response.
- Protected account routes and transaction routes.
- Account currency support, including INR, USD, JPY, KWD, and any valid three-letter currency code supported by JavaScript Intl formatting.
- Transaction idempotency to prevent duplicate transfers when the same request is retried.
- MongoDB transactions to keep transfer writes consistent.
- Immutable ledger entries that cannot be updated or deleted.
- Token blacklisting on logout.
- Optional Gmail OAuth email notifications.
- Automated tests for money utilities and model validation.

## Prerequisites

- Node.js 18 or later
- MongoDB Atlas or a local MongoDB instance
- Postman for API testing
- Optional: a Gmail account if you want email notifications

## Installation

1. Clone or open the project folder.
2. Install dependencies:

```bash
npm install
```

## Environment Variables

Create a `.env` file in the project root.

```env
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-url>/<database>?appName=Backend-Ledger
JWT_SECRET=your_long_random_secret
PORT=3000

# Optional Gmail OAuth email settings
EMAIL_ENABLED=false
EMAIL_USER=
CLIENT_ID=
CLIENT_SECRET=
REFRESH_TOKEN=
```

### Notes

- `MONGO_URI` can point to MongoDB Atlas or a local MongoDB server.
- `JWT_SECRET` should be a long random string.
- Leave `EMAIL_ENABLED=false` if you do not want Gmail notifications yet.
- If you enable email, fill in the Gmail OAuth values first.

## MongoDB Atlas Setup

1. Create a MongoDB Atlas cluster.
2. Create a database user and password.
3. Allow your current IP address in Network Access.
4. Copy the connection string from Atlas.
5. Paste it into `MONGO_URI` in `.env`.

If you use MongoDB Compass, you can paste the same connection string there to inspect the database collections.

## Run The App

```bash
npm start
```

For development with auto-reload:

```bash
npm run dev
```

The server listens on `http://localhost:3000` by default.

## Health Check

Open:

```bash
GET /
```

Response:

```text
Ledger Service is up and running
```

## API Endpoints

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`

Example register body:

```json
{
  "name": "Amit",
  "email": "amit@example.com",
  "password": "secret123"
}
```

Example login body:

```json
{
  "email": "amit@example.com",
  "password": "secret123"
}
```

### Accounts

Protected routes require a valid JWT in either:

- the `token` cookie, or
- the `Authorization: Bearer <token>` header

Endpoints:

- `POST /api/accounts`
- `GET /api/accounts`
- `GET /api/accounts/balance/:accountId`

Example create account body:

```json
{
  "currency": "INR"
}
```

If `currency` is omitted, the API defaults to `INR`.

### Transactions

Protected routes require a valid JWT.

Endpoints:

- `POST /api/transactions`
- `POST /api/transactions/system/initial-funds`

Example transfer body:

```json
{
  "fromAccount": "66a111111111111111111111",
  "toAccount": "66a222222222222222222222",
  "amount": 250.75,
  "idempotencyKey": "transfer-001"
}
```

Example initial funds body:

```json
{
  "toAccount": "66a222222222222222222222",
  "amount": 5000,
  "idempotencyKey": "seed-001"
}
```

### System User Route

`POST /api/transactions/system/initial-funds` is restricted to users marked as `systemUser`.

## How Transfers Work

- The source account must belong to the logged-in user.
- Both accounts must be `ACTIVE`.
- Both accounts must use the same currency.
- The request must include a valid `idempotencyKey`.
- The transfer runs inside a MongoDB transaction.
- Ledger entries are created for both sides of the transfer.
- The transaction status is updated to `COMPLETED` only after the ledger entries are written.

## Email Notifications

Email support is optional.

- Set `EMAIL_ENABLED=false` to disable mail.
- Set `EMAIL_ENABLED=true` only after filling Gmail OAuth credentials.
- Emails are sent for:
  - new user registration
  - successful transfers
  - failed transfers

If Gmail OAuth is enabled, the app uses:

- `EMAIL_USER`
- `CLIENT_ID`
- `CLIENT_SECRET`
- `REFRESH_TOKEN`

## Automated Tests

Run the test suite with:

```bash
npm test
```

The tests cover:

- currency normalization and formatting
- amount validation
- model validation rules

## Project Structure

```text
src/
  config/
  controllers/
  middleware/
  models/
  routes/
  services/
  utils/
test/
server.js
```

## Practical Usage With Postman

1. Start the server.
2. Register a user.
3. Log in and copy the returned token.
4. Create an account.
5. Create another account if you want to test transfers.
6. Send the token as a cookie or as `Authorization: Bearer <token>`.
7. Call the account and transaction endpoints.

## Security Notes

- Never commit `.env` or real credentials.
- Keep `JWT_SECRET` private.
- Use the same currency on both sides of a transfer.
- Use unique `idempotencyKey` values for each transfer request.

## License

ISC
