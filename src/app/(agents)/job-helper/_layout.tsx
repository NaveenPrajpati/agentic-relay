import { useAuth } from '@/context/AuthContext';
import { useJobHelperStore } from '@/features/job-helper/store';
import { useColors } from '@/components/ui/theme';
import { Stack } from 'expo-router';
import { useEffect } from 'react';

/**
 * Feature layout. Besides the Stack, it bridges the auth token from React
 * context into the Zustand store so store actions can stay token-free.
 */
export default function JobHelperLayout() {
  const { token } = useAuth();
  const colors = useColors();
  const setAuthToken = useJobHelperStore((s) => s.setAuthToken);

  useEffect(() => {
    setAuthToken(token);
  }, [token, setAuthToken]);

  return (
    <Stack
      // Themed like the learning stack's header: left at the defaults, iOS draws
      // a white bar over every pushed screen even in dark mode.
      screenOptions={{
        headerShown: true,
        headerBackButtonDisplayMode: 'minimal',
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.ink },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="search" options={{ title: 'Find jobs' }} />
      <Stack.Screen name="applications" options={{ title: 'Applications' }} />
      <Stack.Screen name="application/[id]" options={{ title: 'Application' }} />
      <Stack.Screen name="resume" options={{ title: 'Resume' }} />
    </Stack>
  );
}
