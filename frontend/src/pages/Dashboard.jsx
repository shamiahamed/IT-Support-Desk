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

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentTickets, setRecentTickets] = useState([]);
  const [error, setError] = useState('');

  const isEmployee = user.role === 'employee';

  useEffect(() => {
    api
      .get('/tickets/stats/dashboard')
      .then((res) => setStats(res.data.stats))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load stats'));

    // For employees: also load their most recent 5 tickets for quick access
    if (isEmployee) {
      api
        .get('/tickets', { params: { limit: 5, page: 1 } })
        .then((res) => setRecentTickets(res.data.tickets))
        .catch(() => {}); // non-critical, ignore errors here
    }
  }, [isEmployee]);

  if (error) return <div className="alert alert-danger m-4">{error}</div>;
  if (!stats) return <div className="p-4">Loading...</div>;

  const byStatus = stats.byStatus || {};

  const cards = [
    { label: 'Total Tickets', value: stats.total, color: 'primary' },
    { label: 'Open', value: byStatus.open || 0, color: 'secondary' },
    { label: 'Assigned', value: byStatus.assigned || 0, color: 'info' },
    { label: 'In Progress', value: byStatus.in_progress || 0, color: 'warning' },
    { label: 'Resolved', value: byStatus.resolved || 0, color: 'success' },
    { label: 'Closed', value: byStatus.closed || 0, color: 'dark' },
    { label: 'High/Critical Priority', value: stats.highPriorityCount, color: 'danger' },
  ];

  return (
    <div className="container mt-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h3 className="mb-0">
          Dashboard
          <small className="text-muted fs-6 ms-2">
            {isEmployee ? '— your tickets at a glance' : '— all tickets overview'}
          </small>
        </h3>
        {isEmployee && (
          <Link to="/tickets/new" className="btn btn-primary btn-sm">+ Raise a Ticket</Link>
        )}
      </div>

      <div className="row g-3">
        {cards.map((c) => (
          <div className="col-6 col-md-3" key={c.label}>
            <div className={`card text-bg-${c.color}`}>
              <div className="card-body">
                <h6 className="card-title">{c.label}</h6>
                <p className="fs-3 mb-0">{c.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Employee: recent tickets list for quick access */}
      {isEmployee && recentTickets.length > 0 && (
        <div className="mt-5">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h5 className="mb-0">My Recent Tickets</h5>
            <Link to="/tickets" className="btn btn-outline-secondary btn-sm">View all →</Link>
          </div>
          <div className="table-responsive">
            <table className="table table-hover">
              <thead>
                <tr><th>Title</th><th>Priority</th><th>Status</th><th>Created</th></tr>
              </thead>
              <tbody>
                {recentTickets.map((t) => (
                  <tr key={t._id}>
                    <td><Link to={`/tickets/${t._id}`}>{t.title}</Link></td>
                    <td>{t.priority}</td>
                    <td>
                      <span className={`badge text-bg-${STATUS_BADGE[t.status]}`}>{t.status}</span>
                    </td>
                    <td>{new Date(t.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Staff: engineer workload table */}
      {!isEmployee && stats.engineerWorkload.length > 0 && (
        <div className="mt-5">
          <h5>Engineer Workload (active tickets)</h5>
          <div className="table-responsive">
            <table className="table table-bordered mt-2">
              <thead>
                <tr><th>Engineer</th><th>Email</th><th>Active Tickets</th></tr>
              </thead>
              <tbody>
                {stats.engineerWorkload.map((e) => (
                  <tr key={e._id}>
                    <td>{e.name}</td>
                    <td>{e.email}</td>
                    <td>
                      <span className={`badge ${e.activeTickets > 5 ? 'text-bg-danger' : 'text-bg-success'}`}>
                        {e.activeTickets}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Staff: quick action links */}
      {!isEmployee && (
        <div className="mt-4 d-flex gap-2">
          <Link to="/tickets?status=open" className="btn btn-outline-secondary btn-sm">View Open Tickets</Link>
          <Link to="/tickets?status=in_progress" className="btn btn-outline-warning btn-sm">View In Progress</Link>
        </div>
      )}
    </div>
  );
}
