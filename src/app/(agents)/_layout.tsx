import DrawerContent from '@/components/layout/DrawerContent';
import { useColors } from '@/components/ui/theme';
import { Drawer, DrawerToggleButton } from 'expo-router/drawer';
import { useWindowDimensions } from 'react-native';

export const unstable_settings = { anchor: 'assistant' };

export default function AgentsLayout() {
  const { width } = useWindowDimensions();
  const colors = useColors();
  const isMobile = width <= 800;

  return (
    <Drawer
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg, elevation: 0, shadowOpacity: 0 },
        headerTintColor: colors.ink,
        headerTitleStyle: { color: colors.ink },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },

        headerLeft: () => <DrawerToggleButton tintColor={colors.inkSoft} />,
        drawerStyle: { width: 256, backgroundColor: '#111827' },
        swipeEnabled: isMobile,
        overlayColor: 'rgba(0,0,0,0.5)',
      }}>
      <Drawer.Screen name="assistant" options={{ drawerLabel: 'Assistant', headerShown: false }} />
      <Drawer.Screen
        name="job-helper"
        options={{ drawerLabel: 'Job Helper', headerShown: false }}
      />
      <Drawer.Screen name="learning" options={{ title: 'Learning', headerShown: false }} />
      <Drawer.Screen
        name="personal-assistant"
        options={{ drawerLabel: 'Personal Assistant', headerShown: false }}
      />
      <Drawer.Screen
        name="price-tracker"
        options={{ drawerLabel: 'Price Tracker', headerShown: false }}
      />
    </Drawer>
  );
}
