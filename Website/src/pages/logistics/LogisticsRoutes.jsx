import { useState, useEffect, useRef } from 'react';
import { Plus, X, Check, AlertCircle, MapPin, PlayCircle, CheckCircle, XCircle, Search } from 'lucide-react';
import LogisticsLayout from '../../components/LogisticsLayout';
import apiService from '../../services/apiService';

const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const STATUSES   = ['planned', 'in_progress', 'completed', 'cancelled'];

const emptyForm = {
  name: '',
  originAddress: '', originLat: '', originLng: '',
  destinationAddress: '', destinationLat: '', destinationLng: '',
  distanceKm: '', estimatedDurationMinutes: '',
  priority: 'normal', plannedStartTime: '', plannedEndTime: '',
  vehicleId: '', driverId: '',
};

/* ── Address autocomplete via OpenStreetMap Nominatim ─────────────────────── */
const AddressAutocomplete = ({ value, onChange, onSelect, placeholder, pinColor = '#8b5cf6' }) => {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen]               = useState(false);
  const [searching, setSearching]     = useState(false);
  const timerRef = useRef(null);
  const wrapRef  = useRef(null);

  useEffect(() => {
    const close = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    onChange(val);
    clearTimeout(timerRef.current);
    if (val.length < 3) { setSuggestions([]); setOpen(false); return; }
    timerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(val)}&format=json&limit=6&addressdetails=1&countrycodes=us`,
          { headers: { 'Accept-Language': 'en', 'User-Agent': 'Axymix-Logistics/1.0' } }
        );
        const data = await res.json();
        setSuggestions(data);
        setOpen(data.length > 0);
      } catch {
        setSuggestions([]);
        setOpen(false);
      } finally {
        setSearching(false);
      }
    }, 380);
  };

  const pick = (item) => {
    onSelect(item.display_name, parseFloat(item.lat), parseFloat(item.lon));
    setSuggestions([]);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <input
          className="logi-input"
          value={value}
          onChange={handleChange}
          placeholder={placeholder || 'Start typing an address…'}
          autoComplete="off"
          style={{ paddingRight: 36 }}
        />
        <div style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
          {searching
            ? <span style={{ fontSize: 11, color: '#a78bfa', fontWeight: 600 }}>…</span>
            : <Search size={13} color="#c4b5fd" />}
        </div>
      </div>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 1000,
          background: 'white', border: '1px solid #ddd6fe', borderRadius: 10,
          boxShadow: '0 8px 28px rgba(109,40,217,0.14)',
          maxHeight: 240, overflowY: 'auto',
        }}>
          {suggestions.map((item, i) => (
            <div
              key={item.place_id}
              onMouseDown={() => pick(item)}
              style={{
                padding: '9px 12px',
                cursor: 'pointer',
                borderBottom: i < suggestions.length - 1 ? '1px solid #f5f3ff' : 'none',
                display: 'flex', alignItems: 'flex-start', gap: 8,
                transition: 'background 0.1s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#f5f3ff'}
              onMouseLeave={e => e.currentTarget.style.background = 'white'}
            >
              <MapPin size={13} color={pinColor} style={{ flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 12.5, color: '#1e293b', lineHeight: 1.45 }}>
                {item.display_name}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── Main page ────────────────────────────────────────────────────────────── */
const LogisticsRoutes = () => {
  const [routes, setRoutes]         = useState([]);
  const [vehicles, setVehicles]     = useState([]);
  const [drivers, setDrivers]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [alert, setAlert]           = useState(null);
  const [showModal, setShowModal]   = useState(false);
  const [editId, setEditId]         = useState(null);
  const [form, setForm]             = useState(emptyForm);
  const [saving, setSaving]         = useState(false);
  const [filterStatus, setFilterStatus] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [r, v, d] = await Promise.all([
        apiService.getRoutes(),
        apiService.getVehicles(),
        apiService.getDrivers(),
      ]);
      setRoutes(r.routes || []);
      setVehicles(v.vehicles || []);
      setDrivers(d.drivers || []);
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(emptyForm); setEditId(null); setShowModal(true); };
  const openEdit   = (r) => {
    setForm({
      name: r.name || '',
      originAddress: r.origin_address, originLat: r.origin_lat || '', originLng: r.origin_lng || '',
      destinationAddress: r.destination_address, destinationLat: r.destination_lat || '', destinationLng: r.destination_lng || '',
      distanceKm: r.distance_km || '', estimatedDurationMinutes: r.estimated_duration_minutes || '',
      priority: r.priority, plannedStartTime: r.planned_start_time ? r.planned_start_time.slice(0, 16) : '',
      plannedEndTime: r.planned_end_time ? r.planned_end_time.slice(0, 16) : '',
      vehicleId: r.vehicle_id || '', driverId: r.driver_id || '',
      status: r.status,
    });
    setEditId(r.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editId) {
        await apiService.updateRoute(editId, form);
        setAlert({ type: 'success', text: 'Route updated.' });
      } else {
        await apiService.createRoute(form);
        setAlert({ type: 'success', text: 'Route created.' });
      }
      setShowModal(false);
      load();
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this route?')) return;
    try {
      await apiService.deleteRoute(id);
      setAlert({ type: 'success', text: 'Route deleted.' });
      load();
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    }
  };

  const quickStatus = async (id, status) => {
    try {
      await apiService.updateRoute(id, { status });
      load();
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    }
  };

  const setF = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const filtered = filterStatus ? routes.filter(r => r.status === filterStatus) : routes;

  return (
    <LogisticsLayout>
      <div className="logi-page-header">
        <div>
          <div className="logi-page-title">Routes</div>
          <div className="logi-page-sub">{routes.length} route{routes.length !== 1 ? 's' : ''} total</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <select className="logi-select" style={{ width: 140 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </select>
          <button className="logi-btn logi-btn-primary" onClick={openCreate}>
            <Plus size={14} /> New Route
          </button>
        </div>
      </div>

      {alert && (
        <div className={`logi-alert logi-alert-${alert.type}`}>
          {alert.type === 'error' ? <AlertCircle size={14} /> : <Check size={14} />}
          {alert.text}
          <button onClick={() => setAlert(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>×</button>
        </div>
      )}

      <div className="logi-table-wrap">
        <table className="logi-table">
          <thead>
            <tr>
              <th>Route Name</th>
              <th>Origin</th>
              <th>Destination</th>
              <th>Driver</th>
              <th>Vehicle</th>
              <th>Dist.</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Planned Start</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="logi-loading">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={10} className="logi-empty">No routes found.</td></tr>
            ) : filtered.map(r => (
              <tr key={r.id}>
                <td style={{ fontWeight: 600 }}>{r.name || <span style={{ color: '#9ca3af' }}>Unnamed</span>}</td>
                <td style={{ fontSize: 12, color: '#6b7280', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <MapPin size={11} style={{ marginRight: 3, verticalAlign: 'middle', color: '#8b5cf6' }} />
                  {r.origin_address}
                </td>
                <td style={{ fontSize: 12, color: '#6b7280', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <MapPin size={11} style={{ marginRight: 3, verticalAlign: 'middle', color: '#ef4444' }} />
                  {r.destination_address}
                </td>
                <td>{r.driver_name !== 'Unassigned' ? r.driver_name : <span style={{ color: '#9ca3af' }}>—</span>}</td>
                <td style={{ fontSize: 12 }}>{r.vehicle_name !== 'Unassigned' ? r.vehicle_name : <span style={{ color: '#9ca3af' }}>—</span>}</td>
                <td style={{ color: '#6b7280' }}>{r.distance_km ? `${r.distance_km} km` : '—'}</td>
                <td><span className={`logi-badge logi-badge-${r.priority}`}>{r.priority}</span></td>
                <td><span className={`logi-badge logi-badge-${r.status}`}>{r.status.replace('_', ' ')}</span></td>
                <td style={{ fontSize: 12, color: '#6b7280' }}>
                  {r.planned_start_time ? new Date(r.planned_start_time).toLocaleString() : '—'}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'nowrap' }}>
                    {r.status === 'planned' && (
                      <button title="Start route" className="logi-btn logi-btn-primary logi-btn-sm" onClick={() => quickStatus(r.id, 'in_progress')}>
                        <PlayCircle size={12} />
                      </button>
                    )}
                    {r.status === 'in_progress' && (
                      <button title="Complete route" className="logi-btn logi-btn-sm" style={{ background: '#dcfce7', color: '#16a34a' }} onClick={() => quickStatus(r.id, 'completed')}>
                        <CheckCircle size={12} />
                      </button>
                    )}
                    {(r.status === 'planned' || r.status === 'in_progress') && (
                      <button title="Cancel route" className="logi-btn logi-btn-danger logi-btn-sm" onClick={() => quickStatus(r.id, 'cancelled')}>
                        <XCircle size={12} />
                      </button>
                    )}
                    <button className="logi-btn logi-btn-ghost logi-btn-sm" onClick={() => openEdit(r)}>Edit</button>
                    {(r.status === 'cancelled' || r.status === 'completed') && (
                      <button className="logi-btn logi-btn-danger logi-btn-sm" onClick={() => handleDelete(r.id)}>Del</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="logi-modal-backdrop" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="logi-modal">
            <div className="logi-modal-title">{editId ? 'Edit Route' : 'New Route'}</div>

            <div className="logi-form-group">
              <label className="logi-form-label">Route Name</label>
              <input className="logi-input" value={form.name} onChange={e => setF('name', e.target.value)} placeholder="e.g. Morning Delivery Run" />
            </div>

            {/* ── Origin ── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, marginTop: 4 }}>
              <MapPin size={13} color="#8b5cf6" />
              <span style={{ fontWeight: 700, fontSize: 12, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Origin</span>
            </div>
            <div className="logi-form-group">
              <label className="logi-form-label">Address</label>
              <AddressAutocomplete
                value={form.originAddress}
                onChange={val => setF('originAddress', val)}
                onSelect={(address, lat, lng) => setForm(p => ({ ...p, originAddress: address, originLat: lat, originLng: lng }))}
                placeholder="Type to search origin address…"
                pinColor="#8b5cf6"
              />
            </div>
            <div className="logi-form-row">
              <div className="logi-form-group">
                <label className="logi-form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  Latitude
                  {form.originLat && <span style={{ fontWeight: 400, color: '#a78bfa', textTransform: 'none', letterSpacing: 0 }}>auto-filled</span>}
                </label>
                <input className="logi-input" type="number" step="any" value={form.originLat} onChange={e => setF('originLat', e.target.value)} placeholder="e.g. 40.7128" />
              </div>
              <div className="logi-form-group">
                <label className="logi-form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  Longitude
                  {form.originLng && <span style={{ fontWeight: 400, color: '#a78bfa', textTransform: 'none', letterSpacing: 0 }}>auto-filled</span>}
                </label>
                <input className="logi-input" type="number" step="any" value={form.originLng} onChange={e => setF('originLng', e.target.value)} placeholder="e.g. -74.0060" />
              </div>
            </div>

            {/* ── Destination ── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, marginTop: 4 }}>
              <MapPin size={13} color="#ef4444" />
              <span style={{ fontWeight: 700, fontSize: 12, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Destination</span>
            </div>
            <div className="logi-form-group">
              <label className="logi-form-label">Address</label>
              <AddressAutocomplete
                value={form.destinationAddress}
                onChange={val => setF('destinationAddress', val)}
                onSelect={(address, lat, lng) => setForm(p => ({ ...p, destinationAddress: address, destinationLat: lat, destinationLng: lng }))}
                placeholder="Type to search destination address…"
                pinColor="#ef4444"
              />
            </div>
            <div className="logi-form-row">
              <div className="logi-form-group">
                <label className="logi-form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  Latitude
                  {form.destinationLat && <span style={{ fontWeight: 400, color: '#a78bfa', textTransform: 'none', letterSpacing: 0 }}>auto-filled</span>}
                </label>
                <input className="logi-input" type="number" step="any" value={form.destinationLat} onChange={e => setF('destinationLat', e.target.value)} placeholder="e.g. 34.0522" />
              </div>
              <div className="logi-form-group">
                <label className="logi-form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  Longitude
                  {form.destinationLng && <span style={{ fontWeight: 400, color: '#a78bfa', textTransform: 'none', letterSpacing: 0 }}>auto-filled</span>}
                </label>
                <input className="logi-input" type="number" step="any" value={form.destinationLng} onChange={e => setF('destinationLng', e.target.value)} placeholder="e.g. -118.2437" />
              </div>
            </div>

            <div className="logi-form-row">
              <div className="logi-form-group">
                <label className="logi-form-label">Distance (km)</label>
                <input className="logi-input" type="number" step="any" value={form.distanceKm} onChange={e => setF('distanceKm', e.target.value)} />
              </div>
              <div className="logi-form-group">
                <label className="logi-form-label">Est. Duration (min)</label>
                <input className="logi-input" type="number" value={form.estimatedDurationMinutes} onChange={e => setF('estimatedDurationMinutes', e.target.value)} />
              </div>
            </div>

            <div className="logi-form-row">
              <div className="logi-form-group">
                <label className="logi-form-label">Planned Start</label>
                <input className="logi-input" type="datetime-local" value={form.plannedStartTime} onChange={e => setF('plannedStartTime', e.target.value)} />
              </div>
              <div className="logi-form-group">
                <label className="logi-form-label">Planned End</label>
                <input className="logi-input" type="datetime-local" value={form.plannedEndTime} onChange={e => setF('plannedEndTime', e.target.value)} />
              </div>
            </div>

            <div className="logi-form-row">
              <div className="logi-form-group">
                <label className="logi-form-label">Priority</label>
                <select className="logi-select" value={form.priority} onChange={e => setF('priority', e.target.value)}>
                  {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              {editId && (
                <div className="logi-form-group">
                  <label className="logi-form-label">Status</label>
                  <select className="logi-select" value={form.status} onChange={e => setF('status', e.target.value)}>
                    {STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                  </select>
                </div>
              )}
            </div>

            <div className="logi-form-row">
              <div className="logi-form-group">
                <label className="logi-form-label">Assign Vehicle</label>
                <select className="logi-select" value={form.vehicleId} onChange={e => setF('vehicleId', e.target.value)}>
                  <option value="">— Unassigned —</option>
                  {vehicles.filter(v => v.status === 'available' || v.id === form.vehicleId).map(v => (
                    <option key={v.id} value={v.id}>{v.year} {v.make} {v.model} ({v.license_plate})</option>
                  ))}
                </select>
              </div>
              <div className="logi-form-group">
                <label className="logi-form-label">Assign Driver</label>
                <select className="logi-select" value={form.driverId} onChange={e => setF('driverId', e.target.value)}>
                  <option value="">— Unassigned —</option>
                  {drivers.filter(d => d.status === 'available' || d.id === form.driverId).map(d => (
                    <option key={d.id} value={d.id}>{d.first_name} {d.last_name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="logi-form-actions">
              <button className="logi-btn logi-btn-ghost" onClick={() => setShowModal(false)}><X size={13} /> Cancel</button>
              <button className="logi-btn logi-btn-primary" onClick={handleSave} disabled={saving}>
                <Check size={13} /> {saving ? 'Saving…' : editId ? 'Save Changes' : 'Create Route'}
              </button>
            </div>
          </div>
        </div>
      )}
    </LogisticsLayout>
  );
};

export default LogisticsRoutes;
