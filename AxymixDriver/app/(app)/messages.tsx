import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../stores/authStore';
import { useChatStore } from '../../stores/chatStore';
import { Colors } from '../../constants/colors';
import type { Message } from '../../types';

function MessageBubble({ msg, driverId }: { msg: Message; driverId: string }) {
  const isOwn = msg.sender_type === 'driver' && msg.sender_id === driverId;
  const time = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <View style={[styles.bubble, isOwn ? styles.bubbleOwn : styles.bubbleOther]}>
      {msg.is_emergency && (
        <View style={styles.emergencyTag}>
          <Text style={styles.emergencyTagText}>🚨 EMERGENCY</Text>
        </View>
      )}
      {!isOwn && <Text style={styles.senderName}>{msg.sender_name}</Text>}
      <Text style={[styles.bubbleText, isOwn && styles.bubbleTextOwn]}>{msg.content}</Text>
      <Text style={[styles.bubbleTime, isOwn && styles.bubbleTimeOwn]}>{time}</Text>
    </View>
  );
}

export default function MessagesScreen() {
  const { driver } = useAuthStore();
  const { messages, fetchMessages, sendMessage, markRead, isConnected, isSending } = useChatStore();
  const [text, setText] = useState('');
  const flatRef = useRef<FlatList>(null);

  useEffect(() => {
    if (!driver) return;
    fetchMessages();
    markRead();
    // Poll for new messages every 5 s (fallback when socket isn't delivering)
    const poll = setInterval(() => fetchMessages(), 5000);
    return () => clearInterval(poll);
  }, [driver]);

  const handleSend = async (emergency = false) => {
    const content = text.trim();
    if (!content) return;
    setText('');
    try {
      await sendMessage(content, undefined, emergency);
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send message');
    }
  };

  const confirmEmergency = () => {
    const content = text.trim();
    if (!content) {
      Alert.alert('Type a message first', 'Enter your emergency message before sending.');
      return;
    }
    Alert.alert(
      '🚨 Send Emergency Alert',
      `This will flag your message as an emergency and notify your dispatcher immediately.\n\nMessage: "${content}"`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send Emergency', style: 'destructive', onPress: () => handleSend(true) },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Dispatcher Chat</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: isConnected ? Colors.success : Colors.gray300 }]} />
            <Text style={styles.statusText}>{isConnected ? 'Connected' : 'Connecting…'}</Text>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {messages.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>💬</Text>
            <Text style={styles.emptyTitle}>No messages yet</Text>
            <Text style={styles.emptySubtitle}>Send a message to your dispatcher below.</Text>
          </View>
        ) : (
          <FlatList
            ref={flatRef}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={({ item }) => (
              <MessageBubble msg={item} driverId={driver?.id ?? ''} />
            )}
            contentContainerStyle={styles.messageList}
            onLayout={() => flatRef.current?.scrollToEnd({ animated: false })}
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Input row */}
        <View style={styles.inputRow}>
          <TouchableOpacity style={styles.emergencyBtn} onPress={confirmEmergency}>
            <Text style={styles.emergencyBtnText}>🚨</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.input}
            placeholder="Type a message…"
            placeholderTextColor={Colors.gray400}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!text.trim() || isSending) && styles.sendBtnDisabled]}
            onPress={() => handleSend(false)}
            disabled={!text.trim() || isSending}
          >
            {isSending ? (
              <ActivityIndicator color={Colors.white} size="small" />
            ) : (
              <Text style={styles.sendBtnText}>Send</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray50 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: Colors.navy,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: Colors.white },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  messageList: { padding: 16, gap: 8 },
  bubble: {
    maxWidth: '78%',
    borderRadius: 16,
    padding: 12,
    marginBottom: 4,
  },
  bubbleOwn: { backgroundColor: Colors.primary, alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleOther: { backgroundColor: Colors.white, alignSelf: 'flex-start', borderBottomLeftRadius: 4, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  emergencyTag: { backgroundColor: Colors.dangerLight, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginBottom: 6, alignSelf: 'flex-start' },
  emergencyTagText: { color: Colors.danger, fontSize: 11, fontWeight: '700' },
  senderName: { fontSize: 12, color: Colors.gray500, fontWeight: '600', marginBottom: 4 },
  bubbleText: { fontSize: 15, color: Colors.gray900 },
  bubbleTextOwn: { color: Colors.white },
  bubbleTime: { fontSize: 11, color: Colors.gray400, marginTop: 4, textAlign: 'right' },
  bubbleTimeOwn: { color: 'rgba(255,255,255,0.7)' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: Colors.gray900, marginBottom: 6 },
  emptySubtitle: { fontSize: 14, color: Colors.gray500, textAlign: 'center' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 12,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.gray100,
  },
  emergencyBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyBtnText: { fontSize: 20 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: Colors.gray900,
    maxHeight: 100,
    backgroundColor: Colors.gray50,
  },
  sendBtn: { backgroundColor: Colors.primary, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  sendBtnDisabled: { opacity: 0.4 },
  sendBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
});
