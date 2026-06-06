import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { MessageSquare, Send, AlertTriangle, Wifi, WifiOff, RefreshCw, Phone, Video, ArrowLeft } from 'lucide-react';
import LogisticsLayout from '../../components/LogisticsLayout';
import { useAuth } from '../../contexts/AuthContext';
import { tokenStorage } from '../../utils/tokenStorage';
import apiService from '../../services/apiService';
import { useCall } from '../../contexts/CallContext';
import './LogisticsDispatcher.css';

const formatTime = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

function DriverListItem({ driver, conversation, isSelected, isOnline, onSelect }) {
  const unread = Number(conversation?.unread_count ?? 0);
  const lastMsg = conversation?.last_message;
  const lastTime = conversation?.last_message_at;

  return (
    <button
      className={`disp-driver-item ${isSelected ? 'selected' : ''}`}
      onClick={() => onSelect(driver)}
    >
      <div className="disp-driver-avatar">
        {driver.first_name?.[0]}{driver.last_name?.[0]}
        <span className={`disp-online-dot ${isOnline ? 'online' : ''}`} />
      </div>
      <div className="disp-driver-info">
        <div className="disp-driver-name">{driver.first_name} {driver.last_name}</div>
        <div className="disp-driver-preview">
          {lastMsg
            ? (conversation.last_sender_type === 'dispatcher' ? '↳ ' : '') + lastMsg
            : 'No messages yet'}
        </div>
      </div>
      <div className="disp-driver-meta">
        {lastTime && <span className="disp-driver-time">{formatTime(lastTime)}</span>}
        {unread > 0 && <span className="disp-unread-badge">{unread}</span>}
      </div>
    </button>
  );
}

function MessageBubble({ msg, isOwn }) {
  return (
    <div className={`disp-bubble-row ${isOwn ? 'own' : 'theirs'}`}>
      <div className={`disp-bubble ${isOwn ? 'own' : 'theirs'}`}>
        {msg.is_emergency && (
          <div className="disp-emergency-tag">
            <AlertTriangle size={11} /> EMERGENCY
          </div>
        )}
        <div className="disp-bubble-content">{msg.content}</div>
        <div className="disp-bubble-time">{formatTime(msg.created_at)}</div>
      </div>
    </div>
  );
}

export default function LogisticsDispatcher() {
  const { startDriverCall, callState, registerSocket } = useCall();
  const [drivers, setDrivers]               = useState([]);
  const [conversations, setConversations]   = useState([]);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [messages, setMessages]             = useState([]);
  const [text, setText]                     = useState('');
  const [sending, setSending]               = useState(false);
  const [onlineDrivers, setOnlineDrivers]   = useState(new Set());
  const [loading, setLoading]               = useState(true);
  const [error, setError]                   = useState(null);
  const [showChat, setShowChat]             = useState(false);
  const { getServiceAccountId } = useAuth();
  const socketRef   = useRef(null);
  const bottomRef   = useRef(null);
  const pollRef     = useRef(null);
  const selectedRef = useRef(null);

  selectedRef.current = selectedDriver;

  // ── Socket connection for online/offline status ───────────────────────────
  useEffect(() => {
    const token = tokenStorage.getAccessToken();
    const serviceAccountId = getServiceAccountId('logistics-service');
    if (!token || !serviceAccountId) return;

    const socket = io(window.location.origin, {
      auth: { jwt: token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('dispatcher_join', { serviceAccountId });
    });

    socket.on('dispatcher_joined', ({ onlineDrivers: current }) => {
      setOnlineDrivers(new Set((current || []).map(d => d.driverId)));
    });

    socket.on('driver_online', ({ driverId }) => {
      setOnlineDrivers(prev => new Set([...prev, driverId]));
    });

    socket.on('driver_offline', ({ driverId }) => {
      setOnlineDrivers(prev => { const s = new Set(prev); s.delete(driverId); return s; });
    });

    // Real-time incoming driver message — refresh messages if that driver is open
    socket.on('driver_message', (msg) => {
      if (selectedRef.current?.id === msg.driver_id) {
        setMessages(prev => [...prev, msg]);
      }
      loadConversations();
    });

    socketRef.current = socket;
    registerSocket(socket);
    return () => { socket.disconnect(); socketRef.current = null; };
  }, [getServiceAccountId]);

  // ── Load driver list + conversation summaries ─────────────────────────────
  const loadConversations = useCallback(async () => {
    try {
      const [driversRes, convsRes] = await Promise.all([
        apiService.request('/api/logistics/drivers'),
        apiService.request('/api/dispatcher'),
      ]);
      setDrivers(driversRes.drivers || []);
      setConversations(convsRes.conversations || []);
    } catch (err) {
      console.error('Failed to load dispatcher data', err);
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Load messages for selected driver ─────────────────────────────────────
  const loadMessages = useCallback(async (driver) => {
    if (!driver) return;
    try {
      const res = await apiService.request(`/api/dispatcher/${driver.id}/messages`);
      setMessages(res.messages || []);
      apiService.request(`/api/dispatcher/${driver.id}/read`, { method: 'POST' }).catch(() => {});
    } catch (err) {
      console.error('Failed to load messages', err);
    }
  }, []);

  // ── Polling — refresh messages every 5s when a driver is selected ─────────
  useEffect(() => {
    loadConversations();

    pollRef.current = setInterval(() => {
      loadConversations();
      if (selectedRef.current) loadMessages(selectedRef.current);
    }, 5000);

    return () => clearInterval(pollRef.current);
  }, [loadConversations, loadMessages]);

  // ── Select driver ─────────────────────────────────────────────────────────
  const handleSelectDriver = (driver) => {
    setSelectedDriver(driver);
    setMessages([]);
    setShowChat(true);
    loadMessages(driver);
  };

  const handleBack = () => {
    setShowChat(false);
    setSelectedDriver(null);
  };

  // ── Scroll to bottom on new messages ──────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Send message ──────────────────────────────────────────────────────────
  const handleSend = async () => {
    const content = text.trim();
    if (!content || !selectedDriver || sending) return;
    setSending(true);
    setText('');
    try {
      const res = await apiService.request(`/api/dispatcher/${selectedDriver.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setMessages(prev => [...prev, res.message]);
      loadConversations();
    } catch (err) {
      console.error('Failed to send', err);
      setText(content);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // ── Merge drivers + conversations ─────────────────────────────────────────
  const convMap = Object.fromEntries(conversations.map(c => [c.driver_id, c]));
  const totalUnread = conversations.reduce((sum, c) => sum + Number(c.unread_count ?? 0), 0);

  return (
    <LogisticsLayout>
      <div className="disp-page-header">
        <div>
          <div className="logi-page-title">Dispatch Chat</div>
          <div className="logi-page-sub">
            {drivers.length} driver{drivers.length !== 1 ? 's' : ''}
            {totalUnread > 0 && ` · ${totalUnread} unread message${totalUnread !== 1 ? 's' : ''}`}
            · auto-refreshes every 5s
          </div>
        </div>
        <button className="logi-btn logi-btn-ghost" onClick={loadConversations}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className={`disp-layout${showChat ? ' show-chat' : ''}`}>
        {/* ── Driver list ─────────────────────────────────────────────────── */}
        <div className="disp-sidebar">
          <div className="disp-sidebar-title">
            <MessageSquare size={14} /> Drivers
          </div>
          {loading ? (
            <div className="disp-empty">Loading…</div>
          ) : error ? (
            <div className="disp-empty" style={{ color: '#dc2626' }}>Error: {error}</div>
          ) : drivers.length === 0 ? (
            <div className="disp-empty">No drivers found.<br />Seed test drivers first.</div>
          ) : (
            drivers.map(driver => (
              <DriverListItem
                key={driver.id}
                driver={driver}
                conversation={convMap[driver.id]}
                isSelected={selectedDriver?.id === driver.id}
                isOnline={onlineDrivers.has(driver.id)}
                onSelect={handleSelectDriver}
              />
            ))
          )}
        </div>

        {/* ── Conversation pane ────────────────────────────────────────────── */}
        <div className="disp-convo">
          {!selectedDriver ? (
            <div className="disp-no-selection">
              <MessageSquare size={40} color="#c4b5fd" />
              <div className="disp-no-selection-title">Select a driver to start chatting</div>
              <div className="disp-no-selection-sub">Messages you send will appear on their phone instantly.</div>
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="disp-convo-header">
                <button className="disp-back-btn" onClick={handleBack} aria-label="Back">
                  <ArrowLeft size={20} />
                </button>
                <div className="disp-convo-avatar">
                  {selectedDriver.first_name?.[0]}{selectedDriver.last_name?.[0]}
                  <span className={`disp-online-dot ${onlineDrivers.has(selectedDriver.id) ? 'online' : ''}`} />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="disp-convo-name">
                    {selectedDriver.first_name} {selectedDriver.last_name}
                  </div>
                  <div className="disp-convo-sub">
                    {selectedDriver.vehicle_info} · {selectedDriver.email}
                    {onlineDrivers.has(selectedDriver.id)
                      ? <span style={{ color: '#16a34a', marginLeft: 6 }}><Wifi size={10} /> Online</span>
                      : <span style={{ color: '#9ca3af', marginLeft: 6 }}><WifiOff size={10} /> Offline</span>
                    }
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="disp-call-btn"
                    onClick={() => startDriverCall(selectedDriver, 'audio')}
                    disabled={callState !== 'idle'}
                    title="Audio call"
                  >
                    <Phone size={16} />
                  </button>
                  <button
                    className="disp-call-btn"
                    onClick={() => startDriverCall(selectedDriver, 'video')}
                    disabled={callState !== 'idle'}
                    title="Video call"
                  >
                    <Video size={16} />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="disp-messages">
                {messages.length === 0 ? (
                  <div className="disp-empty" style={{ paddingTop: 60 }}>No messages yet. Say hello!</div>
                ) : (
                  messages.map((msg, i) => {
                    const showDate = i === 0 || formatDate(msg.created_at) !== formatDate(messages[i - 1].created_at);
                    return (
                      <div key={msg.id}>
                        {showDate && (
                          <div className="disp-date-divider">{formatDate(msg.created_at)}</div>
                        )}
                        <MessageBubble msg={msg} isOwn={msg.sender_type === 'dispatcher'} />
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <div className="disp-input-row">
                <textarea
                  className="disp-input"
                  placeholder={`Message ${selectedDriver.first_name}…`}
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  maxLength={1000}
                />
                <button
                  className="disp-send-btn"
                  onClick={handleSend}
                  disabled={!text.trim() || sending}
                >
                  {sending ? <RefreshCw size={16} className="spin" /> : <Send size={16} />}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </LogisticsLayout>
  );
}
