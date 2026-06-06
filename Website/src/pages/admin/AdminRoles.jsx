import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2 } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';

const ALL_PERMISSIONS = [
  { key: 'view_customers',    label: 'View Customers' },
  { key: 'edit_customers',    label: 'Edit Customers' },
  { key: 'suspend_customers', label: 'Suspend Customers' },
  { key: 'view_sessions',     label: 'View Sessions' },
  { key: 'kill_sessions',     label: 'Kill Sessions' },
  { key: 'view_service_stats',label: 'View Service Stats' },
  { key: 'manage_staff',      label: 'Manage Staff' },
  { key: 'manage_roles',      label: 'Manage Roles' },
];

const RoleModal = ({ role, onClose, onSaved }) => {
  const isEdit = Boolean(role?.id);
  const [form, setForm] = useState({
    name: role?.name || '',
    displayName: role?.display_name || '',
    permissions: role?.permissions || [],
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const togglePerm = (key) => {
    setForm(f => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter(p => p !== key)
        : [...f.permissions, key],
    }));
  };

  const save = async () => {
    if (!form.name || !form.displayName) { setError('Name and display name are required'); return; }
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await apiService.updateRole(role.id, { displayName: form.displayName, permissions: form.permissions });
      } else {
        await apiService.createRole({ name: form.name, displayName: form.displayName, permissions: form.permissions });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="admin-modal">
        <div className="admin-modal-title">{isEdit ? 'Edit Role' : 'Create Role'}</div>
        {error && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 12 }}>{error}</div>}
        {!isEdit && (
          <div className="admin-form-group">
            <label className="admin-form-label">Role key (snake_case, no spaces)</label>
            <input className="admin-input" style={{ width: '100%' }} placeholder="e.g. billing_manager" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value.toLowerCase().replace(/\s+/g, '_') }))} />
          </div>
        )}
        <div className="admin-form-group">
          <label className="admin-form-label">Display name</label>
          <input className="admin-input" style={{ width: '100%' }} placeholder="e.g. Billing Manager" value={form.displayName} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} />
        </div>
        <div className="admin-form-group">
          <label className="admin-form-label">Permissions</label>
          <div className="perm-grid">
            {ALL_PERMISSIONS.map(({ key, label }) => (
              <div key={key} className={`perm-chip ${form.permissions.includes(key) ? 'selected' : ''}`} onClick={() => togglePerm(key)}>
                {form.permissions.includes(key) ? '✓' : '+'} {label}
              </div>
            ))}
          </div>
        </div>
        <div className="admin-form-actions">
          <button className="admin-btn admin-btn-ghost" onClick={onClose}>Cancel</button>
          <button className="admin-btn admin-btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Role'}
          </button>
        </div>
      </div>
    </div>
  );
};

const AdminRoles = () => {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | 'create' | roleObject
  const [msg, setMsg] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiService.getAdminRoles();
      setRoles(data.roles);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (role) => {
    if (!window.confirm(`Delete role "${role.display_name}"? This cannot be undone.`)) return;
    try {
      await apiService.deleteRole(role.id);
      setMsg({ type: 'success', text: `Role "${role.display_name}" deleted` });
      load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Roles</div>
          <div className="admin-page-sub">Manage Axymix staff roles and permissions</div>
        </div>
        <button className="admin-btn admin-btn-primary" onClick={() => setModal('create')}>
          <Plus size={14} /> Create Role
        </button>
      </div>

      {msg && (
        <div className="admin-card" style={{ marginBottom: 16, color: msg.type === 'error' ? '#dc2626' : '#16a34a', background: msg.type === 'error' ? '#fee2e2' : '#dcfce7', border: 'none' }}>
          {msg.text}
        </div>
      )}

      {loading ? <div className="admin-loading">Loading…</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {roles.map(role => (
            <div key={role.id} className="admin-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{role.display_name}</span>
                    <span className={`admin-badge admin-badge-${role.is_system_role ? 'system' : 'custom'}`}>
                      {role.is_system_role ? 'system' : 'custom'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2, fontFamily: 'monospace' }}>{role.name}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    {role.staff_count} staff member{role.staff_count !== 1 ? 's' : ''}
                    {role.created_by_email && ` · created by ${role.created_by_email}`}
                  </div>
                </div>
                {!role.is_system_role && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setModal(role)}>
                      <Edit2 size={12} /> Edit
                    </button>
                    <button className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => handleDelete(role)}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                )}
              </div>
              <div className="perm-grid">
                {ALL_PERMISSIONS.map(({ key, label }) => (
                  <div key={key} className={`perm-chip ${role.permissions?.includes(key) ? 'selected' : ''}`} style={{ cursor: 'default' }}>
                    {role.permissions?.includes(key) ? '✓' : '—'} {label}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <RoleModal
          role={modal === 'create' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={load}
        />
      )}
    </AdminLayout>
  );
};

export default AdminRoles;
