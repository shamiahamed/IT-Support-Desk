import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Notifications from './Notifications';

// Role badge colors — quick visual indicator of who is logged in
const ROLE_BADGE = {
  engineer: 'warning',
  employee: 'info',
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isStaff = user?.role === 'engineer';

  return (
    <nav className="navbar navbar-expand navbar-dark bg-dark px-3">
      <Link className="navbar-brand fw-bold" to="/dashboard">🖥️ IT Support Desk</Link>
      {user && (
        <div className="d-flex align-items-center gap-3 ms-auto">
          <Link className="nav-link text-white" to="/dashboard">Dashboard</Link>
          <Link className="nav-link text-white" to="/tickets">
            {isStaff ? 'All Tickets' : 'My Tickets'}
          </Link>
          {/* Only employees raise tickets; engineers resolve them */}
          {!isStaff && (
            <Link className="nav-link text-white" to="/tickets/new">+ New Ticket</Link>
          )}
          {/* Head-engineer only: manage users (only you can create engineers) */}
          {user.role === 'engineer' && user.isHead && (
            <Link className="nav-link text-white" to="/users">Users</Link>
          )}
          <Notifications />
          <span
            className={`badge text-bg-${ROLE_BADGE[user.role] || 'secondary'}`}
            title={`Logged in as ${user.role}`}
          >
            {user.name} · {user.role}
          </span>
          <button className="btn btn-outline-light btn-sm" onClick={handleLogout}>
            Logout
          </button>
        </div>
      )}
    </nav>
  );
}
