import ChatBot from '@/components/layout/ChatBot';
import { SectionSidebar, useWideNav } from '@/components/ui/SectionNav';
import { useColors } from '@/components/ui/theme';
import { useOfflineCache } from '@/features/learning/useOfflineCache';
import { Stack, usePathname } from 'expo-router';
import { View } from 'react-native';

export default function LearningLayout() {
  const colors = useColors();
  const wide = useWideNav();
  // Mounted here rather than per screen: the cache is read once at startup and
  // written for the whole section, and this layout outlives navigation between
  // the screens that share it.
  useOfflineCache();
  // The tutor follows the learner across the section, so it's mounted once here
  // rather than per screen — that also keeps one chat thread alive as they
  // navigate. Settings is the exception: it's a form, with nothing to ask about.
  const pathname = usePathname();
  const showChat = pathname.split('/')[2] !== 'settings';

  return (
    <View className="bg-bg flex-1">
      {/* Sidebar and stack sit side by side, so the rail survives navigation
          instead of being re-mounted by each screen. Below the breakpoint it
          isn't rendered at all and `SectionNav`'s pills take over inside each
          screen's header. */}
      <View className="flex-1 flex-row">
        {wide && <SectionSidebar />}

        <View className="flex-1">
          {/* The native header is a real surface on device, so it takes the theme
              too — otherwise every screen behind this stack keeps a white bar. */}
          <Stack
            screenOptions={{
              headerShown: false,
              headerBackButtonDisplayMode: 'minimal',
              headerStyle: { backgroundColor: colors.bg },
              headerTintColor: colors.primary,
              headerTitleStyle: { color: colors.ink },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.bg },
            }}>
            <Stack.Screen name="index" />
            {/* With the rail visible these are lateral moves, not a drill-down,
                so the stack's own back-arrow header would be misleading. */}
            <Stack.Screen name="roadmaps" />
            <Stack.Screen name="[id]/index" options={{ title: 'Roadmap' }} />
            {/* A topic is a drill-down from its roadmap, and the only screen in
                the section that is. It carries its own back control. */}
            <Stack.Screen name="[id]/[topicId]" options={{ title: 'Topic' }} />
            <Stack.Screen name="practice" options={{ title: 'Practice' }} />
            <Stack.Screen name="cards" options={{ title: 'Flashcards' }} />
            <Stack.Screen name="quiz" />
            <Stack.Screen name="notes" options={{ title: 'My notes' }} />
            <Stack.Screen name="digests" options={{}} />
            <Stack.Screen name="misconceptions" options={{ title: 'Insights' }} />
            <Stack.Screen name="settings" options={{}} />
            <Stack.Screen name="help" options={{ title: 'How it works' }} />
          </Stack>
        </View>
      </View>

      {/* No wrapper: the tutor positions itself, and it needs to — collapsed it's
          a button clear of the home indicator, open it's a bottom sheet on a
          phone and a full-height docked panel on a wide screen. A fixed
          right-4/bottom-4 box could only ever be the first of those. */}
      {showChat && <ChatBot />}
    </View>
  );
}
