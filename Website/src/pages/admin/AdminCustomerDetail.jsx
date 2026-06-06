import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Edit2, Check, X, LogOut, Lock, AlertTriangle,
  User, Package, Monitor, FileText, CreditCard, LifeBuoy, Clock
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { useAuth } from '../../contexts/AuthContext';

const TABS = [
  { id: 'overview',       label: 'Overview',        icon: User },
  { id: 'subscriptions',  label: 'Subscriptions',   icon: Package },
  { id: 'sessions',       label: 'Sessions',        icon: Monitor },
  { id: 'notes',          label: 'Internal Notes',  icon: FileText },
  { id: 'billing',        label: 'Billing History', icon: CreditCard },
  { id: 'support',        label: 'Support Tickets', icon: LifeBuoy },
];

const Field = ({ label, value, mono = false }) => (
  <div>
    <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 3 }}>{label}</div>
    <div style={{ fontSize: 13, color: '#1e293b', fontFamily: mono ? 'monospace' : undefined }}>{value || '—'}</div>
  </div>
);

const PlaceholderTab = ({ icon: Icon, title, description, items = [] }) => (
  <div className="admin-card" style={{ textAlign: 'center', padding: '48px 32px' }}>
    <div style={{ width: 56, height: 56, borderRadius: 14, background: 'rgba(99,102,241,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
      <Icon size={24} color="#6366f1" />
    </div>
    <div style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>{title}</div>
    <div style={{ fontSize: 13, color: '#64748b', maxWidth: 360, margin: '0 auto', lineHeight: 1.6 }}>{description}</div>
    {items.length > 0 && (
      <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {items.map(item => (
          <div key={item} style={{ padding: '5px 14px', background: '#f1f5f9', borderRadius: 20, fontSize: 12, color: '#64748b' }}>{item}</div>
        ))}
      </div>
    )}
  </div>
);

const AdminCustomerDetail = () => {
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiService.getAdminCustomer(id);
      setData(res);
      setEditForm({
        firstName: res.customer.first_name,
        lastName: res.customer.last_name,
        email: res.customer.email,
        phone: res.customer.phone || '',
        companyName: res.customer.company_name || '',
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const saveEdit = async () => {
    setSaving(true);
    try {
      await apiService.updateAdminCustomer(id, editForm);
      setEditing(false);
      load();
      setActionMsg({ type: 'success', text: 'Customer updated successfully' });
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (status) => {
    if (!window.confirm(`Set customer status to "${status}"?`)) return;
    try {
      await apiService.setCustomerStatus(id, status);
      load();
      setActionMsg({ type: 'success', text: `Status set to ${status}` });
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleForceLogout = async () => {
    if (!window.confirm('Terminate all active sessions for this customer?')) return;
    try {
      const res = await apiService.forceLogoutCustomer(id);
      load();
      setActionMsg({ type: 'success', text: res.message });
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleKillSession = async (sessionId) => {
    try {
      await apiService.killSession(sessionId);
      load();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  if (loading) return <AdminLayout><div className="admin-loading">Loading…</div></AdminLayout>;
  if (!data)   return <AdminLayout><div className="admin-empty">Customer not found</div></AdminLayout>;

  const { customer, subscriptions, activeSessions } = data;

  return (
    <AdminLayout>
      {/* Back link */}
      <div style={{ marginBottom: 20 }}>
        <Link to="/admin/customers" className="admin-btn admin-btn-ghost admin-btn-sm">
          <ArrowLeft size={13} /> Back to Customers
        </Link>
      </div>

      {/* Action message */}
      {actionMsg && (
        <div className="admin-card" style={{ marginBottom: 16, color: actionMsg.type === 'error' ? '#dc2626' : '#16a34a', background: actionMsg.type === 'error' ? '#fee2e2' : '#dcfce7', border: 'none' }}>
          {actionMsg.text}
          <button onClick={() => setActionMsg(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontSize: 16, lineHeight: 1 }}>×</button>
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, color: 'white' }}>
            {customer.first_name?.[0]}{customer.last_name?.[0]}
          </div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a' }}>{customer.first_name} {customer.last_name}</div>
            <div style={{ display: 'flex', gap: 12, marginTop: 3, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: '#64748b', fontFamily: 'monospace' }}>{customer.customer_account_number}</span>
              <span className={`admin-badge admin-badge-${customer.status}`}>{customer.status}</span>
              {customer.axymix_role && <span className="admin-badge admin-badge-system">{customer.axymix_role}</span>}
            </div>
          </div>
        </div>

        {/* Quick actions */}
        {hasPermission('suspend_customers') && (
          <div style={{ display: 'flex', gap: 8 }}>
            {customer.status !== 'active' && (
              <button className="admin-btn" style={{ background: '#dcfce7', color: '#16a34a' }} onClick={() => handleStatus('active')}>Activate</button>
            )}
            {customer.status === 'active' && (
              <button className="admin-btn admin-btn-danger" onClick={() => handleStatus('suspended')}>
                <AlertTriangle size={13} /> Suspend
              </button>
            )}
            {hasPermission('kill_sessions') && (
              <button className="admin-btn admin-btn-ghost" onClick={handleForceLogout}>
                <LogOut size={13} /> Force Logout
              </button>
            )}
            <button className="admin-btn admin-btn-ghost" onClick={() => {
              const pw = window.prompt('Enter new password (min 8 chars):');
              if (pw) apiService.resetCustomerPassword(id, pw)
                .then(() => setActionMsg({ type: 'success', text: 'Password reset. All sessions terminated.' }))
                .catch(err => setActionMsg({ type: 'error', text: err.message }));
            }}>
              <Lock size={13} /> Reset Password
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '2px solid #e2e8f0', marginBottom: 24, overflowX: 'auto' }}>
        {TABS.map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            onClick={() => setActiveTab(tabId)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '10px 18px', background: 'none', border: 'none',
              borderBottom: activeTab === tabId ? '2px solid #6366f1' : '2px solid transparent',
              marginBottom: -2,
              cursor: 'pointer', fontSize: 13, fontWeight: activeTab === tabId ? 700 : 500,
              color: activeTab === tabId ? '#6366f1' : '#64748b',
              transition: 'all 0.15s', whiteSpace: 'nowrap',
            }}
          >
            <Icon size={14} />
            {label}
            {tabId === 'sessions' && activeSessions.length > 0 && (
              <span style={{ background: '#6366f1', color: 'white', fontSize: 10, fontWeight: 700, borderRadius: 10, padding: '1px 6px', lineHeight: 1.5 }}>
                {activeSessions.length}
              </span>
            )}
            {tabId === 'subscriptions' && subscriptions.length > 0 && (
              <span style={{ background: '#10b981', color: 'white', fontSize: 10, fontWeight: 700, borderRadius: 10, padding: '1px 6px', lineHeight: 1.5 }}>
                {subscriptions.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Overview Tab ────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20, alignItems: 'start' }}>
          <div className="admin-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>Account Details</div>
              {!editing && hasPermission('edit_customers') && (
                <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setEditing(true)}>
                  <Edit2 size={12} /> Edit
                </button>
              )}
            </div>

            {editing ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {[
                    { key: 'firstName', label: 'First Name' },
                    { key: 'lastName', label: 'Last Name' },
                    { key: 'email', label: 'Email', span: 2 },
                    { key: 'phone', label: 'Phone' },
                    { key: 'companyName', label: 'Company' },
                  ].map(({ key, label, span }) => (
                    <div key={key} className="admin-form-group" style={{ gridColumn: span ? `span ${span}` : undefined }}>
                      <label className="admin-form-label">{label}</label>
                      <input className="admin-input" style={{ width: '100%' }} value={editForm[key]} onChange={e => setEditForm(f => ({ ...f, [key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
                  <button className="admin-btn admin-btn-ghost" onClick={() => setEditing(false)}><X size={13} /> Cancel</button>
                  <button className="admin-btn admin-btn-primary" onClick={saveEdit} disabled={saving}><Check size={13} /> {saving ? 'Saving…' : 'Save'}</button>
                </div>
              </>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Field label="First Name" value={customer.first_name} />
                <Field label="Last Name" value={customer.last_name} />
                <Field label="Email" value={customer.email} />
                <Field label="Phone" value={customer.phone} />
                <Field label="Company" value={customer.company_name} />
                <Field label="Account Number" value={customer.customer_account_number} mono />
                <Field label="Axymix Role" value={customer.axymix_role || 'customer'} />
                <Field label="Status" value={customer.status} />
                <Field label="Joined" value={new Date(customer.created_at).toLocaleString()} />
                <Field label="Last Updated" value={new Date(customer.updated_at).toLocaleString()} />
              </div>
            )}
          </div>

          {/* Side summary card */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="admin-card">
              <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginBottom: 12 }}>Quick Stats</div>
              {[
                { label: 'Active Subscriptions', value: subscriptions.filter(s => s.status === 'active').length },
                { label: 'Total Subscriptions', value: subscriptions.length },
                { label: 'Active Sessions', value: activeSessions.length },
              ].map(({ label, value }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ color: '#64748b' }}>{label}</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{value}</span>
                </div>
              ))}
            </div>

            <div className="admin-card">
              <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginBottom: 12 }}>Account Timeline</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[
                  { icon: User, label: 'Registered', value: new Date(customer.created_at).toLocaleDateString(), color: '#6366f1' },
                  { icon: Package, label: 'First subscription', value: subscriptions.length > 0 ? new Date(Math.min(...subscriptions.map(s => new Date(s.subscription_start_date)))).toLocaleDateString() : 'None yet', color: '#10b981' },
                  { icon: Clock, label: 'Last updated', value: new Date(customer.updated_at).toLocaleDateString(), color: '#f59e0b' },
                ].map(({ icon: Icon, label, value, color }) => (
                  <div key={label} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <div style={{ width: 28, height: 28, borderRadius: 7, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon size={13} color={color} />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</div>
                      <div style={{ fontSize: 12, color: '#1e293b', fontWeight: 600 }}>{value}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Subscriptions Tab ───────────────────────────────────────────── */}
      {activeTab === 'subscriptions' && (
        <div className="admin-table-wrap">
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #e2e8f0', fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
            Subscriptions ({subscriptions.length})
          </div>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Plan</th>
                <th>Price</th>
                <th>Billing</th>
                <th>Status</th>
                <th>Since</th>
                <th>Service Account ID</th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.length === 0
                ? <tr><td colSpan={7} className="admin-empty">No subscriptions</td></tr>
                : subscriptions.map(s => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.display_name}</td>
                    <td>{s.plan_name}</td>
                    <td style={{ fontWeight: 600 }}>${s.price}</td>
                    <td style={{ color: '#64748b', textTransform: 'capitalize' }}>{s.billing_cycle}</td>
                    <td><span className={`admin-badge admin-badge-${s.status}`}>{s.status}</span></td>
                    <td style={{ color: '#64748b' }}>{new Date(s.subscription_start_date).toLocaleDateString()}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 12, color: '#64748b' }}>{s.service_account_id}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Sessions Tab ────────────────────────────────────────────────── */}
      {activeTab === 'sessions' && (
        <div className="admin-table-wrap">
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>Active Sessions ({activeSessions.length})</span>
            {activeSessions.length > 0 && hasPermission('kill_sessions') && (
              <button className="admin-btn admin-btn-danger admin-btn-sm" onClick={handleForceLogout}>
                <LogOut size={12} /> Kill All Sessions
              </button>
            )}
          </div>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Session ID</th>
                <th>Created</th>
                <th>Expires</th>
                <th>IP Address</th>
                <th>Last Active</th>
                {hasPermission('kill_sessions') && <th></th>}
              </tr>
            </thead>
            <tbody>
              {activeSessions.length === 0
                ? <tr><td colSpan={6} className="admin-empty">No active sessions</td></tr>
                : activeSessions.map(s => (
                  <tr key={s.id}>
                    <td style={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8' }}>{s.id}</td>
                    <td style={{ color: '#64748b' }}>{new Date(s.created_at).toLocaleString()}</td>
                    <td style={{ color: '#64748b' }}>{new Date(s.expires_at).toLocaleString()}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.ip_address || '—'}</td>
                    <td style={{ color: '#64748b' }}>{s.last_accessed_at ? new Date(s.last_accessed_at).toLocaleString() : '—'}</td>
                    {hasPermission('kill_sessions') && (
                      <td><button className="admin-btn admin-btn-danger admin-btn-sm" onClick={() => handleKillSession(s.id)}>Kill</button></td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Notes Tab ───────────────────────────────────────────────────── */}
      {activeTab === 'notes' && (
        <PlaceholderTab
          icon={FileText}
          title="Internal Notes"
          description="Staff notes, escalation history, and internal memos about this customer will appear here. Notes are visible only to Axymix staff and are never shown to the customer."
          items={['Add note', 'Tag staff member', 'Set priority', 'Attach file', 'Note history', 'Audit trail']}
        />
      )}

      {/* ── Billing Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'billing' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="admin-card">
            <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', marginBottom: 16 }}>Billing Summary</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
              {[
                { label: 'Current MRR', value: '$—' },
                { label: 'Lifetime Value', value: '$—' },
                { label: 'Outstanding Balance', value: '$—' },
                { label: 'Payment Method', value: '—' },
                { label: 'Next Invoice', value: '—' },
                { label: 'Auto-renew', value: '—' },
              ].map(({ label, value }) => (
                <div key={label} style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: 8 }}>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>{label}</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>{value}</div>
                </div>
              ))}
            </div>
          </div>
          <PlaceholderTab
            icon={CreditCard}
            title="Invoice History"
            description="Past invoices, payment receipts, and billing disputes for this customer will appear here once the billing module is implemented."
            items={['Invoice PDF download', 'Payment status', 'Refund history', 'Promo codes', 'Tax records', 'Payment gateway logs']}
          />
        </div>
      )}

      {/* ── Support Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'support' && (
        <PlaceholderTab
          icon={LifeBuoy}
          title="Support Tickets"
          description="All support tickets raised by this customer will appear here. Staff can view, respond, escalate, and close tickets from this panel once the support module is connected."
          items={['Open tickets', 'Closed tickets', 'Response history', 'SLA tracking', 'Escalation trail', 'Customer satisfaction rating']}
        />
      )}
    </AdminLayout>
  );
};

export default AdminCustomerDetail;
