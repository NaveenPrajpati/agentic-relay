import { useAuth } from '@/context/AuthContext';
import { useJobHelperStore } from '@/features/job-helper/store';
import { Stack } from 'expo-router';
import { useEffect } from 'react';

/**
 * Feature layout. Besides the Stack, it bridges the auth token from React
 * context into the Zustand store so store actions can stay token-free.
 */
export default function JobHelperLayout() {
  const { token } = useAuth();
  const setAuthToken = useJobHelperStore((s) => s.setAuthToken);

  useEffect(() => {
    setAuthToken(token);
  }, [token, setAuthToken]);

  return (
    <Stack screenOptions={{ headerShown: true, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="search" options={{ title: 'Find jobs' }} />
      <Stack.Screen name="applications" options={{ title: 'Applications' }} />
      <Stack.Screen name="application/[id]" options={{ title: 'Application' }} />
      <Stack.Screen name="resume" options={{ title: 'Resume' }} />
    </Stack>
  );
}
