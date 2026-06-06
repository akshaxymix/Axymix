import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { driverApi } from '../services/api';
import { useCallStore } from './callStore';
import type { Message } from '../types';

const GATEWAY_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

interface ChatState {
  messages: Message[];
  unreadCount: number;
  isConnected: boolean;
  isSending: boolean;
  socket: Socket | null;
  connect: (token: string) => void;
  disconnect: () => void;
  fetchMessages: (routeId?: string) => Promise<void>;
  sendMessage: (content: string, routeId?: string, isEmergency?: boolean) => Promise<void>;
  markRead: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  unreadCount: 0,
  isConnected: false,
  isSending: false,
  socket: null,

  connect: (token: string) => {
    const existing = get().socket;
    if (existing) existing.disconnect();

    // Connect to the /driver namespace using the driver JWT
    const socket = io(`${GATEWAY_URL}/driver`, {
      auth: { driverJwt: token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => set({ isConnected: true }));
    socket.on('disconnect', () => set({ isConnected: false }));
    socket.on('connect_error', () => set({ isConnected: false }));

    // Message sent confirmation (optimistic echo from server)
    socket.on('message_sent', (msg: Message) => {
      // Replace optimistic message with server-confirmed one if already present,
      // otherwise append it.
      set((state) => {
        const exists = state.messages.some((m) => m.id === msg.id);
        return { messages: exists ? state.messages : [...state.messages, msg] };
      });
    });

    // Dispatcher reply pushed in real-time
    socket.on('dispatcher_message', (msg: Message) => {
      set((state) => ({
        messages: [...state.messages, msg],
        unreadCount: state.unreadCount + 1,
      }));
    });

    set({ socket });
    useCallStore.getState().registerSocket(socket);
  },

  disconnect: () => {
    get().socket?.disconnect();
    set({ socket: null, isConnected: false });
  },

  fetchMessages: async (routeId) => {
    try {
      const data = await driverApi.getMessages(routeId);
      set({ messages: data.messages });
    } catch {
      // silently ignore — messages will load on next fetch
    }
  },

  sendMessage: async (content, routeId, isEmergency = false) => {
    set({ isSending: true });
    try {
      const data = await driverApi.sendMessage(content, routeId, isEmergency) as { message: Message };
      set((state) => ({
        messages: [...state.messages, data.message],
        isSending: false,
      }));
    } catch (err: any) {
      set({ isSending: false });
      throw err;
    }
  },

  markRead: () => set({ unreadCount: 0 }),
}));
