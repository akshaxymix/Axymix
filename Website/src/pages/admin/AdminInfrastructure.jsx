import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Cpu, MemoryStick, Clock, RefreshCw, Play, Square, RotateCcw,
  AlertTriangle, CheckCircle, XCircle, Loader, Server, AlertCircle,
  Terminal, ChevronsDown, Trash2, Wifi, WifiOff,
  TrendingUp, TrendingDown, Activity, ExternalLink, Container, Heart,
  Minus, Plus, Layers
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { tokenStorage } from '../../utils/tokenStorage';
import './AdminInfrastructure.css';

const REFRESH_INTERVAL = 30;

const SCALABLE = [
  { service: 'gateway',           label: 'Gateway',           pattern: /^axymix-gateway(?:-\d+)?$/ },
  { service: 'logistics-service', label: 'Logistics Service', pattern: /^axymix-logistics(?:-service)?(?:-\d+)?$/ },
];

function fmtBytes(bytes) {
  if (!bytes) return '0 MB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

function fmtUptime(ms) {
  if (ms == null) return '—';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function fmtSysUptime(s) {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function getScaleHint(svc) {
  const m = svc.metrics;
  const redReasons = [];
  const yellowReasons = [];

  if (svc.cpu > 85)      redReasons.push('CPU critical');
  else if (svc.cpu > 70) yellowReasons.push('CPU high');

  if (m) {
    if (m.reqPerMin > 600)       redReasons.push('Very high req/min');
    else if (m.reqPerMin > 300)  yellowReasons.push('Req/min rising');
    if (m.avgLatencyMs > 800)      redReasons.push('Latency critical');
    else if (m.avgLatencyMs > 300) yellowReasons.push('Latency elevated');
    if (m.errorRate > 5)     redReasons.push('Error rate critical');
    else if (m.errorRate > 1) yellowReasons.push('Error rate elevated');
    if (!redReasons.length && !yellowReasons.length && m.reqPerMin < 50 && svc.cpu < 10) {
      return { level: 'blue', label: 'Low utilisation', reasons: [], icon: TrendingDown };
    }
  }

  if (redReasons.length)    return { level: 'red',    label: 'Scale up recommended', reasons: redReasons,    icon: TrendingUp };
  if (yellowReasons.length) return { level: 'yellow', label: 'Monitor closely',       reasons: yellowReasons, icon: Activity };
  if (!m)                   return { level: 'gray',   label: 'Metrics unavailable',   reasons: ['Redis offline'], icon: Activity };
  if (m.totalReqSample === 0) return { level: 'gray', label: 'No traffic yet',        reasons: [], icon: Activity };
  return { level: 'green', label: 'Healthy', reasons: [], icon: CheckCircle };
}

function metricColor(metric, value) {
  if (metric === 'rpm')     return value > 600 ? '#dc2626' : value > 300 ? '#d97706' : '#059669';
  if (metric === 'latency') return value > 800 ? '#dc2626' : value > 300 ? '#d97706' : '#059669';
  if (metric === 'errors')  return value > 5   ? '#dc2626' : value > 1   ? '#d97706' : '#059669';
  return '#2563eb';
}

const HINT_STYLES = {
  green:  { bg: '#f0fdf4', border: '#86efac', color: '#16a34a' },
  yellow: { bg: '#fffbeb', border: '#fde68a', color: '#d97706' },
  red:    { bg: '#fff1f2', border: '#fecaca', color: '#dc2626' },
  blue:   { bg: '#eff6ff', border: '#bfdbfe', color: '#2563eb' },
  gray:   { bg: '#f8fafc', border: '#e2e8f0', color: '#94a3b8' },
};

const STATUS_META = {
  online:    { label: 'Running',  color: '#16a34a' },
  stopped:   { label: 'Stopped',  color: '#6b7280' },
  errored:   { label: 'Error',    color: '#dc2626' },
  launching: { label: 'Starting', color: '#d97706' },
};

const HEALTH_META = {
  healthy:   { label: 'Healthy',   color: '#16a34a' },
  unhealthy: { label: 'Unhealthy', color: '#dc2626' },
  starting:  { label: 'Starting',  color: '#d97706' },
};

const ConfirmModal = ({ action, serviceName, onConfirm, onCancel }) => (
  <div className="infra-modal-overlay" onClick={onCancel}>
    <div className="infra-modal" onClick={e => e.stopPropagation()}>
      <div className="infra-modal-icon"><AlertTriangle size={28} color="#ffcc33" /></div>
      <h3 className="infra-modal-title">
        {action === 'restart' ? 'Restart' : action === 'stop' ? 'Stop' : 'Start'} container?
      </h3>
      <p className="infra-modal-body">
        {action === 'stop'
          ? <><strong>{serviceName}</strong> will go offline immediately.</>
          : action === 'restart'
          ? <><strong>{serviceName}</strong> will restart — brief outage.</>
          : <>Bring <strong>{serviceName}</strong> back online.</>
        }
      </p>
      <div className="infra-modal-actions">
        <button className="infra-btn-ghost" onClick={onCancel}>Cancel</button>
        <button className={`infra-btn-danger ${action === 'start' ? 'infra-btn-safe' : ''}`} onClick={onConfirm}>
          {action === 'restart' ? 'Yes, restart' : action === 'stop' ? 'Yes, stop' : 'Yes, start'}
        </button>
      </div>
    </div>
  </div>
);

const LogViewer = ({ services }) => {
  const [selected, setSelected]     = useState(null);
  const [logs, setLogs]             = useState([]);
  const [connected, setConnected]   = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [filter, setFilter]         = useState('all');
  const esRef     = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!selected && services.length > 0) {
      setSelected(services.find(s => s.status === 'online')?.name || services[0].name);
    }
  }, [services, selected]);

  useEffect(() => {
    if (!selected) return;
    esRef.current?.close();
    setLogs([]);
    setConnected(false);

    const token = tokenStorage.getAccessToken();
    const es = new EventSource(`/api/admin/infrastructure/logs/${encodeURIComponent(selected)}?token=${encodeURIComponent(token)}&tail=200`);
    esRef.current = es;

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = e => {
      try {
        const { type, line } = JSON.parse(e.data);
        setLogs(prev => {
          const next = [...prev, { type, line, id: `${Date.now()}-${Math.random()}` }];
          return next.length > 1000 ? next.slice(-1000) : next;
        });
      } catch {}
    };

    return () => { es.close(); setConnected(false); };
  }, [selected]);

  useEffect(() => {
    if (autoScroll) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs, autoScroll]);

  const visibleLogs = filter === 'all' ? logs : logs.filter(l => l.type === filter);
  if (services.length === 0) return null;

  return (
    <div className="infra-logs-section">
      <div className="infra-logs-header">
        <div className="infra-logs-title">
          <Terminal size={15} />
          <span>Live Logs</span>
          <span className={`infra-logs-dot ${connected ? 'live' : ''}`} />
          {connected
            ? <span className="infra-logs-status live"><Wifi size={11} /> Live</span>
            : <span className="infra-logs-status"><WifiOff size={11} /> Connecting…</span>
          }
        </div>
        <div className="infra-logs-controls">
          {services.map(s => (
            <button
              key={s.name}
              className={`infra-logs-tab ${selected === s.name ? 'active' : ''}`}
              onClick={() => setSelected(s.name)}
            >
              <span className="infra-logs-tab-dot" style={{ background: (STATUS_META[s.status] || STATUS_META.stopped).color }} />
              {s.name.replace('axymix-', '')}
            </button>
          ))}
          <div className="infra-logs-divider" />
          {['all', 'out', 'err'].map(f => (
            <button key={f} className={`infra-logs-filter ${filter === f ? 'active' : ''} ${f}`} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'out' ? 'stdout' : 'stderr'}
            </button>
          ))}
          <div className="infra-logs-divider" />
          <button className={`infra-logs-btn ${autoScroll ? 'active' : ''}`} onClick={() => setAutoScroll(p => !p)} title="Toggle auto-scroll">
            <ChevronsDown size={13} />
          </button>
          <button className="infra-logs-btn" onClick={() => setLogs([])} title="Clear">
            <Trash2 size={13} />
          </button>
          <span className="infra-logs-count">{visibleLogs.length} lines</span>
        </div>
      </div>
      <div className="infra-logs-terminal">
        {visibleLogs.length === 0 ? (
          <span className="infra-logs-empty">{connected ? 'No log output yet…' : 'Connecting to log stream…'}</span>
        ) : (
          visibleLogs.map(entry => (
            <div key={entry.id} className={`infra-log-line ${entry.type}`}>{entry.line}</div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};

const AdminInfrastructure = () => {
  const [system,          setSystem]          = useState(null);
  const [services,        setServices]        = useState([]);
  const [dockerAvailable, setDockerAvailable] = useState(true);
  const [dockerError,     setDockerError]     = useState('');
  const [loading,         setLoading]         = useState(true);
  const [actionLoading,   setActionLoading]   = useState({});
  const [scaleLoading,    setScaleLoading]    = useState({});
  const [countdown,       setCountdown]       = useState(REFRESH_INTERVAL);
  const [confirm,         setConfirm]         = useState(null);
  const [toast,           setToast]           = useState(null);

  const showToast = (msg, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchAll = useCallback(async () => {
    try {
      const [sysData, svcData] = await Promise.all([
        apiService.getInfraSystemStats(),
        apiService.getInfraServices(),
      ]);
      setSystem(sysData);
      setServices(svcData.services || []);
      setDockerAvailable(svcData.dockerAvailable !== false);
      setDockerError(svcData.dockerError || '');
    } catch (err) {
      console.error('Infrastructure fetch failed:', err);
    } finally {
      setLoading(false);
      setCountdown(REFRESH_INTERVAL);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  useEffect(() => {
    const tick = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) { fetchAll(); return REFRESH_INTERVAL; }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [fetchAll]);

  const doScale = async (service, count) => {
    setScaleLoading(prev => ({ ...prev, [service]: true }));
    try {
      await apiService.infraScale(service, count);
      showToast(`Scaled ${service} to ${count} instance${count !== 1 ? 's' : ''}`);
      setTimeout(fetchAll, 3000);
    } catch (err) {
      showToast(err.message || 'Scale failed', true);
    } finally {
      setScaleLoading(prev => ({ ...prev, [service]: false }));
    }
  };

  const doAction = async (action, name) => {
    setConfirm(null);
    setActionLoading(prev => ({ ...prev, [name]: action }));
    try {
      if (action === 'restart') await apiService.infraRestart(name);
      else if (action === 'stop') await apiService.infraStop(name);
      else if (action === 'start') await apiService.infraStart(name);
      showToast(`${name} ${action}ed successfully`);
      setTimeout(fetchAll, 1500);
    } catch (err) {
      showToast(err.message || `${action} failed`, true);
    } finally {
      setActionLoading(prev => { const n = { ...prev }; delete n[name]; return n; });
    }
  };

  const cpuPct = system?.cpu.usedPercent ?? 0;
  const ramPct = system?.memory.usedPercent ?? 0;

  return (
    <AdminLayout>
      <div className="infra-page">
        {toast && (
          <div className={`infra-toast ${toast.isError ? 'infra-toast-error' : 'infra-toast-ok'}`}>
            {toast.isError ? <XCircle size={16} /> : <CheckCircle size={16} />}
            <span>{toast.msg}</span>
          </div>
        )}

        {confirm && (
          <ConfirmModal
            action={confirm.action}
            serviceName={confirm.name}
            onConfirm={() => doAction(confirm.action, confirm.name)}
            onCancel={() => setConfirm(null)}
          />
        )}

        <div className="infra-header">
          <div>
            <h1 className="infra-title">Infrastructure</h1>
            <p className="infra-subtitle">Monitor and control Docker containers</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <a
              href="/portainer/"
              target="_blank"
              rel="noopener noreferrer"
              className="infra-portainer-btn"
            >
              <Container size={14} />
              <span>Portainer</span>
              <ExternalLink size={12} />
            </a>
            <button className="infra-refresh-btn" onClick={fetchAll} title="Refresh now">
              <RefreshCw size={15} />
              <span>Refresh</span>
              <span className="infra-countdown">{countdown}s</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="infra-loading"><Loader size={24} className="infra-spin" /> Loading…</div>
        ) : (
          <>
            {/* System stats */}
            <div className="infra-stats-grid">
              <div className="infra-stat-card">
                <div className="infra-stat-icon" style={{ background: 'rgba(16,185,129,0.1)' }}>
                  <Cpu size={20} color="#059669" />
                </div>
                <div className="infra-stat-body">
                  <div className="infra-stat-label">CPU Load (1m avg)</div>
                  <div className="infra-stat-value">{cpuPct}%</div>
                  <div className="infra-stat-bar">
                    <div className="infra-stat-fill" style={{ width: `${Math.min(cpuPct, 100)}%`, background: cpuPct > 80 ? '#ef4444' : '#10b981' }} />
                  </div>
                  <div className="infra-stat-sub">{system?.cpu.cores} cores · {system?.hostname}</div>
                </div>
              </div>

              <div className="infra-stat-card">
                <div className="infra-stat-icon" style={{ background: 'rgba(59,130,246,0.1)' }}>
                  <MemoryStick size={20} color="#2563eb" />
                </div>
                <div className="infra-stat-body">
                  <div className="infra-stat-label">RAM Usage</div>
                  <div className="infra-stat-value">{ramPct}%</div>
                  <div className="infra-stat-bar">
                    <div className="infra-stat-fill" style={{ width: `${ramPct}%`, background: ramPct > 85 ? '#ef4444' : '#3b82f6' }} />
                  </div>
                  <div className="infra-stat-sub">{fmtBytes(system?.memory.used)} / {fmtBytes(system?.memory.total)} used</div>
                </div>
              </div>

              <div className="infra-stat-card">
                <div className="infra-stat-icon" style={{ background: 'rgba(217,119,6,0.1)' }}>
                  <Clock size={20} color="#d97706" />
                </div>
                <div className="infra-stat-body">
                  <div className="infra-stat-label">System Uptime</div>
                  <div className="infra-stat-value">{fmtSysUptime(system?.uptime ?? 0)}</div>
                  <div className="infra-stat-sub">{system?.platform} · Node {system?.nodeVersion}</div>
                </div>
              </div>
            </div>

            {/* Docker unavailable warning */}
            {!dockerAvailable && (
              <div className="infra-pm2-warning">
                <AlertCircle size={18} />
                <div>
                  <strong>Docker socket not accessible</strong> — {dockerError || 'Mount /var/run/docker.sock into the gateway container.'}
                </div>
              </div>
            )}

            {/* Scaling controls */}
            <div className="infra-section">
              <div className="infra-section-header">
                <Layers size={16} />
                <span>Scaling</span>
              </div>
              <div className="infra-scalepanel">
                {SCALABLE.map(({ service, label, pattern }) => {
                  const count = Math.max(1, services.filter(s => pattern.test(s.name)).length);
                  const busy = scaleLoading[service];
                  return (
                    <div key={service} className="infra-scalepanel-row">
                      <div className="infra-scalepanel-info">
                        <span className="infra-scalepanel-label">{label}</span>
                        <span className="infra-scalepanel-sub">compose service: {service}</span>
                      </div>
                      <div className="infra-scale">
                        <span className="infra-scale-label">Instances</span>
                        <div className="infra-scale-controls">
                          <button
                            className="infra-scale-btn"
                            disabled={count <= 1 || busy || !dockerAvailable}
                            onClick={() => doScale(service, count - 1)}
                            title="Scale down"
                          >
                            {busy ? <Loader size={12} className="infra-spin" /> : <Minus size={14} />}
                          </button>
                          <span className="infra-scale-count">{count}</span>
                          <button
                            className="infra-scale-btn"
                            disabled={count >= 5 || busy || !dockerAvailable}
                            onClick={() => doScale(service, count + 1)}
                            title="Scale up"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Container cards */}
            <div className="infra-section">
              <div className="infra-section-header">
                <Server size={16} />
                <span>Docker Containers</span>
                <span className="infra-section-count">{services.length}</span>
              </div>

              {services.length === 0 ? (
                <div className="infra-empty">
                  {dockerAvailable ? 'No axymix-* containers found.' : 'Docker socket not mounted — container management unavailable.'}
                </div>
              ) : (
                <div className="infra-cards">
                  {services.map(svc => {
                    const meta = STATUS_META[svc.status] || { label: svc.status, color: '#a8b4c4' };
                    const healthMeta = svc.health ? HEALTH_META[svc.health] : null;
                    const busy = actionLoading[svc.name];
                    const isOnline = svc.status === 'online';

                    return (
                      <div key={svc.id} className="infra-card">
                        <div className="infra-card-header">
                          <div className="infra-card-identity">
                            <span className="infra-card-dot" style={{ background: meta.color, boxShadow: isOnline ? `0 0 8px ${meta.color}88` : 'none' }} />
                            <span className="infra-card-name" title={svc.name}>{svc.name}</span>
                          </div>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            {healthMeta && (
                              <span className="infra-badge" style={{ color: healthMeta.color, borderColor: `${healthMeta.color}55`, background: `${healthMeta.color}15` }}>
                                <Heart size={10} /> {healthMeta.label}
                              </span>
                            )}
                            <span className="infra-badge" style={{ color: meta.color, borderColor: `${meta.color}55`, background: `${meta.color}15` }}>
                              {meta.label}
                            </span>
                          </div>
                        </div>

                        <div className="infra-card-image">{svc.image}</div>

                        <div className="infra-card-stats">
                          <div className="infra-card-stat">
                            <span className="infra-card-stat-label">CPU</span>
                            <span className="infra-card-stat-value" style={{ color: svc.cpu > 80 ? '#dc2626' : '#059669' }}>
                              {svc.cpu.toFixed(1)}%
                            </span>
                          </div>
                          <div className="infra-card-stat">
                            <span className="infra-card-stat-label">Memory</span>
                            <span className="infra-card-stat-value" style={{ color: '#2563eb' }}>
                              {fmtBytes(svc.memory)}
                            </span>
                          </div>
                          <div className="infra-card-stat">
                            <span className="infra-card-stat-label">Uptime</span>
                            <span className="infra-card-stat-value" style={{ color: '#374151' }}>
                              {fmtUptime(svc.uptime)}
                            </span>
                          </div>
                          <div className="infra-card-stat">
                            <span className="infra-card-stat-label">Restarts</span>
                            <span className="infra-card-stat-value" style={{ color: svc.restarts > 5 ? '#d97706' : '#6b7280' }}>
                              {svc.restarts}
                            </span>
                          </div>
                        </div>

                        {/* HTTP metrics */}
                        {isOnline && (
                          <div className="infra-metrics">
                            <div className="infra-metrics-header">
                              <Activity size={11} />
                              <span>HTTP Metrics</span>
                              {!svc.metrics && <span className="infra-metrics-na">Redis unavailable</span>}
                            </div>
                            {svc.metrics ? (
                              <div className="infra-metrics-row">
                                <div className="infra-metric-chip">
                                  <span className="infra-metric-label">Req / min</span>
                                  <span className="infra-metric-value" style={{ color: metricColor('rpm', svc.metrics.reqPerMin) }}>
                                    {svc.metrics.reqPerMin}
                                  </span>
                                </div>
                                <div className="infra-metric-chip">
                                  <span className="infra-metric-label">Avg latency</span>
                                  <span className="infra-metric-value" style={{ color: metricColor('latency', svc.metrics.avgLatencyMs) }}>
                                    {svc.metrics.avgLatencyMs}ms
                                  </span>
                                </div>
                                <div className="infra-metric-chip">
                                  <span className="infra-metric-label">Error rate</span>
                                  <span className="infra-metric-value" style={{ color: metricColor('errors', svc.metrics.errorRate) }}>
                                    {svc.metrics.errorRate}%
                                  </span>
                                </div>
                                <div className="infra-metric-chip">
                                  <span className="infra-metric-label">Active</span>
                                  <span className="infra-metric-value" style={{ color: '#2563eb' }}>
                                    {svc.metrics.activeConns}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <div className="infra-metrics-row">
                                {['Req / min', 'Avg latency', 'Error rate', 'Active'].map(l => (
                                  <div key={l} className="infra-metric-chip">
                                    <span className="infra-metric-label">{l}</span>
                                    <span className="infra-metric-value" style={{ color: '#d1d5db' }}>—</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Scale hint */}
                        {isOnline && (() => {
                          const hint = getScaleHint(svc);
                          const hs = HINT_STYLES[hint.level];
                          const HintIcon = hint.icon;
                          return (
                            <div className="infra-hint" style={{ background: hs.bg, borderColor: hs.border, color: hs.color }}>
                              <HintIcon size={13} />
                              <span className="infra-hint-label">{hint.label}</span>
                              {hint.reasons.length > 0 && (
                                <span className="infra-hint-reasons">· {hint.reasons.join(', ')}</span>
                              )}
                              {hint.level === 'red' && (
                                <span className="infra-hint-portainer">↑ use Scaling above</span>
                              )}
                            </div>
                          );
                        })()}

                        <div className="infra-card-footer">
                          <div className="infra-card-actions">
                            {busy ? (
                              <span className="infra-action-busy">
                                <Loader size={14} className="infra-spin" /> {busy}ing…
                              </span>
                            ) : (
                              <>
                                <button
                                  className="infra-action-btn infra-action-restart"
                                  onClick={() => setConfirm({ action: 'restart', name: svc.name })}
                                  disabled={!dockerAvailable}
                                >
                                  <RotateCcw size={13} /> Restart
                                </button>
                                {isOnline ? (
                                  <button
                                    className="infra-action-btn infra-action-stop"
                                    onClick={() => setConfirm({ action: 'stop', name: svc.name })}
                                    disabled={!dockerAvailable}
                                  >
                                    <Square size={13} /> Stop
                                  </button>
                                ) : (
                                  <button
                                    className="infra-action-btn infra-action-start"
                                    onClick={() => setConfirm({ action: 'start', name: svc.name })}
                                    disabled={!dockerAvailable}
                                  >
                                    <Play size={13} /> Start
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live log viewer */}
            {dockerAvailable && <LogViewer services={services} />}
          </>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminInfrastructure;
