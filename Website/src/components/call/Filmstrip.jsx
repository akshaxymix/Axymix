import { useRef, useState, useCallback, useEffect } from 'react';
import { Pin } from 'lucide-react';
import Tile from './Tile';
import styles from './Filmstrip.module.css';

// ── ordering helpers ──────────────────────────────────────────────────────────

function buildOrderedThumbs(participants, localParticipant, activeSpeakerId, pinnedId, lastSpokeMap) {
  const remotes = participants.filter(
    (p) => p.identity !== localParticipant?.identity
  );

  const active = remotes.find((p) => p.identity === activeSpeakerId);
  const pinned = remotes.filter(
    (p) => p.identity === pinnedId && p.identity !== activeSpeakerId
  );
  const rest = remotes
    .filter(
      (p) => p.identity !== activeSpeakerId && p.identity !== pinnedId
    )
    .sort((a, b) => {
      const ta = lastSpokeMap?.get(a.identity) ?? 0;
      const tb = lastSpokeMap?.get(b.identity) ?? 0;
      return tb - ta;
    });

  const ordered = [];
  if (active) ordered.push(active);
  ordered.push(...pinned);
  ordered.push(...rest);

  return ordered;
}

// ── component ─────────────────────────────────────────────────────────────────

export default function Filmstrip({
  participants,
  localParticipant,
  activeSpeakerId,
  pinnedId,
  onSelectParticipant,
  lastSpokeMap,
  className = '',
}) {
  const scrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const ordered = buildOrderedThumbs(
    participants,
    localParticipant,
    activeSpeakerId,
    pinnedId,
    lastSpokeMap
  );

  // ── overflow detection ────────────────────────────────────────────────────

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      ro.disconnect();
    };
  }, [updateScrollState, ordered.length]);

  // ── wheel → horizontal scroll ─────────────────────────────────────────────

  const onWheel = useCallback((e) => {
    const el = scrollRef.current;
    if (!el) return;
    // shift+wheel or plain wheel both scroll horizontally
    if (e.deltaY !== 0) {
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
  }, []);

  // ── arrow buttons ─────────────────────────────────────────────────────────

  const scrollBy = useCallback((dir) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 320, behavior: 'smooth' });
  }, []);

  // ── render ────────────────────────────────────────────────────────────────

  if (ordered.length === 0) return null;

  return (
    <div className={[styles.filmstrip, className].filter(Boolean).join(' ')}>
      {canScrollLeft && <div className={styles.faderLeft} />}
      {canScrollRight && <div className={styles.faderRight} />}

      {canScrollLeft && (
        <button
          className={[styles.navBtn, styles.navLeft].join(' ')}
          onClick={() => scrollBy(-1)}
          aria-label="Scroll left"
        >
          ‹
        </button>
      )}

      {canScrollRight && (
        <button
          className={[styles.navBtn, styles.navRight].join(' ')}
          onClick={() => scrollBy(1)}
          aria-label="Scroll right"
        >
          ›
        </button>
      )}

      <div
        ref={scrollRef}
        className={styles.scrollContainer}
        onWheel={onWheel}
      >
        {ordered.map((participant) => {
          const isLocal = participant.identity === localParticipant?.identity;
          const isActive = participant.identity === activeSpeakerId;
          const isPinned = participant.identity === pinnedId;

          const thumbClass = [
            styles.thumb,
            isActive ? styles.activeThumb : '',
            isLocal ? styles.selfThumb : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={participant.identity}
              className={thumbClass}
              onClick={() => onSelectParticipant?.(participant)}
            >
              <Tile
                participant={participant}
                isLocal={isLocal}
                size="thumbnail"
                objectFit="cover"
                style={{ width: '100%', height: '100%', borderRadius: 4 }}
              />
              {isPinned && (
                <div className={styles.pinOverlay}>
                  <Pin size={11} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
