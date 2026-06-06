import { useState, useRef, useEffect, useCallback } from 'react';
import { useSpeakingParticipants, useLocalParticipant, VideoTrack } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { PhoneOff, Mic, MicOff, Video, VideoOff, Monitor } from 'lucide-react';
import Tile from './Tile';
import ScreenShareContent from './ScreenShareContent';
import styles from './MobileShareLayout.module.css';

function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function getInitials(name = '') {
  return name.trim().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();
}

function nameToHue(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
}

export default function MobileShareLayout({
  screenShares,
  remoteParticipants,
  localParticipant,
  isLocalSharing,
  onEndCall,
}) {
  const speakingParticipants = useSpeakingParticipants();
  const { localParticipant: lp } = useLocalParticipant();

  const [controlsVisible, setControlsVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [objectFit, setObjectFit] = useState('contain');
  const [activeSpeakerId, setActiveSpeakerId] = useState(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camMuted, setCamMuted] = useState(false);
  const [tooltip, setTooltip] = useState(null);
  const [pipPos, setPipPos] = useState({ x: 16, y: 80 });

  const controlsTimerRef = useRef(null);
  const lastTapRef = useRef(0);
  const pinchDistRef = useRef(null);
  const pinchZoomRef = useRef(1);
  const isPinchingRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const drawerSwipeStartRef = useRef(null);
  const pipDragRef = useRef(null);
  const speakerTimerRef = useRef(null);

  useEffect(() => {
    if (speakingParticipants.length > 0) {
      clearTimeout(speakerTimerRef.current);
      speakerTimerRef.current = setTimeout(() => {
        setActiveSpeakerId(speakingParticipants[0].identity);
      }, 500);
    }
    return () => clearTimeout(speakerTimerRef.current);
  }, [speakingParticipants]);

  const resetControlsTimer = useCallback((duration = 4000) => {
    clearTimeout(controlsTimerRef.current);
    setControlsVisible(true);
    controlsTimerRef.current = setTimeout(() => setControlsVisible(false), duration);
  }, []);

  useEffect(() => {
    resetControlsTimer(2000);
    return () => clearTimeout(controlsTimerRef.current);
  }, []);

  const handleContentTap = useCallback(() => {
    resetControlsTimer(4000);
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setObjectFit((prev) => prev === 'contain' ? 'cover' : 'contain');
    }
    lastTapRef.current = now;
  }, [resetControlsTimer]);

  const handleContentTouchStart = useCallback((e) => {
    handleContentTap();
    if (e.touches.length === 2) {
      isPinchingRef.current = true;
      pinchDistRef.current = getTouchDistance(e.touches);
      pinchZoomRef.current = zoom;
    } else if (e.touches.length === 1 && zoom > 1) {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, panX: pan.x, panY: pan.y };
    }
  }, [handleContentTap, zoom, pan]);

  const handleContentTouchMove = useCallback((e) => {
    if (e.touches.length === 2 && isPinchingRef.current) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches);
      const ratio = dist / pinchDistRef.current;
      const newZoom = Math.min(5, Math.max(1, pinchZoomRef.current * ratio));
      setZoom(newZoom);
      if (newZoom === 1) setPan({ x: 0, y: 0 });
    } else if (e.touches.length === 1 && isDraggingRef.current && zoom > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
    }
  }, [zoom]);

  const handleContentTouchEnd = useCallback(() => {
    isPinchingRef.current = false;
    isDraggingRef.current = false;
  }, []);

  const handleMinimapTouchStart = useCallback((e) => {
    drawerSwipeStartRef.current = { y: e.touches[0].clientY };
  }, []);

  const handleMinimapTouchMove = useCallback((e) => {
    if (!drawerSwipeStartRef.current) return;
    const dy = drawerSwipeStartRef.current.y - e.touches[0].clientY;
    if (dy > 40) {
      setDrawerOpen(true);
      drawerSwipeStartRef.current = null;
    }
  }, []);

  const handleDrawerTouchStart = useCallback((e) => {
    drawerSwipeStartRef.current = { y: e.touches[0].clientY };
  }, []);

  const handleDrawerTouchMove = useCallback((e) => {
    if (!drawerSwipeStartRef.current) return;
    const dy = e.touches[0].clientY - drawerSwipeStartRef.current.y;
    if (dy > 40) {
      setDrawerOpen(false);
      drawerSwipeStartRef.current = null;
    }
  }, []);

  const handlePipTouchStart = useCallback((e) => {
    e.stopPropagation();
    pipDragRef.current = {
      startTouchX: e.touches[0].clientX,
      startTouchY: e.touches[0].clientY,
      startPipX: pipPos.x,
      startPipY: pipPos.y,
    };
  }, [pipPos]);

  const handlePipTouchMove = useCallback((e) => {
    if (!pipDragRef.current) return;
    e.stopPropagation();
    const dx = e.touches[0].clientX - pipDragRef.current.startTouchX;
    const dy = e.touches[0].clientY - pipDragRef.current.startTouchY;
    setPipPos({
      x: Math.max(0, pipDragRef.current.startPipX + dx),
      y: Math.max(0, pipDragRef.current.startPipY + dy),
    });
  }, []);

  const handlePipTouchEnd = useCallback(() => {
    pipDragRef.current = null;
  }, []);

  const primaryShare = screenShares[0];

  const allParticipants = [...remoteParticipants];
  const presenterFirst = [
    ...allParticipants.filter((p) => screenShares.some((s) => s.participant.identity === p.identity)),
    ...allParticipants.filter((p) => !screenShares.some((s) => s.participant.identity === p.identity)),
  ];

  const camPub = lp?.getTrackPublication(Track.Source.Camera);
  const camTrackRef = camPub ? { participant: lp, publication: camPub, source: Track.Source.Camera } : null;

  return (
    <div className={styles.root}>
      <div
        className={styles.contentArea}
        style={{ height: drawerOpen ? '60%' : '100%' }}
        onTouchStart={handleContentTouchStart}
        onTouchMove={handleContentTouchMove}
        onTouchEnd={handleContentTouchEnd}
        onClick={() => setDrawerOpen(false)}
      >
        {primaryShare && (
          <div
            className={styles.shareWrapper}
            style={{
              transform: zoom !== 1 ? `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)` : 'none',
            }}
          >
            <ScreenShareContent
              participant={primaryShare.participant}
              publication={primaryShare.publication}
              isLocal={primaryShare.participant.identity === localParticipant?.identity}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        )}

        {zoom > 1 && (
          <button
            className={styles.resetZoomBadge}
            onClick={(e) => { e.stopPropagation(); setZoom(1); setPan({ x: 0, y: 0 }); }}
          >
            Reset zoom
          </button>
        )}

        {isLocalSharing && camTrackRef && (
          <div
            className={styles.presenterPip}
            style={{ left: pipPos.x, top: pipPos.y }}
            onTouchStart={handlePipTouchStart}
            onTouchMove={handlePipTouchMove}
            onTouchEnd={handlePipTouchEnd}
          >
            <VideoTrack trackRef={camTrackRef} className={styles.presenterPipVideo} />
          </div>
        )}
      </div>

      {drawerOpen && (
        <div
          className={styles.drawer}
          onTouchStart={handleDrawerTouchStart}
          onTouchMove={handleDrawerTouchMove}
        >
          <div className={styles.drawerHandle} />
          <div className={styles.drawerGrid}>
            {[...remoteParticipants, localParticipant].filter(Boolean).map((p) => (
              <div key={p.identity} className={styles.drawerTile}>
                <Tile
                  participant={p}
                  isLocal={p.identity === localParticipant?.identity}
                  style={{ width: '100%', height: '100%', borderRadius: 6 }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {controlsVisible && !drawerOpen && (
        <div
          className={styles.minimap}
          onTouchStart={handleMinimapTouchStart}
          onTouchMove={handleMinimapTouchMove}
        >
          {presenterFirst.map((p, i) => {
            const isPresenter = screenShares.some((s) => s.participant.identity === p.identity);
            const isSpeaking = speakingParticipants.some((s) => s.identity === p.identity);
            const name = p.name || p.identity || '';
            const hue = nameToHue(name);
            return (
              <div
                key={p.identity}
                className={[
                  styles.minimapCircle,
                  isSpeaking ? styles.minimapCircleSpeaking : '',
                ].join(' ')}
                style={{ background: `hsl(${hue},50%,28%)` }}
                onClick={() => setTooltip((prev) => prev === p.identity ? null : p.identity)}
              >
                {getInitials(name)}
                {isPresenter && (
                  <div className={styles.minimapScreenIcon}>
                    <Monitor size={8} />
                  </div>
                )}
                {tooltip === p.identity && (
                  <div className={styles.minimapTooltip} onClick={(e) => e.stopPropagation()}>
                    <button className={styles.tooltipBtn}>Mute</button>
                    <button className={styles.tooltipBtn}>Pin</button>
                  </div>
                )}
              </div>
            );
          })}
          {localParticipant && (
            <div
              className={[styles.minimapCircle, styles.minimapCircleSelf].join(' ')}
              style={{ background: 'rgba(255,255,255,0.12)' }}
            >
              {getInitials(localParticipant.name || localParticipant.identity || '')}
              <span className={styles.youLabel}>You</span>
            </div>
          )}
        </div>
      )}

      {controlsVisible && (
        <div className={styles.controlBar}>
          <button
            className={[styles.ctrlBtn, micMuted ? styles.ctrlBtnRed : ''].join(' ')}
            onClick={() => {
              const muted = !micMuted;
              setMicMuted(muted);
              lp?.setMicrophoneEnabled(!muted);
            }}
          >
            {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <button
            className={styles.ctrlBtnEnd}
            onClick={onEndCall}
          >
            <PhoneOff size={20} />
          </button>
          <button
            className={[styles.ctrlBtn, camMuted ? styles.ctrlBtnRed : ''].join(' ')}
            onClick={() => {
              const muted = !camMuted;
              setCamMuted(muted);
              lp?.setCameraEnabled(!muted);
            }}
          >
            {camMuted ? <VideoOff size={20} /> : <Video size={20} />}
          </button>
        </div>
      )}
    </div>
  );
}
