import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Edit2, Check, X, Paperclip, MessageSquare,
  Bell, BellOff, Trash2, Download, Clock, Tag, Users,
  AlertCircle, ArrowUp, Minus, ChevronDown, Bug, Sparkles,
  CheckSquare, Zap, HelpCircle, FileText, Plus, Upload,
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { useAuth } from '../../contexts/AuthContext';
import './AdminTaskDetail.css';

const STATUS_OPTIONS = [
  { value: 'backlog',     label: 'Backlog',     color: 'gray' },
  { value: 'todo',        label: 'To Do',       color: 'blue' },
  { value: 'in_progress', label: 'In Progress', color: 'yellow' },
  { value: 'in_review',   label: 'In Review',   color: 'purple' },
  { value: 'done',        label: 'Done',        color: 'green' },
  { value: 'wont_fix',    label: "Won't Fix",   color: 'red' },
  { value: 'duplicate',   label: 'Duplicate',   color: 'gray' },
];

const PRIORITY_OPTIONS = [
  { value: 'critical', label: 'Critical', icon: AlertCircle, color: 'red' },
  { value: 'high',     label: 'High',     icon: ArrowUp,     color: 'orange' },
  { value: 'medium',   label: 'Medium',   icon: Minus,       color: 'yellow' },
  { value: 'low',      label: 'Low',      icon: ChevronDown, color: 'green' },
];

const TYPE_OPTIONS = [
  { value: 'bug',           label: 'Bug',           icon: Bug,          color: 'red' },
  { value: 'feature',       label: 'Feature',       icon: Sparkles,     color: 'purple' },
  { value: 'task',          label: 'Task',          icon: CheckSquare,  color: 'blue' },
  { value: 'enhancement',   label: 'Enhancement',   icon: Zap,          color: 'orange' },
  { value: 'question',      label: 'Question',      icon: HelpCircle,   color: 'teal' },
  { value: 'documentation', label: 'Docs',          icon: FileText,     color: 'gray' },
];

const statusMap = Object.fromEntries(STATUS_OPTIONS.map(s => [s.value, s]));
const priMap    = Object.fromEntries(PRIORITY_OPTIONS.map(p => [p.value, p]));
const typeMap   = Object.fromEntries(TYPE_OPTIONS.map(t => [t.value, t]));

const formatDate = (d) => d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : null;
const formatTime = (d) => d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const fileSize   = (bytes) => bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function AdminTaskDetail() {
  const { taskId } = useParams();
  const navigate   = useNavigate();
  const { user }   = useAuth();

  const [data,         setData]         = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [staffList,    setStaffList]    = useState([]);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft,   setTitleDraft]   = useState('');
  const [editingDesc,  setEditingDesc]  = useState(false);
  const [descDraft,    setDescDraft]    = useState('');
  const [comment,      setComment]      = useState('');
  const [submitting,   setSubmitting]   = useState(false);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentContent, setEditingCommentContent] = useState('');
  const [uploading,    setUploading]    = useState(false);
  const fileInputRef   = useRef(null);

  const load = useCallback(async () => {
    try {
      const d = await apiService.getTask(taskId);
      setData(d);
    } catch {
      navigate('/admin/tasks');
    } finally {
      setLoading(false);
    }
  }, [taskId, navigate]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    apiService.getTaskStaffMembers()
      .then(d => setStaffList(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, []);

  if (loading) return (
    <AdminLayout>
      <div className="td-loading"><div className="spinner" /></div>
    </AdminLayout>
  );

  if (!data) return null;

  const { task, comments, files, activity, assignees, watchers } = data;
  const isWatching  = task.is_watching;
  const currentUid  = user?.id;

  // ── Field update helpers ──────────────────────────────────────────────────
  const patch = async (fields) => {
    await apiService.updateTask(taskId, fields);
    load();
  };

  const saveTitle = async () => {
    if (titleDraft.trim() && titleDraft !== task.title) await patch({ title: titleDraft.trim() });
    setEditingTitle(false);
  };

  const saveDesc = async () => {
    if (descDraft !== task.description) await patch({ description: descDraft });
    setEditingDesc(false);
  };

  const handleStatusChange = (e) => patch({ status: e.target.value });
  const handlePriorityChange = (e) => patch({ priority: e.target.value });
  const handleTypeChange = (e) => patch({ task_type: e.target.value });
  const handleDueDateChange = (e) => patch({ due_date: e.target.value || null });
  const handleEstimateChange = (e) => patch({ estimated_hours: e.target.value || null });
  const handleActualHoursChange = (e) => patch({ actual_hours: e.target.value || null });

  const handleTagsChange = async (e) => {
    if (e.key === 'Enter') {
      const tags = e.target.value.split(',').map(t => t.trim()).filter(Boolean);
      await patch({ tags });
    }
  };

  // ── Assignees ─────────────────────────────────────────────────────────────
  const toggleAssignee = async (staffId) => {
    const currentIds = assignees.map(a => a.staff_id);
    const newIds = currentIds.includes(staffId)
      ? currentIds.filter(id => id !== staffId)
      : [...currentIds, staffId];
    await apiService.updateTaskAssignees(taskId, newIds);
    load();
  };

  // ── Comments ──────────────────────────────────────────────────────────────
  const submitComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    setSubmitting(true);
    try {
      await apiService.addTaskComment(taskId, comment.trim());
      setComment('');
      load();
    } finally {
      setSubmitting(false);
    }
  };

  const saveEditComment = async (commentId) => {
    if (!editingCommentContent.trim()) return;
    await apiService.editTaskComment(taskId, commentId, editingCommentContent.trim());
    setEditingCommentId(null);
    load();
  };

  const deleteComment = async (commentId) => {
    if (!confirm('Delete this comment?')) return;
    await apiService.deleteTaskComment(taskId, commentId);
    load();
  };

  // ── Files ─────────────────────────────────────────────────────────────────
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await apiService.uploadTaskFile(taskId, file);
      load();
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const deleteFile = async (fileId) => {
    if (!confirm('Delete this attachment?')) return;
    await apiService.deleteTaskFile(taskId, fileId);
    load();
  };

  // ── Watch ─────────────────────────────────────────────────────────────────
  const toggleWatch = async () => {
    await apiService.toggleTaskWatch(taskId, !isWatching);
    load();
  };

  // ── Delete task ───────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!confirm(`Delete task TASK-${task.task_number}? This cannot be undone.`)) return;
    await apiService.deleteTask(taskId);
    navigate('/admin/tasks');
  };

  const statusMeta = statusMap[task.status] || statusMap.backlog;
  const priMeta    = priMap[task.priority]  || priMap.medium;
  const typeMeta   = typeMap[task.task_type] || typeMap.task;

  return (
    <AdminLayout>
      <div className="td-page">
        {/* Back */}
        <button className="td-back" onClick={() => navigate('/admin/tasks')}>
          <ArrowLeft size={16} /> All Tasks
        </button>

        <div className="td-layout">
          {/* ── Left: main content ── */}
          <div className="td-main">
            {/* Title */}
            <div className="td-title-row">
              {editingTitle ? (
                <div className="td-title-edit">
                  <input
                    autoFocus
                    value={titleDraft}
                    onChange={e => setTitleDraft(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') setEditingTitle(false); }}
                    className="td-title-input"
                  />
                  <button className="icon-btn green" onClick={saveTitle}><Check size={14} /></button>
                  <button className="icon-btn" onClick={() => setEditingTitle(false)}><X size={14} /></button>
                </div>
              ) : (
                <div className="td-title-view">
                  <h1 className="td-title">{task.title}</h1>
                  <button className="icon-btn" onClick={() => { setTitleDraft(task.title); setEditingTitle(true); }}>
                    <Edit2 size={14} />
                  </button>
                </div>
              )}
            </div>

            <div className="td-task-number">TASK-{task.task_number}</div>

            {/* Description */}
            <section className="td-section">
              <div className="td-section-header">
                <h3>Description</h3>
                {!editingDesc && (
                  <button className="icon-btn" onClick={() => { setDescDraft(task.description || ''); setEditingDesc(true); }}>
                    <Edit2 size={14} />
                  </button>
                )}
              </div>
              {editingDesc ? (
                <div>
                  <textarea
                    autoFocus
                    className="td-desc-textarea"
                    rows={8}
                    value={descDraft}
                    onChange={e => setDescDraft(e.target.value)}
                    placeholder="Add a detailed description, steps to reproduce, acceptance criteria…"
                  />
                  <div className="td-desc-actions">
                    <button className="btn-primary-sm" onClick={saveDesc}>Save</button>
                    <button className="btn-ghost-sm" onClick={() => setEditingDesc(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="td-desc">
                  {task.description
                    ? task.description.split('\n').map((line, i) => <p key={i}>{line}</p>)
                    : <span className="td-empty">No description yet. Click the pencil to add one.</span>}
                </div>
              )}
            </section>

            {/* Attachments */}
            <section className="td-section">
              <div className="td-section-header">
                <h3><Paperclip size={15} /> Attachments ({files.length})</h3>
                <button className="btn-ghost-sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  <Upload size={13} /> {uploading ? 'Uploading…' : 'Add file'}
                </button>
                <input ref={fileInputRef} type="file" hidden onChange={handleFileUpload} />
              </div>
              {files.length === 0 ? (
                <p className="td-empty">No attachments yet.</p>
              ) : (
                <div className="td-files">
                  {files.map(f => (
                    <div key={f.id} className="td-file">
                      <div className="td-file-icon"><FileText size={18} /></div>
                      <div className="td-file-info">
                        <div className="td-file-name">{f.original_name}</div>
                        <div className="td-file-meta">{fileSize(f.file_size)} · {f.uploader_name} · {formatDate(f.created_at)}</div>
                      </div>
                      <div className="td-file-actions">
                        <a
                          href={apiService.getTaskFileDownloadUrl(taskId, f.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="icon-btn"
                        >
                          <Download size={14} />
                        </a>
                        <button className="icon-btn red" onClick={() => deleteFile(f.id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Comments */}
            <section className="td-section">
              <div className="td-section-header">
                <h3><MessageSquare size={15} /> Comments ({comments.length})</h3>
              </div>

              <div className="td-comments">
                {comments.map(c => (
                  <div key={c.id} className="td-comment">
                    <div className="td-comment-avatar">{c.author_name?.[0]?.toUpperCase() || '?'}</div>
                    <div className="td-comment-body">
                      <div className="td-comment-header">
                        <span className="td-comment-author">{c.author_name}</span>
                        <span className="td-comment-time">{formatTime(c.created_at)}</span>
                        {c.edited_at && <span className="td-comment-edited">(edited)</span>}
                        {c.author_id === currentUid && (
                          <div className="td-comment-actions">
                            <button className="icon-btn" onClick={() => {
                              setEditingCommentId(c.id);
                              setEditingCommentContent(c.content);
                            }}>
                              <Edit2 size={12} />
                            </button>
                            <button className="icon-btn red" onClick={() => deleteComment(c.id)}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                      {editingCommentId === c.id ? (
                        <div>
                          <textarea
                            autoFocus
                            className="td-comment-edit-textarea"
                            rows={3}
                            value={editingCommentContent}
                            onChange={e => setEditingCommentContent(e.target.value)}
                          />
                          <div className="td-desc-actions">
                            <button className="btn-primary-sm" onClick={() => saveEditComment(c.id)}>Save</button>
                            <button className="btn-ghost-sm" onClick={() => setEditingCommentId(null)}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <div className="td-comment-content">
                          {c.content.split('\n').map((line, i) => <p key={i}>{line}</p>)}
                        </div>
                      )}
                      {Array.isArray(c.files) && c.files.length > 0 && (
                        <div className="td-comment-files">
                          {c.files.map(f => (
                            <a key={f.id} href={apiService.getTaskFileDownloadUrl(taskId, f.id)}
                              target="_blank" rel="noopener noreferrer" className="td-comment-file">
                              <Paperclip size={11} /> {f.original_name}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Add comment */}
              <form onSubmit={submitComment} className="td-add-comment">
                <div className="td-add-comment-avatar">{user?.firstName?.[0]?.toUpperCase() || '?'}</div>
                <div className="td-add-comment-input-wrap">
                  <textarea
                    rows={3}
                    className="td-add-comment-textarea"
                    placeholder="Add a comment, opinion, or update…"
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                  />
                  <div className="td-add-comment-actions">
                    <button type="submit" className="btn-primary-sm" disabled={submitting || !comment.trim()}>
                      {submitting ? 'Posting…' : 'Post comment'}
                    </button>
                  </div>
                </div>
              </form>
            </section>

            {/* Activity log */}
            <section className="td-section">
              <div className="td-section-header">
                <h3>Activity Log ({activity.length})</h3>
              </div>
              <div className="td-activity">
                {activity.map(a => (
                  <div key={a.id} className="td-activity-item">
                    <div className="td-activity-dot" />
                    <div className="td-activity-content">
                      <span className="td-activity-actor">{a.actor_name}</span>
                      <span className="td-activity-action">{formatAction(a)}</span>
                      <span className="td-activity-time">{formatTime(a.created_at)}</span>
                    </div>
                  </div>
                ))}
                {activity.length === 0 && <p className="td-empty">No activity yet.</p>}
              </div>
            </section>
          </div>

          {/* ── Right: sidebar ── */}
          <aside className="td-sidebar">
            {/* Actions */}
            <div className="td-sidebar-actions">
              <button className={`td-watch-btn ${isWatching ? 'watching' : ''}`} onClick={toggleWatch}>
                {isWatching ? <><BellOff size={14} /> Unwatch</> : <><Bell size={14} /> Watch</>}
              </button>
              <button className="td-delete-btn" onClick={handleDelete}>
                <Trash2 size={14} />
              </button>
            </div>

            {/* Status */}
            <div className="td-sidebar-field">
              <label>Status</label>
              <select value={task.status} onChange={handleStatusChange} className={`td-select status-${statusMeta.color}`}>
                {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>

            {/* Priority */}
            <div className="td-sidebar-field">
              <label>Priority</label>
              <select value={task.priority} onChange={handlePriorityChange} className={`td-select pri-${priMeta.color}`}>
                {PRIORITY_OPTIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>

            {/* Type */}
            <div className="td-sidebar-field">
              <label>Type</label>
              <select value={task.task_type} onChange={handleTypeChange} className="td-select">
                {TYPE_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            {/* Due date */}
            <div className="td-sidebar-field">
              <label><Clock size={12} /> Due Date</label>
              <input
                type="date"
                className="td-input"
                value={task.due_date ? task.due_date.split('T')[0] : ''}
                onChange={handleDueDateChange}
              />
            </div>

            {/* Hours */}
            <div className="td-sidebar-field">
              <label>Estimated hours</label>
              <input type="number" min="0" step="0.5" className="td-input"
                defaultValue={task.estimated_hours || ''} onBlur={handleEstimateChange} />
            </div>

            <div className="td-sidebar-field">
              <label>Actual hours</label>
              <input type="number" min="0" step="0.5" className="td-input"
                defaultValue={task.actual_hours || ''} onBlur={handleActualHoursChange} />
            </div>

            {/* Tags */}
            <div className="td-sidebar-field">
              <label><Tag size={12} /> Tags</label>
              <div className="td-tags">
                {(task.tags || []).map(tag => (
                  <span key={tag} className="td-tag">{tag}</span>
                ))}
              </div>
              <input
                className="td-input"
                placeholder="tag1, tag2 + Enter to save"
                defaultValue={(task.tags || []).join(', ')}
                onKeyDown={handleTagsChange}
              />
            </div>

            {/* Reporter */}
            <div className="td-sidebar-field">
              <label>Reporter</label>
              <div className="td-person">
                <div className="avatar-sm-sidebar">{task.reporter_name?.[0]?.toUpperCase() || '?'}</div>
                <span>{task.reporter_name || 'Unknown'}</span>
              </div>
            </div>

            {/* Assignees */}
            <div className="td-sidebar-field">
              <label><Users size={12} /> Assignees</label>
              <div className="td-assignees">
                {assignees.map(a => (
                  <div key={a.staff_id} className="td-person">
                    <div className="avatar-sm-sidebar indigo">{a.name?.[0]?.toUpperCase()}</div>
                    <span>{a.name}</span>
                    <button className="icon-btn red small" onClick={() => toggleAssignee(a.staff_id)}>
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
              <select className="td-input" onChange={e => { if (e.target.value) toggleAssignee(e.target.value); e.target.value = ''; }}>
                <option value="">+ Add assignee</option>
                {staffList
                  .filter(s => !assignees.find(a => a.staff_id === s.customer_id))
                  .map(s => (
                    <option key={s.customer_id} value={s.customer_id}>
                      {s.first_name} {s.last_name} ({s.role})
                    </option>
                  ))}
              </select>
            </div>

            {/* Watchers */}
            <div className="td-sidebar-field">
              <label><Bell size={12} /> Watching ({watchers.length})</label>
              <div className="td-watchers">
                {watchers.map(w => (
                  <div key={w.staff_id} className="td-person small">
                    <div className="avatar-xs">{w.name?.[0]?.toUpperCase()}</div>
                    <span>{w.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Created */}
            <div className="td-sidebar-field">
              <label>Created</label>
              <span className="td-meta-text">{formatTime(task.created_at)}</span>
            </div>
            <div className="td-sidebar-field">
              <label>Updated</label>
              <span className="td-meta-text">{formatTime(task.updated_at)}</span>
            </div>
          </aside>
        </div>
      </div>
    </AdminLayout>
  );
}

function formatAction(a) {
  const map = {
    'created':             'created this task',
    'changed_status':      `changed status from "${a.old_value}" → "${a.new_value}"`,
    'changed_priority':    `changed priority from "${a.old_value}" → "${a.new_value}"`,
    'changed_task_type':   `changed type from "${a.old_value}" → "${a.new_value}"`,
    'changed_title':       `renamed task`,
    'changed_description': `updated description`,
    'changed_due_date':    `set due date to ${a.new_value || 'none'}`,
    'changed_tags':        `updated tags`,
    'changed_estimated_hours': `set estimate to ${a.new_value}h`,
    'changed_actual_hours':    `logged ${a.new_value}h actual`,
    'comment_added':       'added a comment',
    'assignee_added':      `assigned a team member`,
    'assignee_removed':    `unassigned a team member`,
    'file_uploaded':       `attached "${a.new_value}"`,
  };
  return map[a.action] || a.action;
}
