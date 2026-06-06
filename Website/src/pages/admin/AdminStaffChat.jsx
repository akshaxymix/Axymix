import { useState, useEffect, useRef, useCallback } from 'react';
import { io as SocketIO } from 'socket.io-client';
import {
  Hash, Lock, MessageCircle, Plus, Search, Send, Pencil,
  Trash2, Users, ChevronDown, ChevronRight, X,
  Phone, Video, ArrowLeft,
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/apiService';
import { tokenStorage } from '../../utils/tokenStorage';
import { useAuth } from '../../contexts/AuthContext';
import { useCall } from '../../contexts/CallContext';
import './AdminStaffChat.css';

const SOCKET_URL = import.meta.env.VITE_API_URL || '';

const formatTime = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const now  = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const formatFull = (d) => d ? new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export default function AdminStaffChat() {
  const { user } = useAuth();
  const { startCall, registerSocket } = useCall();
  const [channels,          setChannels]         = useState([]);
  const [availableChannels, setAvailableChannels] = useState([]);
  const [staffList,         setStaffList]         = useState([]);
  const [activeChannelId,   setActiveChannelId]  = useState(null);
  const [messages,          setMessages]          = useState([]);
  const [channelInfo,       setChannelInfo]       = useState(null);
  const [input,             setInput]             = useState('');
  const [sending,           setSending]           = useState(false);
  const [loadingMsgs,       setLoadingMsgs]       = useState(false);
  const [loadingMore,       setLoadingMore]       = useState(false);
  const [hasMore,           setHasMore]           = useState(false);
  const [typingUsers,       setTypingUsers]       = useState({}); // { staffId: staffName }
  const [editingMsgId,      setEditingMsgId]      = useState(null);
  const [editContent,       setEditContent]       = useState('');
  const [showNewChannel,    setShowNewChannel]    = useState(false);
  const [showDM,            setShowDM]            = useState(false);
  const [showJoin,          setShowJoin]          = useState(false);
  const [newChannelForm,    setNewChannelForm]    = useState({ name: '', description: '', channel_type: 'public' });
  const [search,            setSearch]            = useState('');
  const [dmTarget,          setDmTarget]          = useState('');
  const [dmSection,         setDmSection]         = useState(true);
  const [channelSection,    setChannelSection]    = useState(true);
  const [onlineStaff,       setOnlineStaff]       = useState(new Set());

  const socketRef          = useRef(null);
  const messagesEndRef     = useRef(null);
  const messagesContainerRef = useRef(null);
  const typingTimer        = useRef(null);
  const loadingMoreRef     = useRef(false);
  const hasMoreRef         = useRef(false);

  // ── Socket setup ──────────────────────────────────────────────────────────
  useEffect(() => {
    const token = tokenStorage.getAccessToken();
    if (!token) return;

    const socket = SocketIO(`${SOCKET_URL}/staff-chat`, {
      auth: { jwt: token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => console.log('[staff-chat] socket connected'));
    socket.on('connect_error', (err) => console.error('[staff-chat] socket error:', err.message));

    socket.on('staff_message', (msg) => {
      setMessages(prev => {
        if (prev.find(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      // Update last_message + unread for sidebar
      setChannels(prev => prev.map(ch => {
        if (ch.id !== msg.channel_id) return ch;
        const isActive = ch.id === activeChannelIdRef.current;
        return {
          ...ch,
          last_message: { content: msg.content, sender_name: msg.sender_name, created_at: msg.created_at },
          unread_count: isActive ? 0 : parseInt(ch.unread_count || 0) + 1,
        };
      }));
    });

    socket.on('staff_message_edited', (msg) => {
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, content: msg.content, edited_at: msg.edited_at } : m));
    });

    socket.on('staff_message_deleted', ({ messageId }) => {
      setMessages(prev => prev.filter(m => m.id !== messageId));
    });

    socket.on('staff_online_list', ({ staffIds }) => {
      setOnlineStaff(new Set(staffIds));
    });

    socket.on('staff_online', ({ staffId }) => {
      setOnlineStaff(prev => new Set([...prev, staffId]));
    });

    socket.on('staff_offline', ({ staffId }) => {
      setOnlineStaff(prev => { const next = new Set(prev); next.delete(staffId); return next; });
    });

    socket.on('staff_typing_status', ({ channelId, staffId, staffName, isTyping }) => {
      if (channelId !== activeChannelIdRef.current) return;
      setTypingUsers(prev => {
        const next = { ...prev };
        if (isTyping) next[staffId] = staffName;
        else delete next[staffId];
        return next;
      });
    });

    socketRef.current = socket;
    registerSocket(socket);
    return () => socket.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep a ref to activeChannelId so socket handlers see the latest value
  const activeChannelIdRef = useRef(null);
  useEffect(() => { activeChannelIdRef.current = activeChannelId; }, [activeChannelId]);

  // Resolve the other person's name for a DM channel
  const getDmName = useCallback((ch) => {
    if (!ch?.name) return 'Direct Message';
    const parts = ch.name.split(':');
    if (parts.length !== 3) return ch.targetName || 'Direct Message';
    const otherId = parts[1] === user?.id ? parts[2] : parts[1];
    const other = staffList.find(s => s.customer_id === otherId);
    return other ? `${other.first_name} ${other.last_name}`.trim() : 'Direct Message';
  }, [user?.id, staffList]);

  // Resolve the other person as a { id, name } object for startCall
  const getDmStaff = useCallback((ch) => {
    if (!ch?.name) return null;
    const parts = ch.name.split(':');
    if (parts.length !== 3) return null;
    const otherId = parts[1] === user?.id ? parts[2] : parts[1];
    const other = staffList.find(s => s.customer_id === otherId);
    const name = other ? `${other.first_name} ${other.last_name}`.trim() : 'Staff';
    return { id: otherId, name };
  }, [user?.id, staffList]);

  // ── Load channels ─────────────────────────────────────────────────────────
  const loadChannels = useCallback(async () => {
    try {
      const data = await apiService.getStaffChannels();
      setChannels(data.myChannels || []);
      setAvailableChannels(data.availableChannels || []);
    } catch {}
  }, []);

  useEffect(() => { loadChannels(); }, [loadChannels]);

  useEffect(() => {
    apiService.getTaskStaffMembers()
      .then(d => { setStaffList(Array.isArray(d) ? d : []); })
      .catch(() => {});
  }, []);

  // ── Load messages when channel changes ────────────────────────────────────
  useEffect(() => {
    if (!activeChannelId) return;
    setMessages([]);
    setTypingUsers({});
    setLoadingMsgs(true);
    setHasMore(false);
    hasMoreRef.current = false;

    Promise.all([
      apiService.getStaffMessages(activeChannelId),
      apiService.getStaffChannel(activeChannelId),
      apiService.markStaffChannelRead(activeChannelId),
    ])
      .then(([msgs, info]) => {
        const arr = Array.isArray(msgs) ? msgs : [];
        setMessages(arr);
        setChannelInfo(info);
        const more = arr.length === 50;
        setHasMore(more);
        hasMoreRef.current = more;
        setChannels(prev => prev.map(ch => ch.id === activeChannelId ? { ...ch, unread_count: 0 } : ch));
      })
      .catch(() => {})
      .finally(() => setLoadingMsgs(false));
  }, [activeChannelId]);

  // Scroll to bottom only when a new message arrives at the bottom (not when loading older ones)
  const isLoadingMoreRef = useRef(false);
  useEffect(() => {
    if (isLoadingMoreRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Load older messages on scroll-up ──────────────────────────────────────
  const loadOlderMessages = useCallback(async () => {
    if (!activeChannelId || loadingMoreRef.current || !hasMoreRef.current) return;
    loadingMoreRef.current = true;
    isLoadingMoreRef.current = true;
    setLoadingMore(true);

    // Capture oldest message before state update
    const container = messagesContainerRef.current;
    const prevHeight = container?.scrollHeight ?? 0;

    setMessages(prev => {
      const oldest = prev[0];
      if (!oldest) {
        loadingMoreRef.current = false;
        isLoadingMoreRef.current = false;
        setLoadingMore(false);
        return prev;
      }
      apiService.getStaffMessages(activeChannelId, oldest.created_at)
        .then(older => {
          const arr = Array.isArray(older) ? older : [];
          if (arr.length === 0) {
            setHasMore(false);
            hasMoreRef.current = false;
            return;
          }
          setMessages(current => {
            const existingIds = new Set(current.map(m => m.id));
            const fresh = arr.filter(m => !existingIds.has(m.id));
            return [...fresh, ...current];
          });
          const more = arr.length === 50;
          setHasMore(more);
          hasMoreRef.current = more;
          // Restore scroll position after prepend
          requestAnimationFrame(() => {
            if (container) {
              container.scrollTop = container.scrollHeight - prevHeight;
            }
            isLoadingMoreRef.current = false;
          });
        })
        .catch(() => { isLoadingMoreRef.current = false; })
        .finally(() => {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        });
      return prev; // real update happens inside the .then()
    });
  }, [activeChannelId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const onScroll = () => { if (container.scrollTop < 120) loadOlderMessages(); };
    container.addEventListener('scroll', onScroll);
    return () => container.removeEventListener('scroll', onScroll);
  }, [loadOlderMessages]);

  // ── Send message ──────────────────────────────────────────────────────────
  const sendMessage = (e) => {
    e.preventDefault();
    if (!input.trim() || !activeChannelId || !socketRef.current) return;
    setSending(true);
    socketRef.current.emit('staff_send_message', { channelId: activeChannelId, content: input.trim() });
    setInput('');
    setSending(false);
    // Stop typing
    socketRef.current.emit('staff_typing', { channelId: activeChannelId, isTyping: false });
  };

  // ── Typing indicator ──────────────────────────────────────────────────────
  const handleInput = (e) => {
    setInput(e.target.value);
    if (!socketRef.current || !activeChannelId) return;
    socketRef.current.emit('staff_typing', { channelId: activeChannelId, isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socketRef.current?.emit('staff_typing', { channelId: activeChannelId, isTyping: false });
    }, 2000);
  };

  // ── Edit / delete message ─────────────────────────────────────────────────
  const saveEdit = () => {
    if (!editContent.trim() || !socketRef.current) return;
    socketRef.current.emit('staff_edit_message', { messageId: editingMsgId, content: editContent.trim() });
    setEditingMsgId(null);
  };

  const deleteMessage = (msgId) => {
    if (!confirm('Delete this message?') || !socketRef.current) return;
    socketRef.current.emit('staff_delete_message', { messageId: msgId });
  };

  // ── Join channel ──────────────────────────────────────────────────────────
  const joinChannel = async (channelId) => {
    try {
      await apiService.joinStaffChannel(channelId);
      socketRef.current?.emit('staff_join_channel', { channelId });
      await loadChannels();
      setActiveChannelId(channelId);
      setShowJoin(false);
    } catch {}
  };

  // ── Create channel ────────────────────────────────────────────────────────
  const createChannel = async (e) => {
    e.preventDefault();
    try {
      const ch = await apiService.createStaffChannel(newChannelForm);
      socketRef.current?.emit('staff_join_channel', { channelId: ch.id });
      await loadChannels();
      setActiveChannelId(ch.id);
      setShowNewChannel(false);
      setNewChannelForm({ name: '', description: '', channel_type: 'public' });
    } catch {}
  };

  // ── DM ────────────────────────────────────────────────────────────────────
  const startDm = async () => {
    if (!dmTarget) return;
    try {
      const ch = await apiService.getOrCreateDm(dmTarget);
      socketRef.current?.emit('staff_join_channel', { channelId: ch.id });
      await loadChannels();
      setActiveChannelId(ch.id);
      setShowDM(false);
      setDmTarget('');
    } catch {}
  };

  // ── Channel groups ────────────────────────────────────────────────────────
  const publicChannels = channels.filter(c => c.channel_type === 'public');
  const privateChannels = channels.filter(c => c.channel_type === 'private');
  const dmChannels = channels.filter(c => c.channel_type === 'direct');

  const filteredPublic = search
    ? publicChannels.filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
    : publicChannels;

  const activeChannel = channels.find(c => c.id === activeChannelId);
  const typingList = Object.values(typingUsers);

  return (
    <AdminLayout>
      <div className={`sc-page${activeChannelId ? ' has-active' : ''}`}>
        {/* ── Sidebar ── */}
        <aside className="sc-sidebar">
          <div className="sc-sidebar-header">
            <span className="sc-sidebar-title">Team Chat</span>
            <button className="sc-icon-btn" onClick={() => setShowNewChannel(true)} title="New channel">
              <Plus size={15} />
            </button>
          </div>

          <div className="sc-search">
            <Search size={13} />
            <input placeholder="Search channels…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          <div className="sc-sidebar-nav">
            {/* Public channels */}
            <div className="sc-section">
              <button className="sc-section-header" onClick={() => setChannelSection(p => !p)}>
                {channelSection ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span>Channels</span>
              </button>
              {channelSection && (
                <div className="sc-channel-list">
                  {filteredPublic.map(ch => (
                    <ChannelItem key={ch.id} ch={ch} active={activeChannelId === ch.id} onClick={() => setActiveChannelId(ch.id)} />
                  ))}
                  {privateChannels.map(ch => (
                    <ChannelItem key={ch.id} ch={ch} active={activeChannelId === ch.id} onClick={() => setActiveChannelId(ch.id)} private />
                  ))}
                  <button className="sc-add-item" onClick={() => setShowJoin(true)}>
                    <Plus size={13} /> Browse channels
                  </button>
                </div>
              )}
            </div>

            {/* DMs */}
            <div className="sc-section">
              <button className="sc-section-header" onClick={() => setDmSection(p => !p)}>
                {dmSection ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span>Direct Messages</span>
              </button>
              {dmSection && (
                <div className="sc-channel-list">
                  {dmChannels.map(ch => {
                    const displayName = getDmName(ch);
                    const dmStaff = getDmStaff(ch);
                    const isOnline = dmStaff ? onlineStaff.has(dmStaff.id) : false;
                    return (
                      <div
                        key={ch.id}
                        className={`sc-channel-item ${activeChannelId === ch.id ? 'active' : ''}`}
                        onClick={() => setActiveChannelId(ch.id)}
                      >
                        <div className="sc-dm-avatar-wrap">
                          <div className="sc-dm-avatar">{displayName[0]?.toUpperCase()}</div>
                          <span className={`sc-presence-dot ${isOnline ? 'online' : 'offline'}`} />
                        </div>
                        <span className="sc-channel-name">{displayName}</span>
                        {parseInt(ch.unread_count) > 0 && (
                          <span className="sc-unread">{ch.unread_count}</span>
                        )}
                      </div>
                    );
                  })}
                  <button className="sc-add-item" onClick={() => setShowDM(true)}>
                    <Plus size={13} /> New message
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* ── Main chat pane ── */}
        <div className="sc-main">
          {!activeChannelId ? (
            <div className="sc-welcome">
              <MessageCircle size={48} />
              <h2>Staff Chat</h2>
              <p>Select a channel or direct message to get started.</p>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="sc-chat-header">
                <button className="sc-back-btn" onClick={() => setActiveChannelId(null)} aria-label="Back">
                  <ArrowLeft size={20} />
                </button>
                <div className="sc-chat-header-left">
                  {activeChannel?.channel_type === 'direct' ? (
                    (() => {
                      const dmS = getDmStaff(activeChannel);
                      const online = dmS ? onlineStaff.has(dmS.id) : false;
                      return (
                        <div className="sc-header-icon-badge">
                          <MessageCircle size={18} className="sc-header-icon" />
                          <span className={`sc-header-badge-dot ${online ? 'online' : 'offline'}`} />
                        </div>
                      );
                    })()
                  ) : activeChannel?.channel_type === 'private'
                    ? <Lock size={18} className="sc-header-icon" />
                    : <Hash size={18} className="sc-header-icon" />
                  }
                  <div>
                    <div className="sc-chat-name">
                      {activeChannel?.channel_type === 'direct'
                        ? getDmName(activeChannel)
                        : activeChannel?.name}
                    </div>
                    {activeChannel?.description && activeChannel?.channel_type !== 'direct' && (
                      <div className="sc-chat-desc">{activeChannel.description}</div>
                    )}
                  </div>
                </div>
                <div className="sc-chat-header-right">
                  {activeChannel?.channel_type === 'direct' && (
                    <div className="sc-call-actions">
                      <button
                        className="sc-call-btn"
                        title="Audio call"
                        onClick={() => { const s = getDmStaff(activeChannel); if (s) startCall(s, 'audio'); }}
                      >
                        <Phone size={16} />
                      </button>
                      <button
                        className="sc-call-btn"
                        title="Video call"
                        onClick={() => { const s = getDmStaff(activeChannel); if (s) startCall(s, 'video'); }}
                      >
                        <Video size={16} />
                      </button>
                    </div>
                  )}
                  {channelInfo && (
                    <div className="sc-chat-members">
                      <Users size={14} />
                      <span>{channelInfo.members?.length || 0} members</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Messages */}
              <div className="sc-messages" ref={messagesContainerRef}>
                {loadingMsgs ? (
                  <div className="sc-loading"><div className="spinner" /></div>
                ) : messages.length === 0 ? (
                  <div className="sc-empty-msgs">
                    <Hash size={32} />
                    <p>No messages yet. Say hello!</p>
                  </div>
                ) : (
                  <>
                    {loadingMore && (
                      <div className="sc-load-more-indicator">
                        <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                      </div>
                    )}
                    {!hasMore && messages.length > 0 && (
                      <div className="sc-history-start">Beginning of conversation</div>
                    )}
                    {messages.map((msg, i) => {
                      const prev = messages[i - 1];
                      const dayChanged = prev
                        ? new Date(msg.created_at).toDateString() !== new Date(prev.created_at).toDateString()
                        : false;
                      const grouped = !dayChanged && prev && prev.sender_id === msg.sender_id &&
                        new Date(msg.created_at) - new Date(prev.created_at) < 5 * 60 * 1000;
                      const isOwn = msg.sender_id === user?.id;

                      return (
                        <div key={msg.id}>
                          {dayChanged && (
                            <div className="sc-date-divider">
                              <span>{new Date(msg.created_at).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
                            </div>
                          )}
                          <div className={`sc-msg ${grouped ? 'grouped' : ''}`}>
                            {!grouped && (
                              <div className="sc-msg-avatar">{msg.sender_name?.[0]?.toUpperCase()}</div>
                            )}
                            {grouped && <div className="sc-msg-avatar-spacer" />}
                            <div className="sc-msg-body">
                              {!grouped && (
                                <div className="sc-msg-header">
                                  <span className="sc-msg-author">{msg.sender_name}</span>
                                  <span className="sc-msg-time" title={formatFull(msg.created_at)}>
                                    {formatTime(msg.created_at)}
                                  </span>
                                  {msg.edited_at && <span className="sc-msg-edited">(edited)</span>}
                                </div>
                              )}
                              {editingMsgId === msg.id ? (
                                <div className="sc-msg-edit">
                                  <input
                                    autoFocus
                                    className="sc-edit-input"
                                    value={editContent}
                                    onChange={e => setEditContent(e.target.value)}
                                    onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditingMsgId(null); }}
                                  />
                                  <div className="sc-edit-actions">
                                    <button className="sc-edit-save" onClick={saveEdit}>Save</button>
                                    <button className="sc-edit-cancel" onClick={() => setEditingMsgId(null)}>Cancel</button>
                                  </div>
                                </div>
                              ) : (
                                <div className="sc-msg-content">{msg.content}</div>
                              )}
                            </div>
                            <div className="sc-msg-actions">
                              {isOwn && editingMsgId !== msg.id && (
                                <>
                                  <button className="sc-action-btn" onClick={() => { setEditingMsgId(msg.id); setEditContent(msg.content); }}>
                                    <Pencil size={12} />
                                  </button>
                                  <button className="sc-action-btn" onClick={() => deleteMessage(msg.id)}>
                                    <Trash2 size={12} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {/* Typing indicator */}
              {typingList.length > 0 && (
                <div className="sc-typing">
                  <div className="sc-typing-dots"><span /><span /><span /></div>
                  <span>{typingList.join(', ')} {typingList.length === 1 ? 'is' : 'are'} typing…</span>
                </div>
              )}

              {/* Input */}
              <form className="sc-input-bar" onSubmit={sendMessage}>
                <input
                  className="sc-input"
                  placeholder={activeChannel?.channel_type === 'direct'
                    ? `Message ${getDmName(activeChannel)}…`
                    : `Message #${activeChannel?.name || ''}…`}
                  value={input}
                  onChange={handleInput}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(e); } }}
                />
                <button type="submit" className="sc-send-btn" disabled={!input.trim() || sending}>
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* ── New Channel Modal ── */}
      {showNewChannel && (
        <div className="modal-backdrop" onClick={() => setShowNewChannel(false)}>
          <div className="modal sm" onClick={e => e.stopPropagation()}>
            <div className="modal-title-row">
              <h2>Create Channel</h2>
              <button className="sc-icon-btn" onClick={() => setShowNewChannel(false)}><X size={16} /></button>
            </div>
            <form onSubmit={createChannel} className="sc-form">
              <label>Channel name</label>
              <input
                required placeholder="e.g. engineering"
                value={newChannelForm.name}
                onChange={e => setNewChannelForm(p => ({ ...p, name: e.target.value.toLowerCase().replace(/\s+/g, '-') }))}
              />
              <label>Description</label>
              <input
                placeholder="What's this channel for?"
                value={newChannelForm.description}
                onChange={e => setNewChannelForm(p => ({ ...p, description: e.target.value }))}
              />
              <label>Type</label>
              <select value={newChannelForm.channel_type} onChange={e => setNewChannelForm(p => ({ ...p, channel_type: e.target.value }))}>
                <option value="public">Public — anyone can join</option>
                <option value="private">Private — invite only</option>
              </select>
              <div className="modal-actions">
                <button type="button" className="btn-ghost-sm" onClick={() => setShowNewChannel(false)}>Cancel</button>
                <button type="submit" className="btn-primary-sm">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Browse & Join Modal ── */}
      {showJoin && (
        <div className="modal-backdrop" onClick={() => setShowJoin(false)}>
          <div className="modal sm" onClick={e => e.stopPropagation()}>
            <div className="modal-title-row">
              <h2>Browse Channels</h2>
              <button className="sc-icon-btn" onClick={() => setShowJoin(false)}><X size={16} /></button>
            </div>
            <div className="sc-join-list">
              {availableChannels.length === 0 ? (
                <p style={{ color: '#9ca3af', fontSize: 13 }}>You've joined all available channels.</p>
              ) : availableChannels.map(ch => (
                <div key={ch.id} className="sc-join-item">
                  <div>
                    <div className="sc-join-name"><Hash size={13} /> #{ch.name}</div>
                    {ch.description && <div className="sc-join-desc">{ch.description}</div>}
                    <div className="sc-join-meta">{ch.member_count} members</div>
                  </div>
                  <button className="btn-primary-sm" onClick={() => joinChannel(ch.id)}>Join</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── New DM Modal ── */}
      {showDM && (
        <div className="modal-backdrop" onClick={() => setShowDM(false)}>
          <div className="modal sm" onClick={e => e.stopPropagation()}>
            <div className="modal-title-row">
              <h2>New Direct Message</h2>
              <button className="sc-icon-btn" onClick={() => setShowDM(false)}><X size={16} /></button>
            </div>
            <div className="sc-form">
              <label>Select team member</label>
              <select value={dmTarget} onChange={e => setDmTarget(e.target.value)}>
                <option value="">Choose a person…</option>
                {staffList.filter(s => s.customer_id !== user?.id).map(s => (
                  <option key={s.customer_id} value={s.customer_id}>
                    {s.first_name} {s.last_name} ({s.role})
                  </option>
                ))}
              </select>
              <div className="modal-actions">
                <button type="button" className="btn-ghost-sm" onClick={() => setShowDM(false)}>Cancel</button>
                <button className="btn-primary-sm" disabled={!dmTarget} onClick={startDm}>Start DM</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function ChannelItem({ ch, active, onClick, private: isPrivate }) {
  return (
    <div className={`sc-channel-item ${active ? 'active' : ''}`} onClick={onClick}>
      {isPrivate ? <Lock size={13} className="sc-ch-icon" /> : <Hash size={13} className="sc-ch-icon" />}
      <span className="sc-channel-name">{ch.name}</span>
      {parseInt(ch.unread_count) > 0 && (
        <span className="sc-unread">{ch.unread_count > 99 ? '99+' : ch.unread_count}</span>
      )}
    </div>
  );
}
