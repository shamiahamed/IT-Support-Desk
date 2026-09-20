import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const NEXT_STATUS = {
  open: ['assigned'],
  assigned: ['in_progress', 'open'],
  in_progress: ['resolved', 'assigned'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState(null);
  const [engineers, setEngineers] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isStaff = user.role === 'engineer';

  const load = async () => {
    const { data } = await api.get(`/tickets/${id}`);
    setTicket(data.ticket);
  };

  useEffect(() => {
    load().catch((err) => setError(err.response?.data?.message || 'Failed to load ticket'));
    if (isStaff) {
      api.get('/users/engineers').then((res) => setEngineers(res.data.engineers));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleAssign = async (engineerId) => {
    await api.patch(`/tickets/${id}/assign`, { engineerId });
    load();
  };

  const handleStatusChange = async (status) => {
    try {
      await api.patch(`/tickets/${id}/status`, { status });
      // Stay on the ticket (real-world behaviour) so the engineer can add a
      // comment afterwards if they want. Refresh + clear the dropdown.
      setNextStatus('');
      setError('');
      setSuccess(`Status updated to "${status}".`);
      setTimeout(() => setSuccess(''), 5000);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Status update failed');
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await api.post(`/tickets/${id}/comments`, { message: commentText });
    setCommentText('');
    load();
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this ticket permanently?')) return;
    await api.delete(`/tickets/${id}`);
    navigate('/tickets');
  };

  if (error) return <div className="alert alert-danger m-4">{error}</div>;
  if (!ticket) return <div className="p-4">Loading...</div>;

  return (
    <div className="container mt-4" style={{ maxWidth: 800 }}>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <h3>{ticket.title}</h3>
        {user.role === 'engineer' && (
          <button className="btn btn-outline-danger btn-sm" onClick={handleDelete}>Delete</button>
        )}
      </div>
      <p className="text-muted">{ticket.description}</p>

      <div className="row mb-3">
        <div className="col-md-3"><strong>Category:</strong> {ticket.category}</div>
        <div className="col-md-3"><strong>Priority:</strong> {ticket.priority}</div>
        <div className="col-md-3"><strong>Status:</strong> {ticket.status}</div>
        <div className="col-md-3"><strong>Created By:</strong> {ticket.createdBy?.name}</div>
      </div>
      <p><strong>Assigned To:</strong> {ticket.assignedTo?.name || 'Unassigned'}</p>

      {/* Comment box first - so the engineer can add their comment BEFORE
          changing status (which refreshes the ticket) */}
      <form onSubmit={handleAddComment} className="d-flex gap-2 mb-4">
        <input
          className="form-control"
          placeholder="Add a comment..."
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
        />
        <button className="btn btn-primary" type="submit">Post</button>
      </form>

      {/* Engineer Actions - after the comment box */}
      {isStaff && (
        <div className="card p-3 mb-4">
          <h6>Engineer Actions</h6>
          {success && <div className="alert alert-success py-2">{success}</div>}
          <div className="row g-2">
            <div className="col-md-6">
              <label className="form-label small">Assign to Engineer</label>
              <select
                className="form-select"
                value={ticket.assignedTo?._id || ''}
                onChange={(e) => handleAssign(e.target.value)}
              >
                <option value="">-- Select engineer --</option>
                {engineers.map((eng) => (
                  <option key={eng._id} value={eng._id}>{eng.name}</option>
                ))}
              </select>
              {/* One-click self-assign shortcut — only visible if not already assigned to me */}
              {ticket.assignedTo?._id !== user._id && (
                <button
                  className="btn btn-sm btn-outline-info mt-2"
                  onClick={() => handleAssign(user._id)}
                >
                  ⚡ Take this ticket (assign to me)
                </button>
              )}
            </div>
            <div className="col-md-6">
              <label className="form-label small">Update Status</label>
              <div className="d-flex gap-2">
                <select
                  className="form-select"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                >
                  <option value="">-- Select next status --</option>
                  {NEXT_STATUS[ticket.status].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <button
                  className="btn btn-primary text-nowrap"
                  disabled={!nextStatus}
                  onClick={() => handleStatusChange(nextStatus)}
                >
                  Update
                </button>
              </div>
              {NEXT_STATUS[ticket.status].length === 0 ? (
                <span className="text-muted small">Closed — no further transitions (terminal state)</span>
              ) : (
                <span className="text-muted small">Current status: {ticket.status}</span>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
