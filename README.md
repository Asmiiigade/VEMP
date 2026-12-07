# Virtual Event Management Platform: Backend

A REST API built with Node.js and Express for a virtual event platform. It handles user registration and login, event scheduling, and participant management. All data is kept **in memory** in plain arrays, so it resets when the server restarts.

- **Auth:** passwords are hashed with **bcrypt**. Sessions use **JWT** bearer tokens.
- **Roles:** an `organizer` creates and manages events. An `attendee` browses events and registers for them.
- **Email:** sent with **Nodemailer** using `async/await`, after sign-up, after registering for an event, and when an event is cancelled.

## Getting started

Requires Node.js 18 or later.

```bash
npm install
cp .env.example .env     # optional; sensible defaults are used otherwise
npm start                # http://localhost:3000
npm run dev              # restart on file changes
npm test                 # run the Jest + Supertest suite
```

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `JWT_SECRET` | dev-only fallback | Secret used to sign tokens. **Required when `NODE_ENV=production`.** |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |
| `BCRYPT_SALT_ROUNDS` | `10` | bcrypt cost factor |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | unset | SMTP server for real email delivery |
| `EMAIL_FROM` | `Virtual Events <no-reply@virtual-events.local>` | Sender address |

**Email without SMTP:** if `SMTP_HOST` is not set, Nodemailer's JSON transport builds each message without sending it, and the server logs a line such as `[email] (not delivered, no SMTP configured) to=... subject="..."`. To deliver real emails, set the `SMTP_*` variables. A free [Ethereal](https://ethereal.email) test inbox works well for this.

## API

Send the token from `/register` or `/login` in a header: `Authorization: Bearer <token>`.
Request and response bodies are JSON. Errors look like `{ "error": "message", "details": [...] }`.

### Auth

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/register` | none | Create an account. Body: `name`, `email`, `password` (6+ chars), optional `role` (`organizer` or `attendee`, default `attendee`). Returns `{ user, token }` and sends a welcome email. |
| POST | `/login` | none | Body: `email`, `password`. Returns `{ user, token }`. |
| GET | `/users/me` | any user | The current user's profile |

### Events

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/events` | any user | List all events, sorted by date and time |
| GET | `/events/:id` | any user | Get one event |
| POST | `/events` | organizer | Create an event |
| PUT | `/events/:id` | organizer who created it | Update any subset of the event's fields |
| DELETE | `/events/:id` | organizer who created it | Delete the event and email its participants. Returns `204`. |

Event fields:

| Field | Type | Notes |
|---|---|---|
| `title` | string | required |
| `description` | string | required |
| `date` | `YYYY-MM-DD` | required; date and time together must be in the future |
| `time` | `HH:mm` (24h) | required |
| `location` | string | optional, e.g. a meeting link |
| `capacity` | positive integer | optional; omit for no limit |

Responses also include `id`, `organizerId`, `participantCount`, `spotsLeft`, `createdAt` and `updatedAt`.

### Participants

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/events/:id/register` | any user | Register for an event and receive a confirmation email |
| DELETE | `/events/:id/register` | any user | Cancel your registration |
| GET | `/users/me/registrations` | any user | Events you are registered for |
| GET | `/users/me/events` | organizer | Events you created |
| GET | `/events/:id/participants` | organizer who created it | The event's participant list |

Registration is refused with `409` if you are already registered or the event is full, and with `400` if the event has already started or you organize it.

### Example

```bash
# 1. Create an organizer and keep the token
curl -s -X POST localhost:3000/register -H "Content-Type: application/json" \
  -d '{"name":"Olga","email":"olga@example.com","password":"secret123","role":"organizer"}'

# 2. Create an event
curl -s -X POST localhost:3000/events -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ORGANIZER_TOKEN>" \
  -d '{"title":"Node.js Meetup","description":"Talks","date":"2099-06-15","time":"18:30","capacity":100}'

# 3. As an attendee, register for it
curl -s -X POST localhost:3000/events/<EVENT_ID>/register -H "Authorization: Bearer <ATTENDEE_TOKEN>"
```

### Postman collection

[`postman/VEMP.postman_collection.json`](postman/VEMP.postman_collection.json) has a request for every endpoint, including the error cases (401, 403, 409 and so on). Each request checks its own response.

1. In Postman, choose **Import** and select the file.
2. Start the server with `npm start`.
3. Run the requests from top to bottom, or click **Run collection**.

The register and login requests save `organizerToken` and `attendeeToken`, and Create Event saves `eventId`, so you never copy them by hand. Each run uses new email addresses, so you can run it again without restarting the server. If your server isn't on port 3000, change the `baseUrl` collection variable.

## Project structure

```
src/
  app.js                 Express app: middleware and routes
  server.js              Starts the HTTP server
  config.js              Settings read from environment variables
  data/store.js          In-memory storage (users and events arrays)
  middleware/auth.js     JWT authentication and role checks
  middleware/error.js    404 handler and JSON error responses
  controllers/           Request handlers for auth, events and users
  routes/                Route definitions
  services/emailService.js  Nodemailer email notifications
  utils/                 Validation, serializers, HttpError
tests/                   Jest + Supertest tests
```

## Design notes

- **Emails do not slow down or break requests.** Each email is an `async` function that returns a Promise. The controllers hand it to `emailService.dispatch()`, which runs it in the background and logs any failure, so a mail-server problem never fails a sign-up or registration. Cancellation emails go out in parallel with `Promise.allSettled`.
- **Who can change what.** Organizers can only update, delete or view participants of events they created. Any other organizer gets `403`.
- **Login errors.** An unknown email and a wrong password return the same `401` message, so the API does not reveal which emails have accounts.
- **Password hashes never leave the server.** API responses never include `passwordHash`.
