import { useState, useRef, useCallback, useEffect } from 'react';
import { VideoTrack } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { RotateCcw } from 'lucide-react';
import styles from './ScreenShareContent.module.css';

function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

export default function ScreenShareContent({
  participant,
  publication,
  isLocal = false,
  showFitToWidth = false,
  showRequestLandscape = false,
  onRequestLandscape,
  className = '',
  style = {},
}) {
  const [objectFit, setObjectFit] = useState('contain');
  const [toast, setToast] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [fitToWidth, setFitToWidth] = useState(false);
  const [verticalOffset, setVerticalOffset] = useState(0);
  const [landscapeBtnVisible, setLandscapeBtnVisible] = useState(false);
  const [landscapeCooldown, setLandscapeCooldown] = useState(false);

  const lastTapRef = useRef(0);
  const toastTimer = useRef(null);
  const initialPinchDistRef = useRef(null);
  const initialZoomRef = useRef(1);
  const isPinchingRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const mouseIsDraggingRef = useRef(false);
  const mouseDragStartRef = useRef({ x: 0, y: 0, offset: 0 });
  const landscapeTimerRef = useRef(null);

  const dims = publication?.track?.dimensions;
  const isPortraitContent = dims ? dims.height > dims.width : false;

  useEffect(() => {
    if (isPortraitContent && showRequestLandscape) {
      landscapeTimerRef.current = setTimeout(() => {
        setLandscapeBtnVisible(true);
      }, 15000);
    } else {
      setLandscapeBtnVisible(false);
      clearTimeout(landscapeTimerRef.current);
    }
    return () => clearTimeout(landscapeTimerRef.current);
  }, [isPortraitContent, showRequestLandscape]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  }, []);

  const handleDoubleTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setObjectFit((prev) => {
        const next = prev === 'contain' ? 'cover' : 'contain';
        if (next === 'cover') showToast('Viewing cropped content');
        return next;
      });
    }
    lastTapRef.current = now;
  }, [showToast]);

  const handleTouchStart = useCallback((e) => {
    if (e.touches.length === 2) {
      isPinchingRef.current = true;
      initialPinchDistRef.current = getTouchDistance(e.touches);
      initialZoomRef.current = zoom;
    } else if (e.touches.length === 1) {
      handleDoubleTap();
      if (zoom > 1) {
        isDraggingRef.current = true;
        dragStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          panX: pan.x,
          panY: pan.y,
        };
      }
    }
  }, [zoom, pan, handleDoubleTap]);

  const handleTouchMove = useCallback((e) => {
    e.preventDefault();
    if (e.touches.length === 2 && isPinchingRef.current) {
      const dist = getTouchDistance(e.touches);
      const ratio = dist / initialPinchDistRef.current;
      const newZoom = Math.min(5, Math.max(1, initialZoomRef.current * ratio));
      setZoom(newZoom);
      if (newZoom === 1) setPan({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && isDraggingRef.current && zoom > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
    }
  }, [zoom]);

  const handleTouchEnd = useCallback(() => {
    isPinchingRef.current = false;
    isDraggingRef.current = false;
  }, []);

  const handleMouseDown = useCallback((e) => {
    if (fitToWidth) {
      mouseIsDraggingRef.current = true;
      mouseDragStartRef.current = { y: e.clientY, offset: verticalOffset };
    } else if (zoom > 1) {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    }
  }, [fitToWidth, verticalOffset, zoom, pan]);

  const handleMouseMove = useCallback((e) => {
    if (fitToWidth && mouseIsDraggingRef.current) {
      const dy = e.clientY - mouseDragStartRef.current.y;
      setVerticalOffset(mouseDragStartRef.current.offset + dy);
    } else if (isDraggingRef.current && zoom > 1) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
    }
  }, [fitToWidth, zoom]);

  const handleMouseUp = useCallback(() => {
    mouseIsDraggingRef.current = false;
    isDraggingRef.current = false;
  }, []);

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleRequestLandscape = useCallback(() => {
    if (landscapeCooldown) return;
    onRequestLandscape?.();
    setLandscapeCooldown(true);
    setTimeout(() => setLandscapeCooldown(false), 15000);
  }, [landscapeCooldown, onRequestLandscape]);

  const trackRef = publication
    ? { participant, publication, source: Track.Source.ScreenShare }
    : null;

  const effectiveObjectFit = fitToWidth ? 'cover' : objectFit;

  const wrapperTransform =
    zoom !== 1
      ? `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`
      : 'none';

  const displayName = participant?.name || participant?.identity || 'Participant';

  return (
    <div
      className={[styles.content, className].filter(Boolean).join(' ')}
      style={style}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {trackRef ? (
        <div
          className={styles.videoWrapper}
          style={{
            transform: wrapperTransform,
            marginTop: fitToWidth ? verticalOffset : 0,
          }}
        >
          <VideoTrack
            trackRef={trackRef}
            className={styles.video}
            style={{ objectFit: effectiveObjectFit }}
          />
        </div>
      ) : (
        <div className={styles.placeholder}>Screen share ended</div>
      )}

      {toast && <div className={styles.toast}>{toast}</div>}

      <div className={styles.label}>
        {isLocal ? 'You are sharing' : `Shared by ${displayName}`}
      </div>

      <div className={styles.controls}>
        {zoom > 1 && (
          <button className={styles.ctrlBtn} onClick={resetZoom}>
            <RotateCcw size={13} />
            Reset Zoom
          </button>
        )}
        {showFitToWidth && isPortraitContent && (
          <button
            className={[styles.ctrlBtn, fitToWidth ? styles.ctrlBtnActive : ''].join(' ')}
            onClick={() => {
              setFitToWidth((v) => !v);
              setVerticalOffset(0);
            }}
          >
            Fit to width
          </button>
        )}
        {landscapeBtnVisible && showRequestLandscape && (
          <button
            className={[styles.ctrlBtn, landscapeCooldown ? styles.ctrlBtnDisabled : ''].join(' ')}
            onClick={handleRequestLandscape}
            disabled={landscapeCooldown}
          >
            Request landscape
          </button>
        )}
      </div>
    </div>
  );
}
