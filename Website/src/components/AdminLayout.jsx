import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Monitor, Server, UserCog, Shield,
  MessageCircle, CheckSquare, MessagesSquare, LogOut, Menu, X, ChevronRight, Cpu, ShieldAlert,
  Video, Calendar
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import BrandLogo from './BrandLogo';
import './AdminLayout.css';

const NAV_ITEMS = [
  { path: '/admin',                 label: 'Dashboard',      icon: LayoutDashboard, perm: 'view_customers' },
  { path: '/admin/customers',       label: 'Customers',      icon: Users,           perm: 'view_customers' },
  { path: '/admin/demo-requests',   label: 'Demo Requests',  icon: Video,           perm: 'view_customers' },
  { path: '/admin/calendar',        label: 'Calendar',       icon: Calendar,        perm: 'view_customers' },
  { path: '/admin/chat',            label: 'Live Chat',      icon: MessageCircle,   perm: 'view_customers' },
  { path: '/admin/tasks',           label: 'Tasks',          icon: CheckSquare,     perm: 'view_customers' },
  { path: '/admin/staff-chat',      label: 'Team Chat',      icon: MessagesSquare,  perm: 'view_customers' },
  { path: '/admin/sessions',        label: 'Sessions',       icon: Monitor,         perm: 'view_sessions' },
  { path: '/admin/services',        label: 'Services',       icon: Server,          perm: 'view_service_stats' },
  { path: '/admin/staff',           label: 'Staff',          icon: UserCog,         perm: 'manage_staff' },
  { path: '/admin/roles',           label: 'Roles',          icon: Shield,          perm: 'manage_roles' },
  { path: '/admin/infrastructure',  label: 'Infrastructure', icon: Cpu,             perm: 'manage_staff' },
  { path: '/admin/security',        label: 'Security',       icon: ShieldAlert,     perm: 'manage_security' },
];

const AdminLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, axymixRole, hasPermission, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const visibleItems = NAV_ITEMS.filter(item => hasPermission(item.perm));

  return (
    <div className="admin-shell">
      {/* Mobile overlay */}
      {sidebarOpen && <div className="admin-overlay" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="admin-sidebar-header">
          <Link to="/admin" className="admin-brand">
            <BrandLogo className="admin-brand-logo" />
            <div>
              <span className="admin-brand-name">Axymix</span>
              <span className="admin-brand-sub">Admin Panel</span>
            </div>
          </Link>
          <button className="admin-sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <nav className="admin-nav">
          {visibleItems.map(({ path, label, icon: Icon }) => {
            const active = path === '/admin'
              ? location.pathname === '/admin'
              : location.pathname.startsWith(path);
            return (
              <Link
                key={path}
                to={path}
                className={`admin-nav-item ${active ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{label}</span>
                {active && <ChevronRight size={14} className="admin-nav-arrow" />}
              </Link>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-user-card">
            <div className="admin-user-avatar">{user?.firstName?.[0]}{user?.lastName?.[0]}</div>
            <div className="admin-user-info">
              <div className="admin-user-name">{user?.firstName} {user?.lastName}</div>
              <div className="admin-user-role">{axymixRole}</div>
            </div>
          </div>
          <button className="admin-logout-btn" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="admin-main">
        <header className="admin-topbar">
          <button className="admin-menu-toggle" onClick={() => setSidebarOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="admin-topbar-right">
            <span className="admin-topbar-role">{axymixRole}</span>
            <div className="admin-topbar-avatar">{user?.firstName?.[0]}{user?.lastName?.[0]}</div>
          </div>
        </header>
        <div className="admin-content">
          {children}
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;
