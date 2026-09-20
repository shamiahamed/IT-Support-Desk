import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';

const TYPE_LABEL = {
  ticket_created: 'New ticket',
  ticket_assigned: 'Assigned to you',
  ticket_in_progress: 'Work started',
  ticket_resolved: 'Resolved',
  ticket_closed: 'Closed',
  comment_added: 'New comment',
  general: 'Update',
};

export default function Notifications() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const fetchUnread = async () => {
    try {
      const { data } = await api.get('/notifications/unread-count');
      setUnread(data.count);
    } catch {
      // ignore - badge is non-critical
    }
  };

  const fetchList = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/notifications');
      setItems(data.notifications);
      setUnread(data.notifications.filter((n) => !n.read).length);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnread();
    const interval = setInterval(fetchUnread, 20000);
    return () => clearInterval(interval);
  }, []);

  // Close the dropdown when clicking outside of it
  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) fetchList();
  };

  const handleItemClick = async (n) => {
    setOpen(false);
    if (!n.read) {
      await api.patch(`/notifications/${n._id}/read`).catch(() => {});
      setUnread((u) => Math.max(0, u - 1));
    }
    if (n.ticket?._id || n.ticket) {
      navigate(`/tickets/${n.ticket._id || n.ticket}`);
    }
  };

  const handleMarkAll = async () => {
    await api.patch('/notifications/read-all').catch(() => {});
    setUnread(0);
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div className="position-relative" ref={dropdownRef}>
      <button
        className="btn btn-outline-light btn-sm position-relative"
        onClick={toggle}
        title="Notifications"
        aria-label="Notifications"
      >
        🔔
        {unread > 0 && (
          <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill text-bg-danger">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="dropdown-menu dropdown-menu-end show shadow"
          style={{ position: 'absolute', right: 0, top: '110%', width: 340, maxWidth: 'calc(100vw - 24px)', maxHeight: 420, overflowY: 'auto' }}
        >
          <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
            <strong className="small">Notifications</strong>
            {unread > 0 && (
              <button className="btn btn-sm btn-outline-secondary py-0 px-2" onClick={handleMarkAll}>
                Mark all read
              </button>
            )}
          </div>
          {loading && <div className="dropdown-item text-muted">Loading...</div>}
          {!loading && items.length === 0 && (
            <div className="dropdown-item text-muted">No notifications yet</div>
          )}
          {items.map((n) => (
            <button
              key={n._id}
              className={`dropdown-item text-wrap ${n.read ? '' : 'fw-semibold'}`}
              onClick={() => handleItemClick(n)}
              style={{ whiteSpace: 'normal' }}
            >
              <div className="small">
                <span className="badge text-bg-secondary me-1">{TYPE_LABEL[n.type] || n.type}</span>
                {n.title}
              </div>
              <div className="text-muted small">{n.message}</div>
              <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                {new Date(n.createdAt).toLocaleString()}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
