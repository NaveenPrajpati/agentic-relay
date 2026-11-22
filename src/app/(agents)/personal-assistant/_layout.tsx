import { useAuth } from '@/context/AuthContext';
import { usePersonalAssistantStore } from '@/features/personal-assistant/store';
import { useColors } from '@/components/ui/theme';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

/**
 * Feature layout. Besides the Stack, it bridges the auth token from React
 * context into the Zustand store so store actions can stay token-free.
 */
export default function PersonalAssistantLayout() {
  const { token, isReady } = useAuth();
  const colors = useColors();
  const setAuthToken = usePersonalAssistantStore((s) => s.setAuthToken);
  const storeToken = usePersonalAssistantStore((s) => s.token);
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

  // Hold the screens back until the bridge above has actually run.
  //
  // Every screen in here fetches from its own mount effect, and React commits a
  // child's effects *before* its parent's — so opening /tasks or /agenda
  // directly, rather than navigating in from the chat, called the API before
  // this layout had handed the store a token. The first paint was "Not
  // authenticated" with a Retry that always worked, because by the time anyone
  // pressed it both effects had run.
  //
  // Two races, actually: the session is also read back from AsyncStorage, so on
  // a cold deep link `token` is still null for a tick regardless of effect
  // order. Waiting on `isReady` covers that one and waiting for `storeToken` to
  // catch up covers the other, and doing it here fixes every screen in the
  // feature at once — including ones not written yet, which is why this is not
  // an `if (token)` guard repeated in six mount effects.
  if (!isReady || (token && storeToken !== token)) {
    return (
      <View className="bg-bg flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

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
      <Stack.Screen name="tasks" />
      <Stack.Screen name="task/[id]" />
      <Stack.Screen name="agenda" />
      <Stack.Screen name="notes" />
      <Stack.Screen name="memory" />
      <Stack.Screen name="settings" />
    </Stack>
  );
}
