import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, X, Check, AlertCircle } from 'lucide-react';
import LogisticsLayout from '../../components/LogisticsLayout';
import apiService from '../../services/apiService';

const LICENSE_TYPES = ['commercial', 'standard', 'motorcycle'];
const STATUSES      = ['available', 'on_route', 'off_duty', 'inactive'];

const emptyForm = {
  firstName: '', lastName: '', email: '', phone: '',
  licenseNumber: '', licenseType: 'commercial',
  licenseExpiry: '', hireDate: '',
};

const LogisticsDrivers = () => {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert]     = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId]   = useState(null);
  const [form, setForm]       = useState(emptyForm);
  const [saving, setSaving]   = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiService.getDrivers();
      setDrivers(data.drivers || []);
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(emptyForm); setEditId(null); setShowModal(true); };
  const openEdit   = (d) => {
    setForm({
      firstName: d.first_name, lastName: d.last_name, email: d.email, phone: d.phone || '',
      licenseNumber: d.license_number, licenseType: d.license_type,
      licenseExpiry: d.license_expiry?.split('T')[0] || '',
      hireDate: d.hire_date?.split('T')[0] || '',
      status: d.status,
    });
    setEditId(d.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editId) {
        await apiService.updateDriver(editId, form);
        setAlert({ type: 'success', text: 'Driver updated.' });
      } else {
        await apiService.createDriver(form);
        setAlert({ type: 'success', text: 'Driver created.' });
      }
      setShowModal(false);
      load();
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Remove driver ${name}?`)) return;
    try {
      await apiService.deleteDriver(id);
      setAlert({ type: 'success', text: 'Driver removed.' });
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

  const licenseExpiryWarning = (expiry) => {
    if (!expiry) return null;
    const days = Math.ceil((new Date(expiry) - new Date()) / (1000 * 60 * 60 * 24));
    if (days < 0)  return <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}>EXPIRED</span>;
    if (days < 30) return <span style={{ fontSize: 11, color: '#854d0e', fontWeight: 600 }}>Exp. soon ({days}d)</span>;
    return null;
  };

  return (
    <LogisticsLayout>
      <div className="logi-page-header">
        <div>
          <div className="logi-page-title">Drivers</div>
          <div className="logi-page-sub">{drivers.length} driver{drivers.length !== 1 ? 's' : ''} registered</div>
        </div>
        <button className="logi-btn logi-btn-primary" onClick={openCreate}>
          <Plus size={14} /> Add Driver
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
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>License</th>
              <th>License Type</th>
              <th>Expiry</th>
              <th>Vehicle</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} className="logi-loading">Loading…</td></tr>
            ) : drivers.length === 0 ? (
              <tr><td colSpan={9} className="logi-empty">No drivers yet. Click "Add Driver" to register your first driver.</td></tr>
            ) : drivers.map(d => (
              <tr key={d.id}>
                <td style={{ fontWeight: 600 }}>{d.first_name} {d.last_name}</td>
                <td style={{ color: '#6b7280' }}>{d.email}</td>
                <td style={{ color: '#6b7280' }}>{d.phone || '—'}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{d.license_number}</td>
                <td style={{ textTransform: 'capitalize', color: '#6b7280' }}>{d.license_type}</td>
                <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 12 }}>{d.license_expiry ? new Date(d.license_expiry).toLocaleDateString() : '—'}</span>
                    {licenseExpiryWarning(d.license_expiry)}
                  </div>
                </td>
                <td style={{ fontSize: 12 }}>
                  {d.vehicle_info && d.vehicle_info !== 'Unassigned'
                    ? <span style={{ fontWeight: 600 }}>{d.vehicle_info} <span style={{ color: '#9ca3af', fontWeight: 400 }}>({d.vehicle_plate})</span></span>
                    : <span style={{ color: '#9ca3af' }}>Unassigned</span>}
                </td>
                <td><span className={`logi-badge logi-badge-${d.status}`}>{d.status.replace('_', ' ')}</span></td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="logi-btn logi-btn-ghost logi-btn-sm" onClick={() => openEdit(d)}><Edit2 size={12} /></button>
                    <button className="logi-btn logi-btn-danger logi-btn-sm" onClick={() => handleDelete(d.id, `${d.first_name} ${d.last_name}`)}><Trash2 size={12} /></button>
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
            <div className="logi-modal-title">{editId ? 'Edit Driver' : 'Add Driver'}</div>

            <div className="logi-form-row">
              {f('firstName', 'First Name')}
              {f('lastName', 'Last Name')}
            </div>
            <div className="logi-form-row">
              {f('email', 'Email', 'email')}
              {f('phone', 'Phone')}
            </div>
            <div className="logi-form-row">
              {f('licenseNumber', 'License Number')}
              {f('licenseType', 'License Type', 'text', LICENSE_TYPES)}
            </div>
            <div className="logi-form-row">
              {f('licenseExpiry', 'License Expiry', 'date')}
              {f('hireDate', 'Hire Date', 'date')}
            </div>
            {editId && f('status', 'Status', 'text', STATUSES)}

            <div className="logi-form-actions">
              <button className="logi-btn logi-btn-ghost" onClick={() => setShowModal(false)}><X size={13} /> Cancel</button>
              <button className="logi-btn logi-btn-primary" onClick={handleSave} disabled={saving}>
                <Check size={13} /> {saving ? 'Saving…' : editId ? 'Save Changes' : 'Add Driver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </LogisticsLayout>
  );
};

export default LogisticsDrivers;
