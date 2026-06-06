import { useMemo } from 'react';
import { useIsSpeaking } from '@livekit/components-react';
import { Track } from 'livekit-client';
import Tile from './Tile';
import styles from './GalleryGrid.module.css';

// ── grid sizing table ─────────────────────────────────────────────────────────

function getGridDimensions(count) {
  if (count <= 0) return { cols: 1, rows: 1, maxVisible: 0 };
  if (count === 1) return { cols: 1, rows: 1, maxVisible: 1 };
  if (count === 2) return { cols: 2, rows: 1, maxVisible: 2 };
  if (count <= 4) return { cols: 2, rows: 2, maxVisible: 4 };
  if (count <= 6) return { cols: 3, rows: 2, maxVisible: 6 };
  if (count <= 9) return { cols: 3, rows: 3, maxVisible: 9 };
  if (count <= 16) return { cols: 4, rows: 4, maxVisible: 16 };
  return { cols: 5, rows: 5, maxVisible: 25 };
}

function getGap(count) {
  if (count >= 10) return 4;
  if (count >= 5) return 8;
  return 12;
}

function getBadgeFontSize(count) {
  if (count >= 17) return '11px';
  if (count >= 10) return '12px';
  return '13px';
}

// ── audio-only participant mini-circle ────────────────────────────────────────

function AudioPodCircle({ participant }) {
  const isSpeaking = useIsSpeaking(participant);
  const name = participant?.name || participant?.identity || '?';
  const initials = name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // simple hue from name
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  const bg = `linear-gradient(135deg, hsl(${hue},55%,28%) 0%, hsl(${(hue + 40) % 360},60%,18%) 100%)`;

  return (
    <div className={styles.audioPodItem}>
      <div
        className={[styles.audioPodCircle, isSpeaking ? styles.audioPodSpeaking : ''].join(' ')}
        style={{ background: bg }}
        title={name}
      >
        {initials}
      </div>
      <div className={styles.audioPodLabel}>{name.split(' ')[0]}</div>
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export default function GalleryGrid({
  participants,
  pinnedId,
  onPin,
  compressAudioOnly = false,
  className = '',
}) {
  // ── separate audio-only when compression is active ────────────────────────
  const { gridParticipants, audioOnlyParticipants } = useMemo(() => {
    if (!compressAudioOnly) {
      return { gridParticipants: participants, audioOnlyParticipants: [] };
    }

    const grid = [];
    const audioOnly = [];

    for (const p of participants) {
      const camPub = p.getTrackPublication(Track.Source.Camera);
      const hasVideo = !!(camPub?.track && !camPub.isMuted && camPub.isSubscribed);
      if (hasVideo) {
        grid.push(p);
      } else {
        audioOnly.push(p);
      }
    }

    return { gridParticipants: grid, audioOnlyParticipants: audioOnly };
  }, [participants, compressAudioOnly]);

  // ── sort: pinned first ────────────────────────────────────────────────────
  const orderedParticipants = useMemo(() => {
    if (!pinnedId) return gridParticipants;
    const pinned = gridParticipants.find((p) => p.identity === pinnedId);
    const rest = gridParticipants.filter((p) => p.identity !== pinnedId);
    return pinned ? [pinned, ...rest] : gridParticipants;
  }, [gridParticipants, pinnedId]);

  const totalCount = orderedParticipants.length;
  const { cols, rows, maxVisible } = getGridDimensions(totalCount);
  const gap = getGap(totalCount);
  const badgeFontSize = getBadgeFontSize(totalCount);

  const visibleParticipants = orderedParticipants.slice(0, maxVisible);
  const overflowCount = Math.max(0, totalCount - maxVisible);

  // ── empty state ───────────────────────────────────────────────────────────
  if (totalCount === 0 && audioOnlyParticipants.length === 0) {
    return (
      <div className={[styles.wrapper, className].filter(Boolean).join(' ')}>
        <div className={styles.empty}>
          <span>Waiting for others to join…</span>
        </div>
      </div>
    );
  }

  return (
    <div className={[styles.wrapper, className].filter(Boolean).join(' ')}>
      {totalCount > 0 && (
        <div
          className={styles.grid}
          style={{
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            gridTemplateRows: `repeat(${rows}, 1fr)`,
            '--gap': `${gap}px`,
            '--tile-badge-font-size': badgeFontSize,
          }}
        >
          {visibleParticipants.map((participant) => {
            const isPin = participant.identity === pinnedId;
            return (
              <div key={participant.identity} className={styles.tile}>
                <Tile
                  participant={participant}
                  isPinned={isPin}
                  onPin={() => onPin?.(participant.identity)}
                  size={totalCount >= 10 ? 'small' : 'medium'}
                  style={{ width: '100%', height: '100%' }}
                />
              </div>
            );
          })}

          {overflowCount > 0 && (
            <div className={styles.overflowBadge}>
              +{overflowCount}
            </div>
          )}
        </div>
      )}

      {audioOnlyParticipants.length > 0 && (
        <div className={styles.audioPod}>
          {audioOnlyParticipants.map((p) => (
            <AudioPodCircle key={p.identity} participant={p} />
          ))}
        </div>
      )}
    </div>
  );
}
