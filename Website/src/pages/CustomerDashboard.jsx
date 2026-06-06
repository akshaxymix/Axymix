import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  RefreshCw, User, Building2, Mail, Phone, Calendar, CheckCircle,
  Package, CreditCard, Users, HeadphonesIcon, Copy, Check, Plus, X,
  Trash2, ExternalLink, AlertCircle, Shield, Eye
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import apiService from '../services/apiService';
import './CustomerDashboard.css';

// ─── Style constants ──────────────────────────────────────────────────────────

const S = {
  page: {
    minHeight: '100vh',
    background: '#f8fafc',
    paddingTop: 80,
    paddingBottom: 60,
  },
  container: {
    maxWidth: 1140,
    margin: '0 auto',
    padding: '0 20px',
  },
  // Header bar
  headerBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 28,
  },
  welcomeTitle: {
    fontSize: 26,
    fontWeight: 800,
    color: '#0f172a',
    margin: 0,
    letterSpacing: '-0.3px',
  },
  welcomeSub: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 2,
  },
  refreshBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 16px',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    background: '#fff',
    color: '#374151',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.15s',
  },
  // Card base
  card: {
    background: '#fff',
    borderRadius: 12,
    border: '1px solid #e5e7eb',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    padding: '24px',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: 20,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  // Account identity
  accountNumber: {
    fontFamily: '"Courier New", "Lucida Console", monospace',
    fontSize: 48,
    fontWeight: 900,
    color: '#10b981',
    letterSpacing: 2,
    lineHeight: 1,
    marginBottom: 6,
    wordBreak: 'break-all',
  },
  accountLabel: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#6b7280',
    marginBottom: 4,
  },
  accountHint: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 20,
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    color: '#374151',
    marginBottom: 10,
  },
  // Badges
  badgeBase: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '3px 10px',
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // Subscription cards
  subCard: {
    background: '#f8fafc',
    border: '1px solid #e5e7eb',
    borderRadius: 10,
    padding: '18px 20px',
    marginBottom: 14,
  },
  subCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  serviceAccountId: {
    fontFamily: '"Courier New", "Lucida Console", monospace',
    fontSize: 15,
    fontWeight: 700,
    color: '#7c4dff',
    letterSpacing: 0.5,
  },
  // Table
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 13,
  },
  th: {
    padding: '10px 12px',
    textAlign: 'left',
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#6b7280',
    borderBottom: '2px solid #e5e7eb',
    background: '#f8fafc',
  },
  td: {
    padding: '12px 12px',
    borderBottom: '1px solid #f1f5f9',
    verticalAlign: 'middle',
    color: '#374151',
  },
  // Forms
  formRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 160px 1fr auto',
    gap: 10,
    alignItems: 'end',
  },
  label: {
    fontSize: 12,
    fontWeight: 600,
    color: '#374151',
    marginBottom: 4,
    display: 'block',
  },
  input: {
    width: '100%',
    padding: '9px 12px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    fontSize: 13,
    color: '#0f172a',
    background: '#fff',
    outline: 'none',
    boxSizing: 'border-box',
  },
  select: {
    width: '100%',
    padding: '9px 12px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    fontSize: 13,
    color: '#0f172a',
    background: '#fff',
    outline: 'none',
    boxSizing: 'border-box',
  },
  // Buttons
  btnPrimary: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '9px 18px',
    background: '#10b981',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'background 0.15s',
    whiteSpace: 'nowrap',
  },
  btnDanger: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '6px 12px',
    background: 'transparent',
    color: '#ef4444',
    border: '1px solid #fca5a5',
    borderRadius: 7,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.15s',
  },
  btnGhost: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 14px',
    background: 'transparent',
    color: '#374151',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.15s',
  },
  // Misc
  errorBox: {
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: 10,
    padding: '14px 18px',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    color: '#dc2626',
    fontSize: 14,
    marginBottom: 20,
  },
  emptyState: {
    textAlign: 'center',
    padding: '32px 0',
    color: '#9ca3af',
    fontSize: 14,
  },
  divider: {
    border: 'none',
    borderTop: '1px solid #f1f5f9',
    margin: '20px 0',
  },
};

// ─── Helper sub-components ────────────────────────────────────────────────────

const StatusBadge = ({ status }) => {
  const map = {
    active:   { bg: '#d1fae5', color: '#065f46' },
    inactive: { bg: '#f3f4f6', color: '#6b7280' },
    suspended:{ bg: '#fee2e2', color: '#991b1b' },
    pending:  { bg: '#fef9c3', color: '#854d0e' },
    accepted: { bg: '#d1fae5', color: '#065f46' },
    invited:  { bg: '#e0e7ff', color: '#3730a3' },
  };
  const style = map[status?.toLowerCase()] || { bg: '#f3f4f6', color: '#6b7280' };
  return (
    <span style={{ ...S.badgeBase, background: style.bg, color: style.color }}>
      {status || 'unknown'}
    </span>
  );
};

const TypeBadge = ({ type }) => {
  const map = {
    software: { bg: '#ede9fe', color: '#5b21b6' },
    hardware:  { bg: '#fef3c7', color: '#92400e' },
    combo:     { bg: '#d1fae5', color: '#064e3b' },
  };
  const style = map[type?.toLowerCase()] || { bg: '#f3f4f6', color: '#6b7280' };
  return (
    <span style={{ ...S.badgeBase, background: style.bg, color: style.color }}>
      {type || '—'}
    </span>
  );
};

const RoleBadge = ({ role }) => {
  const map = {
    admin:   { bg: '#ede9fe', color: '#6d28d9' },
    manager: { bg: '#dbeafe', color: '#1d4ed8' },
    user:    { bg: '#d1fae5', color: '#065f46' },
    viewer:  { bg: '#f3f4f6', color: '#374151' },
  };
  const style = map[role?.toLowerCase()] || { bg: '#f3f4f6', color: '#374151' };
  return (
    <span style={{ ...S.badgeBase, background: style.bg, color: style.color }}>
      {role || '—'}
    </span>
  );
};

const CopyButton = ({ text }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard not available — silently ignore
    }
  };
  return (
    <button
      onClick={handleCopy}
      title="Copy to clipboard"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '4px 10px', border: '1px solid #d1d5db', borderRadius: 7,
        background: copied ? '#d1fae5' : '#f8fafc', color: copied ? '#065f46' : '#6b7280',
        fontSize: 11, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
        marginLeft: 10,
      }}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

const CustomerDashboard = () => {
  const { user: authUser } = useAuth();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Team invite form state
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteData, setInviteData] = useState({ email: '', role: 'user', serviceId: '' });
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState(null);
  const [inviteSuccess, setInviteSuccess] = useState(null);

  // Team member action state
  const [removingId, setRemovingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiService.getCustomerDashboard();
      setDashboard(data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError(err.message || 'Failed to load dashboard. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Derive display values — fall back to auth context if dashboard hasn't loaded
  const profile = dashboard?.profile || null;
  const firstName = profile?.first_name || authUser?.first_name || 'there';
  const subscriptions = dashboard?.subscriptions || [];
  const teamMembers = dashboard?.teamMembers || [];

  // ── Team invite ──────────────────────────────────────────────────────────────
  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteData.email || !inviteData.serviceId) {
      setInviteError('Email and service are required.');
      return;
    }
    setInviteLoading(true);
    setInviteError(null);
    setInviteSuccess(null);
    try {
      await apiService.inviteTeamMember({
        email: inviteData.email,
        role: inviteData.role,
        serviceId: inviteData.serviceId,
      });
      setInviteSuccess(`Invitation sent to ${inviteData.email}`);
      setInviteData({ email: '', role: 'user', serviceId: subscriptions[0]?.service_id || '' });
      setShowInviteForm(false);
      // Refresh team list
      await loadDashboard();
    } catch (err) {
      setInviteError(err.message || 'Failed to send invitation.');
    } finally {
      setInviteLoading(false);
    }
  };

  // ── Team remove ──────────────────────────────────────────────────────────────
  const handleRemove = async (member) => {
    if (!window.confirm(`Remove ${member.email} from the team? They will lose access immediately.`)) return;
    setRemovingId(member.id);
    try {
      await apiService.removeTeamMember(member.id);
      await loadDashboard();
    } catch (err) {
      alert(err.message || 'Failed to remove team member.');
    } finally {
      setRemovingId(null);
    }
  };

  // ── Team role update ─────────────────────────────────────────────────────────
  const handleRoleChange = async (memberId, newRole) => {
    setUpdatingId(memberId);
    try {
      await apiService.updateTeamMember(memberId, { role: newRole });
      await loadDashboard();
    } catch (err) {
      alert(err.message || 'Failed to update role.');
    } finally {
      setUpdatingId(null);
    }
  };

  // ── Billing helpers ──────────────────────────────────────────────────────────
  const totalMRR = subscriptions
    .filter(s => s.status === 'active')
    .reduce((sum, s) => {
      const price = parseFloat(s.price) || 0;
      if (s.billing_cycle === 'monthly') return sum + price;
      if (s.billing_cycle === 'annual' || s.billing_cycle === 'yearly') return sum + price / 12;
      return sum + price;
    }, 0);

  // ── Render ───────────────────────────────────────────────────────────────────

  if (loading && !dashboard) {
    return (
      <div style={S.page}>
        <div style={S.container}>
          <div style={{ textAlign: 'center', padding: '80px 0', color: '#64748b', fontSize: 15 }}>
            <div style={{ width: 32, height: 32, border: '3px solid #e2e8f0', borderTopColor: '#10b981', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
            Loading your dashboard…
          </div>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={S.page}>
      <div style={S.container}>

        {/* ── Header bar ─────────────────────────────────────────────────── */}
        <div style={S.headerBar}>
          <div>
            <h1 style={S.welcomeTitle}>Welcome back, {firstName}</h1>
            <p style={S.welcomeSub}>
              {new Date().toLocaleDateString('en-AU', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <button
            style={S.refreshBtn}
            onClick={loadDashboard}
            disabled={loading}
            title="Refresh dashboard"
          >
            <RefreshCw size={14} style={loading ? { animation: 'spin 0.8s linear infinite' } : {}} />
            Refresh
          </button>
        </div>

        {error && (
          <div style={S.errorBox}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* ── Row 1: Identity card + Subscriptions ──────────────────────── */}
        <div className="cdash-row1">

          {/* Account Identity Card */}
          <div style={{ ...S.card, borderTop: '4px solid #10b981' }}>
            <div style={S.accountLabel}>Your Account Number</div>
            <div className="cdash-account-number">
              {profile?.customer_account_number || authUser?.customer_account_number || '—'}
            </div>
            <div style={S.accountHint}>
              Quote this number when contacting Axymix support
              {profile?.customer_account_number && (
                <CopyButton text={profile.customer_account_number} />
              )}
            </div>

            <hr style={S.divider} />

            {profile ? (
              <>
                <div style={S.metaRow}>
                  <User size={15} color="#9ca3af" />
                  <span style={{ fontWeight: 600 }}>{profile.first_name} {profile.last_name}</span>
                </div>
                {profile.company_name && (
                  <div style={S.metaRow}>
                    <Building2 size={15} color="#9ca3af" />
                    <span>{profile.company_name}</span>
                  </div>
                )}
                <div style={S.metaRow}>
                  <Mail size={15} color="#9ca3af" />
                  <span>{profile.email}</span>
                </div>
                {profile.phone && (
                  <div style={S.metaRow}>
                    <Phone size={15} color="#9ca3af" />
                    <span>{profile.phone}</span>
                  </div>
                )}
                <div style={S.metaRow}>
                  <Calendar size={15} color="#9ca3af" />
                  <span>Member since {new Date(profile.created_at).toLocaleDateString('en-AU', { year: 'numeric', month: 'long' })}</span>
                </div>
                <div style={{ marginTop: 14 }}>
                  <StatusBadge status={profile.status} />
                </div>
              </>
            ) : (
              <div style={{ color: '#9ca3af', fontSize: 13 }}>Profile data unavailable</div>
            )}
          </div>

          {/* Subscriptions */}
          <div style={S.card}>
            <div style={S.sectionTitle}>
              <Package size={18} color="#10b981" />
              My Subscriptions
              <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 500, color: '#9ca3af' }}>
                {subscriptions.length} service{subscriptions.length !== 1 ? 's' : ''}
              </span>
            </div>

            {subscriptions.length === 0 ? (
              <div style={S.emptyState}>
                <Package size={32} color="#d1d5db" style={{ marginBottom: 10 }} />
                <div>No active subscriptions</div>
                <Link to="/services" style={{ color: '#10b981', fontWeight: 600, fontSize: 13 }}>Browse Services →</Link>
              </div>
            ) : (
              <div style={{ maxHeight: 380, overflowY: 'auto', paddingRight: 4 }}>
                {subscriptions.map(sub => (
                  <div key={sub.id} style={S.subCard}>
                    <div style={S.subCardHeader}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>
                            {sub.display_name || sub.service_name}
                          </span>
                          <TypeBadge type={sub.type} />
                        </div>
                        <div style={{ fontSize: 12, color: '#6b7280' }}>
                          {sub.plan_name} ·{' '}
                          <strong style={{ color: '#0f172a' }}>
                            ${parseFloat(sub.price || 0).toLocaleString('en-AU', { minimumFractionDigits: 2 })}
                          </strong>
                          /{sub.billing_cycle || 'mo'}
                        </div>
                      </div>
                      <StatusBadge status={sub.status} />
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: '#9ca3af', marginBottom: 2 }}>
                          Service Account ID
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={S.serviceAccountId}>{sub.service_account_id || '—'}</span>
                          {sub.service_account_id && <CopyButton text={sub.service_account_id} />}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: '#9ca3af', marginBottom: 2 }}>
                          Active Since
                        </div>
                        <div style={{ fontSize: 13, color: '#374151' }}>
                          {sub.subscription_start_date
                            ? new Date(sub.subscription_start_date).toLocaleDateString('en-AU', { year: 'numeric', month: 'short', day: 'numeric' })
                            : '—'}
                        </div>
                      </div>

                      {sub.service_name === 'logistics-service' && (
                        <div style={{ marginLeft: 'auto' }}>
                          <Link
                            to="/logistics"
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: 6,
                              padding: '7px 14px', background: '#064e3b', color: '#fff',
                              borderRadius: 8, fontSize: 12, fontWeight: 700, textDecoration: 'none',
                            }}
                          >
                            <ExternalLink size={13} />
                            Open Logistics Portal
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Row 2: Team Members ────────────────────────────────────────── */}
        <div style={{ ...S.card, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div style={S.sectionTitle}>
              <Users size={18} color="#7c4dff" />
              Team Members
              <span style={{ fontSize: 12, fontWeight: 500, color: '#9ca3af' }}>
                {teamMembers.length} member{teamMembers.length !== 1 ? 's' : ''}
              </span>
            </div>
            <button
              style={{
                ...S.btnGhost,
                color: showInviteForm ? '#ef4444' : '#10b981',
                borderColor: showInviteForm ? '#fca5a5' : '#a7f3d0',
              }}
              onClick={() => {
                setShowInviteForm(v => !v);
                setInviteError(null);
                setInviteSuccess(null);
              }}
            >
              {showInviteForm ? <X size={14} /> : <Plus size={14} />}
              {showInviteForm ? 'Cancel' : 'Invite Team Member'}
            </button>
          </div>

          {/* Invite success notice */}
          {inviteSuccess && !showInviteForm && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#d1fae5', borderRadius: 8, fontSize: 13, color: '#065f46', marginBottom: 16 }}>
              <CheckCircle size={15} />
              {inviteSuccess}
            </div>
          )}

          {/* Invite form */}
          {showInviteForm && (
            <form onSubmit={handleInvite} style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 10, padding: '18px 20px', marginBottom: 20 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginBottom: 14 }}>Invite New Team Member</div>

              {inviteError && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#fef2f2', borderRadius: 8, fontSize: 13, color: '#dc2626', marginBottom: 12 }}>
                  <AlertCircle size={14} />
                  {inviteError}
                </div>
              )}

              <div className="cdash-invite-row">
                <div>
                  <label style={S.label}>Email address *</label>
                  <input
                    type="email"
                    required
                    placeholder="colleague@company.com"
                    value={inviteData.email}
                    onChange={e => setInviteData(d => ({ ...d, email: e.target.value }))}
                    style={S.input}
                    disabled={inviteLoading}
                  />
                </div>
                <div>
                  <label style={S.label}>Role *</label>
                  <select
                    value={inviteData.role}
                    onChange={e => setInviteData(d => ({ ...d, role: e.target.value }))}
                    style={S.select}
                    disabled={inviteLoading}
                  >
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="user">User</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>
                <div>
                  <label style={S.label}>Service *</label>
                  <select
                    value={inviteData.serviceId}
                    onChange={e => setInviteData(d => ({ ...d, serviceId: e.target.value }))}
                    style={S.select}
                    disabled={inviteLoading || subscriptions.length === 0}
                    required
                  >
                    <option value="">Select a service…</option>
                    {subscriptions.map(sub => (
                      <option key={sub.service_id} value={sub.service_id}>
                        {sub.display_name || sub.service_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <button
                    type="submit"
                    style={{ ...S.btnPrimary, marginTop: 20 }}
                    disabled={inviteLoading}
                  >
                    {inviteLoading
                      ? <RefreshCw size={14} style={{ animation: 'spin 0.8s linear infinite' }} />
                      : <Plus size={14} />}
                    {inviteLoading ? 'Sending…' : 'Send Invite'}
                  </button>
                </div>
              </div>

              <div style={{ marginTop: 10, fontSize: 11, color: '#9ca3af' }}>
                <Shield size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Admin — full service access. Manager — manage resources. User — standard access. Viewer — read-only.
              </div>
            </form>
          )}

          {/* Team table */}
          {teamMembers.length === 0 ? (
            <div style={S.emptyState}>
              <Users size={32} color="#d1d5db" style={{ marginBottom: 10 }} />
              <div>No team members yet</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>Invite colleagues to collaborate on your services</div>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={S.table}>
                <thead>
                  <tr>
                    <th style={S.th}>Email</th>
                    <th style={S.th}>Role</th>
                    <th style={S.th}>Service</th>
                    <th style={S.th}>Status</th>
                    <th style={S.th}>Joined / Invited</th>
                    <th style={{ ...S.th, width: 90 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {teamMembers.map(member => (
                    <tr key={member.id} style={{ opacity: removingId === member.id ? 0.5 : 1, transition: 'opacity 0.2s' }}>
                      <td style={{ ...S.td, fontWeight: 500 }}>{member.email}</td>
                      <td style={S.td}>
                        {updatingId === member.id ? (
                          <RefreshCw size={14} color="#9ca3af" style={{ animation: 'spin 0.8s linear infinite' }} />
                        ) : (
                          <select
                            value={member.role}
                            onChange={e => handleRoleChange(member.id, e.target.value)}
                            disabled={updatingId === member.id}
                            style={{
                              border: 'none', background: 'transparent', fontSize: 12, fontWeight: 700,
                              cursor: 'pointer', outline: 'none', padding: '2px 4px',
                              borderRadius: 4,
                            }}
                          >
                            <option value="admin">admin</option>
                            <option value="manager">manager</option>
                            <option value="user">user</option>
                            <option value="viewer">viewer</option>
                          </select>
                        )}
                      </td>
                      <td style={{ ...S.td, color: '#6b7280' }}>{member.service_name || '—'}</td>
                      <td style={S.td}>
                        <StatusBadge status={member.accepted_at ? 'accepted' : 'pending'} />
                      </td>
                      <td style={{ ...S.td, color: '#6b7280', fontSize: 12 }}>
                        {member.accepted_at
                          ? new Date(member.accepted_at).toLocaleDateString('en-AU')
                          : member.invited_at
                            ? `Invited ${new Date(member.invited_at).toLocaleDateString('en-AU')}`
                            : '—'}
                      </td>
                      <td style={S.td}>
                        <button
                          style={{ ...S.btnDanger, opacity: removingId === member.id ? 0.5 : 1 }}
                          onClick={() => handleRemove(member)}
                          disabled={removingId === member.id}
                          title="Remove from team"
                        >
                          <Trash2 size={12} />
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Row 3: Support & Billing ──────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>

          {/* Support card */}
          <div style={{ ...S.card, borderTop: '4px solid #7c4dff' }}>
            <div style={S.sectionTitle}>
              <HeadphonesIcon size={18} color="#7c4dff" />
              Support
            </div>

            <div style={{ marginBottom: 20, padding: '14px 18px', background: '#f5f3ff', borderRadius: 10, border: '1px solid #ddd6fe' }}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: '#6d28d9', marginBottom: 6 }}>
                Have your account number ready when you call
              </div>
              <div style={{ ...S.accountNumber, fontSize: 28 }}>
                {profile?.customer_account_number || authUser?.customer_account_number || '—'}
              </div>
              {profile?.customer_account_number && (
                <div style={{ marginTop: 6 }}>
                  <CopyButton text={profile.customer_account_number} />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={S.metaRow}>
                <Phone size={15} color="#9ca3af" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Phone Support</div>
                  <div style={{ color: '#9ca3af', fontSize: 12 }}>support@axymix.com · Mon–Fri 9am–6pm AEST</div>
                </div>
              </div>
              <div style={S.metaRow}>
                <Mail size={15} color="#9ca3af" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Email Support</div>
                  <div style={{ color: '#9ca3af', fontSize: 12 }}>support@axymix.com</div>
                </div>
              </div>
            </div>

            <div style={{ marginTop: 16, padding: '10px 14px', background: '#fef9c3', borderRadius: 8, fontSize: 12, color: '#854d0e' }}>
              When contacting support, always provide your Account Number and the relevant Service Account ID shown above.
            </div>
          </div>

          {/* Billing card */}
          <div style={{ ...S.card, borderTop: '4px solid #0ea5e9' }}>
            <div style={S.sectionTitle}>
              <CreditCard size={18} color="#0ea5e9" />
              Billing
            </div>

            <div style={{ padding: '14px 18px', background: '#f0f9ff', borderRadius: 10, border: '1px solid #bae6fd', marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Eye size={14} color="#0369a1" />
                <span style={{ fontSize: 12, fontWeight: 700, color: '#0369a1' }}>Billing module coming soon</span>
              </div>
              <div style={{ fontSize: 12, color: '#0c4a6e' }}>
                Payment processing and invoicing are not yet active. Your subscriptions have been recorded — billing will be configured before your first invoice date.
              </div>
            </div>

            {/* Subscription cost summary */}
            {subscriptions.length > 0 && (
              <>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, color: '#6b7280', marginBottom: 10 }}>
                  Subscription Summary
                </div>
                {subscriptions.map(sub => (
                  <div key={sub.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{sub.display_name || sub.service_name}</div>
                      <div style={{ fontSize: 11, color: '#9ca3af' }}>{sub.plan_name} · {sub.billing_cycle}</div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                      ${parseFloat(sub.price || 0).toLocaleString('en-AU', { minimumFractionDigits: 2 })}
                      <span style={{ fontWeight: 400, color: '#9ca3af', fontSize: 11 }}>
                        /{sub.billing_cycle === 'annual' || sub.billing_cycle === 'yearly' ? 'yr' : 'mo'}
                      </span>
                    </div>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, marginTop: 4 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>Estimated MRR</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: '#10b981' }}>
                    ${totalMRR.toLocaleString('en-AU', { minimumFractionDigits: 2 })}/mo
                  </div>
                </div>
              </>
            )}

            {subscriptions.length === 0 && (
              <div style={S.emptyState}>No subscriptions to show billing for</div>
            )}
          </div>
        </div>

      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default CustomerDashboard;
