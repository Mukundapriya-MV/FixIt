import { Link, NavLink } from 'react-router-dom';

// Top navigation bar. The links change depending on who is logged in.
export default function Navbar({ user, onLogout }) {
  return (
    <header className="navbar">
      <Link to="/" className="brand">Fix<span>It</span></Link>
      <nav className="nav-links">
        {!user && (
          <>
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/login">Resident login</NavLink>
            <NavLink to="/login?role=manager">Manager login</NavLink>
            <NavLink to="/register" className="btn btn-small">Register</NavLink>
          </>
        )}
        {user && user.role === 'resident' && (
          <>
            <NavLink to="/dashboard">Dashboard</NavLink>
            <NavLink to="/complaints/new">Report a problem</NavLink>
            <NavLink to="/maintenance">Expenses</NavLink>
          </>
        )}
        {user && (
          <>
            <span className="hello">{user.name} ({user.role})</span>
            <button className="btn btn-small btn-outline" onClick={onLogout}>Logout</button>
          </>
        )}
      </nav>
    </header>
  );
}
