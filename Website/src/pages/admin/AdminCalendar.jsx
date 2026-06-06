import { useState, useEffect, useCallback, useRef } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { X, Video, Users, Clock, Loader } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { useAuth } from '../../contexts/AuthContext';
import './AdminCalendar.css';

const EVENT_TYPE_LABELS = {
  internal_meeting: 'Internal Meeting',
  customer_demo: 'Customer Demo',
  personal_block: 'Personal Block',
  scheduled_call: 'Scheduled Call',
};

const EVENT_TYPE_COLORS = {
  internal_meeting: '#6366f1',
  customer_demo: '#10b981',
  personal_block: '#94a3b8',
  scheduled_call: '#f59e0b',
};

const toLocalDatetimeInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const blank = () => ({
  title: '',
  eventType: 'internal_meeting',
  startAt: '',
  endAt: '',
  description: '',
  attendeeIds: [],
});

export default function AdminCalendar() {
  const { user } = useAuth();
  const calRef = useRef(null);
  const [events, setEvents] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [modal, setModal] = useState(null); // null | 'create' | 'detail'
  const [form, setForm] = useState(blank());
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [saving, setSaving] = useState(false);
  const [meetingStarting, setMeetingStarting] = useState(false);
  const [meetingLink, setMeetingLink] = useState('');

  const loadEvents = useCallback(async (start, end) => {
    try {
      const params = {};
      if (start) params.start = start.toISOString();
      if (end) params.end = end.toISOString();
      const res = await apiService.getCalendarEvents(params);
      setEvents(res.events || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 2, 0);
    Promise.all([
      loadEvents(start, end),
      apiService.getTaskStaffMembers().then(r => setStaffList(r.staffMembers || [])),
    ]).finally(() => setLoading(false));
  }, [loadEvents]);

  // Convert events for FullCalendar
  const calEvents = events.map(e => ({
    id: e.id,
    title: e.title,
    start: e.start_at,
    end: e.end_at,
    backgroundColor: EVENT_TYPE_COLORS[e.event_type] || '#6366f1',
    borderColor: EVENT_TYPE_COLORS[e.event_type] || '#6366f1',
    extendedProps: e,
  }));

  const handleDateSelect = (selectInfo) => {
    setForm({
      ...blank(),
      startAt: toLocalDatetimeInput(selectInfo.startStr),
      endAt: toLocalDatetimeInput(selectInfo.endStr),
    });
    setModal('create');
    selectInfo.view.calendar.unselect();
  };

  const handleEventClick = (clickInfo) => {
    setSelectedEvent(clickInfo.event.extendedProps);
    setMeetingLink('');
    setModal('detail');
  };

  const handleDatesSet = (dateInfo) => {
    loadEvents(dateInfo.start, dateInfo.end);
  };

  const handleFormChange = (e) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const toggleAttendee = (id) => {
    setForm(prev => ({
      ...prev,
      attendeeIds: prev.attendeeIds.includes(id)
        ? prev.attendeeIds.filter(a => a !== id)
        : [...prev.attendeeIds, id],
    }));
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiService.createCalendarEvent({
        ...form,
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
      });
      setEvents(prev => [...prev, res.event]);
      setModal(null);
      setForm(blank());
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async () => {
    if (!selectedEvent) return;
    if (!window.confirm('Delete this event?')) return;
    try {
      await apiService.deleteCalendarEvent(selectedEvent.id);
      setEvents(prev => prev.filter(e => e.id !== selectedEvent.id));
      setModal(null);
    } catch (err) {
      console.error(err);
    }
  };

  const startMeeting = async () => {
    if (!selectedEvent) return;
    setMeetingStarting(true);
    try {
      const res = await apiService.startMeeting(selectedEvent.id);
      setMeetingLink(res.joinUrl);
      // Staff go straight into the room — no name form needed
      sessionStorage.setItem('lk_token', res.token);
      sessionStorage.setItem('lk_ws', res.wsUrl);
      sessionStorage.setItem('lk_room', res.roomName);
      sessionStorage.setItem('lk_name', `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim());
      window.open(`/meeting/${res.roomName}/room`, '_blank');
    } catch (err) {
      console.error(err);
    } finally {
      setMeetingStarting(false);
    }
  };

  const closeModal = () => { setModal(null); setSelectedEvent(null); setMeetingLink(''); };

  if (loading) {
    return (
      <AdminLayout>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
          <Loader size={24} className="cal-spin" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="cal-shell">
        <div className="cal-header">
          <h1 className="cal-title">Calendar</h1>
          <button className="cal-new-btn" onClick={() => { setForm(blank()); setModal('create'); }}>
            + New Event
          </button>
        </div>

        <div className="cal-legend">
          {Object.entries(EVENT_TYPE_LABELS).map(([type, label]) => (
            <div key={type} className="cal-legend-item">
              <span className="cal-legend-dot" style={{ background: EVENT_TYPE_COLORS[type] }} />
              <span>{label}</span>
            </div>
          ))}
        </div>

        <div className="cal-wrap">
          <FullCalendar
            ref={calRef}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek',
            }}
            events={calEvents}
            selectable
            selectMirror
            select={handleDateSelect}
            eventClick={handleEventClick}
            datesSet={handleDatesSet}
            height="auto"
            eventDisplay="block"
          />
        </div>
      </div>

      {/* ── Create modal ──────────────────────────────────────────────────── */}
      {modal === 'create' && (
        <div className="cal-modal-overlay" onClick={closeModal}>
          <div className="cal-modal" onClick={e => e.stopPropagation()}>
            <div className="cal-modal-header">
              <h3>New Event</h3>
              <button className="cal-modal-close" onClick={closeModal}><X size={18} /></button>
            </div>
            <form onSubmit={submitCreate} className="cal-modal-body">
              <div className="cal-field">
                <label>Title</label>
                <input name="title" className="cal-input" value={form.title}
                  onChange={handleFormChange} required placeholder="Event title" />
              </div>
              <div className="cal-field">
                <label>Type</label>
                <select name="eventType" className="cal-input" value={form.eventType} onChange={handleFormChange}>
                  {Object.entries(EVENT_TYPE_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </div>
              <div className="cal-field-row">
                <div className="cal-field">
                  <label>Start</label>
                  <input type="datetime-local" name="startAt" className="cal-input"
                    value={form.startAt} onChange={handleFormChange} required />
                </div>
                <div className="cal-field">
                  <label>End</label>
                  <input type="datetime-local" name="endAt" className="cal-input"
                    value={form.endAt} onChange={handleFormChange} required />
                </div>
              </div>
              <div className="cal-field">
                <label>Description (optional)</label>
                <textarea name="description" className="cal-input cal-textarea"
                  value={form.description} onChange={handleFormChange}
                  placeholder="Add details…" />
              </div>
              {staffList.length > 0 && (
                <div className="cal-field">
                  <label>Invite Staff</label>
                  <div className="cal-attendee-list">
                    {staffList.map(s => (
                      <label key={s.id} className="cal-attendee-row">
                        <input type="checkbox" checked={form.attendeeIds.includes(s.id)}
                          onChange={() => toggleAttendee(s.id)} />
                        <span>{s.first_name} {s.last_name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="cal-modal-footer">
                <button type="button" className="cal-btn-cancel" onClick={closeModal}>Cancel</button>
                <button type="submit" className="cal-btn-primary" disabled={saving}>
                  {saving ? 'Creating…' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Detail modal ──────────────────────────────────────────────────── */}
      {modal === 'detail' && selectedEvent && (
        <div className="cal-modal-overlay" onClick={closeModal}>
          <div className="cal-modal" onClick={e => e.stopPropagation()}>
            <div className="cal-modal-header">
              <div>
                <span className="cal-type-badge"
                  style={{ background: `${EVENT_TYPE_COLORS[selectedEvent.event_type]}18`, color: EVENT_TYPE_COLORS[selectedEvent.event_type] }}>
                  {EVENT_TYPE_LABELS[selectedEvent.event_type]}
                </span>
                <h3 style={{ marginTop: 6 }}>{selectedEvent.title}</h3>
              </div>
              <button className="cal-modal-close" onClick={closeModal}><X size={18} /></button>
            </div>
            <div className="cal-modal-body">
              <div className="cal-detail-row">
                <Clock size={14} />
                <span>
                  {new Date(selectedEvent.start_at).toLocaleString()} — {new Date(selectedEvent.end_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {selectedEvent.description && (
                <p className="cal-detail-desc">{selectedEvent.description}</p>
              )}
              {selectedEvent.attendees?.length > 0 && (
                <div className="cal-detail-row">
                  <Users size={14} />
                  <span>{selectedEvent.attendees.map(a => a.name).join(', ')}</span>
                </div>
              )}
              <p className="cal-detail-creator">Created by {selectedEvent.created_by_name}</p>

              {meetingLink && (
                <div className="cal-meeting-link">
                  <span>Meeting link: </span>
                  <a href={meetingLink} target="_blank" rel="noreferrer">{meetingLink}</a>
                </div>
              )}

              <div className="cal-modal-footer">
                <button className="cal-btn-danger" onClick={deleteEvent}>Delete</button>
                <div style={{ display: 'flex', gap: 8 }}>
                  {selectedEvent.event_type !== 'personal_block' && (
                    <button className="cal-btn-video" onClick={startMeeting} disabled={meetingStarting}>
                      {meetingStarting ? <Loader size={14} className="cal-spin" /> : <Video size={14} />}
                      Start Meeting
                    </button>
                  )}
                  <button className="cal-btn-primary" onClick={closeModal}>Close</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
