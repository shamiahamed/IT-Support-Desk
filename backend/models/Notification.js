const db = require('../config/db');

const NOTIFICATION_POPULATED = `
  SELECT n.id AS _id, n.user, n.type, n.title, n.message, n.read,
         n.createdAt, n.updatedAt,
         t.id AS ticket_id, t.title AS ticket_title
  FROM notifications n
  LEFT JOIN tickets t ON t.id = n.ticket
`;

// Same shape Mongoose returned: `read` is a real boolean and `ticket` is
// either null or an embedded { _id, title } object.
const toNotification = (row) =>
  row && {
    _id: row._id,
    user: row.user,
    type: row.type,
    title: row.title,
    message: row.message,
    ticket: row.ticket_id ? { _id: row.ticket_id, title: row.ticket_title } : null,
    read: !!row.read,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };

const Notification = {
  createMany(list) {
    if (!list || list.length === 0) return;
    const now = new Date().toISOString();
    const insert = db.prepare(
      `INSERT INTO notifications (user, type, title, message, ticket, read, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
    );
    // node:sqlite has no db.transaction() helper, so use BEGIN/COMMIT directly.
    db.exec('BEGIN');
    try {
      for (const item of list) {
        insert.run(
          Number(item.user),
          item.type,
          item.title,
          item.message,
          item.ticket ? Number(item.ticket) : null,
          now,
          now
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  findByUser(userId) {
    const rows = db
      .prepare(`${NOTIFICATION_POPULATED} WHERE n.user = ? ORDER BY n.createdAt DESC LIMIT 50`)
      .all(Number(userId));
    return rows.map(toNotification);
  },

  countUnread(userId) {
    return db
      .prepare('SELECT COUNT(*) AS c FROM notifications WHERE user = ? AND read = 0')
      .get(Number(userId)).c;
  },

  findById(id) {
    const row = db.prepare(`${NOTIFICATION_POPULATED} WHERE n.id = ?`).get(Number(id));
    return toNotification(row);
  },

  markRead(id) {
    db.prepare('UPDATE notifications SET read = 1, updatedAt = ? WHERE id = ?')
      .run(new Date().toISOString(), Number(id));
    return Notification.findById(id);
  },

  markAllRead(userId) {
    db.prepare('UPDATE notifications SET read = 1, updatedAt = ? WHERE user = ? AND read = 0')
      .run(new Date().toISOString(), Number(userId));
  },

  deleteByUser(userId) {
    db.prepare('DELETE FROM notifications WHERE user = ?').run(Number(userId));
  },
};

module.exports = Notification;
