# IT Support & Service Desk Management System

A full-stack application where employees raise IT support tickets and support
engineers manage, assign, and resolve them.

## Tech Stack
- **Frontend:** React (Vite), React Router, Axios, Bootstrap 5
- **Backend:** Node.js, Express.js
- **Database:** SQLite (Node's built-in `node:sqlite` — no extra packages, no DB server to install)
- **Auth:** JWT + bcrypt
- **Testing:** Postman (manual collection - see API Reference below)

## Architecture

```
React (Vite dev server, :5173)
   │  Axios HTTP requests, JWT in Authorization header
   ▼
Express API (:5000)
   │  routes -> middleware (auth) -> controllers -> models
   ▼
SQLite (single file: backend/data/app.db)
```

Every feature follows the same chain: **React → Axios → Express route →
middleware → controller → SQL → JSON response → React state update → UI
re-render.**

## Local Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
# edit .env: set a real JWT_SECRET. No database to install or connect to -
# SQLite creates the file (backend/data/app.db) automatically on first start.
# optional email: set BREVO_API_KEY + EMAIL_FROM (see below). Without them,
# emails are logged to the backend console instead.
npm install
npm run dev        # requires nodemon (devDependency) - or `npm start`
```
Backend runs at `http://localhost:5000`. Health check: `GET /api/health`.
Requires Node.js **23.4+** (for the built-in `node:sqlite` module).

### 2. Frontend
```bash
cd frontend
cp .env.example .env   # VITE_API_URL=http://localhost:5000/api
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

## Roles
- **employee** – raises tickets (the only role that can file complaints), sees only their own tickets, can comment
- **engineer** – sees all tickets, gets alerted when new tickets arrive, takes/assigns tickets, changes status, deletes tickets, comments
- **head engineer** – everything engineers can do, plus user management: creates engineers and employees from the **Users** page

Note: public registration only allows `employee` or `engineer`. The head
engineer flag (`isHead: true`) is set once directly in the database — nobody
can grant it through the app. Two ways to promote your account:

**Option 1 – local dev (recommended).** Run the backend first (so
`backend/data/app.db` exists), then:
```bash
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('backend/data/app.db');db.prepare(\"UPDATE users SET isHead=1 WHERE email=?\").run('you@example.com');console.log('isHead set');"
```

**Option 2 – hosted (free tiers that block shell access).** Set the
`HEAD_ENGINEER_EMAIL` environment variable (e.g. Render → Environment) and any
**engineer** registered with that email is auto-promoted on every boot and on
registration. No shell needed.
```
HEAD_ENGINEER_EMAIL=you@example.com
```
Only the head engineer can access `/api/users` (all other engineers get 403).

## Ticket Workflow (enforced server-side)
```
open → assigned → in_progress → resolved → closed
```
Reopening is allowed one step back (`resolved → in_progress`,
`assigned → open`). Invalid transitions return `400`.

## API Reference

Base URL: `/api`

### Auth
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /auth/register | Public | Create account (employee/engineer only) |
| POST | /auth/login | Public | Returns JWT + user |
| GET | /auth/me | Private | Current logged-in user |
| POST | /auth/logout | Private | Client discards token (stateless JWT) |

### Users
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /users | Head Engineer | List all users |
| POST | /users | Head Engineer | Create a user (engineer or employee) |
| PATCH | /users/:id | Head Engineer | Update name/email/role or reset password |
| DELETE | /users/:id | Head Engineer | Delete a user (removes their tickets & notifications) |
| GET | /users/engineers | Private | List engineers (for assignment dropdown) |

### Notifications
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /notifications | Private | Current user's notifications (latest 50) |
| GET | /notifications/unread-count | Private | Unread notification count for the badge |
| PATCH | /notifications/:id/read | Private | Mark one notification as read |
| PATCH | /notifications/read-all | Private | Mark all notifications as read |

### Tickets
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /tickets | Employee | Create ticket (employees only — staff resolve, they don't raise) |
| GET | /tickets | Private | List tickets (filters: status, priority, category, assignedTo, search, page, limit) |
| GET | /tickets/stats/dashboard | Private | Dashboard aggregate stats |
| GET | /tickets/:id | Private | Get one ticket + its comments |
| PUT | /tickets/:id | Private | Edit ticket (owner or staff) |
| DELETE | /tickets/:id | Engineer | Delete ticket |
| PATCH | /tickets/:id/assign | Engineer | Assign to an engineer |
| PATCH | /tickets/:id/status | Engineer | Move status (validated transition) |

### Comments
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /tickets/:ticketId/comments | Private | Add comment |
| GET | /tickets/:ticketId/comments | Private | List comments on a ticket |

### Standard Error Response Shape
```json
{ "success": false, "message": "..." }
```
| Status | Meaning |
|---|---|
| 400 | Validation error / bad request |
| 401 | Not authenticated (missing/invalid/expired token, bad credentials) |
| 403 | Authenticated but not authorized (wrong role) |
| 404 | Resource or route not found |
| 500 | Unhandled server error |

## Database Schema (SQLite)

Four tables in `backend/data/app.db` (created automatically on startup by
`backend/config/db.js`). Related rows use **integer foreign keys** — e.g.
`tickets.createdBy` → `users.id`.

**users:** id, name, email (unique), password (bcrypt-hashed), role
(engineer/employee), isHead (0/1, true only for the head engineer), createdAt,
updatedAt.

**tickets:** id, title, description, category (enum), priority (enum), status
(enum), createdBy (FK users), assignedTo (FK users, nullable), createdAt,
updatedAt. Indexed on status, createdBy, assignedTo.

**comments:** id, ticket (FK tickets, cascade delete), author (FK users),
message, createdAt, updatedAt.

**notifications:** id, user (FK users, cascade delete), type (enum), title,
message, ticket (FK tickets, nullable), read (0/1), createdAt, updatedAt.
Indexed on user + read.

## What's Genuinely Implemented Here
Auth (register/login/JWT/bcrypt/protected routes/logout), 3 roles with
route- and query-level authorization, full ticket CRUD, assignment, enforced
status workflow, comments, dashboard stats via SQL `GROUP BY` (status counts,
high/critical priority count, engineer workload), search + 4 filter types with
pagination, centralized error handling with proper HTTP codes, and a working
React UI wired to all of it. Plus:

- **In-app notifications** — engineers are alerted the moment a ticket
  is raised, engineers are notified when a ticket is assigned to them, and
  ticket creators get notified on `in_progress` / `resolved` / `closed`. A
  notification bell in the navbar shows the unread count and a clickable list.
- **Email notifications** — the support team is emailed when a new ticket is
  raised, and the ticket creator is emailed when their ticket moves to
  **resolved** or **closed**. Assignments trigger an in-app (bell) notification
  only, so inboxes aren't spammed. Emails are sent through the **Brevo
  transactional email API**; if `BREVO_API_KEY` is not configured the email is
  logged to the server console instead, so the flow is testable locally.

### Email setup (Brevo REST API)
Emails are sent via Brevo's REST API (`POST /v3/smtp/email`) using Node's
native `fetch` — no extra npm packages needed. Configuration lives in `backend/.env`:

```ini
BREVO_API_KEY=xkeysib-....your-api-key          # Brevo -> SMTP & API -> API keys
EMAIL_FROM=your_verified_sender@example.com     # must be a verified Sender identity
EMAIL_FROM_NAME=IT Support Desk                 # optional display name
```

Tips:
- `BREVO_API_KEY` is the **API v3 key** (`xkeysib-...`), not the SMTP key.
- On Brevo's free tier you can send up to 300 emails/day; every email must be
  sent from an address you have verified as a **Sender identity** in Brevo
  (Settings -> Senders -> Add a sender, then confirm the email they send you).
  Set `EMAIL_FROM` to that verified address.
- If `BREVO_API_KEY` is missing or a placeholder, the app logs emails to the
  backend console instead of sending — handy for local dev.
- These same env vars work on deployment (Render, Railway, Vercel, etc.) — just
  set them as environment variables on your host.
- **Head engineer user management** — the head engineer (`isHead: true`) can
  create engineers and employees, edit names/emails/roles, reset passwords,
  and delete users from the **Users** page, without touching the database
  directly. Regular engineers get `403` on all user-management endpoints.

## What Is NOT Implemented (be honest about this on your resume/interviews)
- No automated test suite (Postman manual testing only — you write the
  collection yourself as you verify each endpoint)
- No file attachments on tickets
- No refresh tokens (single JWT with expiry only)
- No deployment set up yet

## Next Steps for You
1. Run both servers locally, create a few users of each role via
   `/register`, and manually verify every checkpoint against this README.
2. Build a Postman collection: one request per endpoint above, save example
   responses for both success and each error case.
3. Only once you can explain *why* each middleware/controller/schema
   decision was made (not just that it works) should this go on your resume.
