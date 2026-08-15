const db = require('../config/db');
const bcrypt = require('bcryptjs');

// The models are the only place that talks to the database. Each one exposes
// the handful of queries this app needs (no generic ODM like Mongoose here -
// plain SQL, which also happens to be a great thing to know for interviews).
const SELECT_USER = `
  SELECT id AS _id, name, email, role, isHead, createdAt, updatedAt, password
  FROM users
`;

// Shape a SQLite row into the same object shape the controllers/frontend
// expect (Mongoose used `_id`, `isHead` as a boolean, ISO timestamps...).
const toUser = (row, includePassword = false) => {
  if (!row) return null;
  const user = {
    _id: row._id,
    name: row.name,
    email: row.email,
    role: row.role,
    isHead: !!row.isHead,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (includePassword) {
    user.password = row.password;
    // Attach the same instance-style method the old Mongoose model had, so
    // controllers can keep calling user.comparePassword(plainText).
    user.comparePassword = (candidate) => bcrypt.compare(candidate, row.password);
  }
  return user;
};

const User = {
  findOne({ email }) {
    const row = db
      .prepare(`${SELECT_USER} WHERE email = ?`)
      .get(String(email).trim().toLowerCase());
    return toUser(row);
  },

  findByEmailWithPassword(email) {
    const row = db
      .prepare(`${SELECT_USER} WHERE email = ?`)
      .get(String(email).trim().toLowerCase());
    return toUser(row, true);
  },

  findById(id) {
    const row = db.prepare(`${SELECT_USER} WHERE id = ?`).get(Number(id));
    return toUser(row);
  },

  findAll() {
    const rows = db.prepare(`${SELECT_USER} ORDER BY createdAt DESC`).all();
    return rows.map((r) => toUser(r));
  },

  create({ name, email, password, role }) {
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO users (name, email, password, role, isHead, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        name.trim(),
        String(email).trim().toLowerCase(),
        bcrypt.hashSync(password, 10),
        role,
        now,
        now
      );
    return User.findById(info.lastInsertRowid);
  },

  // Update only the fields that are present. Password (if given) is hashed
  // here, exactly like the old Mongoose pre-save hook did.
  update(id, { name, email, role, password } = {}) {
    const sets = [];
    const params = [];
    if (name) {
      sets.push('name = ?');
      params.push(name.trim());
    }
    if (email) {
      sets.push('email = ?');
      params.push(String(email).trim().toLowerCase());
    }
    if (role) {
      sets.push('role = ?');
      params.push(role);
    }
    if (password) {
      sets.push('password = ?');
      params.push(bcrypt.hashSync(password, 10));
    }
    if (sets.length === 0) return User.findById(id);
    sets.push('updatedAt = ?');
    params.push(new Date().toISOString());
    params.push(Number(id));
    db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return User.findById(id);
  },

  delete(id) {
    db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
  },

  // Free-tier friendly way to make someone head engineer without a shell
  // (Render's Shell/console cost money). Only engineers can be promoted.
  promoteByEmail(email) {
    const normalized = String(email).trim().toLowerCase();
    const info = db
      .prepare("UPDATE users SET isHead = 1, updatedAt = ? WHERE email = ? AND role = 'engineer'")
      .run(new Date().toISOString(), normalized);
    if (info.changes === 0) return null;
    return User.findOne({ email: normalized });
  },

  findEngineers() {
    return db
      .prepare(`SELECT id AS _id, name, email FROM users WHERE role = 'engineer' ORDER BY name`)
      .all();
  },
};

module.exports = User;
