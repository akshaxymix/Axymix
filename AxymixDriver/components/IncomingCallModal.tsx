import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { useCallStore } from '../stores/callStore';
import { Colors } from '../constants/colors';

export default function IncomingCallModal() {
  const { incomingCall, callState, acceptCall, rejectCall } = useCallStore();

  if (callState !== 'incoming' || !incomingCall) return null;

  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{incomingCall.from.name[0]?.toUpperCase()}</Text>
          </View>
          <Text style={styles.callerName}>{incomingCall.from.name}</Text>
          <Text style={styles.callType}>
            Incoming {incomingCall.callType === 'video' ? '📹 video' : '📞 audio'} call
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.rejectBtn} onPress={rejectCall}>
              <Text style={styles.rejectIcon}>✕</Text>
              <Text style={styles.rejectLabel}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.acceptBtn} onPress={acceptCall}>
              <Text style={styles.acceptIcon}>✓</Text>
              <Text style={styles.acceptLabel}>Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  avatarText: { fontSize: 32, color: Colors.white, fontWeight: '700' },
  callerName: { fontSize: 22, fontWeight: '700', color: Colors.navy, marginBottom: 6 },
  callType: { fontSize: 14, color: Colors.gray500, marginBottom: 32 },
  actions: { flexDirection: 'row', gap: 24 },
  rejectBtn: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: Colors.danger,
    alignItems: 'center', justifyContent: 'center',
  },
  rejectIcon: { fontSize: 24, color: Colors.white, fontWeight: '700' },
  rejectLabel: { fontSize: 11, color: Colors.danger, marginTop: 6, position: 'absolute', bottom: -20 },
  acceptBtn: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: Colors.success,
    alignItems: 'center', justifyContent: 'center',
  },
  acceptIcon: { fontSize: 24, color: Colors.white, fontWeight: '700' },
  acceptLabel: { fontSize: 11, color: Colors.success, marginTop: 6, position: 'absolute', bottom: -20 },
});
