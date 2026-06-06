import { create } from 'zustand';
import { Socket } from 'socket.io-client';
import { driverApi } from '../services/api';
import { playRingtone, playEnded } from '../utils/callSounds';

export interface IncomingCall {
  from: { id: string; name: string };
  roomName: string;
  callType: 'audio' | 'video';
}

export interface ActiveCall {
  roomName: string;
  token: string;
  wsUrl: string;
  with: { id: string; name: string };
  callType: 'audio' | 'video';
}

interface CallState {
  incomingCall: IncomingCall | null;
  activeCall: ActiveCall | null;
  callState: 'idle' | 'incoming' | 'connected';
  socketRef: Socket | null;
  rejectTimeoutRef: ReturnType<typeof setTimeout> | null;

  registerSocket: (socket: Socket) => void;
  onIncomingCall: (data: IncomingCall) => void;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  handleRemoteEnd: () => void;
}

export const useCallStore = create<CallState>((set, get) => ({
  incomingCall: null,
  activeCall: null,
  callState: 'idle',
  socketRef: null,
  rejectTimeoutRef: null,

  registerSocket: (socket) => {
    set({ socketRef: socket });

    socket.on('call_incoming', (data: IncomingCall) => {
      get().onIncomingCall(data);
    });

    socket.on('call_ended', () => {
      get().handleRemoteEnd();
    });
  },

  onIncomingCall: (data) => {
    const timeout = setTimeout(() => get().rejectCall(), 30_000);
    playRingtone();
    set({ incomingCall: data, callState: 'incoming', rejectTimeoutRef: timeout });
  },

  acceptCall: async () => {
    const { incomingCall, socketRef, rejectTimeoutRef } = get();
    if (!incomingCall) return;
    clearTimeout(rejectTimeoutRef!);
    try {
      const { token, wsUrl } = await driverApi.getCallToken(incomingCall.roomName);
      set({
        activeCall: { ...incomingCall, token, wsUrl, with: incomingCall.from },
        callState: 'connected',
        incomingCall: null,
        rejectTimeoutRef: null,
      });
      socketRef?.emit('call_accepted', {
        dispatcherId: incomingCall.from.id,
        roomName: incomingCall.roomName,
      });
    } catch {
      playEnded();
      set({ incomingCall: null, callState: 'idle', rejectTimeoutRef: null });
    }
  },

  rejectCall: () => {
    const { incomingCall, socketRef, rejectTimeoutRef } = get();
    clearTimeout(rejectTimeoutRef!);
    playEnded();
    socketRef?.emit('call_rejected', {
      dispatcherId: incomingCall?.from.id,
      roomName: incomingCall?.roomName,
    });
    set({ incomingCall: null, callState: 'idle', rejectTimeoutRef: null });
  },

  endCall: () => {
    const { activeCall, socketRef } = get();
    if (activeCall) {
      socketRef?.emit('call_ended', {
        dispatcherId: activeCall.with.id,
        roomName: activeCall.roomName,
      });
    }
    playEnded();
    set({ activeCall: null, incomingCall: null, callState: 'idle' });
  },

  handleRemoteEnd: () => {
    clearTimeout(get().rejectTimeoutRef!);
    playEnded();
    set({ activeCall: null, incomingCall: null, callState: 'idle', rejectTimeoutRef: null });
  },
}));
