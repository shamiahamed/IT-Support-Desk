const db = require('../config/db');

const COMMENT_POPULATED = `
  SELECT c.id AS _id, c.ticket, c.message, c.createdAt, c.updatedAt,
         u.id AS author_id, u.name AS author_name, u.role AS author_role
  FROM comments c
  JOIN users u ON u.id = c.author
`;

// Comments always come back with their author embedded
// ({ _id, name, role }) - same shape the Mongoose populate produced.
const toComment = (row) =>
  row && {
    _id: row._id,
    ticket: row.ticket,
    author: { _id: row.author_id, name: row.author_name, role: row.author_role },
    message: row.message,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

const Comment = {
  create({ ticket, author, message }) {
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO comments (ticket, author, message, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(Number(ticket), Number(author), message.trim(), now, now);
    const row = db.prepare(`${COMMENT_POPULATED} WHERE c.id = ?`).get(info.lastInsertRowid);
    return toComment(row);
  },

  findByTicket(ticketId) {
    const rows = db
      .prepare(`${COMMENT_POPULATED} WHERE c.ticket = ? ORDER BY c.createdAt ASC`)
      .all(Number(ticketId));
    return rows.map(toComment);
  },

  deleteByTicket(ticketId) {
    db.prepare('DELETE FROM comments WHERE ticket = ?').run(Number(ticketId));
  },
};

module.exports = Comment;
