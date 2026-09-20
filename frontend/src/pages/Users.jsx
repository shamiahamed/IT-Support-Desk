import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const ROLE_BADGE = {
  engineer: 'warning',
  employee: 'info',
};

const EMPTY_FORM = { name: '', email: '', password: '', role: 'employee' };

export default function Users() {
  const { user } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', role: '', password: '' });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users');
      setUsers(data.users);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Only the head engineer can manage users. A regular engineer reaching
  // this page directly gets redirected.
  if (user.role !== 'engineer' || !user.isHead) {
    return (
      <div className="container mt-4">
        <div className="alert alert-warning">Only the head engineer can manage users.</div>
      </div>
    );
  }

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/users', form);
      setForm(EMPTY_FORM);
      setShowCreate(false);
      setMessage('User created successfully');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create user');
    }
  };

  const startEdit = (u) => {
    setEditing(u);
    setEditForm({ name: u.name, email: u.email, role: u.role, password: '' });
    setError('');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const payload = { ...editForm };
    if (!payload.password) delete payload.password;
    try {
      await api.patch(`/users/${editing._id}`, payload);
      setEditing(null);
      setMessage('User updated successfully');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update user');
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Delete user "${u.name}"? Their tickets will also be removed.`)) return;
    setError('');
    setMessage('');
    try {
      await api.delete(`/users/${u._id}`);
      setMessage('User deleted');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete user');
    }
  };

  const handleChange = (setter) => (e) => setter((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  return (
    <div className="container mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h3 className="mb-0">User Management</h3>
          <small className="text-muted">Engineers can create engineers and employees</small>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>+ Create User</button>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <p>Loading...</p>
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`badge text-bg-${ROLE_BADGE[u.role] || 'secondary'}`}>{u.role}</span>
                  </td>
                  <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td className="text-nowrap">
                    <button className="btn btn-sm btn-outline-secondary me-1" onClick={() => startEdit(u)}>
                      Edit
                    </button>
                    <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(u)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr><td colSpan={5} className="text-center text-muted">No users found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create User modal */}
      {showCreate && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog">
            <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Create User</h5>
                  <button type="button" className="btn-close" onClick={() => setShowCreate(false)}></button>
                </div>
                <form onSubmit={handleCreate}>
                  <div className="modal-body">
                    <div className="mb-3">
                      <label className="form-label">Name</label>
                      <input name="name" className="form-control" value={form.name} onChange={handleChange(setForm)} required />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">Email</label>
                      <input name="email" type="email" className="form-control" value={form.email} onChange={handleChange(setForm)} required />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">Password</label>
                      <input name="password" type="password" className="form-control" value={form.password} onChange={handleChange(setForm)} required minLength={6} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">Role</label>
                      <select name="role" className="form-select" value={form.role} onChange={handleChange(setForm)}>
                        <option value="employee">Employee</option>
                        <option value="engineer">Support Engineer</option>
                      </select>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                    <button type="submit" className="btn btn-primary">Create User</button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show"></div>
        </>
      )}

      {/* Edit User modal */}
      {editing && (
        <>
          <div className="modal fade show d-block" tabIndex="-1" role="dialog">
            <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Edit User — {editing.name}</h5>
                  <button type="button" className="btn-close" onClick={() => setEditing(null)}></button>
                </div>
                <form onSubmit={handleUpdate}>
                  <div className="modal-body">
                    <div className="mb-3">
                      <label className="form-label">Name</label>
                      <input name="name" className="form-control" value={editForm.name} onChange={handleChange(setEditForm)} required />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">Email</label>
                      <input name="email" type="email" className="form-control" value={editForm.email} onChange={handleChange(setEditForm)} required />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">New Password (leave blank to keep current)</label>
                      <input name="password" type="password" className="form-control" value={editForm.password} onChange={handleChange(setEditForm)} minLength={6} />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">Role</label>
                      <select name="role" className="form-select" value={editForm.role} onChange={handleChange(setEditForm)}>
                        <option value="employee">Employee</option>
                        <option value="engineer">Support Engineer</option>
                      </select>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
                    <button type="submit" className="btn btn-primary">Save Changes</button>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show"></div>
        </>
      )}
    </div>
  );
}
