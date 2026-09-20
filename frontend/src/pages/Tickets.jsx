import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const STATUS_BADGE = {
  open: 'secondary',
  assigned: 'info',
  in_progress: 'warning',
  resolved: 'success',
  closed: 'dark',
};

// Color-coded priority — employees and engineers can quickly spot critical tickets
const PRIORITY_BADGE = {
  low: 'secondary',
  medium: 'primary',
  high: 'warning',
  critical: 'danger',
};

export default function Tickets() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [filters, setFilters] = useState({ status: '', priority: '', category: '', search: '' });
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [loading, setLoading] = useState(true);

  const isStaff = user.role === 'engineer';

  const buildParams = (activeFilters, activeAssignedToMe) => {
    // Build query params, skipping empty filters so we don't send
    // "?status=&priority=" and accidentally filter on empty string.
    const params = Object.fromEntries(Object.entries(activeFilters).filter(([, v]) => v));
    // "Assigned to Me" quick filter for engineers
    if (activeAssignedToMe && isStaff) {
      params.assignedTo = user._id;
    }
    return params;
  };

  const fetchTickets = async (activeFilters, activeAssignedToMe) => {
    setLoading(true);
    try {
      const { data } = await api.get('/tickets', {
        params: buildParams(activeFilters, activeAssignedToMe),
      });
      setTickets(data.tickets);
    } catch {
      // keep the previous list if the request fails
    } finally {
      setLoading(false);
    }
  };

  // Live filtering: refetch whenever any filter changes (with a short
  // debounce for the search box) - no "Apply" button needed.
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTickets(filters, assignedToMe);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.search, filters.status, filters.priority, filters.category, assignedToMe]);

  const handleFilterChange = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });

  return (
    <div className="container mt-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h3 className="mb-0">
            {isStaff ? 'All Tickets' : 'My Tickets'}
          </h3>
          <small className="text-muted">
            {isStaff ? 'You can see and manage all tickets' : 'Only your submitted tickets are shown'}
          </small>
        </div>
        <div className="d-flex gap-2 align-items-center flex-wrap">
          {/* Quick "Assigned to Me" toggle for engineers */}
          {isStaff && (
            <button
              className={`btn btn-sm ${assignedToMe ? 'btn-warning' : 'btn-outline-warning'}`}
              onClick={() => setAssignedToMe(!assignedToMe)}
              title="Show only tickets assigned to you"
            >
              {assignedToMe ? '✔ Assigned to Me' : 'Assigned to Me'}
            </button>
          )}
          {/* Only employees raise tickets; engineers resolve them */}
          {!isStaff && (
            <Link to="/tickets/new" className="btn btn-primary btn-sm">+ New Ticket</Link>
          )}
        </div>
      </div>

      <div className="row g-2 mb-4">
        <div className="col-md-4">
          <input
            className="form-control"
            name="search"
            placeholder="Search title/description..."
            value={filters.search}
            onChange={handleFilterChange}
          />
        </div>
        <div className="col-md-2">
          <select className="form-select" name="status" value={filters.status} onChange={handleFilterChange}>
            <option value="">All Statuses</option>
            {['open', 'assigned', 'in_progress', 'resolved', 'closed'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="col-md-2">
          <select className="form-select" name="priority" value={filters.priority} onChange={handleFilterChange}>
            <option value="">All Priorities</option>
            {['low', 'medium', 'high', 'critical'].map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="col-md-2">
          <select className="form-select" name="category" value={filters.category} onChange={handleFilterChange}>
            <option value="">All Categories</option>
            {['hardware', 'software', 'network', 'access', 'other'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="col-md-2">
          <button
            className="btn btn-outline-secondary w-100"
            type="button"
            onClick={() => {
              setFilters({ status: '', priority: '', category: '', search: '' });
              setAssignedToMe(false);
            }}
            title="Clear all filters"
          >
            Clear filters
          </button>
        </div>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : (
        <>
          {/* Desktop: classic table (hidden on small screens) */}
          <div className="d-none d-md-block table-responsive">
            <table className="table table-hover align-middle">
              <thead>
                <tr>
                  <th>Title</th><th>Category</th><th>Priority</th><th>Status</th><th>Assigned To</th><th>Created</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t._id}>
                    <td><Link to={`/tickets/${t._id}`}>{t.title}</Link></td>
                    <td>{t.category}</td>
                    <td>
                      {/* Color-coded priority badge */}
                      <span className={`badge text-bg-${PRIORITY_BADGE[t.priority] || 'secondary'}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td><span className={`badge text-bg-${STATUS_BADGE[t.status]}`}>{t.status}</span></td>
                    <td>{t.assignedTo?.name || <span className="text-muted">Unassigned</span>}</td>
                    <td>{new Date(t.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {tickets.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-muted">No tickets found</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile: touch-friendly card list */}
          <div className="d-md-none">
            {tickets.map((t) => (
              <Link
                key={t._id}
                to={`/tickets/${t._id}`}
                className="card mb-2 text-decoration-none text-body"
              >
                <div className="card-body py-2">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <h6 className="mb-1">{t.title}</h6>
                    <span className={`badge text-bg-${PRIORITY_BADGE[t.priority] || 'secondary'} text-nowrap`}>
                      {t.priority}
                    </span>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-wrap small text-muted">
                    <span className={`badge text-bg-${STATUS_BADGE[t.status]}`}>{t.status}</span>
                    <span>{t.category}</span>
                    <span>·</span>
                    <span>{t.assignedTo?.name || 'Unassigned'}</span>
                    <span>·</span>
                    <span>{new Date(t.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </Link>
            ))}
            {tickets.length === 0 && (
              <p className="text-center text-muted py-4">No tickets found</p>
            )}
          </div>
        </>
      )}
      <small className="text-muted">{tickets.length} ticket(s) shown</small>
    </div>
  );
}
