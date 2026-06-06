import { useState, useEffect } from 'react';
import { UserPlus, Trash2 } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';

const AdminStaff = () => {
  const [staff, setStaff] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', roleId: '' });
  const [inviting, setInviting] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [staffData, rolesData] = await Promise.all([
        apiService.getAdminStaff(),
        apiService.getAdminRoles(),
      ]);
      setStaff(staffData.staff);
      setRoles(rolesData.roles);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleInvite = async () => {
    if (!inviteForm.email || !inviteForm.roleId) return;
    setInviting(true);
    try {
      await apiService.inviteStaff(inviteForm.email, inviteForm.roleId);
      setShowInvite(false);
      setInviteForm({ email: '', roleId: '' });
      setMsg({ type: 'success', text: 'Staff member added successfully' });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (staffId, roleId) => {
    try {
      await apiService.updateStaffRole(staffId, roleId);
      load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const handleRemove = async (staffId, name) => {
    if (!window.confirm(`Remove ${name} from staff?`)) return;
    try {
      await apiService.removeStaff(staffId);
      setMsg({ type: 'success', text: `${name} removed from staff` });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Staff</div>
          <div className="admin-page-sub">{staff.length} Axymix team members</div>
        </div>
        <button className="admin-btn admin-btn-primary" onClick={() => setShowInvite(true)}>
          <UserPlus size={14} /> Add Staff
        </button>
      </div>

      {msg && (
        <div className="admin-card" style={{ marginBottom: 16, color: msg.type === 'error' ? '#dc2626' : '#16a34a', background: msg.type === 'error' ? '#fee2e2' : '#dcfce7', border: 'none' }}>
          {msg.text}
        </div>
      )}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Account</th><th>Role</th><th>Status</th><th>Added</th><th>Invited By</th><th></th></tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="admin-loading">Loading…</td></tr>
            ) : staff.length === 0 ? (
              <tr><td colSpan={8} className="admin-empty">No staff members</td></tr>
            ) : staff.map(s => (
              <tr key={s.id}>
                <td style={{ fontWeight: 600 }}>{s.first_name} {s.last_name}</td>
                <td style={{ color: '#64748b' }}>{s.email}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.customer_account_number}</td>
                <td>
                  <select className="admin-select" style={{ width: 140 }} value={s.role_id} onChange={e => handleRoleChange(s.id, e.target.value)}>
                    {roles.map(r => <option key={r.id} value={r.id}>{r.display_name}</option>)}
                  </select>
                </td>
                <td><span className={`admin-badge admin-badge-${s.is_active ? 'active' : 'inactive'}`}>{s.is_active ? 'active' : 'inactive'}</span></td>
                <td style={{ color: '#64748b' }}>{new Date(s.created_at).toLocaleDateString()}</td>
                <td style={{ color: '#64748b' }}>{s.invited_by_email || '—'}</td>
                <td>
                  <button className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => handleRemove(s.id, `${s.first_name} ${s.last_name}`)}>
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showInvite && (
        <div className="admin-modal-backdrop" onClick={e => e.target === e.currentTarget && setShowInvite(false)}>
          <div className="admin-modal">
            <div className="admin-modal-title">Add Staff Member</div>
            <div className="admin-form-group">
              <label className="admin-form-label">Email address</label>
              <input className="admin-input" style={{ width: '100%' }} placeholder="staff@example.com" value={inviteForm.email} onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))} />
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Person must already have an Axymix account</div>
            </div>
            <div className="admin-form-group">
              <label className="admin-form-label">Role</label>
              <select className="admin-select" value={inviteForm.roleId} onChange={e => setInviteForm(f => ({ ...f, roleId: e.target.value }))}>
                <option value="">Select a role…</option>
                {roles.map(r => <option key={r.id} value={r.id}>{r.display_name}</option>)}
              </select>
            </div>
            <div className="admin-form-actions">
              <button className="admin-btn admin-btn-ghost" onClick={() => setShowInvite(false)}>Cancel</button>
              <button className="admin-btn admin-btn-primary" onClick={handleInvite} disabled={inviting || !inviteForm.email || !inviteForm.roleId}>
                {inviting ? 'Adding…' : 'Add Staff Member'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminStaff;
