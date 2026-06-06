import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';

const AdminCustomers = () => {
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: pagination.limit };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      const data = await apiService.getAdminCustomers(params);
      setCustomers(data.customers);
      setPagination(data.pagination);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, pagination.limit]);

  useEffect(() => { load(1); }, [search, statusFilter]);

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Customers</div>
          <div className="admin-page-sub">{pagination.total} total</div>
        </div>
      </div>

      <div className="admin-search-bar">
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            className="admin-input"
            style={{ paddingLeft: 32, width: '100%' }}
            placeholder="Search by name, email, company, account#…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select className="admin-select" style={{ width: 140 }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Account</th>
              <th>Name</th>
              <th>Email</th>
              <th>Company</th>
              <th>Status</th>
              <th>Role</th>
              <th>Subs</th>
              <th>Joined</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} className="admin-loading">Loading…</td></tr>
            ) : customers.length === 0 ? (
              <tr><td colSpan={9} className="admin-empty">No customers found</td></tr>
            ) : customers.map(c => (
              <tr key={c.id}>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{c.customer_account_number}</td>
                <td style={{ fontWeight: 600 }}>{c.first_name} {c.last_name}</td>
                <td style={{ color: '#64748b' }}>{c.email}</td>
                <td style={{ color: '#64748b' }}>{c.company_name || '—'}</td>
                <td><span className={`admin-badge admin-badge-${c.status}`}>{c.status}</span></td>
                <td>
                  {c.axymix_role
                    ? <span className="admin-badge admin-badge-system">{c.axymix_role}</span>
                    : <span style={{ color: '#94a3b8', fontSize: 12 }}>customer</span>}
                </td>
                <td style={{ textAlign: 'center' }}>{c.active_subscriptions}</td>
                <td style={{ color: '#64748b' }}>{new Date(c.created_at).toLocaleDateString()}</td>
                <td>
                  <Link to={`/admin/customers/${c.id}`} className="admin-btn admin-btn-ghost admin-btn-sm">View</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="admin-pagination">
          <span>Showing {Math.min((pagination.page - 1) * pagination.limit + 1, pagination.total)}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</span>
          <div className="admin-pagination-btns">
            <button className="admin-btn admin-btn-ghost admin-btn-sm" disabled={pagination.page === 1} onClick={() => load(pagination.page - 1)}>Previous</button>
            <button className="admin-btn admin-btn-ghost admin-btn-sm" disabled={pagination.page * pagination.limit >= pagination.total} onClick={() => load(pagination.page + 1)}>Next</button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminCustomers;
