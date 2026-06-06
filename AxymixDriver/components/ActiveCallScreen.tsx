import { useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Platform } from 'react-native';
import { Room, Track, VideoPresets } from 'livekit-client';
import {
  AudioSession,
  VideoTrack,
  useTracks,
  useLocalParticipant,
  RoomContext,
  isTrackReference,
} from '@livekit/react-native';
import { useCallStore } from '../stores/callStore';
import { playConnected, stopAll } from '../utils/callSounds';
import { Colors } from '../constants/colors';

function CallContent({ callWith, callType, onEnd }: { callWith: string; callType: string; onEnd: () => void }) {
  const { localParticipant } = useLocalParticipant();
  const allTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }]);

  const remoteTracks = allTracks.filter(isTrackReference).filter(t => t.participant.sid !== localParticipant.sid);
  const localTrack = allTracks.filter(isTrackReference).find(t => t.participant.sid === localParticipant.sid);

  return (
    <View style={styles.container}>
      {/* Remote video — full screen */}
      {remoteTracks.length > 0 ? (
        <VideoTrack trackRef={remoteTracks[0]} style={styles.remoteVideo} objectFit="cover" />
      ) : (
        <View style={styles.noVideo}>
          <Text style={styles.noVideoAvatar}>{callWith[0]?.toUpperCase()}</Text>
          <Text style={styles.noVideoName}>{callWith}</Text>
          <Text style={styles.noVideoHint}>{callType === 'video' ? 'Camera off' : 'Audio call'}</Text>
        </View>
      )}

      {/* Local video — picture-in-picture */}
      {localTrack && callType === 'video' && (
        <VideoTrack trackRef={localTrack} style={styles.localVideo} objectFit="cover" mirror />
      )}

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerName}>{callWith}</Text>
        <Text style={styles.headerStatus}>Connected</Text>
      </View>

      {/* End call button */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.endBtn} onPress={onEnd}>
          <Text style={styles.endBtnIcon}>✕</Text>
          <Text style={styles.endBtnLabel}>End call</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function ActiveCallScreen() {
  const { activeCall, endCall } = useCallStore();

  const room = useMemo(() => new Room({
    adaptiveStream: true,
    dynacast: true,
    disconnectOnPageLeave: false,
    publishDefaults: {
      simulcast: true,
      videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      videoEncoding: { maxBitrate: 500_000, maxFramerate: 20 },
    },
  }), []);

  useEffect(() => {
    if (!activeCall) return;

    const connect = async () => {
      await stopAll(); // release expo-av audio session before LiveKit takes over
      if (Platform.OS === 'ios') await AudioSession.startAudioSession();
      await room.connect(activeCall.wsUrl, activeCall.token, { autoSubscribe: true });
      await room.localParticipant.setMicrophoneEnabled(true);
      if (activeCall.callType === 'video') {
        await room.localParticipant.setCameraEnabled(true);
      }
      playConnected();
    };

    const handleDisconnected = () => endCall();
    room.on('disconnected', handleDisconnected);

    connect().catch((err) => {
      console.error('[ActiveCall] connect failed:', err);
      endCall();
    });

    return () => {
      room.off('disconnected', handleDisconnected);
      room.disconnect();
      if (Platform.OS === 'ios') AudioSession.stopAudioSession();
    };
  }, [activeCall?.roomName]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!activeCall) return null;

  return (
    <Modal visible animationType="slide" statusBarTranslucent>
      <RoomContext.Provider value={room}>
        <CallContent
          callWith={activeCall.with.name}
          callType={activeCall.callType}
          onEnd={endCall}
        />
      </RoomContext.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  remoteVideo: { flex: 1 },
  noVideo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.navy,
  },
  noVideoAvatar: { fontSize: 64, color: Colors.white, fontWeight: '700', marginBottom: 12 },
  noVideoName: { fontSize: 22, color: Colors.white, fontWeight: '700', marginBottom: 6 },
  noVideoHint: { fontSize: 14, color: 'rgba(255,255,255,0.5)' },
  localVideo: {
    position: 'absolute',
    top: 60,
    right: 16,
    width: 100,
    height: 140,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  headerName: { fontSize: 20, fontWeight: '700', color: Colors.white },
  headerStatus: { fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  footer: {
    position: 'absolute',
    bottom: 48,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  endBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endBtnIcon: { fontSize: 24, color: Colors.white, fontWeight: '700' },
  endBtnLabel: { fontSize: 11, color: Colors.white, marginTop: 4 },
});
