import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main">
        <Link to="/" className="brand">
          Dawa Stock
        </Link>
        {user ? (
          <div className="nav-links">
            <NavLink to="/" end>
              Dashboard
            </NavLink>
            <NavLink to="/medicines">Medicines</NavLink>
            <NavLink to="/receive">Receive</NavLink>
            <NavLink to="/dispense">Dispense</NavLink>
            <NavLink to="/history">History</NavLink>
            <span className="nav-user">{user.email}</span>
            <button type="button" className="link-button" onClick={handleLogout}>
              Log out
            </button>
          </div>
        ) : (
          <div className="nav-links">
            <NavLink to="/login">Log in</NavLink>
          </div>
        )}
      </nav>
    </header>
  );
}