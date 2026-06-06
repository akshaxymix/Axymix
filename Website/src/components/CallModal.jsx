import { useState, useRef, useEffect, useCallback } from 'react';
import { LiveKitRoom } from '@livekit/components-react';
import '@livekit/components-styles';
import { Phone, PhoneOff, Minus, Maximize2, Minimize2 } from 'lucide-react';
import { useCall } from '../contexts/CallContext';
import LayoutEngine from './call/LayoutEngine';
import styles from './CallModal.module.css';

const FLOAT_W = 720;
const FLOAT_H = 500;
const MARGIN = 20;
const MIN_W = 400;
const MIN_H = 300;

function getDefaultPos() {
  return {
    x: window.innerWidth - FLOAT_W - MARGIN,
    y: window.innerHeight - FLOAT_H - MARGIN,
  };
}

function clamp(val, min, max) { return Math.max(min, Math.min(max, val)); }

export default function CallModal() {
  const { activeCall, incomingCall, callState, acceptCall, rejectCall, endCall } = useCall();

  // 'float' | 'minimized' | 'fullscreen'
  const [windowMode, setWindowMode] = useState('float');
  const [pos, setPos] = useState(getDefaultPos);
  const [size, setSize] = useState({ w: FLOAT_W, h: FLOAT_H });
  const dragRef = useRef(null);
  const isDragging = useRef(false);

  useEffect(() => {
    if (callState === 'connected' || callState === 'calling') {
      setPos(getDefaultPos());
      setSize({ w: FLOAT_W, h: FLOAT_H });
      setWindowMode('float');
    }
  }, [callState]);

  const handleError = useCallback((err) => {
    if (err?.message?.includes('Client initiated disconnect')) return;
    console.error('[CallModal] LiveKit error:', err);
    endCall();
  }, [endCall]);

  // ── drag ──────────────────────────────────────────────────────────────────
  const onHeaderMouseDown = useCallback((e) => {
    if (windowMode !== 'float') return;
    if (e.button !== 0) return;
    e.preventDefault();
    isDragging.current = true;
    dragRef.current = { startX: e.clientX, startY: e.clientY, posX: pos.x, posY: pos.y, w: size.w, h: size.h };
  }, [pos, size, windowMode]);

  // ── resize ────────────────────────────────────────────────────────────────
  const startResize = useCallback((e, dir) => {
    if (windowMode !== 'float') return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY;
    const sw = size.w, sh = size.h, spx = pos.x, spy = pos.y;
    function onMove(ev) {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      let w = sw, h = sh, x = spx, y = spy;
      if (dir.includes('e')) w = Math.max(MIN_W, sw + dx);
      if (dir.includes('s')) h = Math.max(MIN_H, sh + dy);
      if (dir.includes('w')) { w = Math.max(MIN_W, sw - dx); x = spx + sw - w; }
      if (dir.includes('n')) { h = Math.max(MIN_H, sh - dy); y = spy + sh - h; }
      setSize({ w, h });
      setPos({ x, y });
    }
    function onUp() {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [windowMode, size, pos]);

  useEffect(() => {
    function onMove(e) {
      if (!isDragging.current || !dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPos({
        x: clamp(dragRef.current.posX + dx, 0, window.innerWidth  - dragRef.current.w),
        y: clamp(dragRef.current.posY + dy, 0, window.innerHeight - dragRef.current.h),
      });
    }
    function onUp() { isDragging.current = false; }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  // ── Incoming call ────────────────────────────────────────────────────────
  if (callState === 'incoming' && incomingCall) {
    return (
      <div className={styles.incomingCard}>
        <div className={styles.avatar}>{incomingCall.from.name[0]}</div>
        <p className={styles.callerName}>{incomingCall.from.name}</p>
        <p className={styles.callType}>Incoming {incomingCall.callType} call</p>
        <div className={styles.incomingActions}>
          <button className={styles.rejectBtn} onClick={() => rejectCall()}>
            <PhoneOff size={24} />
          </button>
          <button className={styles.acceptBtn} onClick={acceptCall}>
            <Phone size={24} />
          </button>
        </div>
      </div>
    );
  }

  // ── Calling (waiting) ────────────────────────────────────────────────────
  if (callState === 'calling' && activeCall && !activeCall.token) {
    return (
      <div className={styles.incomingCard}>
        <div className={styles.avatar}>{activeCall.with?.name?.[0]}</div>
        <p className={styles.callerName}>{activeCall.with?.name}</p>
        <p className={styles.callType}>Calling…</p>
        <div className={styles.incomingActions}>
          <button className={styles.rejectBtn} onClick={endCall}>
            <PhoneOff size={24} />
          </button>
        </div>
      </div>
    );
  }

  // ── Active call ──────────────────────────────────────────────────────────
  if ((callState === 'connected' || callState === 'calling') && activeCall?.token) {
    const isMin = windowMode === 'minimized';
    const isFs = windowMode === 'fullscreen';

    return (
      <>
        {/* Backdrop only in fullscreen mode */}
        {isFs && <div className={styles.backdrop} onClick={() => setWindowMode('float')} />}

        {/* Single window element — mode changes CSS only, LiveKitRoom stays mounted */}
        <div
          className={[
            styles.window,
            isMin ? styles.windowMin : '',
            isFs ? styles.windowFs : '',
            !isMin && !isFs ? styles.windowFloat : '',
          ].filter(Boolean).join(' ')}
          style={!isMin && !isFs ? { left: pos.x, top: pos.y, width: size.w, height: size.h } : undefined}
        >
          {/* 8 resize handles — float mode only */}
          {!isMin && !isFs && <>
            <div className={styles.resizeN}  onMouseDown={(e) => startResize(e, 'n')} />
            <div className={styles.resizeS}  onMouseDown={(e) => startResize(e, 's')} />
            <div className={styles.resizeE}  onMouseDown={(e) => startResize(e, 'e')} />
            <div className={styles.resizeW}  onMouseDown={(e) => startResize(e, 'w')} />
            <div className={styles.resizeNE} onMouseDown={(e) => startResize(e, 'ne')} />
            <div className={styles.resizeSE} onMouseDown={(e) => startResize(e, 'se')} />
            <div className={styles.resizeSW} onMouseDown={(e) => startResize(e, 'sw')} />
            <div className={styles.resizeNW} onMouseDown={(e) => startResize(e, 'nw')} />
          </>}

          <div
            className={styles.windowHeader}
            onMouseDown={onHeaderMouseDown}
            style={{ cursor: !isMin && !isFs ? 'grab' : 'default' }}
          >
            {isMin && <div className={styles.minAvatar}>{activeCall.with?.name?.[0]}</div>}
            <span className={styles.windowTitle}>{activeCall.with?.name}</span>
            <div className={styles.windowControls}>
              {isMin ? (
                <button className={styles.ctrlBtn} onClick={() => setWindowMode('float')} title="Restore">
                  <Maximize2 size={14} />
                </button>
              ) : isFs ? (
                <button className={styles.ctrlBtn} onClick={() => setWindowMode('float')} title="Restore">
                  <Minimize2 size={14} />
                </button>
              ) : (
                <>
                  <button className={styles.ctrlBtn} onClick={() => setWindowMode('fullscreen')} title="Fullscreen">
                    <Maximize2 size={14} />
                  </button>
                  <button className={styles.ctrlBtn} onClick={() => setWindowMode('minimized')} title="Minimise">
                    <Minus size={14} />
                  </button>
                </>
              )}
              <button className={styles.ctrlBtnRed} onClick={endCall} title="End call">
                <PhoneOff size={14} />
              </button>
            </div>
          </div>

          {/* Room body — hidden via CSS when minimized so LiveKitRoom stays mounted */}
          <div className={[styles.roomBody, isMin ? styles.roomBodyHidden : ''].filter(Boolean).join(' ')}>
            <LiveKitRoom
              token={activeCall.token}
              serverUrl={activeCall.wsUrl}
              connect={true}
              video={activeCall.callType === 'video'}
              audio={true}
              onError={handleError}
              style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
              options={{
                adaptiveStream: true,
                dynacast: true,
                publishDefaults: {
                  simulcast: true,
                  videoEncoding: { maxBitrate: 500_000, maxFramerate: 20 },
                },
              }}
            >
              <LayoutEngine onEndCall={endCall} />
            </LiveKitRoom>
          </div>
        </div>
      </>
    );
  }

  return null;
}
