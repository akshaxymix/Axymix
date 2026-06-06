import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Monitor, Package, UserCog, ArrowRight, RefreshCw,
  TrendingUp, AlertCircle, Activity,
  DollarSign, UserCheck, BarChart2, Map, Truck, Navigation
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import './AdminDashboard.css';

const StatCard = ({ label, value, sub, icon: Icon, color, to }) => (
  <div className="admin-stat-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div className="admin-stat-label">{label}</div>
      <div style={{ width: 36, height: 36, borderRadius: 8, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={18} color={color} />
      </div>
    </div>
    <div className="admin-stat-value">{value ?? '—'}</div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
      <div className="admin-stat-sub">{sub}</div>
      {to && <Link to={to} style={{ fontSize: 11, color: color, textDecoration: 'none', fontWeight: 600 }}>View →</Link>}
    </div>
  </div>
);

const PlaceholderCard = ({ title, subtitle, children }) => (
  <div className="admin-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{title}</div>
      {subtitle && <div style={{ fontSize: 12, color: '#94a3b8' }}>{subtitle}</div>}
    </div>
    {children}
  </div>
);

const MetricRow = ({ label, value, bar, color = '#6366f1' }) => (
  <div style={{ marginBottom: 14 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 5 }}>
      <span style={{ color: '#374151', fontWeight: 500 }}>{label}</span>
      <span style={{ color: '#0f172a', fontWeight: 700 }}>{value}</span>
    </div>
    {bar !== undefined && (
      <div style={{ height: 5, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(bar, 100)}%`, background: color, borderRadius: 4, transition: 'width 0.4s ease' }} />
      </div>
    )}
  </div>
);

const ActivityItem = ({ icon: Icon, color, title, detail, time }) => (
  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', paddingBottom: 14, borderBottom: '1px solid #f1f5f9' }}>
    <div style={{ width: 32, height: 32, borderRadius: 8, background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
      <Icon size={15} color={color} />
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{title}</div>
      <div style={{ fontSize: 12, color: '#64748b', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail}</div>
    </div>
    <div style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0, marginTop: 1 }}>{time}</div>
  </div>
);

const HEALTH_COLOR = { online: '#10b981', offline: '#ef4444', degraded: '#f59e0b', 'not configured': '#94a3b8' };
const HEALTH_BAR   = { online: 100, offline: 0, degraded: 50, 'not configured': 0 };

const timeAgo = (dateStr) => {
  const secs = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
};

const ACTIVITY_META = {
  registration: { icon: UserCheck, color: '#10b981' },
  subscription:  { icon: Package,   color: '#8b5cf6' },
};

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [recentCustomers, setRecentCustomers] = useState([]);
  const [serviceStats, setServiceStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, customersData, svcData] = await Promise.all([
        apiService.getAdminStats(),
        apiService.getAdminCustomers({ limit: 8 }),
        apiService.getAdminServiceStats().catch(() => ({ services: [] })),
      ]);
      setStats(statsData);
      setRecentCustomers(customersData.customers || []);
      setServiceStats(svcData.services || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const primaryCards = stats ? [
    { label: 'Total Customers', value: stats.customers.total, sub: `${stats.customers.active} active`, icon: Users, color: '#6366f1', to: '/admin/customers' },
    { label: 'Active Sessions', value: stats.activeSessions, sub: 'logged in right now', icon: Monitor, color: '#0ea5e9', to: '/admin/sessions' },
    { label: 'Active Subscriptions', value: stats.activeSubscriptions, sub: 'across all services', icon: Package, color: '#10b981', to: '/admin/services' },
    { label: 'Staff Members', value: stats.staffMembers, sub: 'Axymix team', icon: UserCog, color: '#f59e0b', to: '/admin/staff' },
  ] : [];

  const secondaryCards = stats ? [
    { label: 'Suspended Accounts', value: stats.customers.suspended ?? 0, sub: 'needs review', icon: AlertCircle, color: '#ef4444' },
    { label: 'New This Month', value: stats.customers.newThisMonth ?? '—', sub: 'registered customers', icon: UserCheck, color: '#8b5cf6' },
    { label: 'Monthly Revenue', value: stats.monthlyRevenue != null ? `$${stats.monthlyRevenue.toLocaleString()}` : '$0', sub: 'from active subscriptions', icon: DollarSign, color: '#14b8a6' },
    { label: 'Avg Sessions/Day', value: stats.avgSessionsPerDay ?? '—', sub: 'last 30 days', icon: BarChart2, color: '#f97316' },
  ] : [];

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Dashboard</div>
          <div className="admin-page-sub">Platform overview · {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
        </div>
        <button className="admin-btn admin-btn-ghost" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          Refresh
        </button>
      </div>

      {error && <div className="admin-card" style={{ color: '#dc2626', marginBottom: 24 }}>{error}</div>}

      {loading && !stats ? (
        <div className="admin-loading">Loading…</div>
      ) : (
        <>
          {/* Primary KPIs */}
          <div className="admin-stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {primaryCards.map(p => <StatCard key={p.label} {...p} />)}
          </div>

          {/* Secondary KPIs */}
          <div className="admin-stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', marginBottom: 28 }}>
            {secondaryCards.map(p => <StatCard key={p.label} {...p} />)}
          </div>

          {/* Mid row — service breakdown + activity feed */}
          <div className="adash-mid-row">

            {/* Service Subscription Breakdown */}
            <PlaceholderCard title="Service Subscription Breakdown" subtitle="live from DB">
              {serviceStats.length === 0 ? (
                <div className="admin-empty" style={{ padding: '24px 0' }}>No service data</div>
              ) : (
                <table className="admin-table" style={{ marginTop: -8 }}>
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Active</th>
                      <th>Total</th>
                      <th>% Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {serviceStats.map(svc => {
                      const pct = svc.total_subscriptions > 0
                        ? Math.round((svc.active_subscriptions / svc.total_subscriptions) * 100)
                        : 0;
                      return (
                        <tr key={svc.id}>
                          <td style={{ fontWeight: 600 }}>{svc.display_name}</td>
                          <td>{svc.active_subscriptions}</td>
                          <td style={{ color: '#64748b' }}>{svc.total_subscriptions}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ flex: 1, height: 6, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${pct}%`, background: '#10b981', borderRadius: 4 }} />
                              </div>
                              <span style={{ fontSize: 11, color: '#64748b', minWidth: 28 }}>{pct}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </PlaceholderCard>

            {/* Activity Feed — live from DB */}
            <PlaceholderCard title="Recent Activity" subtitle="live from DB">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {(stats?.recentActivity?.length > 0) ? stats.recentActivity.map((item, i) => {
                  const meta = ACTIVITY_META[item.type] ?? { icon: Activity, color: '#64748b' };
                  return (
                    <ActivityItem
                      key={i}
                      icon={meta.icon}
                      color={meta.color}
                      title={item.title}
                      detail={item.detail}
                      time={timeAgo(item.time)}
                    />
                  );
                }) : (
                  <div className="admin-empty" style={{ padding: '24px 0' }}>No recent activity</div>
                )}
              </div>
            </PlaceholderCard>
          </div>

          {/* System Health row */}
          <div className="adash-2col">
            <PlaceholderCard title="Platform Health" subtitle="live checks">
              {stats?.platformHealth && Object.entries({
                'Gateway (port 3001)':        'online',
                'PostgreSQL':                  'online',
                'Redis':                       stats.platformHealth.redis,
                'Logistics Service':           stats.platformHealth.logistics,
                'Email (Brevo)':              stats.platformHealth.email,
              }).map(([label, status]) => (
                <MetricRow
                  key={label}
                  label={label}
                  value={status.charAt(0).toUpperCase() + status.slice(1)}
                  bar={HEALTH_BAR[status] ?? 0}
                  color={HEALTH_COLOR[status] ?? '#94a3b8'}
                />
              ))}
            </PlaceholderCard>

            <PlaceholderCard title="Revenue Overview" subtitle="from active subscriptions">
              {stats?.revenue ? (
                <>
                  <MetricRow label="MRR (Monthly Recurring)" value={`$${stats.revenue.mrr.toLocaleString()}`} />
                  <MetricRow label="ARR (Annual Recurring)" value={`$${stats.revenue.arr.toLocaleString()}`} />
                  <MetricRow label="Avg Revenue per Customer" value={`$${stats.revenue.avgPerCustomer.toLocaleString()}`} />
                  <MetricRow label="Churn Rate" value="—" />
                  <MetricRow label="Outstanding Invoices" value="—" />
                  <div style={{ marginTop: 12, padding: '10px 14px', background: '#f0fdf4', borderRadius: 8, fontSize: 12, color: '#166534' }}>
                    <TrendingUp size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                    Based on active subscription plan prices. Payment processor not yet integrated.
                  </div>
                </>
              ) : null}
            </PlaceholderCard>
          </div>

          {/* Logistics Service — Live Performance */}
          {(() => {
            const logisticsSvc = serviceStats.find(s => s.name === 'logistics-service');
            if (!logisticsSvc) return null;

            if (!logisticsSvc.serviceOnline) {
              return (
                <div className="admin-card" style={{ marginBottom: 24, background: '#fefce8', border: '1px solid #fde047' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#854d0e', fontWeight: 600, fontSize: 14 }}>
                    <AlertCircle size={16} color="#ca8a04" />
                    Logistics service is offline — live stats unavailable
                  </div>
                </div>
              );
            }

            const ls = logisticsSvc.serviceStats;
            if (!ls) return null;

            const total = (ls.in_transit_vehicles ?? 0) + (ls.available_vehicles ?? 0) + (ls.maintenance_vehicles ?? 0);
            const transitPct  = total > 0 ? (ls.in_transit_vehicles  / total) * 100 : 0;
            const availPct    = total > 0 ? (ls.available_vehicles   / total) * 100 : 0;
            const maintPct    = total > 0 ? (ls.maintenance_vehicles / total) * 100 : 0;

            const liveTiles = [
              { label: 'Active Accounts',    value: ls.total_accounts,      icon: Package,    color: '#6366f1', sub: null },
              { label: 'On-Duty Drivers',    value: ls.on_duty_drivers,     icon: Users,      color: '#10b981', sub: 'currently on shift' },
              { label: 'Live GPS Reporters', value: ls.live_gps_vehicles,   icon: Navigation, color: '#0ea5e9', sub: 'pinged in last 5 min' },
              { label: 'Active Routes',      value: ls.active_routes,       icon: Map,        color: '#f59e0b', sub: null },
              { label: 'In Transit',         value: ls.in_transit_vehicles, icon: Truck,      color: '#1d4ed8', sub: 'vehicles moving now' },
              { label: 'Total Fleet',        value: ls.total_vehicles,      icon: Truck,      color: '#64748b', sub: `${ls.total_drivers ?? 0} drivers registered` },
            ];

            return (
              <div className="admin-card" style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>Logistics Service — Live Performance</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>real-time data from logistics service</div>
                  </div>
                  <Link to="/admin/services" className="admin-btn admin-btn-ghost admin-btn-sm">
                    View details <ArrowRight size={12} />
                  </Link>
                </div>

                <div className="adash-live-tiles">
                  {liveTiles.map(tile => (
                    <div key={tile.label} style={{ background: '#f8fafc', borderRadius: 10, padding: '14px 16px', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                        <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>{tile.label}</div>
                        <div style={{ width: 30, height: 30, borderRadius: 7, background: `${tile.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <tile.icon size={15} color={tile.color} />
                        </div>
                      </div>
                      <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{tile.value ?? '—'}</div>
                      {tile.sub && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 5 }}>{tile.sub}</div>}
                    </div>
                  ))}
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 8 }}>Vehicle Status Breakdown</div>
                  {total > 0 ? (
                    <>
                      <div style={{ display: 'flex', height: 10, borderRadius: 6, overflow: 'hidden', marginBottom: 8 }}>
                        {transitPct > 0 && <div style={{ width: `${transitPct}%`, background: '#1d4ed8' }} title={`In Transit: ${ls.in_transit_vehicles}`} />}
                        {availPct   > 0 && <div style={{ width: `${availPct}%`,   background: '#10b981' }} title={`Available: ${ls.available_vehicles}`} />}
                        {maintPct   > 0 && <div style={{ width: `${maintPct}%`,   background: '#f59e0b' }} title={`Maintenance: ${ls.maintenance_vehicles}`} />}
                      </div>
                      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                        {[
                          { label: 'In Transit',  count: ls.in_transit_vehicles,  color: '#1d4ed8' },
                          { label: 'Available',   count: ls.available_vehicles,   color: '#10b981' },
                          { label: 'Maintenance', count: ls.maintenance_vehicles, color: '#f59e0b' },
                        ].map(seg => (
                          <div key={seg.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                            <div style={{ width: 10, height: 10, borderRadius: 3, background: seg.color, flexShrink: 0 }} />
                            <span style={{ color: '#374151', fontWeight: 500 }}>{seg.label}</span>
                            <span style={{ color: '#64748b' }}>{seg.count ?? 0}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>No vehicle data yet — register vehicles in the logistics portal</div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Performance Placeholders */}
          <div className="adash-3col">
            <PlaceholderCard title="API Traffic" subtitle="telemetry not wired">
              <MetricRow label="Requests today" value="—" bar={0} color="#6366f1" />
              <MetricRow label="Requests this week" value="—" bar={0} color="#6366f1" />
              <MetricRow label="Error rate" value="—" bar={0} color="#ef4444" />
              <MetricRow label="Avg response time" value="—" bar={0} color="#0ea5e9" />
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>Requires API gateway telemetry integration</div>
            </PlaceholderCard>

            <PlaceholderCard title="Support Queue" subtitle="live from chat">
              {stats?.supportQueue ? (
                <>
                  <MetricRow label="Waiting for agent" value={stats.supportQueue.waiting} bar={Math.min(stats.supportQueue.waiting * 10, 100)} color="#f59e0b" />
                  <MetricRow label="In progress" value={stats.supportQueue.inProgress} bar={Math.min(stats.supportQueue.inProgress * 10, 100)} color="#0ea5e9" />
                  <MetricRow label="Resolved today" value={stats.supportQueue.resolvedToday} bar={Math.min(stats.supportQueue.resolvedToday * 5, 100)} color="#10b981" />
                  <MetricRow label="Avg resolution time" value="—" bar={0} color="#6366f1" />
                </>
              ) : null}
            </PlaceholderCard>

            <PlaceholderCard title="Security Events" subtitle="live from DB">
              <MetricRow label="Failed logins (24h)"   value={stats?.security?.failed_logins_24h  ?? '—'} bar={Math.min((stats?.security?.failed_logins_24h ?? 0) * 5, 100)}  color="#ef4444" />
              <MetricRow label="Rate limit hits (24h)" value={stats?.security?.rate_limit_hits_24h ?? '—'} bar={Math.min((stats?.security?.rate_limit_hits_24h ?? 0) * 2, 100)} color="#f59e0b" />
              <MetricRow label="Suspicious IPs (24h)"  value={stats?.security?.suspicious_ips_24h  ?? '—'} bar={Math.min((stats?.security?.suspicious_ips_24h ?? 0) * 10, 100)} color="#7c3aed" />
              <MetricRow label="Blocked IPs"           value={stats?.security?.blocked_ips         ?? '—'} bar={Math.min((stats?.security?.blocked_ips ?? 0) * 5, 100)}        color="#6366f1" />
              <div style={{ marginTop: 12 }}>
                <Link to="/admin/security" style={{ fontSize: 12, color: '#6366f1', fontWeight: 600, textDecoration: 'none' }}>
                  Open Security Monitor →
                </Link>
              </div>
            </PlaceholderCard>
          </div>

          {/* Recent Customers */}
          <div className="admin-table-wrap">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>Recent Customers</span>
              <Link to="/admin/customers" className="admin-btn admin-btn-ghost admin-btn-sm">
                View all <ArrowRight size={12} />
              </Link>
            </div>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {recentCustomers.length === 0 ? (
                  <tr><td colSpan={7} className="admin-empty">No customers yet</td></tr>
                ) : recentCustomers.map(c => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{c.customer_account_number}</td>
                    <td style={{ fontWeight: 600 }}>{c.first_name} {c.last_name}</td>
                    <td style={{ color: '#64748b', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.email}</td>
                    <td style={{ color: '#64748b' }}>{c.company_name || '—'}</td>
                    <td><span className={`admin-badge admin-badge-${c.status}`}>{c.status}</span></td>
                    <td style={{ color: '#64748b' }}>{new Date(c.created_at).toLocaleDateString()}</td>
                    <td>
                      <Link to={`/admin/customers/${c.id}`} className="admin-btn admin-btn-ghost admin-btn-sm">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminLayout>
  );
};

export default AdminDashboard;
