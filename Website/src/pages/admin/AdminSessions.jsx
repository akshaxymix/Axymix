import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { useAuth } from '../../contexts/AuthContext';

const AdminSessions = () => {
  const { hasPermission } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0 });
  const [loading, setLoading] = useState(true);

  const load = async (page = 1) => {
    setLoading(true);
    try {
      const data = await apiService.getAdminSessions({ page, limit: 50 });
      setSessions(data.sessions);
      setPagination(data.pagination);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const kill = async (sessionId) => {
    try {
      await apiService.killSession(sessionId);
      load(pagination.page);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Active Sessions</div>
          <div className="admin-page-sub">{pagination.total} sessions right now</div>
        </div>
        <button className="admin-btn admin-btn-ghost" onClick={() => load(1)} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Email</th>
              <th>Account</th>
              <th>Started</th>
              <th>Expires</th>
              <th>IP</th>
              {hasPermission('kill_sessions') && <th></th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="admin-loading">Loading…</td></tr>
            ) : sessions.length === 0 ? (
              <tr><td colSpan={7} className="admin-empty">No active sessions</td></tr>
            ) : sessions.map(s => (
              <tr key={s.id}>
                <td>
                  <Link to={`/admin/customers/${s.customer_id}`} style={{ fontWeight: 600, color: '#6366f1', textDecoration: 'none' }}>
                    {s.first_name} {s.last_name}
                  </Link>
                </td>
                <td style={{ color: '#64748b' }}>{s.email}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.customer_account_number}</td>
                <td style={{ color: '#64748b' }}>{new Date(s.created_at).toLocaleString()}</td>
                <td style={{ color: '#64748b' }}>{new Date(s.expires_at).toLocaleString()}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.ip_address || '—'}</td>
                {hasPermission('kill_sessions') && (
                  <td><button className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => kill(s.id)}>Kill</button></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="admin-pagination">
          <span>Showing {sessions.length} of {pagination.total}</span>
          <div className="admin-pagination-btns">
            <button className="admin-btn admin-btn-ghost admin-btn-sm" disabled={pagination.page === 1} onClick={() => load(pagination.page - 1)}>Previous</button>
            <button className="admin-btn admin-btn-ghost admin-btn-sm" disabled={pagination.page * pagination.limit >= pagination.total} onClick={() => load(pagination.page + 1)}>Next</button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminSessions;
