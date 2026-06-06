import { useState, useEffect, useRef, useCallback } from 'react';
import { VideoTrack, useLocalParticipant } from '@livekit/components-react';
import { Track } from 'livekit-client';
import styles from './SelfViewPiP.module.css';

const MARGIN = 16;
const CORNER_TRANSITION_MS = 300;

function getContainerSize(el) {
  const parent = el?.parentElement;
  if (!parent) return { w: window.innerWidth, h: window.innerHeight };
  return { w: parent.clientWidth, h: parent.clientHeight };
}

function getPipSize(containerW) {
  const w = Math.min(Math.max(containerW / 5, 140), 200);
  const h = Math.round(w * (9 / 16));
  return { w, h };
}

function cornerToPosition(corner, containerW, containerH) {
  const { w, h } = getPipSize(containerW);
  switch (corner) {
    case 'top-left':   return { x: MARGIN, y: MARGIN };
    case 'top-right':  return { x: containerW - w - MARGIN, y: MARGIN };
    case 'bottom-left':return { x: MARGIN, y: containerH - h - MARGIN };
    case 'bottom-right':
    default:           return { x: containerW - w - MARGIN, y: containerH - h - MARGIN };
  }
}

function nearestCorner(x, y, containerW, containerH) {
  const left = x < containerW / 2;
  const top  = y < containerH / 2;
  if (top  && left)  return 'top-left';
  if (top  && !left) return 'top-right';
  if (!top && left)  return 'bottom-left';
  return 'bottom-right';
}

// ── component ─────────────────────────────────────────────────────────────────

export default function SelfViewPiP({ onSwapWithMain, className = '' }) {
  const { localParticipant } = useLocalParticipant();

  const [corner, setCorner] = useState('bottom-right');
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [containerSize, setContainerSize] = useState({ w: 320, h: 240 });
  const [isDragging, setIsDragging] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);

  const dragState = useRef(null);
  const pipRef = useRef(null);

  // ── track parent size ─────────────────────────────────────────────────────
  useEffect(() => {
    const updateSize = () => {
      const size = getContainerSize(pipRef.current);
      setContainerSize(size);
      setPos(cornerToPosition(corner, size.w, size.h));
    };

    updateSize();

    const parent = pipRef.current?.parentElement;
    if (!parent) return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(parent);
    return () => ro.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-snap when corner changes
  useEffect(() => {
    setPos(cornerToPosition(corner, containerSize.w, containerSize.h));
  }, [corner, containerSize]);

  // ── track resolution ──────────────────────────────────────────────────────
  const camPub = localParticipant?.getTrackPublication(Track.Source.Camera);
  const hasVideo = !!(camPub?.track && !camPub.isMuted);
  const trackRef = camPub
    ? { participant: localParticipant, publication: camPub, source: Track.Source.Camera }
    : null;

  const displayName = localParticipant?.name || localParticipant?.identity || 'You';

  // ── dismiss context menu on outside click ─────────────────────────────────
  useEffect(() => {
    if (!contextMenu) return;
    function dismiss(e) {
      if (!pipRef.current?.contains(e.target)) setContextMenu(null);
    }
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [contextMenu]);

  // ── drag logic ────────────────────────────────────────────────────────────
  const startDrag = useCallback((clientX, clientY) => {
    dragState.current = { startX: clientX, startY: clientY, startPosX: pos.x, startPosY: pos.y };
    setIsDragging(true);
  }, [pos]);

  const moveDrag = useCallback((clientX, clientY) => {
    if (!dragState.current) return;
    const dx = clientX - dragState.current.startX;
    const dy = clientY - dragState.current.startY;
    const { w, h } = getPipSize(containerSize.w);
    const newX = Math.max(MARGIN, Math.min(containerSize.w  - w - MARGIN, dragState.current.startPosX + dx));
    const newY = Math.max(MARGIN, Math.min(containerSize.h - h - MARGIN, dragState.current.startPosY + dy));
    setPos({ x: newX, y: newY });
  }, [containerSize]);

  const endDrag = useCallback((clientX, clientY) => {
    dragState.current = null;
    setIsDragging(false);
    // Snap to nearest corner relative to container
    const parentRect = pipRef.current?.parentElement?.getBoundingClientRect();
    if (parentRect) {
      const relX = clientX - parentRect.left;
      const relY = clientY - parentRect.top;
      const snapped = nearestCorner(relX, relY, containerSize.w, containerSize.h);
      setCorner(snapped);
    }
  }, [containerSize]);

  // mouse events
  const onMouseDown = useCallback((e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    startDrag(e.clientX, e.clientY);
  }, [startDrag]);

  useEffect(() => {
    if (!isDragging) return;
    function onMove(e) { moveDrag(e.clientX, e.clientY); }
    function onUp(e)   { endDrag(e.clientX, e.clientY); }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDragging, moveDrag, endDrag]);

  // touch events
  const onTouchStart = useCallback((e) => { const t = e.touches[0]; startDrag(t.clientX, t.clientY); }, [startDrag]);
  const onTouchMove  = useCallback((e) => { e.preventDefault(); const t = e.touches[0]; moveDrag(t.clientX, t.clientY); }, [moveDrag]);
  const onTouchEnd   = useCallback((e) => { const t = e.changedTouches[0]; endDrag(t.clientX, t.clientY); }, [endDrag]);

  // double-click → swap
  const onDoubleClick = useCallback((e) => { e.preventDefault(); onSwapWithMain?.(); }, [onSwapWithMain]);

  // right-click → context menu
  const onContextMenu = useCallback((e) => {
    e.preventDefault();
    const rect = pipRef.current?.getBoundingClientRect();
    if (!rect) return;
    setContextMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  const hideSelf = useCallback(() => { setContextMenu(null); setIsHidden(true); }, []);

  const { w, h } = getPipSize(containerSize.w);

  // ── hidden dot ────────────────────────────────────────────────────────────
  if (isHidden) {
    const dotPos = cornerToPosition(corner, containerSize.w, containerSize.h);
    return (
      <div
        ref={pipRef}
        className={styles.hiddenDot}
        style={{ position: 'absolute', left: dotPos.x, top: dotPos.y }}
        title="Show self-view"
        onClick={() => setIsHidden(false)}
      />
    );
  }

  // ── pip render ────────────────────────────────────────────────────────────
  return (
    <div
      ref={pipRef}
      className={[styles.pip, isDragging ? styles.dragging : '', className].filter(Boolean).join(' ')}
      style={{
        position: 'absolute',
        left: pos.x,
        top: pos.y,
        width: w,
        height: h,
        transition: isDragging ? 'none' : `left ${CORNER_TRANSITION_MS}ms cubic-bezier(0.34,1.56,0.64,1), top ${CORNER_TRANSITION_MS}ms cubic-bezier(0.34,1.56,0.64,1)`,
      }}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      {hasVideo && trackRef ? (
        <VideoTrack trackRef={trackRef} className={styles.video} />
      ) : (
        <div className={styles.avatarFallback}>
          <span>{displayName[0]?.toUpperCase() || '?'}</span>
        </div>
      )}

      <div className={styles.badge}>
        <span className={styles.badgeName}>{displayName} (You)</span>
      </div>

      {contextMenu && (
        <div
          className={styles.contextMenu}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className={styles.contextMenuItem} onClick={hideSelf}>Hide self-view</div>
          {onSwapWithMain && (
            <div className={styles.contextMenuItem} onClick={() => { setContextMenu(null); onSwapWithMain(); }}>
              Show me as main
            </div>
          )}
        </div>
      )}
    </div>
  );
}
