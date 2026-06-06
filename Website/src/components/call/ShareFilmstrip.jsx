import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Track } from 'livekit-client';
import { Monitor } from 'lucide-react';
import Tile from './Tile';
import styles from './ShareFilmstrip.module.css';

function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function nameToHue(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 360;
}

export default function ShareFilmstrip({
  participants = [],
  localParticipant,
  presenterIds = [],
  pinnedId,
  onSelectParticipant,
  lastSpokeMap,
  compressAudioOnly = false,
  className = '',
}) {
  const scrollRef = useRef(null);
  const [showTopFader, setShowTopFader] = useState(false);
  const [showBottomFader, setShowBottomFader] = useState(false);

  const presenterSet = useMemo(() => new Set(Array.isArray(presenterIds) ? presenterIds : [...presenterIds]), [presenterIds]);

  const updateFaders = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setShowTopFader(el.scrollTop > 4);
    setShowBottomFader(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateFaders, { passive: true });
    updateFaders();
    const ro = new ResizeObserver(updateFaders);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateFaders);
      ro.disconnect();
    };
  }, [updateFaders]);

  const hasCamera = (p) => {
    const pub = p?.getTrackPublication(Track.Source.Camera);
    return pub?.track && !pub.isMuted;
  };

  const audioOnlyParticipants = compressAudioOnly
    ? participants.filter((p) => !hasCamera(p))
    : [];

  const mainParticipants = compressAudioOnly
    ? participants.filter((p) => hasCamera(p))
    : [...participants];

  const presenters = mainParticipants.filter((p) => presenterSet.has(p.identity));
  const nonPresenters = mainParticipants.filter((p) => !presenterSet.has(p.identity));

  const pinned = nonPresenters.filter((p) => p.identity === pinnedId);
  const unpinned = nonPresenters.filter((p) => p.identity !== pinnedId);

  const spoke = (p) => lastSpokeMap?.get ? lastSpokeMap.get(p.identity) || 0 : 0;
  const recentSpeakers = unpinned
    .filter((p) => spoke(p) > 0)
    .sort((a, b) => spoke(b) - spoke(a));
  const rest = unpinned.filter((p) => spoke(p) === 0);

  const ordered = [...presenters, ...pinned, ...recentSpeakers, ...rest];

  return (
    <div className={[styles.strip, className].filter(Boolean).join(' ')}>
      {showTopFader && <div className={styles.faderTop} />}

      <div ref={scrollRef} className={styles.scroll}>
        {ordered.map((p) => {
          const isPresenter = presenterSet.has(p.identity);
          return (
            <div
              key={p.identity}
              className={styles.tileWrap}
              onClick={() => onSelectParticipant?.(p)}
            >
              <Tile
                participant={p}
                size="thumbnail"
                style={{ width: 160, height: 90, borderRadius: 6, cursor: 'pointer' }}
              />
              {isPresenter && (
                <div className={styles.presenterBadge}>
                  <Monitor size={10} />
                  <span>Presenting</span>
                </div>
              )}
            </div>
          );
        })}

        {localParticipant && (
          <div
            className={[styles.tileWrap, styles.selfTile].join(' ')}
            onClick={() => onSelectParticipant?.(localParticipant)}
          >
            <Tile
              participant={localParticipant}
              isLocal
              size="thumbnail"
              style={{ width: 160, height: 90, borderRadius: 6, cursor: 'pointer' }}
            />
            <div className={styles.youBadge}>You</div>
          </div>
        )}

        {compressAudioOnly && audioOnlyParticipants.length > 0 && (
          <div className={styles.audioPod}>
            <span className={styles.audioPodLabel}>Audio only</span>
            <div className={styles.audioPodRow}>
              {audioOnlyParticipants.slice(0, 5).map((p) => {
                const name = p.name || p.identity || '';
                const hue = nameToHue(name);
                return (
                  <div
                    key={p.identity}
                    className={styles.audioCircleWrap}
                    onClick={() => onSelectParticipant?.(p)}
                  >
                    <div
                      className={styles.audioCircle}
                      style={{ background: `hsl(${hue},50%,28%)` }}
                    >
                      {getInitials(name)}
                    </div>
                    <span className={styles.audioCircleName}>{name}</span>
                  </div>
                );
              })}
              {audioOnlyParticipants.length > 5 && (
                <div className={styles.audioCircleWrap}>
                  <div className={styles.audioCircle} style={{ background: 'rgba(255,255,255,0.08)' }}>
                    +{audioOnlyParticipants.length - 5}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showBottomFader && <div className={styles.faderBottom} />}
    </div>
  );
}
