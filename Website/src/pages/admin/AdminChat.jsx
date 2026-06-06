import { useEffect, useRef, useState } from 'react';
import {
  MessageCircle, Send, CheckCircle2, Loader2, ArrowLeft
} from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { useChat } from '../../contexts/ChatContext';
import apiService from '../../services/apiService';
import './AdminChat.css';

const STATUS_COLORS = { waiting: '#f59e0b', active: '#10b981', closed: '#94a3b8' };
const STATUS_LABELS = { waiting: 'Waiting', active: 'Active', closed: 'Closed' };

const ConversationItem = ({ conv, isActive, onSelect }) => {
  const time = new Date(conv.updated_at || conv.created_at).toLocaleTimeString([], {
    hour: '2-digit', minute: '2-digit',
  });
  return (
    <button
      className={`admin-chat-conv-item ${isActive ? 'active' : ''}`}
      onClick={() => onSelect(conv)}
    >
      <div className="admin-chat-conv-avatar">
        {conv.visitor_name?.[0]?.toUpperCase() || '?'}
      </div>
      <div className="admin-chat-conv-body">
        <div className="admin-chat-conv-name">{conv.visitor_name}</div>
        <div className="admin-chat-conv-email">{conv.visitor_email}</div>
        {conv.last_message && (
          <div className="admin-chat-conv-preview">{conv.last_message}</div>
        )}
      </div>
      <div className="admin-chat-conv-meta">
        <span
          className="admin-chat-badge"
          style={{ background: `${STATUS_COLORS[conv.status]}20`, color: STATUS_COLORS[conv.status] }}
        >
          {STATUS_LABELS[conv.status]}
        </span>
        <span className="admin-chat-conv-time">{time}</span>
      </div>
    </button>
  );
};

const TypingIndicator = ({ name }) => (
  <div className="admin-chat-bubble-row theirs">
    <div className="admin-chat-avatar">{name?.[0]?.toUpperCase()}</div>
    <div className="admin-chat-bubble theirs admin-chat-typing">
      <span /><span /><span />
    </div>
  </div>
);

const AdminChatPane = ({ conv, onBack }) => {
  const { convMessages, convTyping, sendStaffMessage, staffSendTyping, closeConversation, joinConversation } = useChat();
  const [text, setText] = useState('');
  const typingTimer = useRef(null);
  const isTypingRef = useRef(false);
  const bottomRef = useRef(null);

  const messages = convMessages[conv.id] || [];
  const typingName = convTyping[conv.id];
  const isClosed = conv.status === 'closed';

  useEffect(() => {
    joinConversation(conv.id);
  }, [conv.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingName]);

  const handleSend = () => {
    if (!text.trim() || isClosed) return;
    sendStaffMessage(conv.id, text);
    setText('');
    staffSendTyping(conv.id, false);
    isTypingRef.current = false;
    clearTimeout(typingTimer.current);
  };

  const handleChange = (e) => {
    setText(e.target.value);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      staffSendTyping(conv.id, true);
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      isTypingRef.current = false;
      staffSendTyping(conv.id, false);
    }, 1500);
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="admin-chat-pane">
      {/* Pane header */}
      <div className="admin-chat-pane-header">
        <div className="admin-chat-pane-user">
          <button className="admin-chat-back-btn" onClick={onBack} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
          <div className="admin-chat-pane-avatar">
            {conv.visitor_name?.[0]?.toUpperCase()}
          </div>
          <div>
            <div className="admin-chat-pane-name">{conv.visitor_name}</div>
            <div className="admin-chat-pane-email">{conv.visitor_email}</div>
          </div>
        </div>
        <div className="admin-chat-pane-actions">
          <span
            className="admin-chat-badge"
            style={{ background: `${STATUS_COLORS[conv.status]}20`, color: STATUS_COLORS[conv.status] }}
          >
            {STATUS_LABELS[conv.status]}
          </span>
          {!isClosed && (
            <button
              className="admin-chat-close-btn"
              onClick={() => closeConversation(conv.id)}
              title="Close conversation"
            >
              <CheckCircle2 size={16} /> Close
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="admin-chat-messages">
        {messages.length === 0 && (
          <div className="admin-chat-empty-state">No messages yet</div>
        )}
        {messages.map(msg => {
          const isMine = msg.sender_type === 'staff';
          return (
            <div key={msg.id} className={`admin-chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}>
              {!isMine && (
                <div className="admin-chat-avatar">{conv.visitor_name?.[0]?.toUpperCase()}</div>
              )}
              <div className={`admin-chat-bubble ${isMine ? 'mine' : 'theirs'}`}>
                {msg.content}
                <span className="admin-chat-time">
                  {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          );
        })}
        {typingName && <TypingIndicator name={typingName} />}
        {isClosed && (
          <div className="admin-chat-system-msg">Conversation closed</div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="admin-chat-input-bar">
        <textarea
          className="admin-chat-textarea"
          placeholder={isClosed ? 'Conversation closed' : 'Reply to visitor…'}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKey}
          rows={1}
          disabled={isClosed}
        />
        <button
          className="admin-chat-send-btn"
          onClick={handleSend}
          disabled={!text.trim() || isClosed}
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
};

// ── Page ──────────────────────────────────────────────────────────────────────

const AdminChat = () => {
  const { conversations, setConversations, activeConvId, joinConversation, leaveConversation } = useChat();
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    const load = async () => {
      try {
        const params = filter !== 'all' ? { status: filter } : {};
        const data = await apiService.getChatConversations(params);
        setConversations(data.conversations || []);
      } catch (err) {
        console.error('Failed to load conversations:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [filter, setConversations]);

  const activeConv = conversations.find(c => c.id === activeConvId);
  const filtered = filter === 'all'
    ? conversations
    : conversations.filter(c => c.status === filter);

  const waitingCount = conversations.filter(c => c.status === 'waiting').length;

  return (
    <AdminLayout>
      <div className={`admin-chat-root ${activeConvId ? 'pane-open' : ''}`}>
        {/* Sidebar */}
        <aside className="admin-chat-sidebar">
          <div className="admin-chat-sidebar-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MessageCircle size={20} color="#6366f1" />
              <span className="admin-chat-sidebar-title">Live Chat</span>
              {waitingCount > 0 && (
                <span className="admin-chat-waiting-badge">{waitingCount}</span>
              )}
            </div>
            <div className="admin-chat-filter-tabs">
              {['all', 'waiting', 'active', 'closed'].map(f => (
                <button
                  key={f}
                  className={`admin-chat-filter-tab ${filter === f ? 'active' : ''}`}
                  onClick={() => setFilter(f)}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-chat-conv-list">
            {loading && (
              <div className="admin-chat-loading">
                <Loader2 size={20} className="spin" /> Loading…
              </div>
            )}
            {!loading && filtered.length === 0 && (
              <div className="admin-chat-no-convs">
                {filter === 'waiting' ? 'No visitors waiting' : 'No conversations'}
              </div>
            )}
            {filtered.map(conv => (
              <ConversationItem
                key={conv.id}
                conv={conv}
                isActive={conv.id === activeConvId}
                onSelect={c => joinConversation(c.id)}
              />
            ))}
          </div>
        </aside>

        {/* Chat pane */}
        <main className="admin-chat-main">
          {activeConv ? (
            <AdminChatPane conv={activeConv} onBack={leaveConversation} />
          ) : (
            <div className="admin-chat-placeholder">
              <MessageCircle size={48} color="#e2e8f0" />
              <p>Select a conversation to start chatting</p>
              {waitingCount > 0 && (
                <p style={{ color: '#f59e0b', fontWeight: 600 }}>
                  {waitingCount} visitor{waitingCount > 1 ? 's' : ''} waiting for support
                </p>
              )}
            </div>
          )}
        </main>
      </div>
    </AdminLayout>
  );
};

export default AdminChat;