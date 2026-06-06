import { useState, useEffect, useCallback } from 'react';
import { Video, User, Building, Phone, Mail, Clock, ChevronDown, RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { useAuth } from '../../contexts/AuthContext';
import './AdminDemoRequests.css';

const STATUS_LABELS = {
  new: 'New',
  assigned: 'Assigned',
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_COLORS = {
  new: '#6366f1',
  assigned: '#f59e0b',
  scheduled: '#3b82f6',
  completed: '#10b981',
  cancelled: '#94a3b8',
};

const fmt = (ts) => ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export default function AdminDemoRequests() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [saving, setSaving] = useState(false);

  // Detail panel state
  const [notes, setNotes] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [assignStaffId, setAssignStaffId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      const [demosRes, staffRes] = await Promise.all([
        apiService.getDemoRequests(params),
        apiService.getTaskStaffMembers(),
      ]);
      setRequests(demosRes.demoRequests || []);
      setStaffList(staffRes.staffMembers || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const openDetail = (req) => {
    setSelected(req);
    setNotes(req.notes || '');
    setScheduledAt(req.scheduled_at ? req.scheduled_at.slice(0, 16) : '');
    setAssignStaffId(req.assigned_to || '');
  };

  const saveNotes = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await apiService.updateDemoRequest(selected.id, {
        notes,
        scheduledAt: scheduledAt || null,
      });
      setSelected(updated.demoRequest);
      setRequests(prev => prev.map(r => r.id === updated.demoRequest.id ? updated.demoRequest : r));
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (status) => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await apiService.updateDemoRequest(selected.id, { status });
      setSelected(updated.demoRequest);
      setRequests(prev => prev.map(r => r.id === updated.demoRequest.id ? updated.demoRequest : r));
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const assignStaff = async () => {
    if (!selected || !assignStaffId) return;
    setSaving(true);
    try {
      const updated = await apiService.assignDemoRequest(selected.id, assignStaffId);
      setSelected(updated.demoRequest);
      setRequests(prev => prev.map(r => r.id === updated.demoRequest.id ? updated.demoRequest : r));
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="demo-shell">
        {/* ── List ────────────────────────────────────────────────────────── */}
        <div className="demo-list-panel">
          <div className="demo-list-header">
            <div>
              <h1 className="demo-title">Demo Requests</h1>
              <p className="demo-sub">{requests.length} request{requests.length !== 1 ? 's' : ''}</p>
            </div>
            <div className="demo-list-actions">
              <select className="demo-filter-select"
                value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {Object.entries(STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
              <button className="demo-refresh-btn" onClick={load} title="Refresh">
                <RefreshCw size={15} className={loading ? 'demo-spin' : ''} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="demo-loading">Loading…</div>
          ) : requests.length === 0 ? (
            <div className="demo-empty">
              <Video size={40} />
              <p>No demo requests yet</p>
            </div>
          ) : (
            <div className="demo-list">
              {requests.map(req => (
                <div key={req.id}
                  className={`demo-card ${selected?.id === req.id ? 'active' : ''}`}
                  onClick={() => openDetail(req)}>
                  <div className="demo-card-top">
                    <span className="demo-status-badge"
                      style={{ background: `${STATUS_COLORS[req.status]}18`, color: STATUS_COLORS[req.status] }}>
                      {STATUS_LABELS[req.status]}
                    </span>
                    <span className="demo-card-date">{fmt(req.created_at)}</span>
                  </div>
                  <div className="demo-card-name">{req.name}</div>
                  <div className="demo-card-company">{req.company}</div>
                  {req.assigned_to_name && (
                    <div className="demo-card-assigned">→ {req.assigned_to_name}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Detail ──────────────────────────────────────────────────────── */}
        {selected ? (
          <div className="demo-detail-panel">
            <div className="demo-detail-header">
              <div>
                <h2 className="demo-detail-name">{selected.name}</h2>
                <span className="demo-status-badge"
                  style={{ background: `${STATUS_COLORS[selected.status]}18`, color: STATUS_COLORS[selected.status] }}>
                  {STATUS_LABELS[selected.status]}
                </span>
              </div>
              <div className="demo-status-actions">
                {Object.entries(STATUS_LABELS).filter(([v]) => v !== selected.status).map(([v, l]) => (
                  <button key={v} className="demo-status-btn" style={{ borderColor: STATUS_COLORS[v], color: STATUS_COLORS[v] }}
                    disabled={saving} onClick={() => changeStatus(v)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="demo-detail-grid">
              <div className="demo-info-block">
                <div className="demo-info-row"><Mail size={14} /><span>{selected.email}</span></div>
                <div className="demo-info-row"><Phone size={14} /><span>{selected.phone}</span></div>
                <div className="demo-info-row"><Building size={14} /><span>{selected.company}</span></div>
                <div className="demo-info-row"><Clock size={14} /><span>{selected.preferred_time || 'Not specified'}</span></div>
                {selected.message && (
                  <div className="demo-info-message">"{selected.message}"</div>
                )}
                {selected.services_interested?.length > 0 && (
                  <div className="demo-services-list">
                    {selected.services_interested.map(s => (
                      <span key={s} className="demo-service-tag">{s}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Assign to staff */}
              <div className="demo-section">
                <label className="demo-section-label">Assign to Staff</label>
                <div className="demo-assign-row">
                  <div className="demo-select-wrap">
                    <select className="demo-select" value={assignStaffId}
                      onChange={e => setAssignStaffId(e.target.value)}>
                      <option value="">Select staff member…</option>
                      {user?.id && (
                        <option value={user.id}>
                          {user.firstName} {user.lastName} (You)
                        </option>
                      )}
                      {staffList.filter(s => s.id !== user?.id).map(s => (
                        <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="demo-select-icon" />
                  </div>
                  <button className="demo-save-btn" disabled={!assignStaffId || saving}
                    onClick={assignStaff}>
                    {saving ? '…' : 'Assign'}
                  </button>
                </div>
                {selected.assigned_to_name && (
                  <p className="demo-assigned-note">Currently assigned to <strong>{selected.assigned_to_name}</strong></p>
                )}
              </div>

              {/* Schedule */}
              <div className="demo-section">
                <label className="demo-section-label">Scheduled Date & Time</label>
                <input type="datetime-local" className="demo-date-input"
                  value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} />
              </div>

              {/* Notes */}
              <div className="demo-section demo-section-full">
                <label className="demo-section-label">Notes</label>
                <textarea className="demo-notes-input" rows={5}
                  placeholder="Add notes about this demo request…"
                  value={notes} onChange={e => setNotes(e.target.value)} />
                <button className="demo-save-btn" disabled={saving} onClick={saveNotes}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="demo-detail-empty">
            <User size={48} />
            <p>Select a request to view details</p>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
