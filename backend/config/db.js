const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

// SQLite stores everything in a single file - no separate database server to
// install or run (that's the whole point of switching from MongoDB).
// Override the location with DB_PATH if you ever want it somewhere else.
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, '..', 'data', 'app.db');

// Make sure the data/ folder exists before SQLite tries to create the file.
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

// WAL mode: faster concurrent reads/writes, safer against corruption.
db.exec('PRAGMA journal_mode = WAL');
// Enforce foreign keys (users/tickets references) so orphaned rows are
// impossible instead of just discouraged.
db.exec('PRAGMA foreign_keys = ON');

// Schema. `CREATE TABLE IF NOT EXISTS` makes this idempotent - safe to run
// on every boot. Timestamps are ISO-8601 strings, same format Mongoose used.
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('engineer','employee')),
  isHead INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('hardware','software','network','access','other')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','in_progress','resolved','closed')),
  createdBy INTEGER NOT NULL REFERENCES users(id),
  assignedTo INTEGER REFERENCES users(id),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author INTEGER NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'general' CHECK (type IN ('ticket_created','ticket_assigned','ticket_in_progress','ticket_resolved','ticket_closed','comment_added','general')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  ticket INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
  read INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_createdBy ON tickets(createdBy);
CREATE INDEX IF NOT EXISTS idx_tickets_assignedTo ON tickets(assignedTo);
CREATE INDEX IF NOT EXISTS idx_comments_ticket ON comments(ticket, createdAt);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user, read);
`);

console.log(`SQLite connected: ${DB_PATH}`);

// HEAD_ENGINEER_EMAIL: free-tier friendly way to make yourself head engineer.
// Render's Shell/console cost money, so instead you set this env var and any
// engineer with that email is auto-promoted on every boot (and on registration,
// see authController). Idempotent - harmless if the user doesn't exist yet.
if (process.env.HEAD_ENGINEER_EMAIL) {
  const info = db
    .prepare("UPDATE users SET isHead = 1 WHERE email = ? AND role = 'engineer'")
    .run(String(process.env.HEAD_ENGINEER_EMAIL).trim().toLowerCase());
  if (info.changes > 0) console.log(`HEAD_ENGINEER_EMAIL: promoted ${process.env.HEAD_ENGINEER_EMAIL}`);
}

module.exports = db;
