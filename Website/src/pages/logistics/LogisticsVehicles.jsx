import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, X, Check, AlertCircle, Truck } from 'lucide-react';
import LogisticsLayout from '../../components/LogisticsLayout';
import apiService from '../../services/apiService';

const VEHICLE_TYPES  = ['truck', 'van', 'car', 'motorcycle', 'bicycle', 'other'];
const FUEL_TYPES     = ['diesel', 'gasoline', 'electric', 'hybrid', 'lpg', 'other'];
const STATUSES       = ['available', 'in_transit', 'maintenance', 'inactive'];

const emptyForm = {
  vehicleType: 'truck', make: '', model: '', year: new Date().getFullYear(),
  licensePlate: '', vin: '', capacityWeight: '', capacityVolume: '', fuelType: 'diesel',
};

const LogisticsVehicles = () => {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert]     = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId]   = useState(null);
  const [form, setForm]       = useState(emptyForm);
  const [saving, setSaving]   = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiService.getVehicles();
      setVehicles(data.vehicles || []);
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(emptyForm); setEditId(null); setShowModal(true); };
  const openEdit   = (v) => {
    setForm({
      vehicleType: v.vehicle_type, make: v.make, model: v.model, year: v.year,
      licensePlate: v.license_plate, vin: v.vin || '', capacityWeight: v.capacity_weight || '',
      capacityVolume: v.capacity_volume || '', fuelType: v.fuel_type, status: v.status,
    });
    setEditId(v.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editId) {
        await apiService.updateVehicle(editId, form);
        setAlert({ type: 'success', text: 'Vehicle updated.' });
      } else {
        await apiService.createVehicle(form);
        setAlert({ type: 'success', text: 'Vehicle created.' });
      }
      setShowModal(false);
      load();
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, plate) => {
    if (!window.confirm(`Delete vehicle ${plate}?`)) return;
    try {
      await apiService.deleteVehicle(id);
      setAlert({ type: 'success', text: 'Vehicle deleted.' });
      load();
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    }
  };

  const f = (key, label, type = 'text', opts = null) => (
    <div className="logi-form-group" key={key}>
      <label className="logi-form-label">{label}</label>
      {opts ? (
        <select className="logi-select" value={form[key] || ''} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}>
          {opts.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input className="logi-input" type={type} value={form[key] || ''} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))} />
      )}
    </div>
  );

  return (
    <LogisticsLayout>
      <div className="logi-page-header">
        <div>
          <div className="logi-page-title">Vehicles</div>
          <div className="logi-page-sub">{vehicles.length} vehicle{vehicles.length !== 1 ? 's' : ''} registered</div>
        </div>
        <button className="logi-btn logi-btn-primary" onClick={openCreate}>
          <Plus size={14} /> Add Vehicle
        </button>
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
              <th>Vehicle</th>
              <th>Type</th>
              <th>License Plate</th>
              <th>VIN</th>
              <th>Fuel</th>
              <th>Driver</th>
              <th>Status</th>
              <th>Last Location</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} className="logi-loading">Loading…</td></tr>
            ) : vehicles.length === 0 ? (
              <tr><td colSpan={9} className="logi-empty">No vehicles yet. Click "Add Vehicle" to register your first vehicle.</td></tr>
            ) : vehicles.map(v => (
              <tr key={v.id}>
                <td style={{ fontWeight: 600 }}>{v.year} {v.make} {v.model}</td>
                <td><span className={`logi-badge logi-badge-${v.vehicle_type === 'truck' ? 'in_progress' : 'normal'}`} style={{ background: '#f1f5f9', color: '#374151' }}>{v.vehicle_type}</span></td>
                <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{v.license_plate}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12, color: '#6b7280' }}>{v.vin || '—'}</td>
                <td style={{ color: '#6b7280', textTransform: 'capitalize' }}>{v.fuel_type}</td>
                <td>{v.driver_name !== 'Unassigned' ? v.driver_name : <span style={{ color: '#9ca3af' }}>Unassigned</span>}</td>
                <td><span className={`logi-badge logi-badge-${v.status}`}>{v.status.replace('_', ' ')}</span></td>
                <td style={{ fontSize: 12, color: '#6b7280' }}>
                  {v.current_location_lat ? `${Number(v.current_location_lat).toFixed(4)}, ${Number(v.current_location_lng).toFixed(4)}` : '—'}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="logi-btn logi-btn-ghost logi-btn-sm" onClick={() => openEdit(v)}><Edit2 size={12} /></button>
                    <button className="logi-btn logi-btn-danger logi-btn-sm" onClick={() => handleDelete(v.id, v.license_plate)}><Trash2 size={12} /></button>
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
            <div className="logi-modal-title">{editId ? 'Edit Vehicle' : 'Add Vehicle'}</div>

            <div className="logi-form-row">
              {f('vehicleType', 'Type', 'text', VEHICLE_TYPES)}
              {f('fuelType', 'Fuel Type', 'text', FUEL_TYPES)}
            </div>
            <div className="logi-form-row">
              {f('make', 'Make')}
              {f('model', 'Model')}
            </div>
            <div className="logi-form-row">
              {f('year', 'Year', 'number')}
              {f('licensePlate', 'License Plate')}
            </div>
            {f('vin', 'VIN (optional, 17 chars)')}
            <div className="logi-form-row">
              {f('capacityWeight', 'Capacity Weight (kg)', 'number')}
              {f('capacityVolume', 'Capacity Volume (m³)', 'number')}
            </div>
            {editId && f('status', 'Status', 'text', STATUSES)}

            <div className="logi-form-actions">
              <button className="logi-btn logi-btn-ghost" onClick={() => setShowModal(false)}><X size={13} /> Cancel</button>
              <button className="logi-btn logi-btn-primary" onClick={handleSave} disabled={saving}>
                <Check size={13} /> {saving ? 'Saving…' : editId ? 'Save Changes' : 'Add Vehicle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </LogisticsLayout>
  );
};

export default LogisticsVehicles;
