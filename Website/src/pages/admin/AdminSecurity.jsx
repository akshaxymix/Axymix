import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Shield, AlertTriangle, Ban, Monitor, RefreshCw, Wifi,
  Trash2, Plus, X, ChevronDown, Activity, Lock, Unlock,
  LogOut, User, Clock, Globe
} from 'lucide-react';
import { io } from 'socket.io-client';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { tokenStorage } from '../../utils/tokenStorage';
import './AdminSecurity.css';

const EVENT_META = {
  failed_login:        { label: 'Failed Login',        color: '#ef4444', icon: Lock },
  account_locked:      { label: 'Account Locked',       color: '#dc2626', icon: Lock },
  rate_limit_hit:      { label: 'Rate Limit',           color: '#f59e0b', icon: AlertTriangle },
  blocked_ip_attempt:  { label: 'Blocked IP Attempt',   color: '#7c3aed', icon: Ban },
  ip_blocked:          { label: 'IP Blocked',           color: '#6366f1', icon: Ban },
  ip_unblocked:        { label: 'IP Unblocked',         color: '#10b981', icon: Unlock },
  session_revoked:     { label: 'Session Revoked',      color: '#0ea5e9', icon: LogOut },
  all_sessions_revoked:{ label: 'All Sessions Revoked', color: '#0ea5e9', icon: LogOut },
};

const timeAgo = (d) => {
  const secs = Math.floor((Date.now() - new Date(d)) / 1000);
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return new Date(d).toLocaleString();
};

const StatCard = ({ label, value, sub, icon: Icon, color, alert }) => (
  <div className={`sec-stat ${alert ? 'sec-stat-alert' : ''}`}>
    <div className="sec-stat-icon" style={{ background: `${color}18` }}>
      <Icon size={18} color={color} />
    </div>
    <div className="sec-stat-body">
      <div className="sec-stat-value" style={{ color: alert ? color : undefined }}>{value ?? '—'}</div>
      <div className="sec-stat-label">{label}</div>
      {sub && <div className="sec-stat-sub">{sub}</div>}
    </div>
  </div>
);

const EventRow = ({ event, onBlockIp }) => {
  const meta = EVENT_META[event.event_type] ?? { label: event.event_type, color: '#64748b', icon: Activity };
  const Icon = meta.icon;
  return (
    <tr>
      <td>
        <span className="sec-badge" style={{ background: `${meta.color}15`, color: meta.color }}>
          <Icon size={11} /> {meta.label}
        </span>
      </td>
      <td className="sec-mono">{event.ip_address || '—'}</td>
      <td className="sec-dim">{event.email || '—'}</td>
      <td className="sec-dim" title={JSON.stringify(event.details, null, 2)}>
        {Object.keys(event.details || {}).length > 0
          ? Object.entries(event.details).map(([k, v]) => `${k}: ${v}`).join(' · ')
          : '—'}
      </td>
      <td className="sec-dim">{timeAgo(event.created_at)}</td>
      <td>
        {event.ip_address && (
          <button className="sec-btn sec-btn-danger-ghost sec-btn-sm"
            onClick={() => onBlockIp(event.ip_address)}>
            <Ban size={11} /> Block
          </button>
        )}
      </td>
    </tr>
  );
};

const BlockedIpRow = ({ entry, onUnblock }) => (
  <tr>
    <td className="sec-mono">{entry.ip_address}</td>
    <td className="sec-dim">{entry.reason || '—'}</td>
    <td className="sec-dim">{entry.blocked_by_email || '—'}</td>
    <td className="sec-dim">{new Date(entry.blocked_at).toLocaleString()}</td>
    <td className="sec-dim">{entry.expires_at ? new Date(entry.expires_at).toLocaleString() : 'Never'}</td>
    <td>
      <button className="sec-btn sec-btn-ghost sec-btn-sm" onClick={() => onUnblock(entry.ip_address)}>
        <Unlock size={11} /> Unblock
      </button>
    </td>
  </tr>
);

const SessionRow = ({ session, onRevoke, onRevokeAll }) => (
  <tr>
    <td>
      <div style={{ fontWeight: 600, fontSize: 13 }}>{session.first_name} {session.last_name}</div>
      <div className="sec-dim">{session.email}</div>
    </td>
    <td className="sec-dim">{new Date(session.created_at).toLocaleString()}</td>
    <td className="sec-dim">{new Date(session.expires_at).toLocaleString()}</td>
    <td>
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="sec-btn sec-btn-danger-ghost sec-btn-sm" onClick={() => onRevoke(session.id)}>
          <LogOut size={11} /> Revoke
        </button>
        <button className="sec-btn sec-btn-ghost sec-btn-sm" onClick={() => onRevokeAll(session.customer_id)}>
          <Trash2 size={11} /> All sessions
        </button>
      </div>
    </td>
  </tr>
);

const BlockIpModal = ({ prefillIp = '', onClose, onBlocked }) => {
  const [ip, setIp] = useState(prefillIp);
  const [reason, setReason] = useState('');
  const [expires, setExpires] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!ip.trim()) { setError('IP address is required'); return; }
    setLoading(true);
    try {
      await apiService.blockIp(ip.trim(), reason || null, expires || null);
      onBlocked();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sec-modal-backdrop" onClick={onClose}>
      <div className="sec-modal" onClick={e => e.stopPropagation()}>
        <div className="sec-modal-header">
          <div className="sec-modal-title"><Ban size={16} color="#ef4444" /> Block IP Address</div>
          <button className="sec-modal-close" onClick={onClose}><X size={16} /></button>
        </div>
        <form onSubmit={submit} className="sec-modal-body">
          <label className="sec-label">IP Address *
            <input className="sec-input" value={ip} onChange={e => setIp(e.target.value)} placeholder="e.g. 192.168.1.100" />
          </label>
          <label className="sec-label">Reason
            <input className="sec-input" value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Brute force attempt" />
          </label>
          <label className="sec-label">Expires (leave blank for permanent)
            <input className="sec-input" type="datetime-local" value={expires} onChange={e => setExpires(e.target.value)} />
          </label>
          {error && <div className="sec-error">{error}</div>}
          <div className="sec-modal-footer">
            <button type="button" className="sec-btn sec-btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="sec-btn sec-btn-danger" disabled={loading}>
              {loading ? 'Blocking…' : 'Block IP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const TABS = ['Events', 'Blocked IPs', 'Sessions'];
const EVENT_TYPES = ['all', 'failed_login', 'account_locked', 'rate_limit_hit', 'blocked_ip_attempt', 'ip_blocked', 'session_revoked'];

export default function AdminSecurity() {
  const [tab, setTab] = useState('Events');
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [blockedIps, setBlockedIps] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [eventFilter, setEventFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [liveEvents, setLiveEvents] = useState([]);
  const [connected, setConnected] = useState(false);
  const [blockModal, setBlockModal] = useState(null); // null | '' | '<prefill-ip>'
  const socketRef = useRef(null);

  const loadStats = useCallback(async () => {
    try {
      const data = await apiService.getSecurityStats();
      setStats(data);
    } catch {}
  }, []);

  const loadEvents = useCallback(async () => {
    const params = eventFilter !== 'all' ? { type: eventFilter, limit: 200 } : { limit: 200 };
    try {
      const data = await apiService.getSecurityEvents(params);
      setEvents(data.events || []);
    } catch {}
  }, [eventFilter]);

  const loadBlockedIps = useCallback(async () => {
    try {
      const data = await apiService.getBlockedIps();
      setBlockedIps(data.blocked_ips || []);
    } catch {}
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const data = await apiService.getSecuritySessions();
      setSessions(data.sessions || []);
    } catch {}
  }, []);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      await Promise.all([loadStats(), loadEvents(), loadBlockedIps(), loadSessions()]);
      setLoading(false);
    };
    loadAll();
  }, []);

  useEffect(() => { if (!loading) loadEvents(); }, [eventFilter]);

  // Live socket
  useEffect(() => {
    const socket = io('/', { auth: { jwt: tokenStorage.getAccessToken() }, path: '/socket.io' });
    socketRef.current = socket;
    socket.on('connect', () => { setConnected(true); socket.emit('join_security_monitor'); });
    socket.on('disconnect', () => setConnected(false));
    socket.on('security_event', (event) => {
      setLiveEvents(prev => [event, ...prev].slice(0, 20));
      setStats(prev => prev ? {
        ...prev,
        events_24h: Number(prev.events_24h) + 1,
        failed_logins_24h: event.event_type === 'failed_login' ? Number(prev.failed_logins_24h) + 1 : prev.failed_logins_24h,
      } : prev);
    });
    return () => { socket.emit('leave_security_monitor'); socket.disconnect(); };
  }, []);

  const handleUnblock = async (ip) => {
    try {
      await apiService.unblockIp(ip);
      await Promise.all([loadBlockedIps(), loadStats()]);
    } catch (err) { alert(err.message); }
  };

  const handleRevoke = async (sessionId) => {
    try {
      await apiService.revokeSession(sessionId);
      await Promise.all([loadSessions(), loadStats()]);
    } catch (err) { alert(err.message); }
  };

  const handleRevokeAll = async (userId) => {
    if (!confirm('Revoke ALL sessions for this user?')) return;
    try {
      await apiService.revokeAllUserSessions(userId);
      await Promise.all([loadSessions(), loadStats()]);
    } catch (err) { alert(err.message); }
  };

  const refresh = async () => {
    setLoading(true);
    await Promise.all([loadStats(), loadEvents(), loadBlockedIps(), loadSessions()]);
    setLoading(false);
  };

  const allEvents = [...liveEvents.filter(e => {
    if (eventFilter === 'all') return true;
    return e.event_type === eventFilter;
  }), ...events].slice(0, 200);

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Security Monitor</div>
          <div className="admin-page-sub">Real-time threat detection · IP blocklist · Session control</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div className={`sec-live-indicator ${connected ? 'connected' : ''}`}>
            <span className="sec-live-dot" />
            {connected ? 'Live' : 'Offline'}
          </div>
          <button className="admin-btn admin-btn-ghost" onClick={refresh} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>
          <button className="admin-btn admin-btn-primary" onClick={() => setBlockModal('')}>
            <Plus size={14} /> Block IP
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="sec-stats-grid">
        <StatCard label="Events (24h)"       value={stats?.events_24h}        icon={Activity}      color="#6366f1" />
        <StatCard label="Failed Logins (24h)" value={stats?.failed_logins_24h} icon={Lock}          color="#ef4444" alert={Number(stats?.failed_logins_24h) > 10} />
        <StatCard label="Rate Limit Hits"     value={stats?.rate_limit_hits_24h} icon={AlertTriangle} color="#f59e0b" />
        <StatCard label="Blocked IPs"         value={stats?.blocked_ips}       icon={Ban}           color="#7c3aed" />
        <StatCard label="Suspicious IPs"      value={stats?.suspicious_ips_24h} icon={Globe}         color="#dc2626" alert={Number(stats?.suspicious_ips_24h) > 0} />
        <StatCard label="Active Sessions"     value={stats?.active_sessions}   icon={Monitor}       color="#0ea5e9" />
      </div>

      {/* Top offenders */}
      {stats?.top_offenders?.length > 0 && (
        <div className="admin-card sec-offenders">
          <div className="sec-offenders-title"><AlertTriangle size={14} color="#ef4444" /> Top Offending IPs (24h)</div>
          <div className="sec-offenders-list">
            {stats.top_offenders.map(o => (
              <div key={o.ip_address} className="sec-offender-item">
                <span className="sec-mono">{o.ip_address}</span>
                <span className="sec-offender-count">{o.attempts} attempts</span>
                <button className="sec-btn sec-btn-danger-ghost sec-btn-sm"
                  onClick={() => setBlockModal(o.ip_address)}>
                  <Ban size={11} /> Block
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="sec-tabs">
        {TABS.map(t => (
          <button key={t} className={`sec-tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t === 'Events' && <Activity size={14} />}
            {t === 'Blocked IPs' && <Ban size={14} />}
            {t === 'Sessions' && <Monitor size={14} />}
            {t}
            {t === 'Events' && allEvents.length > 0 && <span className="sec-tab-count">{allEvents.length}</span>}
            {t === 'Blocked IPs' && blockedIps.length > 0 && <span className="sec-tab-count">{blockedIps.length}</span>}
            {t === 'Sessions' && sessions.length > 0 && <span className="sec-tab-count">{sessions.length}</span>}
          </button>
        ))}
      </div>

      {/* Events tab */}
      {tab === 'Events' && (
        <div className="admin-table-wrap">
          <div className="sec-table-toolbar">
            <div className="sec-filter-wrap">
              <ChevronDown size={13} className="sec-filter-icon" />
              <select className="sec-filter" value={eventFilter} onChange={e => setEventFilter(e.target.value)}>
                {EVENT_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t === 'all' ? 'All event types' : (EVENT_META[t]?.label ?? t)}
                  </option>
                ))}
              </select>
            </div>
            {liveEvents.length > 0 && (
              <span className="sec-live-badge"><Wifi size={11} /> {liveEvents.length} new live</span>
            )}
          </div>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Type</th><th>IP Address</th><th>Email</th><th>Details</th><th>Time</th><th></th>
              </tr>
            </thead>
            <tbody>
              {allEvents.length === 0 ? (
                <tr><td colSpan={6} className="admin-empty">No events yet</td></tr>
              ) : allEvents.map((e, i) => (
                <EventRow key={e.id ?? i} event={e} onBlockIp={(ip) => setBlockModal(ip)} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Blocked IPs tab */}
      {tab === 'Blocked IPs' && (
        <div className="admin-table-wrap">
          <div className="sec-table-toolbar">
            <span style={{ fontSize: 13, color: '#64748b' }}>{blockedIps.length} active block{blockedIps.length !== 1 ? 's' : ''}</span>
            <button className="sec-btn sec-btn-primary sec-btn-sm" onClick={() => setBlockModal('')}>
              <Plus size={12} /> Block New IP
            </button>
          </div>
          <table className="admin-table">
            <thead>
              <tr><th>IP Address</th><th>Reason</th><th>Blocked By</th><th>Blocked At</th><th>Expires</th><th></th></tr>
            </thead>
            <tbody>
              {blockedIps.length === 0 ? (
                <tr><td colSpan={6} className="admin-empty">No blocked IPs</td></tr>
              ) : blockedIps.map(b => (
                <BlockedIpRow key={b.id} entry={b} onUnblock={handleUnblock} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Sessions tab */}
      {tab === 'Sessions' && (
        <div className="admin-table-wrap">
          <div className="sec-table-toolbar">
            <span style={{ fontSize: 13, color: '#64748b' }}>{sessions.length} active session{sessions.length !== 1 ? 's' : ''}</span>
          </div>
          <table className="admin-table">
            <thead>
              <tr><th>User</th><th>Created</th><th>Expires</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {sessions.length === 0 ? (
                <tr><td colSpan={4} className="admin-empty">No active sessions</td></tr>
              ) : sessions.map(s => (
                <SessionRow key={s.id} session={s} onRevoke={handleRevoke} onRevokeAll={handleRevokeAll} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {blockModal !== null && (
        <BlockIpModal
          prefillIp={blockModal}
          onClose={() => setBlockModal(null)}
          onBlocked={() => Promise.all([loadBlockedIps(), loadStats()])}
        />
      )}
    </AdminLayout>
  );
}
