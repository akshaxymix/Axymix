import { useState, useRef, useEffect, useCallback } from 'react';
import { useSpeakingParticipants, useLocalParticipant } from '@livekit/components-react';
import { LayoutGrid, MoreVertical } from 'lucide-react';
import { Track } from 'livekit-client';
import Tile from './Tile';
import Filmstrip from './Filmstrip';
import styles from './SpeakerView.module.css';

// ── active-speaker hysteresis ─────────────────────────────────────────────────

const HYSTERESIS_MS = 500;

function useActiveSpeaker(participants) {
  const speakingParticipants = useSpeakingParticipants();
  const [activeSpeakerId, setActiveSpeakerId] = useState(null);
  const candidateTimer = useRef(null);
  const candidateRef = useRef(null);

  useEffect(() => {
    if (speakingParticipants.length === 0) return;

    const topSpeaker = speakingParticipants[0];
    if (topSpeaker.identity === activeSpeakerId) return;

    // New candidate — wait for hysteresis before switching
    if (candidateRef.current !== topSpeaker.identity) {
      candidateRef.current = topSpeaker.identity;
      clearTimeout(candidateTimer.current);
      candidateTimer.current = setTimeout(() => {
        setActiveSpeakerId(candidateRef.current);
      }, HYSTERESIS_MS);
    }
  }, [speakingParticipants, activeSpeakerId]);

  // Cleanup timer on unmount
  useEffect(() => () => clearTimeout(candidateTimer.current), []);

  // Bootstrap: if no activeSpeakerId set yet, pick first remote or first participant
  useEffect(() => {
    if (activeSpeakerId) return;
    const remote = participants.find((p) => p.identity !== null);
    if (remote) setActiveSpeakerId(remote.identity);
  }, [participants, activeSpeakerId]);

  return [activeSpeakerId, setActiveSpeakerId];
}

// ── portrait detection ────────────────────────────────────────────────────────

function detectObjectFit(participant) {
  const camPub = participant?.getTrackPublication(Track.Source.Camera);
  const dims = camPub?.track?.dimensions;
  if (dims && dims.width && dims.height) {
    // portrait if height > width
    return dims.height > dims.width ? 'contain' : 'cover';
  }
  return 'cover';
}

// ── component ─────────────────────────────────────────────────────────────────

export default function SpeakerView({
  participants,
  localParticipant,
  pinnedId,
  onPin,
  orientation = 'vertical',
  onSwitchToGrid,
  className = '',
}) {
  const { localParticipant: lkLocal } = useLocalParticipant();
  const effectiveLocal = localParticipant || lkLocal;

  const [activeSpeakerId, setActiveSpeakerId] = useActiveSpeaker(participants);
  const [objectFitOverride, setObjectFitOverride] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // lastSpokeMap: updated whenever speakingParticipants changes
  const speakingParticipants = useSpeakingParticipants();
  const lastSpokeMapRef = useRef(new Map());
  useEffect(() => {
    const now = Date.now();
    for (const p of speakingParticipants) {
      lastSpokeMapRef.current.set(p.identity, now);
    }
  }, [speakingParticipants]);

  // Resolve which participant is on the primary stage
  const primaryParticipant = (() => {
    if (activeSpeakerId) {
      const found = participants.find((p) => p.identity === activeSpeakerId);
      if (found) return found;
    }
    // fallback: first remote, or local
    const remote = participants.find((p) => p.identity !== effectiveLocal?.identity);
    return remote || effectiveLocal;
  })();

  const isLocalPrimary = primaryParticipant?.identity === effectiveLocal?.identity;

  // Participants for filmstrip = everyone except the one in primary stage
  const filmstripParticipants = participants.filter(
    (p) => p.identity !== primaryParticipant?.identity
  );

  // objectFit for primary
  const autoFit = primaryParticipant ? detectObjectFit(primaryParticipant) : 'cover';
  const objectFit = objectFitOverride ?? autoFit;

  const toggleMenu = useCallback((e) => {
    e.stopPropagation();
    setMenuOpen((v) => !v);
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    function handler(e) {
      closeMenu();
    }
    window.addEventListener('pointerdown', handler);
    return () => window.removeEventListener('pointerdown', handler);
  }, [menuOpen, closeMenu]);

  const handleSelectFilmstrip = useCallback((participant) => {
    setActiveSpeakerId(participant.identity);
    setObjectFitOverride(null);
  }, [setActiveSpeakerId]);

  const orientationClass = orientation === 'horizontal' ? styles.horizontal : styles.vertical;

  return (
    <div className={[styles.speakerView, orientationClass, className].filter(Boolean).join(' ')}>
      {/* ── Primary stage ── */}
      <div className={styles.stage}>
        {primaryParticipant && (
          <Tile
            key={activeSpeakerId}
            participant={primaryParticipant}
            isLocal={isLocalPrimary}
            size="large"
            objectFit={objectFit}
            isPinned={primaryParticipant.identity === pinnedId}
            onPin={() => onPin?.(primaryParticipant.identity)}
            className={[styles.stageTile, styles.fadeIn].join(' ')}
          />
        )}

        {/* Stage overlay buttons */}
        <div className={styles.stageOverlay}>
          {/* Grid toggle (top-left) */}
          <button
            className={styles.stageBtn}
            onClick={onSwitchToGrid}
            title="Switch to grid view"
            aria-label="Switch to grid view"
          >
            <LayoutGrid size={16} />
          </button>

          {/* Object-fit overflow menu (top-right) */}
          <div style={{ position: 'relative' }}>
            <button
              className={styles.stageBtn}
              onClick={toggleMenu}
              title="Video options"
              aria-label="Video options"
            >
              <MoreVertical size={16} />
            </button>
            {menuOpen && (
              <div
                className={styles.stageMenu}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div
                  className={[
                    styles.stageMenuItem,
                    objectFit === 'cover' ? styles.active : '',
                  ].join(' ')}
                  onClick={() => { setObjectFitOverride('cover'); closeMenu(); }}
                >
                  Fill frame (cover)
                </div>
                <div
                  className={[
                    styles.stageMenuItem,
                    objectFit === 'contain' ? styles.active : '',
                  ].join(' ')}
                  onClick={() => { setObjectFitOverride('contain'); closeMenu(); }}
                >
                  Fit video (contain)
                </div>
                <div
                  className={[
                    styles.stageMenuItem,
                    objectFitOverride === null ? styles.active : '',
                  ].join(' ')}
                  onClick={() => { setObjectFitOverride(null); closeMenu(); }}
                >
                  Auto-detect
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Filmstrip ── */}
      <Filmstrip
        participants={filmstripParticipants}
        localParticipant={effectiveLocal}
        activeSpeakerId={activeSpeakerId}
        pinnedId={pinnedId}
        onSelectParticipant={handleSelectFilmstrip}
        lastSpokeMap={lastSpokeMapRef.current}
      />
    </div>
  );
}
