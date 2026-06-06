import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import {
  useSpeakingParticipants,
  ControlBar,
} from '@livekit/components-react';
import { Columns2, LayoutGrid, Expand, Grid3X3, PenLine, Headphones } from 'lucide-react';
import ScreenShareContent from './ScreenShareContent';
import ShareFilmstrip from './ShareFilmstrip';
import AnnotationCanvas from './AnnotationCanvas';
import PresenterBanner from './PresenterBanner';
import GalleryGrid from './GalleryGrid';
import Tile from './Tile';
import styles from './ScreenShareLayout.module.css';

export default function ScreenShareLayout({
  screenShares,
  remoteParticipants,
  localParticipant,
  isLocalSharing,
}) {
  const speakingParticipants = useSpeakingParticipants();

  const [layoutMode, setLayoutMode] = useState('default');
  const [focusedShareIndex, setFocusedShareIndex] = useState(0);
  const [contentSplit, setContentSplit] = useState(60);
  const [annotating, setAnnotating] = useState(false);
  const [compressAudioOnly, setCompressAudioOnly] = useState(false);
  const [pinnedId, setPinnedId] = useState(null);
  const [activeSpeakerId, setActiveSpeakerId] = useState(null);
  const [theaterSwapped, setTheaterSwapped] = useState(false);

  const lastSpokeMap = useRef(new Map());
  const activeSpeakerTimerRef = useRef(null);

  useEffect(() => {
    const speaking = speakingParticipants;
    if (speaking.length > 0) {
      const top = speaking[0];
      const now = Date.now();
      speaking.forEach((p) => lastSpokeMap.current.set(p.identity, now));
      clearTimeout(activeSpeakerTimerRef.current);
      activeSpeakerTimerRef.current = setTimeout(() => {
        setActiveSpeakerId(top.identity);
      }, 500);
    }
    return () => clearTimeout(activeSpeakerTimerRef.current);
  }, [speakingParticipants]);

  const presenterIds = useMemo(
    () => screenShares.map((s) => s.participant.identity),
    [screenShares]
  );

  const primaryShare = screenShares[focusedShareIndex] || screenShares[0];

  const handleDividerDrag = useCallback((e) => {
    const container = e.currentTarget.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (ev) => {
      const x = ev.clientX - rect.left;
      const pct = Math.min(80, Math.max(20, (x / rect.width) * 100));
      setContentSplit(pct);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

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

  const activeParticipant = [...remoteParticipants, localParticipant].find((p) => p?.identity === activeSpeakerId) || remoteParticipants[0];

  function renderMultiShareContent() {
    if (screenShares.length <= 1) {
      return (
        <div className={styles.contentRegion}>
          {primaryShare && (
            <ScreenShareContent
              participant={primaryShare.participant}
              publication={primaryShare.publication}
              isLocal={primaryShare.participant.identity === localParticipant?.identity}
              className={styles.mainShare}
            />
          )}
          <AnnotationCanvas
            isActive={annotating}
            onClose={() => setAnnotating(false)}
            className={styles.annotationOverlay}
          />
        </div>
      );
    }

    if (focusedShareIndex !== null) {
      return (
        <div className={styles.contentRegion}>
          <div className={styles.thumbstrip}>
            {screenShares.map((s, i) => (
              <div
                key={s.participant.identity}
                className={[styles.thumbItem, i === focusedShareIndex ? styles.thumbItemActive : ''].join(' ')}
                onClick={() => setFocusedShareIndex(i)}
              >
                <ScreenShareContent
                  participant={s.participant}
                  publication={s.publication}
                  isLocal={s.participant.identity === localParticipant?.identity}
                  style={{ pointerEvents: 'none' }}
                />
              </div>
            ))}
          </div>
          <div className={styles.focusedShare}>
            <ScreenShareContent
              participant={primaryShare.participant}
              publication={primaryShare.publication}
              isLocal={primaryShare.participant.identity === localParticipant?.identity}
              style={{ width: '100%', height: '100%' }}
            />
            <AnnotationCanvas
              isActive={annotating}
              onClose={() => setAnnotating(false)}
              className={styles.annotationOverlay}
            />
          </div>
        </div>
      );
    }

    return (
      <div className={styles.contentRegion} style={{ display: 'flex' }}>
        <div style={{ flex: contentSplit, minWidth: 0, position: 'relative' }}>
          <ScreenShareContent
            participant={screenShares[0].participant}
            publication={screenShares[0].publication}
            isLocal={screenShares[0].participant.identity === localParticipant?.identity}
            style={{ width: '100%', height: '100%' }}
          />
        </div>
        <div className={styles.divider} onMouseDown={handleDividerDrag} />
        <div style={{ flex: 100 - contentSplit, minWidth: 0, position: 'relative' }}>
          <ScreenShareContent
            participant={screenShares[1].participant}
            publication={screenShares[1].publication}
            isLocal={screenShares[1].participant.identity === localParticipant?.identity}
            style={{ width: '100%', height: '100%' }}
          />
        </div>
        <AnnotationCanvas
          isActive={annotating}
          onClose={() => setAnnotating(false)}
          className={styles.annotationOverlay}
        />
      </div>
    );
  }

  function renderLayout() {
    if (layoutMode === 'default') {
      return (
        <div className={styles.defaultLayout}>
          {renderMultiShareContent()}
          <div className={styles.filmstripPane}>
            <ShareFilmstrip
              participants={remoteParticipants}
              localParticipant={localParticipant}
              presenterIds={presenterIds}
              pinnedId={pinnedId}
              onSelectParticipant={(p) => setPinnedId((prev) => prev === p.identity ? null : p.identity)}
              lastSpokeMap={lastSpokeMap.current}
              compressAudioOnly={compressAudioOnly}
            />
          </div>
        </div>
      );
    }

    if (layoutMode === 'side-by-side') {
      return (
        <div className={styles.sideBySideLayout}>
          <div className={styles.sideBySideContent}>
            {primaryShare && (
              <ScreenShareContent
                participant={primaryShare.participant}
                publication={primaryShare.publication}
                isLocal={primaryShare.participant.identity === localParticipant?.identity}
                style={{ width: '100%', height: '100%' }}
              />
            )}
            <AnnotationCanvas
              isActive={annotating}
              onClose={() => setAnnotating(false)}
              className={styles.annotationOverlay}
            />
          </div>
          <div className={styles.sideBySideParticipants}>
            <GalleryGrid
              participants={remoteParticipants}
              pinnedId={pinnedId}
              onPin={(id) => setPinnedId((prev) => prev === id ? null : id)}
              compressAudioOnly={compressAudioOnly}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>
      );
    }

    if (layoutMode === 'theater') {
      return (
        <div className={styles.theaterLayout}>
          <div className={styles.theaterContent}>
            {!theaterSwapped && primaryShare && (
              <ScreenShareContent
                participant={primaryShare.participant}
                publication={primaryShare.publication}
                isLocal={primaryShare.participant.identity === localParticipant?.identity}
                style={{ width: '100%', height: '100%' }}
              />
            )}
            {theaterSwapped && activeParticipant && (
              <Tile
                participant={activeParticipant}
                style={{ width: '100%', height: '100%', borderRadius: 0 }}
              />
            )}
            <AnnotationCanvas
              isActive={annotating}
              onClose={() => setAnnotating(false)}
              className={styles.annotationOverlay}
            />
          </div>
          {activeParticipant && (
            <div
              className={styles.theaterPip}
              onClick={() => setTheaterSwapped((v) => !v)}
            >
              {theaterSwapped && primaryShare ? (
                <ScreenShareContent
                  participant={primaryShare.participant}
                  publication={primaryShare.publication}
                  isLocal={primaryShare.participant.identity === localParticipant?.identity}
                  style={{ width: '100%', height: '100%' }}
                />
              ) : (
                <Tile
                  participant={activeParticipant}
                  size="thumbnail"
                  style={{ width: '100%', height: '100%', borderRadius: 6, cursor: 'pointer' }}
                />
              )}
            </div>
          )}
        </div>
      );
    }

    if (layoutMode === 'content-grid') {
      return (
        <div className={styles.contentGridLayout}>
          <div className={styles.contentGridShareTile}>
            {primaryShare && (
              <ScreenShareContent
                participant={primaryShare.participant}
                publication={primaryShare.publication}
                isLocal={primaryShare.participant.identity === localParticipant?.identity}
                style={{ width: '100%', height: '100%' }}
              />
            )}
          </div>
          {remoteParticipants.map((p) => (
            <div key={p.identity} className={styles.contentGridParticipant}>
              <Tile
                participant={p}
                style={{ width: '100%', height: '100%', borderRadius: 6 }}
              />
            </div>
          ))}
          {localParticipant && (
            <div className={styles.contentGridParticipant}>
              <Tile
                participant={localParticipant}
                isLocal
                style={{ width: '100%', height: '100%', borderRadius: 6 }}
              />
            </div>
          )}
        </div>
      );
    }

    return null;
  }

  return (
    <div className={styles.root}>
      {isLocalSharing && <PresenterBanner />}

      <div className={styles.toolbar}>
        <button
          style={layoutMode === 'default' ? activeBtnStyle : btnStyle}
          onClick={() => setLayoutMode('default')}
          title="Default layout"
        >
          <Columns2 size={16} />
        </button>
        <button
          style={layoutMode === 'side-by-side' ? activeBtnStyle : btnStyle}
          onClick={() => setLayoutMode('side-by-side')}
          title="Side by side"
        >
          <LayoutGrid size={16} />
        </button>
        <button
          style={layoutMode === 'theater' ? activeBtnStyle : btnStyle}
          onClick={() => setLayoutMode('theater')}
          title="Theater mode"
        >
          <Expand size={16} />
        </button>
        <button
          style={layoutMode === 'content-grid' ? activeBtnStyle : btnStyle}
          onClick={() => setLayoutMode('content-grid')}
          title="Content grid"
        >
          <Grid3X3 size={16} />
        </button>
        <button
          style={annotating ? activeBtnStyle : btnStyle}
          onClick={() => setAnnotating((v) => !v)}
          title="Annotate"
        >
          <PenLine size={16} />
        </button>
        <button
          style={compressAudioOnly ? activeBtnStyle : btnStyle}
          onClick={() => setCompressAudioOnly((v) => !v)}
          title="Compress audio-only"
        >
          <Headphones size={16} />
        </button>
      </div>

      <div className={styles.mainArea}>
        {renderLayout()}
      </div>

      <ControlBar variation="minimal" style={{ height: 64, flexShrink: 0 }} />
    </div>
  );
}
