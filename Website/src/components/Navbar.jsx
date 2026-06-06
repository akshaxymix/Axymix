import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, User, LogOut, LayoutDashboard, Settings, ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import './Navbar.css';
import BrandLogo from './BrandLogo';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout, isLoading, isAxymixStaff, hasServiceAccess } = useAuth();
  const hasLogistics = hasServiceAccess?.('logistics-service');

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setIsOpen(false);
    setShowUserMenu(false);
  }, [location]);

  // Navigation links for guests
  const guestLinks = [
    { path: '/', label: 'Home' },
    { path: '/services', label: 'Services' },
    { path: '/about', label: 'About' },
    { path: '/contact', label: 'Contact' },
  ];

  // Navigation links for authenticated users
  const userLinks = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/services', label: 'Services' },
    { path: '/about', label: 'About' },
    { path: '/contact', label: 'Contact' },
  ];

  const navLinks = isAuthenticated ? userLinks : guestLinks;

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleLogin = () => {
    navigate('/login');
  };

  const handleRegister = () => {
    navigate('/register');
  };

  return (
    <nav className={`navbar ${scrolled ? 'scrolled' : ''}`}>
      <div className="container navbar-content">
        <Link to="/" className="logo">
          <BrandLogo className="logo-icon" />
          <span>Axymix</span>
        </Link>

        <div className={`nav-links ${isOpen ? 'active' : ''}`}>
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`nav-link ${location.pathname === link.path ? 'active' : ''}`}
              onClick={() => setIsOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          
          {/* Mobile Auth Options */}
          {!isLoading && !isAuthenticated && (
            <>
              <Link 
                to="/login" 
                className="nav-link mobile-auth-link"
                onClick={() => setIsOpen(false)}
              >
                Sign In
              </Link>
              <Link 
                to="/register" 
                className="nav-link mobile-auth-link"
                onClick={() => setIsOpen(false)}
              >
                Get Started
              </Link>
            </>
          )}
          
          {isAuthenticated && (
            <Link 
              to="/dashboard" 
              className="nav-link mobile-auth-link"
              onClick={() => setIsOpen(false)}
            >
              Dashboard
            </Link>
          )}
        </div>

        <div className="nav-actions">
          {isLoading ? (
            <div className="auth-loading">
              <div className="spinner"></div>
            </div>
          ) : isAuthenticated ? (
            <div className="user-menu">
              <button 
                className="user-menu-button"
                onClick={() => setShowUserMenu(!showUserMenu)}
              >
                <User size={20} />
                <span className="user-name">{user?.firstName || 'User'}</span>
              </button>
              
              {showUserMenu && (
                <div className="user-dropdown">
                  <div className="user-info">
                    <div className="user-avatar">
                      <User size={24} />
                    </div>
                    <div className="user-details">
                      <div className="user-name-full">
                        {user?.firstName} {user?.lastName}
                      </div>
                      <div className="user-account">
                        {user?.customerAccountNumber}
                      </div>
                    </div>
                  </div>
                  
                  <div className="dropdown-divider"></div>
                  
                  <Link
                    to="/dashboard"
                    className="dropdown-item"
                    onClick={() => setShowUserMenu(false)}
                  >
                    <LayoutDashboard size={16} />
                    Dashboard
                  </Link>

                  {hasLogistics && (
                    <Link
                      to="/logistics"
                      className="dropdown-item"
                      onClick={() => setShowUserMenu(false)}
                    >
                      <Truck size={16} />
                      Logistics Portal
                    </Link>
                  )}

                  {isAxymixStaff && (
                    <Link
                      to="/admin"
                      className="dropdown-item"
                      onClick={() => setShowUserMenu(false)}
                    >
                      <ShieldCheck size={16} />
                      Admin Panel
                    </Link>
                  )}

                  <Link
                    to="/settings"
                    className="dropdown-item"
                    onClick={() => setShowUserMenu(false)}
                  >
                    <Settings size={16} />
                    Settings
                  </Link>
                  
                  <div className="dropdown-divider"></div>
                  
                  <button 
                    className="dropdown-item logout-item"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="auth-buttons">
              <button
                className="btn nav-login"
                onClick={handleLogin}
              >
                Sign In
              </button>
              <button 
                className="btn btn-primary nav-cta"
                onClick={handleRegister}
              >
                Get Started
              </button>
            </div>
          )}
          
          <button 
            className="menu-toggle" 
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
