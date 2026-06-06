import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Truck, Users, Map, Navigation, AlertCircle, CheckCircle, Clock, ArrowRight, RefreshCw } from 'lucide-react';
import LogisticsLayout from '../../components/LogisticsLayout';
import apiService from '../../services/apiService';

const StatCard = ({ label, value, sub, icon: Icon, color }) => (
  <div className="logi-stat-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div className="logi-stat-label">{label}</div>
      <div style={{ width: 34, height: 34, borderRadius: 8, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={16} color={color} />
      </div>
    </div>
    <div className="logi-stat-value">{value ?? '—'}</div>
    <div className="logi-stat-sub">{sub}</div>
  </div>
);

const statusColor = {
  available: '#16a34a', in_transit: '#1d4ed8', maintenance: '#854d0e',
  inactive: '#6b7280', on_route: '#1d4ed8', off_duty: '#6b7280',
  planned: '#7c3aed', in_progress: '#1d4ed8', completed: '#16a34a', cancelled: '#dc2626',
};

const LogisticsDashboard = () => {
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [v, d, r] = await Promise.all([
        apiService.getVehicles(),
        apiService.getDrivers(),
        apiService.getRoutes(),
      ]);
      setVehicles(v.vehicles || []);
      setDrivers(d.drivers || []);
      setRoutes(r.routes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const activeVehicles   = vehicles.filter(v => v.status === 'in_transit').length;
  const availableDrivers = drivers.filter(d => d.status === 'available').length;
  const activeRoutes     = routes.filter(r => r.status === 'in_progress').length;
  const plannedRoutes    = routes.filter(r => r.status === 'planned').length;

  const recentRoutes = [...routes]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 6);

  return (
    <LogisticsLayout>
      <div className="logi-page-header">
        <div>
          <div className="logi-page-title">Fleet Dashboard</div>
          <div className="logi-page-sub">Overview of your logistics operations</div>
        </div>
        <button className="logi-btn logi-btn-ghost" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      {error && <div className="logi-alert logi-alert-error"><AlertCircle size={14} />{error}</div>}

      {loading ? <div className="logi-loading">Loading fleet data…</div> : (
        <>
          {/* KPI row */}
          <div className="logi-stat-grid">
            <StatCard label="Total Vehicles"    value={vehicles.length}   sub={`${activeVehicles} in transit`}    icon={Truck}      color="#8b5cf6" />
            <StatCard label="Total Drivers"     value={drivers.length}    sub={`${availableDrivers} available`}   icon={Users}      color="#6366f1" />
            <StatCard label="Active Routes"     value={activeRoutes}      sub={`${plannedRoutes} planned`}         icon={Navigation} color="#a855f7" />
            <StatCard label="Total Routes"      value={routes.length}     sub="all time"                           icon={Map}        color="#f59e0b" />
          </div>

          {/* Fleet status breakdown */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
            {/* Vehicle status */}
            <div className="logi-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#3b1f6b' }}>Vehicle Status</div>
                <Link to="/logistics/vehicles" className="logi-btn logi-btn-ghost logi-btn-sm">View all <ArrowRight size={11} /></Link>
              </div>
              {vehicles.length === 0 ? (
                <div className="logi-empty" style={{ padding: '20px 0' }}>No vehicles registered yet</div>
              ) : (
                (() => {
                  const groups = vehicles.reduce((acc, v) => { acc[v.status] = (acc[v.status] || 0) + 1; return acc; }, {});
                  return Object.entries(groups).map(([status, count]) => (
                    <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f5f3ff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor[status] || '#9ca3af' }} />
                        <span style={{ fontSize: 13, color: '#374151', textTransform: 'capitalize' }}>{status.replace('_', ' ')}</span>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#3b1f6b' }}>{count}</span>
                    </div>
                  ));
                })()
              )}
            </div>

            {/* Driver status */}
            <div className="logi-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#3b1f6b' }}>Driver Status</div>
                <Link to="/logistics/drivers" className="logi-btn logi-btn-ghost logi-btn-sm">View all <ArrowRight size={11} /></Link>
              </div>
              {drivers.length === 0 ? (
                <div className="logi-empty" style={{ padding: '20px 0' }}>No drivers registered yet</div>
              ) : (
                (() => {
                  const groups = drivers.reduce((acc, d) => { acc[d.status] = (acc[d.status] || 0) + 1; return acc; }, {});
                  return Object.entries(groups).map(([status, count]) => (
                    <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f5f3ff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor[status] || '#9ca3af' }} />
                        <span style={{ fontSize: 13, color: '#374151', textTransform: 'capitalize' }}>{status.replace('_', ' ')}</span>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#3b1f6b' }}>{count}</span>
                    </div>
                  ));
                })()
              )}
            </div>
          </div>

          {/* Recent routes table */}
          <div className="logi-table-wrap">
            <div className="logi-table-header">
              <span className="logi-table-title">Recent Routes</span>
              <Link to="/logistics/routes" className="logi-btn logi-btn-ghost logi-btn-sm">View all <ArrowRight size={11} /></Link>
            </div>
            <table className="logi-table">
              <thead>
                <tr>
                  <th>Route</th>
                  <th>Origin → Destination</th>
                  <th>Driver</th>
                  <th>Vehicle</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Planned Start</th>
                </tr>
              </thead>
              <tbody>
                {recentRoutes.length === 0 ? (
                  <tr><td colSpan={7} className="logi-empty">No routes yet. <Link to="/logistics/routes" style={{ color: '#7c3aed' }}>Create your first route →</Link></td></tr>
                ) : recentRoutes.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.name || 'Unnamed Route'}</td>
                    <td style={{ fontSize: 12, color: '#6b7280', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.origin_address} → {r.destination_address}
                    </td>
                    <td>{r.driver_name || '—'}</td>
                    <td>{r.vehicle_name || '—'}</td>
                    <td><span className={`logi-badge logi-badge-${r.priority}`}>{r.priority}</span></td>
                    <td><span className={`logi-badge logi-badge-${r.status}`}>{r.status.replace('_', ' ')}</span></td>
                    <td style={{ color: '#6b7280', fontSize: 12 }}>
                      {r.planned_start_time ? new Date(r.planned_start_time).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Quick actions */}
          {vehicles.length === 0 && drivers.length === 0 && (
            <div className="logi-card" style={{ textAlign: 'center', padding: '40px 32px', background: '#f5f3ff' }}>
              <Truck size={40} color="#8b5cf6" style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 18, fontWeight: 700, color: '#3b1f6b', marginBottom: 8 }}>Get started with your fleet</div>
              <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 20 }}>Add your vehicles and drivers to start managing routes and tracking deliveries.</div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                <Link to="/logistics/vehicles" className="logi-btn logi-btn-primary"><Truck size={14} /> Add Vehicle</Link>
                <Link to="/logistics/drivers" className="logi-btn logi-btn-ghost"><Users size={14} /> Add Driver</Link>
              </div>
            </div>
          )}
        </>
      )}
    </LogisticsLayout>
  );
};

export default LogisticsDashboard;
