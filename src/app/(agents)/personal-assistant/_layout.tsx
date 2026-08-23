import { useAuth } from '@/context/AuthContext';
import { usePersonalAssistantStore } from '@/features/personal-assistant/store';
import { Stack } from 'expo-router';
import { useEffect } from 'react';

/**
 * Feature layout. Besides the Stack, it bridges the auth token from React
 * context into the Zustand store so store actions can stay token-free.
 */
export default function PersonalAssistantLayout() {
  const { token } = useAuth();
  const setAuthToken = usePersonalAssistantStore((s) => s.setAuthToken);
  const hydrateReminders = usePersonalAssistantStore((s) => s.hydrateReminders);

  useEffect(() => {
    setAuthToken(token);
  }, [token, setAuthToken]);

  // Reads the saved reminders preference and re-schedules from the current task
  // list. It runs here rather than on the settings screen because the OS drops
  // pending local notifications on reinstall, and the due dates have moved on
  // since whenever the switch was last touched — so the reconciliation has to
  // happen on entering the feature, not on visiting the screen that owns the
  // toggle. It no-ops when reminders are off.
  useEffect(() => {
    if (token) hydrateReminders();
  }, [token, hydrateReminders]);

  return (
    <Stack screenOptions={{ headerShown: true, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="tasks" />
      <Stack.Screen name="task/[id]" />
      <Stack.Screen name="agenda" />
      <Stack.Screen name="notes" />
      <Stack.Screen name="memory" />
      <Stack.Screen name="settings" />
    </Stack>
  );
}
