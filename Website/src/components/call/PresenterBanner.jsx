import { useLocalParticipant, VideoTrack } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Monitor } from 'lucide-react';
import styles from './PresenterBanner.module.css';

export default function PresenterBanner({ onStopSharing }) {
  const { localParticipant } = useLocalParticipant();

  const screenPub = localParticipant?.getTrackPublication(Track.Source.ScreenShare);
  const trackRef = screenPub
    ? { participant: localParticipant, publication: screenPub, source: Track.Source.ScreenShare }
    : null;

  async function handleStop() {
    await localParticipant?.setScreenShareEnabled(false);
    onStopSharing?.();
  }

  return (
    <div className={styles.banner}>
      <span className={styles.dot} />
      <Monitor size={14} className={styles.icon} />
      <span className={styles.label}>You are sharing your screen</span>

      {trackRef && (
        <div className={styles.monitor}>
          <VideoTrack trackRef={trackRef} className={styles.monitorVideo} />
        </div>
      )}

      <button className={styles.stopBtn} onClick={handleStop}>
        Stop Sharing
      </button>
    </div>
  );
}
