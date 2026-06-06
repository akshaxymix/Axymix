import { useRef, useState, useCallback } from 'react';
import { VideoTrack, useIsSpeaking } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Mic, MicOff, Pin } from 'lucide-react';
import styles from './Tile.module.css';

// ── helpers ──────────────────────────────────────────────────────────────────

function nameToGradient(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  const hue2 = (hue + 40) % 360;
  return `linear-gradient(135deg, hsl(${hue},55%,28%) 0%, hsl(${hue2},60%,18%) 100%)`;
}

function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// ── component ─────────────────────────────────────────────────────────────────

export default function Tile({
  participant,
  isLocal = false,
  size = 'medium',
  objectFit: objectFitProp = 'cover',
  isPinned = false,
  onPin,
  className = '',
  style = {},
  cornerRadius = 8,
}) {
  const [objectFit, setObjectFit] = useState(objectFitProp);
  const longPressTimer = useRef(null);
  const isSpeaking = useIsSpeaking(participant);

  // ── track resolution ──────────────────────────────────────────────────────
  const camPub = participant?.getTrackPublication(Track.Source.Camera);
  const micPub = participant?.getTrackPublication(Track.Source.Microphone);

  const hasVideo = (() => {
    if (!camPub?.track) return false;
    if (isLocal) return !camPub.isMuted;
    return !camPub.isMuted && camPub.isSubscribed;
  })();

  const isMicMuted = !micPub || micPub.isMuted;

  const trackRef = camPub
    ? { participant, publication: camPub, source: Track.Source.Camera }
    : null;

  // ── display name ──────────────────────────────────────────────────────────
  const rawName = participant?.name || participant?.identity || 'Participant';
  const displayName = isLocal ? `${rawName} (You)` : rawName;
  const initials = getInitials(rawName);
  const avatarBg = nameToGradient(rawName);

  // ── object-fit toggle ─────────────────────────────────────────────────────
  const toggleFit = useCallback(
    (e) => {
      e.stopPropagation();
      setObjectFit((prev) => (prev === 'cover' ? 'contain' : 'cover'));
    },
    []
  );

  // ── pin via context menu / long-press ─────────────────────────────────────
  const handleContextMenu = useCallback(
    (e) => {
      e.preventDefault();
      onPin?.();
    },
    [onPin]
  );

  const handleTouchStart = useCallback(() => {
    longPressTimer.current = setTimeout(() => {
      onPin?.();
    }, 600);
  }, [onPin]);

  const handleTouchEnd = useCallback(() => {
    clearTimeout(longPressTimer.current);
  }, []);

  // ── size-derived flags ────────────────────────────────────────────────────
  const isCircle = size === 'circle';
  const isThumbnail = size === 'thumbnail';
  const showFitBtn = hasVideo && !isCircle && !isThumbnail;

  // ── classes ───────────────────────────────────────────────────────────────
  const tileClass = [
    styles.tile,
    styles[size] || '',
    isSpeaking ? styles.speaking : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={tileClass}
      style={{ borderRadius: cornerRadius, ...style }}
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* ── video / avatar ── */}
      {hasVideo && trackRef ? (
        <VideoTrack
          trackRef={trackRef}
          className={styles.video}
          style={{ objectFit }}
        />
      ) : (
        <div className={styles.avatar} style={{ background: avatarBg }}>
          <span className={styles.initials}>{initials}</span>
          {isSpeaking && <div className={styles.audioRing} />}
        </div>
      )}

      {/* ── speaking glow ── */}
      {isSpeaking && (
        <div className={styles.speakingGlow} style={{ borderRadius: cornerRadius }} />
      )}

      {/* ── pin badge ── */}
      {isPinned && (
        <div className={styles.pinBadge}>
          <Pin size={12} />
        </div>
      )}

      {/* ── object-fit toggle ── */}
      {showFitBtn && (
        <button
          className={styles.fitBtn}
          onClick={toggleFit}
          title={objectFit === 'cover' ? 'Show full' : 'Fill frame'}
          aria-label={objectFit === 'cover' ? 'Show full' : 'Fill frame'}
        >
          {objectFit === 'cover' ? '⤢' : '⤡'}
        </button>
      )}

      {/* ── name / mic badge ── */}
      {!isCircle && (
        <div className={styles.badge}>
          <span className={styles.badgeName}>{displayName}</span>
          {isMicMuted ? (
            <MicOff size={14} className={styles.mutedIcon} />
          ) : (
            isSpeaking && <Mic size={14} className={styles.activeIcon} />
          )}
        </div>
      )}
    </div>
  );
}
