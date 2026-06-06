import { useState, useEffect } from 'react';
import { RefreshCw, Server, Activity, Clock, AlertTriangle, TrendingUp, Users, ChevronDown, ChevronUp } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';

const MetricPill = ({ label, value, color = '#6366f1', live = false }) => (
  <div style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: 8, textAlign: 'center' }}>
    <div style={{ fontSize: 18, fontWeight: 700, color: value === '—' ? '#94a3b8' : '#0f172a' }}>{value ?? '—'}</div>
    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, textTransform: 'capitalize' }}>{label.replace(/_/g, ' ')}</div>
    {live && <div style={{ fontSize: 10, color: color, fontWeight: 600, marginTop: 2 }}>● live</div>}
  </div>
);

const StatusDot = ({ online }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: online ? '#16a34a' : '#dc2626' }}>
    <span style={{ width: 7, height: 7, borderRadius: '50%', background: online ? '#22c55e' : '#ef4444', display: 'inline-block' }} />
    {online ? 'Online' : 'Offline'}
  </span>
);

const SectionLabel = ({ children }) => (
  <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8, marginTop: 16 }}>
    {children}
  </div>
);

const SERVICE_ICONS = {
  logistics: '#0ea5e9',
  crm: '#8b5cf6',
  hrms: '#f59e0b',
  pos: '#10b981',
  inventory: '#f97316',
  project_management: '#6366f1',
  communication: '#ec4899',
};

const AdminServices = () => {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiService.getAdminServiceStats();
      setServices(data.services);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const toggle = (id) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  const colorFor = (svc) => SERVICE_ICONS[svc.name] || '#6366f1';

  return (
    <AdminLayout>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Services</div>
          <div className="admin-page-sub">Subscription counts (live) · performance metrics (placeholder)</div>
        </div>
        <button className="admin-btn admin-btn-ghost" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      {/* Summary row */}
      {!loading && services.length > 0 && (
        <div className="admin-stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', marginBottom: 24 }}>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Total Services</div>
            <div className="admin-stat-value">{services.length}</div>
            <div className="admin-stat-sub">in catalogue</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Online</div>
            <div className="admin-stat-value" style={{ color: '#16a34a' }}>{services.filter(s => s.serviceStats).length}</div>
            <div className="admin-stat-sub">reporting live stats</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Total Active Subs</div>
            <div className="admin-stat-value">{services.reduce((a, s) => a + (s.active_subscriptions || 0), 0)}</div>
            <div className="admin-stat-sub">across all services</div>
          </div>
          <div className="admin-stat-card">
            <div className="admin-stat-label">Total Subs</div>
            <div className="admin-stat-value">{services.reduce((a, s) => a + (s.total_subscriptions || 0), 0)}</div>
            <div className="admin-stat-sub">all time</div>
          </div>
        </div>
      )}

      {loading ? <div className="admin-loading">Loading…</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {services.map(svc => {
            const color = colorFor(svc);
            const isExpanded = expanded[svc.id];
            const isLive = Boolean(svc.serviceStats);
            const isDeployed = svc.deployed;
            const isOnline = svc.serviceOnline;

            return (
              <div key={svc.id} className="admin-card" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Card header */}
                <div style={{ padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }} onClick={() => toggle(svc.id)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Server size={20} color={color} />
                    </div>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{svc.display_name}</div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 3, alignItems: 'center' }}>
                        <span style={{ fontSize: 12, color: '#94a3b8', fontFamily: 'monospace' }}>{svc.name}</span>
                        <span className={`admin-badge admin-badge-${svc.status}`}>{svc.status}</span>
                        <StatusDot online={isOnline} />
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 20, fontWeight: 700, color }}>{svc.active_subscriptions}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>active subs</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 20, fontWeight: 700, color: '#64748b' }}>{svc.total_subscriptions}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>total subs</div>
                    </div>
                    <div style={{ color: '#94a3b8' }}>
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>
                </div>

                {/* Expanded detail */}
                {isExpanded && (
                  <div style={{ borderTop: '1px solid #f1f5f9', padding: '20px 20px 24px' }}>

                    {/* Subscription breakdown by plan */}
                    <SectionLabel>Subscriptions by Plan</SectionLabel>
                    {svc.planBreakdown && svc.planBreakdown.length > 0 ? (
                      <table className="admin-table" style={{ marginTop: -4 }}>
                        <thead>
                          <tr>
                            <th>Plan</th>
                            <th>Price</th>
                            <th>Active</th>
                            <th>Total</th>
                            <th style={{ width: 120 }}>Active Rate</th>
                          </tr>
                        </thead>
                        <tbody>
                          {svc.planBreakdown.map(p => {
                            const pct = p.total > 0 ? Math.round((p.active / p.total) * 100) : 0;
                            return (
                              <tr key={p.plan}>
                                <td style={{ fontWeight: 600 }}>{p.plan}</td>
                                <td style={{ color: '#64748b' }}>${p.price}/{p.billing_cycle}</td>
                                <td style={{ fontWeight: 700, color: '#10b981' }}>{p.active}</td>
                                <td style={{ color: '#64748b' }}>{p.total}</td>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <div style={{ flex: 1, height: 5, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                                      <div style={{ height: '100%', width: `${pct}%`, background: '#22c55e', borderRadius: 4 }} />
                                    </div>
                                    <span style={{ fontSize: 11, color: '#64748b', minWidth: 28 }}>{pct}%</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div style={{ fontSize: 13, color: '#94a3b8', padding: '8px 0' }}>No subscribers yet</div>
                    )}

                    {/* Live stats from microservice */}
                    {isLive && (
                      <>
                        <SectionLabel>Live Service Data</SectionLabel>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
                          {Object.entries(svc.serviceStats).map(([key, val]) => (
                            <MetricPill key={key} label={key} value={val} color={color} live />
                          ))}
                        </div>
                      </>
                    )}

                    {/* Performance placeholders */}
                    <SectionLabel>Performance Metrics <span style={{ color: '#c4b5fd', fontSize: 10, fontWeight: 500, letterSpacing: 0 }}>placeholder</span></SectionLabel>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
                      <MetricPill label="Requests / min" value="—" />
                      <MetricPill label="Avg Response (ms)" value="—" />
                      <MetricPill label="Error Rate" value="—" />
                      <MetricPill label="P95 Latency (ms)" value="—" />
                      <MetricPill label="Uptime (30d)" value="—" />
                      <MetricPill label="Cache Hit Rate" value="—" />
                    </div>

                    {/* Usage placeholders */}
                    <SectionLabel>Usage <span style={{ color: '#c4b5fd', fontSize: 10, fontWeight: 500, letterSpacing: 0 }}>placeholder</span></SectionLabel>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
                      <MetricPill label="API Calls (24h)" value="—" />
                      <MetricPill label="API Calls (30d)" value="—" />
                      <MetricPill label="Data Stored (GB)" value="—" />
                      <MetricPill label="Active Users" value="—" />
                      <MetricPill label="Bandwidth (MB/d)" value="—" />
                      <MetricPill label="Webhooks Fired" value="—" />
                    </div>

                    {/* Infrastructure placeholders */}
                    <SectionLabel>Infrastructure <span style={{ color: '#c4b5fd', fontSize: 10, fontWeight: 500, letterSpacing: 0 }}>placeholder</span></SectionLabel>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
                      <MetricPill label="CPU Usage" value="—" />
                      <MetricPill label="Memory Usage" value="—" />
                      <MetricPill label="DB Connections" value="—" />
                      <MetricPill label="Queue Depth" value="—" />
                      <MetricPill label="Instances" value="—" />
                      <MetricPill label="Last Deploy" value="—" />
                    </div>

                    {/* Alert / health summary */}
                    <SectionLabel>Alerts &amp; Health Checks <span style={{ color: '#c4b5fd', fontSize: 10, fontWeight: 500, letterSpacing: 0 }}>placeholder</span></SectionLabel>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                      {[
                        { icon: Activity, label: 'Health check', value: isLive ? 'Passing' : 'Unknown', ok: isLive },
                        { icon: AlertTriangle, label: 'Open alerts', value: '—', ok: null },
                        { icon: Clock, label: 'Last incident', value: '—', ok: null },
                        { icon: TrendingUp, label: 'Trend (7d)', value: '—', ok: null },
                        { icon: Users, label: 'Peak concurrent', value: '—', ok: null },
                        { icon: Server, label: 'Service version', value: '—', ok: null },
                      ].map(({ icon: Icon, label, value, ok }) => (
                        <div key={label} style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: 8, display: 'flex', gap: 10, alignItems: 'center' }}>
                          <Icon size={14} color={ok === true ? '#16a34a' : ok === false ? '#dc2626' : '#94a3b8'} />
                          <div>
                            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>{label}</div>
                            <div style={{ fontSize: 12, fontWeight: 700, color: ok === true ? '#16a34a' : '#0f172a' }}>{value}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {!isDeployed && (
                      <div style={{ marginTop: 16, padding: '12px 16px', background: '#f1f5f9', borderRadius: 8, fontSize: 12, color: '#64748b', display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Server size={14} />
                        Microservice not yet deployed — no service URL configured. Subscription data above is read directly from the database.
                      </div>
                    )}
                    {isDeployed && !isOnline && (
                      <div style={{ marginTop: 16, padding: '12px 16px', background: '#fef9c3', borderRadius: 8, fontSize: 12, color: '#854d0e', display: 'flex', gap: 8, alignItems: 'center' }}>
                        <AlertTriangle size={14} />
                        Microservice is unreachable — live stats unavailable. Check that the service is running and the <code style={{ background: 'rgba(0,0,0,0.06)', padding: '1px 5px', borderRadius: 4 }}>/internal/stats</code> endpoint is responding.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminServices;
