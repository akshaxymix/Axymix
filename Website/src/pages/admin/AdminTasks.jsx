import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, Filter, Bug, Sparkles, CheckSquare, Zap,
  HelpCircle, FileText, ChevronDown, AlertCircle, Clock,
  ArrowUp, Minus, Users, MessageSquare, Paperclip, RefreshCw,
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import './AdminTasks.css';

const TASK_TYPES = [
  { value: 'bug',           label: 'Bug',          icon: Bug,          color: 'red' },
  { value: 'feature',       label: 'Feature',      icon: Sparkles,     color: 'purple' },
  { value: 'task',          label: 'Task',          icon: CheckSquare,  color: 'blue' },
  { value: 'enhancement',   label: 'Enhancement',  icon: Zap,          color: 'orange' },
  { value: 'question',      label: 'Question',     icon: HelpCircle,   color: 'teal' },
  { value: 'documentation', label: 'Docs',         icon: FileText,     color: 'gray' },
];

const PRIORITIES = [
  { value: 'critical', label: 'Critical', icon: AlertCircle, color: 'red' },
  { value: 'high',     label: 'High',     icon: ArrowUp,     color: 'orange' },
  { value: 'medium',   label: 'Medium',   icon: Minus,       color: 'yellow' },
  { value: 'low',      label: 'Low',      icon: ChevronDown, color: 'green' },
];

const STATUSES = [
  { value: 'backlog',     label: 'Backlog',      color: 'gray' },
  { value: 'todo',        label: 'To Do',        color: 'blue' },
  { value: 'in_progress', label: 'In Progress',  color: 'yellow' },
  { value: 'in_review',   label: 'In Review',    color: 'purple' },
  { value: 'done',        label: 'Done',         color: 'green' },
  { value: 'wont_fix',    label: "Won't Fix",    color: 'red' },
  { value: 'duplicate',   label: 'Duplicate',    color: 'gray' },
];

const typeMap   = Object.fromEntries(TASK_TYPES.map(t => [t.value, t]));
const priMap    = Object.fromEntries(PRIORITIES.map(p => [p.value, p]));
const statusMap = Object.fromEntries(STATUSES.map(s => [s.value, s]));

const EMPTY_FORM = {
  title: '', description: '', task_type: 'task', priority: 'medium',
  due_date: '', tags: '', estimated_hours: '', assignees: [],
};

export default function AdminTasks() {
  const navigate = useNavigate();
  const [tasks, setTasks]         = useState([]);
  const [total, setTotal]         = useState(0);
  const [loading, setLoading]     = useState(true);
  const [staffList, setStaffList] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating]   = useState(false);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [view, setView]           = useState('list'); // 'list' | 'board'
  const [filters, setFilters]     = useState({
    search: '', status: '', task_type: '', priority: '', mine: '',
  });

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filters.search)    params.search    = filters.search;
      if (filters.status)    params.status    = filters.status;
      if (filters.task_type) params.task_type = filters.task_type;
      if (filters.priority)  params.priority  = filters.priority;
      if (filters.mine)      params.mine      = 'true';
      const data = await apiService.getTasks(params);
      setTasks(data.tasks || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  useEffect(() => {
    apiService.getTaskStaffMembers()
      .then(data => setStaffList(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const tags = form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
      await apiService.createTask({ ...form, tags });
      setShowCreate(false);
      setForm(EMPTY_FORM);
      fetchTasks();
    } catch (err) {
      console.error('Create failed:', err);
    } finally {
      setCreating(false);
    }
  };

  const filterChange = (key, val) =>
    setFilters(prev => ({ ...prev, [key]: prev[key] === val ? '' : val }));

  // ── Board view: group tasks by status ──────────────────────────────────────
  const boardCols = STATUSES.map(s => ({
    ...s,
    tasks: tasks.filter(t => t.status === s.value),
  }));

  return (
    <AdminLayout>
      <div className="tasks-page">
        {/* Header */}
        <div className="tasks-header">
          <div>
            <h1 className="tasks-title">Tasks</h1>
            <p className="tasks-subtitle">{total} task{total !== 1 ? 's' : ''} total</p>
          </div>
          <div className="tasks-header-actions">
            <div className="tasks-view-toggle">
              <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>List</button>
              <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>Board</button>
            </div>
            <button className="btn-refresh" onClick={fetchTasks} title="Refresh">
              <RefreshCw size={16} />
            </button>
            <button className="btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={16} /> New Task
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="tasks-filters">
          <div className="tasks-search-wrap">
            <Search size={15} />
            <input
              className="tasks-search"
              placeholder="Search tasks…"
              value={filters.search}
              onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
            />
          </div>
          <div className="filter-chips">
            <button
              className={`filter-chip ${filters.mine ? 'active' : ''}`}
              onClick={() => setFilters(prev => ({ ...prev, mine: prev.mine ? '' : 'true' }))}
            >
              <Users size={13} /> My tasks
            </button>
            {STATUSES.map(s => (
              <button
                key={s.value}
                className={`filter-chip status-chip ${s.color} ${filters.status === s.value ? 'active' : ''}`}
                onClick={() => filterChange('status', s.value)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="filter-selects">
            <select value={filters.task_type} onChange={e => setFilters(prev => ({ ...prev, task_type: e.target.value }))}>
              <option value="">All types</option>
              {TASK_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <select value={filters.priority} onChange={e => setFilters(prev => ({ ...prev, priority: e.target.value }))}>
              <option value="">All priorities</option>
              {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="tasks-loading"><div className="spinner" /></div>
        ) : tasks.length === 0 ? (
          <div className="tasks-empty">
            <CheckSquare size={40} />
            <p>No tasks found. Create one to get started.</p>
          </div>
        ) : view === 'list' ? (
          <div className="tasks-list">
            {tasks.map(task => <TaskRow key={task.id} task={task} onClick={() => navigate(`/admin/tasks/${task.id}`)} />)}
          </div>
        ) : (
          <div className="tasks-board">
            {boardCols.filter(c => !['wont_fix', 'duplicate'].includes(c.value) || c.tasks.length > 0).map(col => (
              <div key={col.value} className={`board-col board-col-${col.color}`}>
                <div className="board-col-header">
                  <span className={`status-dot ${col.color}`} />
                  <span>{col.label}</span>
                  <span className="board-col-count">{col.tasks.length}</span>
                </div>
                <div className="board-col-tasks">
                  {col.tasks.map(task => (
                    <div key={task.id} className="board-task-card" onClick={() => navigate(`/admin/tasks/${task.id}`)}>
                      <div className="board-task-top">
                        <TypeBadge type={task.task_type} />
                        <PriBadge priority={task.priority} />
                      </div>
                      <div className="board-task-title">{task.title}</div>
                      <div className="board-task-meta">
                        <span className="task-number">TASK-{task.task_number}</span>
                        {parseInt(task.comment_count) > 0 && (
                          <span className="meta-chip"><MessageSquare size={11} /> {task.comment_count}</span>
                        )}
                        {parseInt(task.file_count) > 0 && (
                          <span className="meta-chip"><Paperclip size={11} /> {task.file_count}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Task Modal */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">New Task</h2>
            <form onSubmit={handleCreate} className="task-form">
              <div className="form-row">
                <label>Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                  placeholder="Brief description of the task"
                />
              </div>
              <div className="form-row-2col">
                <div className="form-row">
                  <label>Type</label>
                  <select value={form.task_type} onChange={e => setForm(p => ({ ...p, task_type: e.target.value }))}>
                    {TASK_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div className="form-row">
                  <label>Priority</label>
                  <select value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value }))}>
                    {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <label>Description</label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                  placeholder="Detailed description, steps to reproduce, acceptance criteria…"
                />
              </div>
              <div className="form-row-2col">
                <div className="form-row">
                  <label>Due date</label>
                  <input type="date" value={form.due_date} onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} />
                </div>
                <div className="form-row">
                  <label>Estimated hours</label>
                  <input type="number" min="0" step="0.5" value={form.estimated_hours}
                    onChange={e => setForm(p => ({ ...p, estimated_hours: e.target.value }))} />
                </div>
              </div>
              <div className="form-row">
                <label>Tags (comma-separated)</label>
                <input value={form.tags} onChange={e => setForm(p => ({ ...p, tags: e.target.value }))} placeholder="auth, frontend, urgent" />
              </div>
              <div className="form-row">
                <label>Assign to</label>
                <select multiple value={form.assignees}
                  onChange={e => setForm(p => ({ ...p, assignees: Array.from(e.target.selectedOptions, o => o.value) }))}>
                  {staffList.map(s => (
                    <option key={s.customer_id} value={s.customer_id}>
                      {s.first_name} {s.last_name} ({s.role})
                    </option>
                  ))}
                </select>
                <span className="form-hint">Hold Ctrl/Cmd to select multiple</span>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating…' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function TaskRow({ task, onClick }) {
  const typeMeta   = typeMap[task.task_type]   || typeMap.task;
  const priMeta    = priMap[task.priority]     || priMap.medium;
  const statusMeta = statusMap[task.status]    || statusMap.backlog;
  const assignees  = Array.isArray(task.assignees) ? task.assignees : [];

  return (
    <div className="task-row" onClick={onClick}>
      <div className="task-row-left">
        <span className={`type-icon ${typeMeta.color}`}><typeMeta.icon size={14} /></span>
        <div className="task-row-info">
          <div className="task-row-title">{task.title}</div>
          <div className="task-row-meta">
            <span className="task-number">TASK-{task.task_number}</span>
            {task.due_date && (
              <span className="task-due"><Clock size={11} /> {new Date(task.due_date).toLocaleDateString()}</span>
            )}
            {parseInt(task.comment_count) > 0 && (
              <span className="meta-chip"><MessageSquare size={11} /> {task.comment_count}</span>
            )}
            {parseInt(task.file_count) > 0 && (
              <span className="meta-chip"><Paperclip size={11} /> {task.file_count}</span>
            )}
          </div>
        </div>
      </div>
      <div className="task-row-right">
        <PriBadge priority={task.priority} />
        <span className={`status-badge status-${statusMeta.color}`}>{statusMeta.label}</span>
        {assignees.length > 0 && (
          <div className="avatar-stack">
            {assignees.slice(0, 3).map(a => (
              <div key={a.id} className="avatar-sm" title={a.name}>{a.name?.[0]?.toUpperCase()}</div>
            ))}
            {assignees.length > 3 && <div className="avatar-sm extra">+{assignees.length - 3}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

function TypeBadge({ type }) {
  const m = typeMap[type] || typeMap.task;
  return <span className={`type-badge type-${m.color}`}><m.icon size={11} /> {m.label}</span>;
}

function PriBadge({ priority }) {
  const m = priMap[priority] || priMap.medium;
  return <span className={`pri-badge pri-${m.color}`}><m.icon size={11} /></span>;
}
