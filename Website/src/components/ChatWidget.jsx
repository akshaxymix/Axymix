import { useEffect, useRef, useState } from 'react';
import {
  MessageCircle, X, Send, Loader2, CheckCircle2, ChevronLeft
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useChat } from '../contexts/ChatContext';
import apiService from '../services/apiService';
import './ChatWidget.css';

// ── Sub-components ────────────────────────────────────────────────────────────

const EmailForm = () => {
  const { visitorName, setVisitorName, visitorEmail, setVisitorEmail, setChatStep, setDevCode } = useChat();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!visitorName.trim() || !visitorEmail.trim()) {
      return setError('Please fill in both fields.');
    }
    setLoading(true);
    try {
      const res = await apiService.requestChatOtp(visitorEmail, visitorName);
      if (res.devCode) setDevCode(res.devCode);
      setChatStep('otp_verify');
    } catch (err) {
      setError(err.message || 'Failed to send code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="chat-form" onSubmit={handleSubmit}>
      <div className="chat-welcome">
        <div className="chat-welcome-icon">💬</div>
        <p>Chat with our support team. We&apos;ll verify your email first.</p>
      </div>
      <label className="chat-label">
        Your name
        <input
          className="chat-input"
          type="text"
          placeholder="Jane Smith"
          value={visitorName}
          onChange={e => setVisitorName(e.target.value)}
          autoComplete="name"
          required
        />
      </label>
      <label className="chat-label">
        Email address
        <input
          className="chat-input"
          type="email"
          placeholder="jane@company.com"
          value={visitorEmail}
          onChange={e => setVisitorEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </label>
      {error && <p className="chat-error">{error}</p>}
      <button className="chat-btn-primary" type="submit" disabled={loading}>
        {loading ? <Loader2 size={16} className="spin" /> : null}
        {loading ? 'Sending code…' : 'Send Verification Code'}
      </button>
    </form>
  );
};

const OtpForm = () => {
  const { visitorEmail, visitorName, setChatStep, connectAsVisitor, startChat, devCode } = useChat();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    if (code.length !== 6) return setError('Enter the 6-digit code.');
    setLoading(true);
    try {
      const data = await apiService.verifyChatOtp(visitorEmail, code);
      connectAsVisitor(data.chatToken, data.name || visitorName, data.email || visitorEmail);
      setTimeout(() => startChat(), 500);
      setChatStep('chatting');
    } catch (err) {
      setError(err.message || 'Invalid or expired code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await apiService.requestChatOtp(visitorEmail, visitorName);
      setResent(true);
      setTimeout(() => setResent(false), 3000);
    } catch {
      // silent
    } finally {
      setResending(false);
    }
  };

  return (
    <form className="chat-form" onSubmit={handleVerify}>
      <button type="button" className="chat-back-btn" onClick={() => setChatStep('email_form')}>
        <ChevronLeft size={16} /> Back
      </button>
      <div className="chat-welcome">
        <CheckCircle2 size={32} color="#6366f1" />
        <p>We sent a 6-digit code to <strong>{visitorEmail}</strong></p>
      </div>

      {devCode && (
        <div className="chat-dev-hint">
          <span className="chat-dev-label">DEV MODE</span>
          Code: <strong style={{ letterSpacing: 4 }}>{devCode}</strong>
          <button type="button" className="chat-dev-fill" onClick={() => setCode(devCode)}>
            Auto-fill
          </button>
        </div>
      )}

      <label className="chat-label">
        Verification code
        <input
          className="chat-input chat-otp-input"
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
          autoFocus
          required
        />
      </label>
      {error && <p className="chat-error">{error}</p>}
      <button className="chat-btn-primary" type="submit" disabled={loading}>
        {loading ? <Loader2 size={16} className="spin" /> : null}
        {loading ? 'Verifying…' : 'Start Chat'}
      </button>
      <button type="button" className="chat-btn-ghost" onClick={handleResend} disabled={resending}>
        {resent ? '✓ Code resent!' : resending ? 'Resending…' : 'Resend code'}
      </button>
    </form>
  );
};

const ChatMessages = ({ messages, isTyping, staffJoined, conversationClosed }) => {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  return (
    <div className="chat-messages">
      {!staffJoined && (
        <div className="chat-system-msg">
          Connecting you with a support agent…
        </div>
      )}
      {messages.map(msg => {
        const isMine = msg.sender_type !== 'staff';
        return (
          <div key={msg.id} className={`chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}>
            {!isMine && <div className="chat-avatar">A</div>}
            <div className={`chat-bubble ${isMine ? 'chat-bubble-mine' : 'chat-bubble-theirs'}`}>
              {msg.content}
              <span className="chat-time">
                {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>
        );
      })}
      {isTyping && (
        <div className="chat-bubble-row theirs">
          <div className="chat-avatar">A</div>
          <div className="chat-bubble chat-bubble-theirs chat-typing-bubble">
            <span /><span /><span />
          </div>
        </div>
      )}
      {conversationClosed && (
        <div className="chat-system-msg">This conversation has been closed.</div>
      )}
      <div ref={bottomRef} />
    </div>
  );
};

const ChatInput = ({ onSend, onTyping, disabled }) => {
  const [text, setText] = useState('');
  const typingRef = useRef(false);
  const typingTimer = useRef(null);

  const handleChange = (e) => {
    setText(e.target.value);
    if (!typingRef.current) {
      typingRef.current = true;
      onTyping(true);
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingRef.current = false;
      onTyping(false);
    }, 1500);
  };

  const handleSend = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
    onTyping(false);
    typingRef.current = false;
    clearTimeout(typingTimer.current);
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-input-bar">
      <textarea
        className="chat-textarea"
        placeholder={disabled ? 'Conversation closed' : 'Type a message…'}
        value={text}
        onChange={handleChange}
        onKeyDown={handleKey}
        rows={1}
        disabled={disabled}
      />
      <button className="chat-send-btn" onClick={handleSend} disabled={!text.trim() || disabled}>
        <Send size={16} />
      </button>
    </div>
  );
};

// ── Main widget ───────────────────────────────────────────────────────────────

const ChatWidget = () => {
  const { isAuthenticated, isAxymixStaff } = useAuth();
  const {
    widgetOpen, openWidget, closeWidget,
    chatStep, setChatStep,
    messages, isTyping, staffJoined, connected, conversationClosed,
    sendMessage, sendTyping, startChat, connectAsCustomer, resetChat,
  } = useChat();

  // Staff see the admin panel instead — don't show widget
  if (isAxymixStaff) return null;

  const handleOpen = () => {
    openWidget();
    if (isAuthenticated && chatStep === 'email_form') {
      // Logged-in customer: skip OTP, connect directly
      connectAsCustomer();
      setTimeout(() => startChat(), 600);
      setChatStep('chatting');
    }
  };

  return (
    <div className="chat-widget-root">
      {widgetOpen && (
        <div className="chat-panel" role="dialog" aria-label="Support chat">
          <div className="chat-header">
            <div className="chat-header-info">
              <div className="chat-header-avatar">A</div>
              <div>
                <div className="chat-header-title">Axymix Support</div>
                <div className="chat-header-status">
                  {connected ? 'Online' : 'Click to start chat'}
                </div>
              </div>
            </div>
            <div className="chat-header-actions">
              {chatStep === 'chatting' && (
                <button className="chat-icon-btn" onClick={resetChat} title="New chat">
                  <ChevronLeft size={16} />
                </button>
              )}
              <button className="chat-icon-btn" onClick={closeWidget} title="Close">
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="chat-body">
            {chatStep === 'email_form' && <EmailForm />}
            {chatStep === 'otp_verify' && <OtpForm />}
            {chatStep === 'chatting' && (
              <>
                <ChatMessages
                  messages={messages}
                  isTyping={isTyping}
                  staffJoined={staffJoined}
                  conversationClosed={conversationClosed}
                />
                <ChatInput
                  onSend={sendMessage}
                  onTyping={sendTyping}
                  disabled={conversationClosed}
                />
              </>
            )}
          </div>
        </div>
      )}

      <button
        className={`chat-fab ${widgetOpen ? 'open' : ''}`}
        onClick={widgetOpen ? closeWidget : handleOpen}
        aria-label="Open support chat"
      >
        {widgetOpen ? <X size={24} /> : <MessageCircle size={24} />}
      </button>
    </div>
  );
};

export default ChatWidget;
