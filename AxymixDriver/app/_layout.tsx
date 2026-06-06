import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '../stores/authStore';
import { useChatStore } from '../stores/chatStore';

function AuthGuard() {
  const { driver, token, isLoading } = useAuthStore();
  const { connect, disconnect } = useChatStore();
  const segments = useSegments();
  const router = useRouter();

  // Connect / disconnect the driver socket when auth state changes
  useEffect(() => {
    if (token) {
      connect(token);
    } else {
      disconnect();
    }
  }, [token]);

  useEffect(() => {
    if (isLoading) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!driver && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (driver && inAuthGroup) {
      router.replace('/(app)');
    }
  }, [driver, isLoading, segments]);

  return null;
}

export default function RootLayout() {
  const initAuth = useAuthStore((s) => s.initAuth);

  useEffect(() => { initAuth(); }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <AuthGuard />
        <Stack screenOptions={{ headerShown: false }} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
