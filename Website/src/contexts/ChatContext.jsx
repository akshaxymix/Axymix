import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { tokenStorage } from '../utils/tokenStorage';

const ChatContext = createContext(null);

export const ChatProvider = ({ children }) => {
  const { isAuthenticated, isAxymixStaff } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  
  // Widget UI state
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [chatStep, setChatStep] = useState('email_form');
  
  // Visitor identity (for unauthenticated flow)
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [chatToken, setChatToken] = useState(null);
  
  // Chat data
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [staffJoined, setStaffJoined] = useState(false);
  const [conversationClosed, setConversationClosed] = useState(false);
  const [devCode, setDevCode] = useState(null);
  
  // Admin panel state (used only when isAxymixStaff)
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [convMessages, setConvMessages] = useState({});
  const [convTyping, setConvTyping] = useState({});

  const connectSocket = useCallback((auth) => {
    // Disconnect existing socket if any
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    const socket = io(import.meta.env.VITE_API_URL || '', {
      auth,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      console.log('✅ Socket connected with ID:', socket.id);
      setConnected(true);
    });

    socket.on('disconnect', (reason) => {
      console.log('❌ Socket disconnected:', reason);
      setConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('🔌 Socket connection error:', error.message);
      setConnected(false);
    });

    // Single message handler — admin_room events include camelCase conversationId; visitor room events do not
    socket.on('message', (data) => {
      if (data.conversationId) {
        setConvMessages(prev => ({
          ...prev,
          [data.conversationId]: [...(prev[data.conversationId] || []), data],
        }));
      } else {
        setMessages(prev => [...prev, data]);
      }
    });

    // Visitor: server confirms conversation was created
    socket.on('chat_ready', (data) => {
      setConversationId(data.conversation.id);
      setConversationClosed(false);
    });

    // Staff: full message history sent after joining a conversation
    socket.on('conversation_history', (data) => {
      setConvMessages(prev => ({
        ...prev,
        [data.conversationId]: data.messages || [],
      }));
    });

    // Typing indicators — admin_room events include conversationId; visitor room events do not
    socket.on('typing_status', (data) => {
      if (data.conversationId) {
        setConvTyping(prev => ({
          ...prev,
          [data.conversationId]: data.isTyping ? data.senderName : null,
        }));
      } else {
        setIsTyping(data.isTyping);
      }
    });

    // Staff: new visitor conversation appeared
    socket.on('new_conversation', (conversation) => {
      setConversations(prev => [conversation, ...prev]);
    });

    // Both visitor and staff: conversation status changed (assigned, closed, etc.)
    socket.on('conversation_updated', (updatedConversation) => {
      setConversations(prev =>
        prev.map(conv =>
          conv.id === updatedConversation.id ? updatedConversation : conv
        )
      );
      if (updatedConversation.status === 'active') setStaffJoined(true);
      if (updatedConversation.status === 'closed') setConversationClosed(true);
    });

    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });

    socketRef.current = socket;
  }, [activeConvId]);

  // Connect for authenticated staff
  useEffect(() => {
    if (isAuthenticated && isAxymixStaff) {
      const jwt = tokenStorage.getAccessToken();
      if (jwt) {
        console.log('🔌 Connecting staff socket with JWT');
        connectSocket({ jwt });
      }
    } else if (isAuthenticated && !isAxymixStaff) {
      // Customer connection
      const jwt = tokenStorage.getAccessToken();
      if (jwt) {
        console.log('🔌 Connecting customer socket with JWT');
        connectSocket({ jwt });
      }
    }
    
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setConnected(false);
      }
    };
  }, [isAuthenticated, isAxymixStaff, connectSocket]);

  // Send message functions
  const sendMessage = useCallback((content) => {
    if (!socketRef.current?.connected) {
      console.warn('❌ Cannot send message: socket not connected');
      return false;
    }
    
    if (!content?.trim()) {
      console.warn('❌ Cannot send message: empty content');
      return false;
    }
    
    const messageData = {
      content: content.trim(),
      conversationId,
      timestamp: new Date().toISOString()
    };
    
    console.log('📤 Sending message:', messageData);
    socketRef.current.emit('send_message', messageData);
    return true;
  }, [conversationId]);

  const sendStaffMessage = useCallback((convId, content) => {
    console.log('🔍 sendStaffMessage called with:', { convId, content, connected: socketRef.current?.connected });
    
    if (!socketRef.current?.connected) {
      console.warn('❌ Cannot send staff message: socket not connected');
      return false;
    }
    
    if (!convId) {
      console.warn('❌ Cannot send staff message: no conversation ID');
      return false;
    }
    
    if (!content?.trim()) {
      console.warn('❌ Cannot send staff message: empty content');
      return false;
    }
    
    const messageData = {
      conversationId: convId,
      content: content.trim(),
      timestamp: new Date().toISOString(),
      sender_type: 'staff'
    };
    
    socketRef.current.emit('staff_send_message', messageData);
    return true;
  }, []);

  const sendTyping = useCallback((isTypingNow) => {
    if (!socketRef.current?.connected) return;
    
    socketRef.current.emit('typing', { 
      isTyping: isTypingNow,
      conversationId 
    });
  }, [conversationId]);

  const staffSendTyping = useCallback((convId, isTypingNow) => {
    if (!socketRef.current?.connected || !convId) return;
    
    console.log('⌨️ Staff typing:', { convId, isTyping: isTypingNow });
    socketRef.current.emit('staff_typing', { 
      conversationId: convId, 
      isTyping: isTypingNow 
    });
  }, []);

  const startChat = useCallback(() => {
    if (!socketRef.current?.connected) {
      console.warn('❌ Cannot start chat: socket not connected');
      return false;
    }
    
    console.log('🚀 Starting chat with:', { visitorName, visitorEmail, devCode });
    socketRef.current.emit('start_chat', {
      visitorName,
      visitorEmail,
      devCode
    });
    return true;
  }, [visitorName, visitorEmail, devCode]);

  const connectAsVisitor = useCallback((token, name, email) => {
    console.log('👤 Connecting as visitor:', { token, name, email });
    setChatToken(token);
    setVisitorName(name);
    setVisitorEmail(email);
    connectSocket({ chatToken: token });
  }, [connectSocket]);

  const connectAsCustomer = useCallback(() => {
    const jwt = tokenStorage.getAccessToken();
    if (jwt) {
      console.log('👤 Connecting as customer with JWT');
      connectSocket({ jwt });
    } else {
      console.warn('❌ No JWT token available for customer connection');
    }
  }, [connectSocket]);

  const joinConversation = useCallback((convId) => {
    console.log('🔗 Joining conversation:', convId);
    setActiveConvId(convId);
    if (socketRef.current?.connected) {
      socketRef.current.emit('join_conversation', { conversationId: convId });
    }
  }, []);

  const leaveConversation = useCallback(() => {
    if (socketRef.current?.connected && activeConvId) {
      console.log('🚪 Leaving conversation:', activeConvId);
      socketRef.current.emit('leave_conversation', { conversationId: activeConvId });
    }
    setActiveConvId(null);
  }, [activeConvId]);

  const closeConversation = useCallback((convId) => {
    if (socketRef.current?.connected) {
      console.log('🔒 Closing conversation:', convId || conversationId);
      socketRef.current.emit('close_conversation', { 
        conversationId: convId || conversationId 
      });
    }
  }, [conversationId]);

  const resetChat = useCallback(() => {
    setChatStep('email_form');
    setVisitorName('');
    setVisitorEmail('');
    setChatToken(null);
    setMessages([]);
    setConversationId(null);
    setStaffJoined(false);
    setConversationClosed(false);
    setIsTyping(false);
    
    if (socketRef.current && !isAuthenticated) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setConnected(false);
    }
  }, [isAuthenticated]);

  const value = {
    // Connection state
    connected,
    
    // Widget UI state
    widgetOpen,
    setWidgetOpen,
    chatStep,
    setChatStep,
    
    // Visitor identity
    visitorName,
    setVisitorName,
    visitorEmail,
    setVisitorEmail,
    chatToken,
    setChatToken,
    
    // Chat data
    messages,
    setMessages,
    conversationId,
    setConversationId,
    isTyping,
    setIsTyping,
    staffJoined,
    setStaffJoined,
    conversationClosed,
    setConversationClosed,
    devCode,
    setDevCode,
    
    // Admin panel state
    conversations,
    setConversations,
    activeConvId,
    setActiveConvId,
    convMessages,
    setConvMessages,
    convTyping,
    setConvTyping,
    
    // Actions
    openWidget: () => setWidgetOpen(true),
    closeWidget: () => setWidgetOpen(false),
    sendMessage,
    sendStaffMessage,
    sendTyping,
    staffSendTyping,
    startChat,
    connectAsVisitor,
    connectAsCustomer,
    joinConversation,
    leaveConversation,
    closeConversation,
    resetChat,
  };

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

export default ChatContext;