import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import apiService from '../services/apiService';
import { useAuth } from './AuthContext';
import { playRingback, playRingtone, playConnected, playEnded, stopAll } from '../utils/callSounds';

const CallContext = createContext(null);

export function CallProvider({ children }) {
  const { user } = useAuth();
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callState, setCallState] = useState('idle'); // idle | calling | incoming | connected
  const socketRef = useRef(null);
  const callTimeoutRef = useRef(null);
  const rejectCallRef = useRef(null);
  const prevCallStateRef = useRef('idle');

  useEffect(() => {
    const prev = prevCallStateRef.current;
    prevCallStateRef.current = callState;
    if (callState === 'calling') playRingback();
    else if (callState === 'incoming') playRingtone();
    else if (callState === 'connected') playConnected();
    else if (callState === 'idle') {
      if (prev !== 'idle') playEnded();
      else stopAll();
    }
  }, [callState]);

  const rejectCall = useCallback((call) => {
    const target = call || incomingCall;
    if (!target) return;
    clearTimeout(callTimeoutRef.current);
    socketRef.current?.emit('call_rejected', {
      targetStaffId: target.from.id,
      roomName: target.roomName,
    });
    setIncomingCall(null);
    setCallState('idle');
  }, [incomingCall]);

  useEffect(() => { rejectCallRef.current = rejectCall; }, [rejectCall]);

  // Called by AdminStaffChat once its socket connects, so call events share that socket
  const registerSocket = useCallback((socket) => {
    socketRef.current = socket;

    socket.on('call_incoming', (data) => {
      setIncomingCall(data);
      setCallState('incoming');
      callTimeoutRef.current = setTimeout(() => rejectCallRef.current?.(data), 30000);
    });

    socket.on('call_accepted', () => {
      setCallState('connected');
    });

    socket.on('call_rejected', () => {
      setActiveCall(null);
      setCallState('idle');
    });

    socket.on('call_ended', () => {
      clearTimeout(callTimeoutRef.current);
      setActiveCall(null);
      setIncomingCall(null);
      setCallState('idle');
    });

    // Driver call responses (dispatcher initiated the call)
    socket.on('driver_call_accepted', () => {
      setCallState('connected');
    });

    socket.on('driver_call_rejected', () => {
      setActiveCall(null);
      setCallState('idle');
    });

    socket.on('driver_call_ended', () => {
      clearTimeout(callTimeoutRef.current);
      setActiveCall(null);
      setCallState('idle');
    });
  }, []);

  const startDriverCall = useCallback(async (driver, callType = 'video') => {
    const roomName = `call_driver_${[user?.id, driver.id].sort().join('_')}_${Date.now()}`;
    try {
      setCallState('calling');
      const { token, wsUrl } = await apiService.getCallToken(roomName, user?.name);
      setActiveCall({ roomName, token, wsUrl, callType, with: driver, isDriverCall: true });
      socketRef.current?.emit('driver_call_invite', {
        driverId: driver.id,
        roomName,
        callType,
      });
    } catch {
      setCallState('idle');
    }
  }, [user]);

  const startCall = useCallback(async (targetStaff, callType = 'video') => {
    const roomName = `call_${[user?.id, targetStaff.id].sort().join('_')}_${Date.now()}`;
    try {
      setCallState('calling');
      const { token, wsUrl } = await apiService.getCallToken(roomName, user?.name);
      setActiveCall({ roomName, token, wsUrl, callType, with: targetStaff });
      socketRef.current?.emit('call_invite', {
        targetStaffId: targetStaff.id,
        roomName,
        callType,
      });
    } catch {
      setCallState('idle');
    }
  }, [user]);

  const acceptCall = useCallback(async () => {
    if (!incomingCall) return;
    clearTimeout(callTimeoutRef.current);
    try {
      const { token, wsUrl } = await apiService.getCallToken(incomingCall.roomName, user?.name);
      setActiveCall({ ...incomingCall, token, wsUrl, with: incomingCall.from });
      setCallState('connected');
      setIncomingCall(null);
      socketRef.current?.emit('call_accepted', {
        targetStaffId: incomingCall.from.id,
        roomName: incomingCall.roomName,
      });
    } catch {
      setCallState('idle');
    }
  }, [incomingCall]);

  const endCall = useCallback(() => {
    if (activeCall) {
      if (activeCall.isDriverCall) {
        socketRef.current?.emit('driver_call_ended', {
          driverId: activeCall.with?.id,
          roomName: activeCall.roomName,
        });
      } else {
        socketRef.current?.emit('call_ended', {
          targetStaffId: activeCall.with?.id,
          roomName: activeCall.roomName,
        });
      }
    }
    clearTimeout(callTimeoutRef.current);
    setActiveCall(null);
    setIncomingCall(null);
    setCallState('idle');
  }, [activeCall]);

  return (
    <CallContext.Provider value={{ activeCall, incomingCall, callState, startCall, startDriverCall, acceptCall, rejectCall, endCall, registerSocket }}>
      {children}
    </CallContext.Provider>
  );
}

export const useCall = () => useContext(CallContext);
