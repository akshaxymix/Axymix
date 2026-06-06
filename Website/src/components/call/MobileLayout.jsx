import { useState, useRef, useCallback, useEffect } from 'react';
import { useSpeakingParticipants, useLocalParticipant } from '@livekit/components-react';
import { PhoneOff, Mic, MicOff, Video, VideoOff, ArrowLeft, LayoutGrid, SwitchCamera } from 'lucide-react';
import { Track } from 'livekit-client';
import Tile from './Tile';
import styles from './MobileLayout.module.css';

// ── constants ─────────────────────────────────────────────────────────────────

const CONTROLS_HIDE_MS = 3000;
const HYSTERESIS_MS = 500;

// ── pinch distance helper ─────────────────────────────────────────────────────

function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

// ── grid column/template helpers ──────────────────────────────────────────────

function getGridStyle(count, isLandscape) {
  if (isLandscape || count >= 10) {
    return { gridTemplateColumns: 'repeat(3, 1fr)', gridTemplateRows: 'auto' };
  }
  if (count === 2) {
    return { gridTemplateColumns: '1fr', gridTemplateRows: '60fr 40fr' };
  }
  return { gridTemplateColumns: 'repeat(2, 1fr)', gridTemplateRows: 'auto' };
}

// For 2-participant layout: top tile spans full width (active speaker)
function getTileStyle(index, count, activePrimaryIndex) {
  if (count === 2 && index === activePrimaryIndex) {
    return {}; // handled by rows
  }
  if (count >= 3 && count <= 9 && index === activePrimaryIndex) {
    return { gridColumn: '1 / -1' };
  }
  return {};
}

// ── self-view tiny PiP (internal, mobile) ────────────────────────────────────

function MobilePiP({ localParticipant }) {
  const [pos, setPos] = useState({ x: null, y: null });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef(null);
  const ref = useRef(null);

  const W = 100;
  const H = 140;
  const MARGIN = 10;

  function snapCorner(cx, cy) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const x = cx < vw / 2 ? MARGIN : vw - W - MARGIN;
    const y = cy < vh / 2 ? MARGIN : vh - H - MARGIN;
    return { x, y };
  }

  useEffect(() => {
    const { x, y } = snapCorner(window.innerWidth, window.innerHeight);
    setPos({ x, y });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onTouchStart = useCallback((e) => {
    const t = e.touches[0];
    dragRef.current = { sx: t.clientX, sy: t.clientY, px: pos.x, py: pos.y };
    setIsDragging(true);
  }, [pos]);

  const onTouchMove = useCallback((e) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    const t = e.touches[0];
    const dx = t.clientX - dragRef.current.sx;
    const dy = t.clientY - dragRef.current.sy;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setPos({
      x: Math.max(MARGIN, Math.min(vw - W - MARGIN, dragRef.current.px + dx)),
      y: Math.max(MARGIN, Math.min(vh - H - MARGIN, dragRef.current.py + dy)),
    });
  }, []);

  const onTouchEnd = useCallback((e) => {
    dragRef.current = null;
    setIsDragging(false);
    const t = e.changedTouches[0];
    setPos(snapCorner(t.clientX, t.clientY));
  }, []);

  const camPub = localParticipant?.getTrackPublication(Track.Source.Camera);
  const hasVideo = !!(camPub?.track && !camPub.isMuted);

  if (pos.x === null) return null;

  return (
    <div
      ref={ref}
      style={{
        position: 'absolute',
        left: pos.x,
        top: pos.y,
        width: W,
        height: H,
        borderRadius: 10,
        overflow: 'hidden',
        zIndex: 30,
        border: '2px solid rgba(255,255,255,0.5)',
        cursor: isDragging ? 'grabbing' : 'grab',
        touchAction: 'none',
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <Tile
        participant={localParticipant}
        isLocal
        size="thumbnail"
        objectFit="cover"
        style={{ width: '100%', height: '100%', borderRadius: 8 }}
      />
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export default function MobileLayout({
  participants,
  localParticipant,
  onEndCall,
  className = '',
}) {
  const { localParticipant: lkLocal, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const effectiveLocal = localParticipant || lkLocal;

  const speakingParticipants = useSpeakingParticipants();

  // ── view state ────────────────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState('fullscreen'); // 'fullscreen' | 'grid'
  const [primaryId, setPrimaryId] = useState(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isLandscape, setIsLandscape] = useState(
    () => window.innerWidth > window.innerHeight
  );

  const hideTimer = useRef(null);
  const pinchStartDist = useRef(null);
  const pinchStartMode = useRef(null);

  // ── active speaker hysteresis ─────────────────────────────────────────────
  const candidateTimer = useRef(null);
  const candidateRef = useRef(null);

  useEffect(() => {
    if (speakingParticipants.length === 0) return;
    const top = speakingParticipants[0];
    if (top.identity === primaryId) return;
    if (candidateRef.current !== top.identity) {
      candidateRef.current = top.identity;
      clearTimeout(candidateTimer.current);
      candidateTimer.current = setTimeout(() => {
        setPrimaryId(candidateRef.current);
      }, HYSTERESIS_MS);
    }
  }, [speakingParticipants, primaryId]);

  // Bootstrap primaryId
  useEffect(() => {
    if (primaryId) return;
    const remote = participants.find((p) => p.identity !== effectiveLocal?.identity);
    if (remote) setPrimaryId(remote.identity);
  }, [participants, primaryId, effectiveLocal]);

  useEffect(() => () => {
    clearTimeout(candidateTimer.current);
    clearTimeout(hideTimer.current);
  }, []);

  // ── orientation tracking ──────────────────────────────────────────────────
  useEffect(() => {
    function onResize() {
      setIsLandscape(window.innerWidth > window.innerHeight);
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // ── controls auto-hide ────────────────────────────────────────────────────
  const resetHideTimer = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS);
  }, []);

  useEffect(() => {
    resetHideTimer();
  }, [resetHideTimer]);

  const handleTouch = useCallback(() => {
    if (viewMode === 'fullscreen') resetHideTimer();
  }, [viewMode, resetHideTimer]);

  // ── pinch gesture ─────────────────────────────────────────────────────────
  const onTouchStart = useCallback((e) => {
    handleTouch();
    if (e.touches.length === 2) {
      pinchStartDist.current = getTouchDistance(e.touches);
      pinchStartMode.current = viewMode;
    }
  }, [handleTouch, viewMode]);

  const onTouchMove = useCallback((e) => {
    if (e.touches.length !== 2 || pinchStartDist.current === null) return;
    const current = getTouchDistance(e.touches);
    const delta = current - pinchStartDist.current;
    if (pinchStartMode.current === 'fullscreen' && delta < -40) {
      pinchStartDist.current = null;
      setViewMode('grid');
    } else if (pinchStartMode.current === 'grid' && delta > 40) {
      pinchStartDist.current = null;
      setViewMode('fullscreen');
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    pinchStartDist.current = null;
    pinchStartMode.current = null;
  }, []);

  // ── camera/mic local state (optimistic, synced from hook on mount) ────────
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [facingMode, setFacingMode] = useState('user'); // 'user'=front, 'environment'=back

  // One-time sync once livekit reports actual state
  const didSync = useRef(false);
  useEffect(() => {
    if (didSync.current) return;
    didSync.current = true;
    setMicOn(isMicrophoneEnabled);
    setCameraOn(isCameraEnabled);
  }, [isMicrophoneEnabled, isCameraEnabled]);

  // ── mute / video toggles ──────────────────────────────────────────────────
  const toggleMute = useCallback(async () => {
    if (!effectiveLocal) return;
    const next = !micOn;
    setMicOn(next);
    try {
      await effectiveLocal.setMicrophoneEnabled(next);
    } catch (err) {
      console.error('[MobileLayout] toggleMute error:', err);
      setMicOn(!next);
    }
  }, [effectiveLocal, micOn]);

  const toggleVideo = useCallback(async () => {
    if (!effectiveLocal) return;
    const next = !cameraOn;
    setCameraOn(next);
    try {
      if (next) {
        // Re-enable: pass facingMode so iOS picks the right lens
        await effectiveLocal.setCameraEnabled(true, { facingMode });
      } else {
        await effectiveLocal.setCameraEnabled(false);
      }
    } catch (err) {
      console.error('[MobileLayout] toggleVideo error:', err);
      setCameraOn(!next);
    }
  }, [effectiveLocal, cameraOn, facingMode]);

  // ── camera flip (facingMode — works on all iOS/Android) ──────────────────
  const flipCamera = useCallback(async () => {
    if (!effectiveLocal) return;
    const newFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newFacing);
    if (cameraOn) {
      try {
        await effectiveLocal.setCameraEnabled(true, { facingMode: newFacing });
      } catch (err) {
        console.error('[MobileLayout] flipCamera error:', err);
        setFacingMode(facingMode);
      }
    }
  }, [effectiveLocal, facingMode, cameraOn]);

  // ── derived values ────────────────────────────────────────────────────────
  const remoteParticipants = participants.filter(
    (p) => p.identity !== effectiveLocal?.identity
  );

  const primaryParticipant =
    participants.find((p) => p.identity === primaryId) ||
    remoteParticipants[0] ||
    effectiveLocal;

  const showMinimap = remoteParticipants.length >= 2;

  // Minimap participants (remotes only, primary first)
  const minimapParticipants = [
    ...participants.filter((p) => p.identity === primaryId),
    ...remoteParticipants.filter((p) => p.identity !== primaryId),
  ];

  // ── grid ordering ─────────────────────────────────────────────────────────
  const gridParticipants = [
    ...(primaryParticipant ? [primaryParticipant] : []),
    ...participants.filter(
      (p) =>
        p.identity !== primaryParticipant?.identity &&
        p.identity !== effectiveLocal?.identity
    ),
    ...(effectiveLocal ? [effectiveLocal] : []),
  ];

  const activePrimaryIndex = 0; // primary is always first

  // ── fullscreen primary tile track ─────────────────────────────────────────
  const isPrimaryLocal = primaryParticipant?.identity === effectiveLocal?.identity;

  // ── render: grid view ─────────────────────────────────────────────────────
  if (viewMode === 'grid') {
    const gridStyle = getGridStyle(gridParticipants.length, isLandscape);
    return (
      <div
        className={[styles.mobile, className].filter(Boolean).join(' ')}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <button
          className={styles.backBtn}
          onClick={() => setViewMode('fullscreen')}
          aria-label="Back to fullscreen"
          style={{ top: `max(env(safe-area-inset-top, 0px), 16px)` }}
        >
          <ArrowLeft size={20} />
        </button>

        <div
          className={styles.grid}
          style={gridStyle}
        >
          {gridParticipants.map((participant, i) => {
            const isLocal = participant.identity === effectiveLocal?.identity;
            const tileStyle = getTileStyle(i, gridParticipants.length, activePrimaryIndex);
            return (
              <div
                key={participant.identity}
                className={styles.gridTile}
                style={tileStyle}
                onClick={() => {
                  setPrimaryId(participant.identity);
                  setViewMode('fullscreen');
                }}
              >
                <Tile
                  participant={participant}
                  isLocal={isLocal}
                  size="medium"
                  objectFit="cover"
                  style={{ width: '100%', height: '100%', borderRadius: 0 }}
                  cornerRadius={0}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── render: fullscreen view ───────────────────────────────────────────────
  return (
    <div
      className={[styles.mobile, className].filter(Boolean).join(' ')}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onClick={handleTouch}
    >
      {/* Primary tile */}
      <div className={styles.fullscreen}>
        {primaryParticipant && (
          <Tile
            participant={primaryParticipant}
            isLocal={isPrimaryLocal}
            size="large"
            objectFit="cover"
            className={styles.primaryTile}
            style={{ width: '100%', height: '100%', borderRadius: 0 }}
            cornerRadius={0}
          />
        )}
      </div>

      {/* Self PiP when 1:1 call (< 3 total participants incl. local) */}
      {participants.length < 3 && effectiveLocal && !isPrimaryLocal && (
        <MobilePiP localParticipant={effectiveLocal} />
      )}

      {/* Controls overlay */}
      <div className={[styles.overlay, controlsVisible ? styles.visible : ''].join(' ')}>
        {/* Minimap */}
        {showMinimap && (
          <div
            className={[
              styles.minimap,
              isLandscape ? styles.minimapLandscape : '',
            ].join(' ')}
          >
            {minimapParticipants.map((p) => {
              const isActive = p.identity === primaryParticipant?.identity;
              const camPub = p.getTrackPublication(Track.Source.Camera);
              const hasVideo = !!(camPub?.track && !camPub.isMuted);

              return (
                <div
                  key={p.identity}
                  className={[styles.minimapCircle, isActive ? styles.active : ''].join(' ')}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPrimaryId(p.identity);
                    resetHideTimer();
                  }}
                >
                  <Tile
                    participant={p}
                    isLocal={p.identity === effectiveLocal?.identity}
                    size="circle"
                    objectFit="cover"
                    style={{ width: '100%', height: '100%', borderRadius: '50%' }}
                    cornerRadius={9999}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Controls bar */}
        <div className={styles.controls}>
          <button
            className={[styles.controlBtn, styles.endBtn].join(' ')}
            onClick={(e) => { e.stopPropagation(); onEndCall?.(); }}
            aria-label="End call"
          >
            <PhoneOff size={22} />
          </button>

          <button
            className={[
              styles.controlBtn,
              !micOn ? styles.muteBtnInactive : styles.muteBtnActive,
            ].join(' ')}
            onClick={(e) => { e.stopPropagation(); toggleMute(); }}
            aria-label={micOn ? 'Mute' : 'Unmute'}
          >
            {micOn ? <Mic size={20} /> : <MicOff size={20} />}
          </button>

          <button
            className={[
              styles.controlBtn,
              !cameraOn ? styles.muteBtnInactive : styles.muteBtnActive,
            ].join(' ')}
            onClick={(e) => { e.stopPropagation(); toggleVideo(); }}
            aria-label={cameraOn ? 'Stop video' : 'Start video'}
          >
            {cameraOn ? <Video size={20} /> : <VideoOff size={20} />}
          </button>

          <button
            className={[styles.controlBtn, styles.muteBtnActive].join(' ')}
            onClick={(e) => { e.stopPropagation(); flipCamera(); }}
            aria-label="Switch camera"
          >
            <SwitchCamera size={20} />
          </button>

          <button
            className={[styles.controlBtn, styles.muteBtnActive].join(' ')}
            onClick={(e) => { e.stopPropagation(); setViewMode('grid'); }}
            aria-label="Grid view"
          >
            <LayoutGrid size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
