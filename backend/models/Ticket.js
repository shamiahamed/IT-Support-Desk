const db = require('../config/db');

// "Raw" ticket shape: createdBy/assignedTo are plain user ids (numbers),
// matching what the API returned for create/update/assign/status endpoints.
const toTicket = (row) =>
  row && {
    _id: row._id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    createdBy: row.createdBy,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

// "Populated" shape (what list + detail endpoints return): createdBy and
// assignedTo are embedded { _id, name, email, role } objects via JOINs.
const TICKET_POPULATED = `
  SELECT t.id AS _id, t.title, t.description, t.category, t.priority, t.status,
         t.createdAt, t.updatedAt,
         cu.id AS createdBy_id, cu.name AS createdBy_name, cu.email AS createdBy_email, cu.role AS createdBy_role,
         au.id AS assignedTo_id, au.name AS assignedTo_name, au.email AS assignedTo_email, au.role AS assignedTo_role
  FROM tickets t
  LEFT JOIN users cu ON cu.id = t.createdBy
  LEFT JOIN users au ON au.id = t.assignedTo
`;

const toTicketPopulated = (row) =>
  row && {
    _id: row._id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    createdBy: {
      _id: row.createdBy_id,
      name: row.createdBy_name,
      email: row.createdBy_email,
      role: row.createdBy_role,
    },
    assignedTo: row.assignedTo_id
      ? {
          _id: row.assignedTo_id,
          name: row.assignedTo_name,
          email: row.assignedTo_email,
          role: row.assignedTo_role,
        }
      : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

const Ticket = {
  create({ title, description, category = 'other', priority = 'medium', createdBy }) {
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO tickets (title, description, category, priority, status, createdBy, assignedTo, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, 'open', ?, NULL, ?, ?)`
      )
      .run(title.trim(), description, category, priority, Number(createdBy), now, now);
    return Ticket.findById(info.lastInsertRowid);
  },

  findById(id) {
    const row = db
      .prepare(
        `SELECT id AS _id, title, description, category, priority, status,
                createdBy, assignedTo, createdAt, updatedAt
         FROM tickets WHERE id = ?`
      )
      .get(Number(id));
    return toTicket(row);
  },

  findByIdPopulated(id) {
    const row = db.prepare(`${TICKET_POPULATED} WHERE t.id = ?`).get(Number(id));
    return toTicketPopulated(row);
  },

  // Filtered, paginated list. Filters are always bound as parameters, never
  // concatenated into the SQL string, so user input can't inject SQL.
  findAll({ status, priority, category, assignedTo, search, createdBy, page = 1, limit = 10 } = {}) {
    const where = [];
    const params = [];
    if (createdBy) {
      where.push('t.createdBy = ?');
      params.push(Number(createdBy));
    }
    if (status) {
      where.push('t.status = ?');
      params.push(status);
    }
    if (priority) {
      where.push('t.priority = ?');
      params.push(priority);
    }
    if (category) {
      where.push('t.category = ?');
      params.push(category);
    }
    if (assignedTo) {
      where.push('t.assignedTo = ?');
      params.push(Number(assignedTo));
    }
    if (search) {
      where.push('(t.title LIKE ? OR t.description LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const total = db.prepare(`SELECT COUNT(*) AS c FROM tickets t ${whereSql}`).get(...params).c;

    const skip = (Number(page) - 1) * Number(limit);
    const rows = db
      .prepare(`${TICKET_POPULATED} ${whereSql} ORDER BY t.createdAt DESC LIMIT ? OFFSET ?`)
      .all(...params, Number(limit), skip);

    return { total, tickets: rows.map(toTicketPopulated) };
  },

  // Update any of the mutable ticket columns (only the ones present).
  update(id, fields = {}) {
    const allowed = ['title', 'description', 'category', 'priority', 'status', 'assignedTo'];
    const sets = [];
    const params = [];
    for (const key of allowed) {
      if (fields[key] !== undefined) {
        sets.push(`${key} = ?`);
        params.push(key === 'assignedTo' ? (fields[key] === null ? null : Number(fields[key])) : fields[key]);
      }
    }
    if (sets.length === 0) return Ticket.findById(id);
    sets.push('updatedAt = ?');
    params.push(new Date().toISOString());
    params.push(Number(id));
    db.prepare(`UPDATE tickets SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return Ticket.findById(id);
  },

  delete(id) {
    db.prepare('DELETE FROM tickets WHERE id = ?').run(Number(id));
  },

  // Cleanup helpers used when an engineer is deleted.
  unassignUser(userId) {
    db.prepare('UPDATE tickets SET assignedTo = NULL, updatedAt = ? WHERE assignedTo = ?')
      .run(new Date().toISOString(), Number(userId));
  },

  deleteByCreator(userId) {
    db.prepare('DELETE FROM tickets WHERE createdBy = ?').run(Number(userId));
  },

  // Dashboard stats.
  countByStatus(createdBy) {
    const where = createdBy ? 'WHERE createdBy = ?' : '';
    const params = createdBy ? [Number(createdBy)] : [];
    return db
      .prepare(`SELECT status AS _id, COUNT(*) AS count FROM tickets ${where} GROUP BY status`)
      .all(...params);
  },

  countHighPriority(createdBy) {
    const base = createdBy ? 'createdBy = ? AND ' : '';
    const params = createdBy ? [Number(createdBy)] : [];
    return db
      .prepare(`SELECT COUNT(*) AS c FROM tickets WHERE ${base}priority IN ('high','critical')`)
      .get(...params).c;
  },

  countAll(createdBy) {
    const where = createdBy ? 'WHERE createdBy = ?' : '';
    const params = createdBy ? [Number(createdBy)] : [];
    return db.prepare(`SELECT COUNT(*) AS c FROM tickets ${where}`).get(...params).c;
  },

  engineerWorkload() {
    return db
      .prepare(
        `SELECT u.id AS _id, u.name, u.email, COUNT(t.id) AS activeTickets
         FROM tickets t
         JOIN users u ON u.id = t.assignedTo
         WHERE t.status NOT IN ('resolved','closed')
         GROUP BY u.id`
      )
      .all();
  },
};

module.exports = Ticket;
