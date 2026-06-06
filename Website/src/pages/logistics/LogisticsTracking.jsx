import { useState, useEffect, useRef, useMemo } from 'react';
import { RefreshCw, Navigation, Truck, Battery, Gauge, Clock, AlertCircle, Search, X } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import LogisticsLayout from '../../components/LogisticsLayout';
import apiService from '../../services/apiService';

// Fix Leaflet's default icon path issue with bundlers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

const STATUS_COLOR = {
  available:   '#16a34a',
  in_transit:  '#1d4ed8',
  maintenance: '#b45309',
  inactive:    '#6b7280',
};

// Build a colored circle div-icon per vehicle status
const makeIcon = (status, isSelected) => L.divIcon({
  className: '',
  html: `<div style="
    width:${isSelected ? 18 : 14}px;
    height:${isSelected ? 18 : 14}px;
    border-radius:50%;
    background:${STATUS_COLOR[status] || '#6b7280'};
    border:${isSelected ? '3px solid #fff' : '2px solid rgba(255,255,255,0.8)'};
    box-shadow:0 2px 6px rgba(0,0,0,0.35);
    transition:all 0.2s;
  "></div>`,
  iconSize: [isSelected ? 18 : 14, isSelected ? 18 : 14],
  iconAnchor: [isSelected ? 9 : 7, isSelected ? 9 : 7],
});

// Fly to selected vehicle
const FlyTo = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (target?.latitude != null) {
      map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 10), { duration: 1 });
    }
  }, [target, map]);
  return null;
};

const SpeedBar = ({ speed, max = 120 }) => {
  const pct = Math.min((speed / max) * 100, 100);
  const color = speed > 100 ? '#dc2626' : speed > 80 ? '#f59e0b' : '#8b5cf6';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ flex: 1, height: 5, background: '#f5f3ff', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4, transition: 'width 0.4s' }} />
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, color, minWidth: 38 }}>{speed ?? '—'} km/h</span>
    </div>
  );
};

const LogisticsTracking = () => {
  const [tracking, setTracking]       = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [selected, setSelected]       = useState(null);
  const [history, setHistory]         = useState([]);
  const [histLoading, setHistLoading] = useState(false);
  const [search, setSearch]           = useState('');
  const intervalRef = useRef(null);

  const loadTracking = async () => {
    try {
      const data = await apiService.getLiveTracking();
      setTracking(data.tracking_data || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async (vehicleId) => {
    setHistLoading(true);
    try {
      const data = await apiService.getVehicleTrackingHistory(vehicleId, { limit: 50 });
      setHistory(data.history || []);
    } catch {
      setHistory([]);
    } finally {
      setHistLoading(false);
    }
  };

  useEffect(() => {
    loadTracking();
    intervalRef.current = setInterval(loadTracking, 15000);
    return () => clearInterval(intervalRef.current);
  }, []);

  const handleSelect = (vehicle) => {
    setSelected(vehicle);
    loadHistory(vehicle.vehicle_id);
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return tracking;
    const q = search.toLowerCase();
    return tracking.filter(t =>
      t.driver_name?.toLowerCase().includes(q) ||
      t.make?.toLowerCase().includes(q) ||
      t.model?.toLowerCase().includes(q) ||
      t.license_plate?.toLowerCase().includes(q)
    );
  }, [tracking, search]);

  const inTransit = tracking.filter(t => t.vehicle_status === 'in_transit');
  const withGPS   = tracking.filter(t => t.latitude != null);

  // GPS history as polyline points [[lat, lng], ...]
  const historyLine = useMemo(
    () => history.filter(h => h.latitude != null).map(h => [Number(h.latitude), Number(h.longitude)]),
    [history]
  );

  return (
    <LogisticsLayout>
      <div className="logi-page-header">
        <div>
          <div className="logi-page-title">Live Tracking</div>
          <div className="logi-page-sub">
            {inTransit.length} vehicle{inTransit.length !== 1 ? 's' : ''} in transit
            · {withGPS.length} reporting GPS
            · auto-refreshes every 15s
          </div>
        </div>
        <button className="logi-btn logi-btn-ghost" onClick={loadTracking} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      {error && <div className="logi-alert logi-alert-error"><AlertCircle size={14} />{error}</div>}

      {/* ── Map ─────────────────────────────────────────────────────────────── */}
      <div style={{ height: 420, borderRadius: 12, overflow: 'hidden', marginBottom: 24, border: '1px solid #ede9fe' }}>
        <MapContainer
          center={[39.5, -98.35]}
          zoom={4}
          style={{ height: '100%', width: '100%' }}
          scrollWheelZoom
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="© OpenStreetMap contributors"
          />

          <FlyTo target={selected} />

          {/* Route trail for selected vehicle */}
          {historyLine.length > 1 && (
            <Polyline positions={historyLine} color="#f59e0b" weight={3} opacity={0.8} />
          )}

          {/* Vehicle markers */}
          {filtered.filter(t => t.latitude != null).map(t => (
            <Marker
              key={t.vehicle_id}
              position={[Number(t.latitude), Number(t.longitude)]}
              icon={makeIcon(t.vehicle_status, selected?.vehicle_id === t.vehicle_id)}
              eventHandlers={{ click: () => handleSelect(t) }}
            >
              <Popup>
                <div style={{ minWidth: 180, fontFamily: 'inherit' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>
                    {t.make} {t.model}
                  </div>
                  <div style={{ fontSize: 11, color: '#6b7280', fontFamily: 'monospace', marginBottom: 6 }}>
                    {t.license_plate}
                  </div>
                  <div style={{ fontSize: 12, marginBottom: 2 }}>
                    Driver: {t.driver_name !== 'Unassigned' ? t.driver_name : '—'}
                  </div>
                  <div style={{ fontSize: 12, marginBottom: 2 }}>
                    Speed: {t.speed != null ? `${t.speed} km/h` : '—'}
                  </div>
                  <div style={{ fontSize: 12 }}>
                    Status: <strong style={{ color: STATUS_COLOR[t.vehicle_status] }}>
                      {t.vehicle_status?.replace('_', ' ')}
                    </strong>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {/* ── Search + table ──────────────────────────────────────────────────── */}
      <div style={{ marginBottom: 12, position: 'relative', maxWidth: 360 }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', pointerEvents: 'none' }} />
        <input
          type="text"
          placeholder="Search driver, vehicle, or plate…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="logi-input"
          style={{ paddingLeft: 32, paddingRight: search ? 32 : undefined }}
        />
        {search && (
          <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', display: 'flex' }}>
            <X size={14} />
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: selected ? '1fr 360px' : '1fr', gap: 20 }}>
        {/* Vehicle tracking table */}
        <div className="logi-table-wrap" style={{ marginBottom: 0 }}>
          <div className="logi-table-header">
            <span className="logi-table-title">Fleet Position</span>
            <span style={{ fontSize: 12, color: '#9ca3af' }}>
              {filtered.length} of {tracking.length} vehicle{tracking.length !== 1 ? 's' : ''}
            </span>
          </div>
          <table className="logi-table">
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Driver</th>
                <th>Route</th>
                <th>Coordinates</th>
                <th>Speed</th>
                <th>Status</th>
                <th>Last Update</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="logi-loading">Loading…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="logi-empty">
                  {search ? 'No vehicles match your search.' : 'No vehicles found. Register vehicles in the Vehicles section.'}
                </td></tr>
              ) : filtered.map(t => (
                <tr
                  key={t.vehicle_id}
                  style={{ cursor: 'pointer', background: selected?.vehicle_id === t.vehicle_id ? '#f5f3ff' : undefined }}
                  onClick={() => handleSelect(t)}
                >
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Truck size={14} color={STATUS_COLOR[t.vehicle_status] || '#9ca3af'} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{t.make} {t.model}</div>
                        <div style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' }}>{t.license_plate}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ fontSize: 13 }}>{t.driver_name !== 'Unassigned' ? t.driver_name : <span style={{ color: '#9ca3af' }}>—</span>}</td>
                  <td style={{ fontSize: 12, color: '#6b7280', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.current_route_name || <span style={{ color: '#9ca3af' }}>No route</span>}
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>
                    {t.latitude != null
                      ? <>{Number(t.latitude).toFixed(5)}, {Number(t.longitude).toFixed(5)}</>
                      : <span style={{ color: '#9ca3af' }}>No GPS data</span>
                    }
                  </td>
                  <td style={{ minWidth: 120 }}>
                    {t.speed != null ? <SpeedBar speed={t.speed} /> : <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>}
                  </td>
                  <td><span className={`logi-badge logi-badge-${t.vehicle_status}`}>{t.vehicle_status?.replace('_', ' ')}</span></td>
                  <td style={{ fontSize: 12, color: '#6b7280' }}>
                    {t.last_update ? new Date(t.last_update).toLocaleTimeString() : <span style={{ color: '#9ca3af' }}>Never</span>}
                  </td>
                  <td>
                    <button className="logi-btn logi-btn-ghost logi-btn-sm" onClick={e => { e.stopPropagation(); handleSelect(t); }}>
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Vehicle detail panel */}
        {selected && (
          <div className="logi-card" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: '#3b1f6b' }}>{selected.make} {selected.model}</div>
                <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#9ca3af' }}>{selected.license_plate}</div>
              </div>
              <button onClick={() => setSelected(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 18, lineHeight: 1 }}>×</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
              {[
                { icon: Navigation, label: 'Latitude',  value: selected.latitude  != null ? Number(selected.latitude).toFixed(6)  : '—' },
                { icon: Navigation, label: 'Longitude', value: selected.longitude != null ? Number(selected.longitude).toFixed(6) : '—' },
                { icon: Gauge,      label: 'Speed',     value: selected.speed     != null ? `${selected.speed} km/h`              : '—' },
                { icon: Navigation, label: 'Heading',   value: selected.heading   != null ? `${selected.heading}°`                : '—' },
                { icon: Battery,    label: 'Battery',   value: selected.battery_level != null ? `${selected.battery_level}%`     : '—' },
                { icon: Clock,      label: 'Last ping', value: selected.last_update ? new Date(selected.last_update).toLocaleTimeString() : '—' },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} style={{ padding: '10px 12px', background: '#f5f3ff', borderRadius: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>
                    <Icon size={10} color="#6b7280" />
                    {label}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#3b1f6b' }}>{value}</div>
                </div>
              ))}
            </div>

            {selected.current_route_name && (
              <div style={{ padding: '10px 14px', background: '#dbeafe', borderRadius: 8, marginBottom: 14 }}>
                <div style={{ fontSize: 11, color: '#1d4ed8', fontWeight: 700, marginBottom: 2 }}>ACTIVE ROUTE</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{selected.current_route_name}</div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>Status: {selected.route_status}</div>
              </div>
            )}

            <div style={{ fontWeight: 700, fontSize: 12, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
              Recent GPS History
            </div>
            {histLoading ? (
              <div style={{ textAlign: 'center', padding: 16, color: '#9ca3af', fontSize: 13 }}>Loading…</div>
            ) : history.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 16, color: '#9ca3af', fontSize: 13 }}>No tracking history yet</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 240, overflowY: 'auto' }}>
                {history.map((h, i) => (
                  <div key={h.id || i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '5px 8px', borderRadius: 5, background: i === 0 ? '#f5f3ff' : 'transparent' }}>
                    <span style={{ fontFamily: 'monospace', color: '#374151' }}>
                      {Number(h.latitude).toFixed(5)}, {Number(h.longitude).toFixed(5)}
                    </span>
                    <span style={{ color: '#9ca3af' }}>{new Date(h.recorded_at).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </LogisticsLayout>
  );
};

export default LogisticsTracking;
