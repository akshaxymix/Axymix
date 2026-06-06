import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Truck, Users, Map, Navigation,
  Clock, Menu, X, LogOut, ChevronRight, Package, MessageSquare
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import LogisticsLogo from './LogisticsLogo';
import './LogisticsLayout.css';

const NAV_ITEMS = [
  { to: '/logistics',           label: 'Dashboard',    icon: LayoutDashboard, end: true },
  { to: '/logistics/vehicles',  label: 'Vehicles',     icon: Truck },
  { to: '/logistics/drivers',   label: 'Drivers',      icon: Users },
  { to: '/logistics/routes',    label: 'Routes',       icon: Map },
  { to: '/logistics/tracking',  label: 'Live Tracking',icon: Navigation },
  { to: '/logistics/compliance', label: 'Driver Hours',   icon: Clock },
  { to: '/logistics/dispatcher', label: 'Dispatch Chat',  icon: MessageSquare },
];

const LogisticsLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout, getServiceAccountId } = useAuth();
  const navigate = useNavigate();

  const serviceAccountId = getServiceAccountId?.('logistics-service') || '—';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = user
    ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase()
    : '?';

  return (
    <div className="logi-shell">
      {/* Sidebar */}
      <aside className={`logi-sidebar${sidebarOpen ? ' open' : ''}`}>
        <div className="logi-sidebar-header">
          <NavLink to="/logistics" className="logi-brand" onClick={() => setSidebarOpen(false)}>
            <LogisticsLogo size={38} />
            <div>
              <span className="logi-brand-name">Logistics</span>
              <span className="logi-brand-sub">by Axymix</span>
            </div>
          </NavLink>
          <button className="logi-sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {serviceAccountId !== '—' && (
          <div className="logi-account-pill">
            <Package size={12} />
            {serviceAccountId}
          </div>
        )}

        <nav className="logi-nav">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `logi-nav-item${isActive ? ' active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={16} />
              {label}
              <ChevronRight size={13} className="logi-nav-arrow" />
            </NavLink>
          ))}
        </nav>

        <div className="logi-sidebar-footer">
          <div className="logi-user-card">
            <div className="logi-user-avatar">{initials}</div>
            <div style={{ minWidth: 0 }}>
              <div className="logi-user-name">{user?.firstName} {user?.lastName}</div>
              <div className="logi-user-acct">{user?.customerAccountNumber}</div>
            </div>
          </div>
          <button className="logi-logout-btn" onClick={handleLogout}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      {/* Overlay (mobile) */}
      {sidebarOpen && <div className="logi-overlay" onClick={() => setSidebarOpen(false)} />}

      {/* Main area */}
      <div className="logi-main">
        <header className="logi-topbar">
          <button className="logi-menu-toggle" onClick={() => setSidebarOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="logi-topbar-right">
            <span className="logi-topbar-badge">Logistics Portal</span>
            <div className="logi-topbar-avatar">{initials}</div>
          </div>
        </header>

        <div className="logi-content">
          {children}
        </div>
      </div>
    </div>
  );
};

export default LogisticsLayout;
