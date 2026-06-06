import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  useParticipants,
  useLocalParticipant,
  RoomAudioRenderer,
  ControlBar,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { LayoutGrid, Users, Headphones, PenLine } from 'lucide-react';
import GalleryGrid from './GalleryGrid';
import SpeakerView from './SpeakerView';
import MobileLayout from './MobileLayout';
import SelfViewPiP from './SelfViewPiP';
import ScreenShareLayout from './ScreenShareLayout';
import MobileShareLayout from './MobileShareLayout';
import Tile from './Tile';
import AnnotationCanvas from './AnnotationCanvas';

// ── mobile detection ──────────────────────────────────────────────────────────

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    function onResize() {
      setIsMobile(window.innerWidth < 768);
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return isMobile;
}

// ── component ─────────────────────────────────────────────────────────────────

export default function LayoutEngine({ onEndCall }) {
  const isMobile = useIsMobile();
  const allParticipants = useParticipants();
  const { localParticipant } = useLocalParticipant();

  const [viewMode, setViewMode] = useState('gallery'); // 'gallery' | 'speaker'
  const [pinnedId, setPinnedId] = useState(null);
  const [compressAudioOnly, setCompressAudioOnly] = useState(false);
  const [mainIsLocal, setMainIsLocal] = useState(false);
  const [annotating, setAnnotating] = useState(false);

  const remoteParticipants = allParticipants.filter(
    (p) => p.identity !== localParticipant?.identity
  );

  const screenShares = useMemo(() => {
    return allParticipants
      .map((p) => {
        const pub = p.getTrackPublication(Track.Source.ScreenShare);
        if (!pub || !pub.track || pub.isMuted) return null;
        const isLocal = p.identity === localParticipant?.identity;
        if (!isLocal && !pub.isSubscribed) return null;
        return { participant: p, publication: pub };
      })
      .filter(Boolean);
  }, [allParticipants, localParticipant]);

  const isSharing = screenShares.length > 0;
  const isLocalSharing = screenShares.some(
    (s) => s.participant.identity === localParticipant?.identity
  );

  // Force speaker view for 1:1 calls
  const effectiveViewMode =
    remoteParticipants.length === 1 ? 'speaker' : viewMode;

  const handlePin = useCallback((identity) => {
    setPinnedId((prev) => (prev === identity ? null : identity));
  }, []);

  const handleSwitchToGrid = useCallback(() => {
    setViewMode('gallery');
  }, []);

  const handleEndCall = useCallback(() => {
    onEndCall?.();
  }, [onEndCall]);

  // ── floating button styles ────────────────────────────────────────────────

  const btnStyle = {
    background: 'rgba(0,0,0,0.55)',
    backdropFilter: 'blur(6px)',
    border: 'none',
    color: 'rgba(255,255,255,0.85)',
    width: 36,
    height: 36,
    borderRadius: 8,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background 0.15s',
  };

  const activeBtnStyle = {
    ...btnStyle,
    color: '#2196f3',
    background: 'rgba(33,150,243,0.15)',
  };

  // ── container style ───────────────────────────────────────────────────────

  const containerStyle = {
    position: 'relative',
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    background: '#0f0f1a',
    overflow: 'hidden',
  };

  const mainAreaStyle = {
    flex: 1,
    minHeight: 0,
    position: 'relative',
  };

  // ── render: mobile with screen share ─────────────────────────────────────

  if (isMobile && isSharing) {
    return (
      <div style={containerStyle}>
        <RoomAudioRenderer />
        <MobileShareLayout
          screenShares={screenShares}
          remoteParticipants={remoteParticipants}
          localParticipant={localParticipant}
          isLocalSharing={isLocalSharing}
          onEndCall={handleEndCall}
        />
      </div>
    );
  }

  // ── render: mobile ────────────────────────────────────────────────────────

  if (isMobile) {
    return (
      <div style={containerStyle}>
        <RoomAudioRenderer />
        <MobileLayout
          participants={remoteParticipants}
          localParticipant={localParticipant}
          onEndCall={handleEndCall}
          style={{ flex: 1, minHeight: 0 }}
        />
      </div>
    );
  }

  // ── render: desktop with screen share ────────────────────────────────────

  if (!isMobile && isSharing) {
    return (
      <div style={containerStyle}>
        <RoomAudioRenderer />
        <ScreenShareLayout
          screenShares={screenShares}
          remoteParticipants={remoteParticipants}
          localParticipant={localParticipant}
          isLocalSharing={isLocalSharing}
          onEndCall={handleEndCall}
        />
      </div>
    );
  }

  // ── render: desktop, no remote participants ───────────────────────────────

  if (remoteParticipants.length === 0) {
    return (
      <div style={containerStyle}>
        <RoomAudioRenderer />
        <div
          style={{
            ...mainAreaStyle,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            color: 'rgba(255,255,255,0.5)',
          }}
        >
          {localParticipant && (
            <SelfViewPiP />
          )}
          <Users size={48} style={{ opacity: 0.3 }} />
          <p style={{ margin: 0, fontSize: 16, fontWeight: 500 }}>
            Waiting for others to join…
          </p>
        </div>
        <ControlBar variation="minimal" style={{ height: 64, flexShrink: 0 }} />
      </div>
    );
  }

  // ── render: desktop, 1:1 call ─────────────────────────────────────────────

  if (remoteParticipants.length === 1) {
    const mainParticipant = mainIsLocal ? localParticipant : remoteParticipants[0];
    const pipParticipant  = mainIsLocal ? remoteParticipants[0] : localParticipant;

    return (
      <div style={containerStyle}>
        <RoomAudioRenderer />
        <div style={mainAreaStyle}>
          <Tile
            participant={mainParticipant}
            isLocal={mainIsLocal}
            style={{ width: '100%', height: '100%' }}
          />
          {pipParticipant && (
            <div
              style={{
                position: 'absolute',
                bottom: 16,
                right: 16,
                width: 180,
                height: 101,
                borderRadius: 8,
                overflow: 'hidden',
                border: '2px solid rgba(255,255,255,0.85)',
                cursor: 'pointer',
                boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
                zIndex: 20,
              }}
              onClick={() => setMainIsLocal((v) => !v)}
              title="Click to swap"
            >
              <Tile
                participant={pipParticipant}
                isLocal={!mainIsLocal}
                size="thumbnail"
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          )}
        </div>
        <ControlBar variation="minimal" style={{ height: 64, flexShrink: 0 }} />
      </div>
    );
  }

  // ── render: desktop, multi-participant ───────────────────────────────────

  return (
    <div style={containerStyle}>
      <RoomAudioRenderer />

      {/* Floating control cluster (top-right) */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: 50,
          display: 'flex',
          gap: 8,
        }}
      >
        {/* Gallery / Speaker toggle */}
        <button
          style={viewMode === 'gallery' ? activeBtnStyle : btnStyle}
          onClick={() => setViewMode('gallery')}
          title="Gallery view"
          aria-label="Gallery view"
        >
          <LayoutGrid size={16} />
        </button>
        <button
          style={viewMode === 'speaker' ? activeBtnStyle : btnStyle}
          onClick={() => setViewMode('speaker')}
          title="Speaker view"
          aria-label="Speaker view"
        >
          <Users size={16} />
        </button>

        {/* Audio compression toggle */}
        <button
          style={compressAudioOnly ? activeBtnStyle : btnStyle}
          onClick={() => setCompressAudioOnly((v) => !v)}
          title="Compact audio-only tiles — removes camera-off participants from the grid and shows them as small circles"
          aria-label="Toggle compact audio-only tiles"
        >
          <Headphones size={16} />
        </button>

        {/* Annotation toggle */}
        <button
          style={annotating ? activeBtnStyle : btnStyle}
          onClick={() => setAnnotating((v) => !v)}
          title="Annotate"
          aria-label="Toggle annotation"
        >
          <PenLine size={16} />
        </button>
      </div>

      {/* Main content area */}
      <div style={mainAreaStyle}>
        {effectiveViewMode === 'gallery' ? (
          <GalleryGrid
            participants={remoteParticipants}
            pinnedId={pinnedId}
            onPin={handlePin}
            compressAudioOnly={compressAudioOnly}
            style={{ width: '100%', height: '100%' }}
          />
        ) : (
          <SpeakerView
            participants={remoteParticipants}
            localParticipant={localParticipant}
            pinnedId={pinnedId}
            onPin={handlePin}
            orientation="vertical"
            onSwitchToGrid={handleSwitchToGrid}
            style={{ width: '100%', height: '100%' }}
          />
        )}

        <AnnotationCanvas
          isActive={annotating}
          onClose={() => setAnnotating(false)}
          style={{ position: 'absolute', inset: 0, zIndex: 30, pointerEvents: annotating ? 'auto' : 'none' }}
        />

        <SelfViewPiP />
      </div>

      {/* Desktop control bar */}
      <ControlBar variation="minimal" style={{ height: 64, flexShrink: 0 }} />
    </div>
  );
}
