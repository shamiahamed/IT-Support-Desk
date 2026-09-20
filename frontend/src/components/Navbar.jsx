import { useState } from 'react';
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
  // Mobile hamburger menu state (Bootstrap's JS collapse is not loaded)
  const [open, setOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isStaff = user?.role === 'engineer';

  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-dark px-3">
      <div className="container-fluid px-0">
        <Link className="navbar-brand fw-bold" to="/dashboard">🖥️ IT Support Desk</Link>
        {user && (
          <>
            <button
              className="navbar-toggler"
              type="button"
              aria-label="Toggle navigation"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <span className="navbar-toggler-icon"></span>
            </button>
            <div className={`collapse navbar-collapse ${open ? 'show' : ''}`}>
              <div className="d-flex flex-column flex-lg-row align-items-lg-center gap-2 mt-2 mt-lg-0 ms-lg-auto">
                <Link className="nav-link text-white" to="/dashboard" onClick={() => setOpen(false)}>Dashboard</Link>
                <Link className="nav-link text-white" to="/tickets" onClick={() => setOpen(false)}>
                  {isStaff ? 'All Tickets' : 'My Tickets'}
                </Link>
                {/* Only employees raise tickets; engineers resolve them */}
                {!isStaff && (
                  <Link className="nav-link text-white" to="/tickets/new" onClick={() => setOpen(false)}>+ New Ticket</Link>
                )}
                {/* Head-engineer only: manage users (only you can create engineers) */}
                {user.role === 'engineer' && user.isHead && (
                  <Link className="nav-link text-white" to="/users" onClick={() => setOpen(false)}>Users</Link>
                )}
                <Notifications />
                <span
                  className={`badge text-bg-${ROLE_BADGE[user.role] || 'secondary'} align-self-start align-self-lg-center`}
                  title={`Logged in as ${user.role}`}
                >
                  {user.name} · {user.role}
                </span>
                <button className="btn btn-outline-light btn-sm" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </nav>
  );
}
