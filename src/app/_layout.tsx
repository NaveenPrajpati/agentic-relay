import { useColors, useTheme, useThemeSync } from '@/components/ui/theme';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { useLearningStore } from '@/features/learning/store';
import { usePushNotifications } from '@/features/notifications/push';
import { inAppPath } from '@/navigation/apps';
import { queryClient } from '@/services/queryClient';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useGlobalSearchParams, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import Toast from 'react-native-toast-message';
import '../../global.css';
import '@/components/ui/webTheme';

function RootNavigator() {
  const { token, isReady } = useAuth();
  const segments = useSegments();
  const pathname = usePathname();

  const { redirect } = useGlobalSearchParams<{ redirect?: string }>();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const colors = useColors();
  const themeHydrated = useTheme((s) => s.hydrated);

  const pendingRedirect = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isReady || !token) return;
    useLearningStore.getState().fetchUnreadDigests();
  }, [isReady, token]);

  const inAuth = segments[0] === 'auth';

  const isPublicRoute = pathname === '/';

  const onAuthedAuthRoute =
    inAuth && (segments.includes('convert-guest') || segments.includes('verify-email'));

  useEffect(() => {
    if (!mounted || !isReady) return;
    if (!token && !inAuth && !isPublicRoute) {
      if (pathname && pathname !== '/') pendingRedirect.current = pathname;
      router.replace('/auth/login');
    } else if (token && inAuth && !onAuthedAuthRoute) {
      const target = inAppPath(redirect) ?? pendingRedirect.current ?? '/';
      pendingRedirect.current = null;
      router.replace(target);
    }
  }, [token, segments, mounted, isReady]);

  const routeSettled = token ? !inAuth || onAuthedAuthRoute : inAuth || isPublicRoute;

  usePushNotifications({ token, canNavigate: mounted && isReady && routeSettled });

  useEffect(() => {
    if (mounted && isReady && themeHydrated && routeSettled) {
      const frame = requestAnimationFrame(() => {
        SplashScreen.hideAsync().catch(() => {});
      });
      return () => cancelAnimationFrame(frame);
    }

    const bail = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 5000);
    return () => clearTimeout(bail);
  }, [mounted, isReady, themeHydrated, routeSettled]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,

        animation: 'fade',
        gestureEnabled: false,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(agents)" />
      <Stack.Screen name="(rag)" />
      <Stack.Screen name="auth" />

      <Stack.Screen
        name="account"
        options={{ animation: 'slide_from_right', gestureEnabled: true }}
      />
    </Stack>
  );
}

export default function MainLayout() {
  useThemeSync();
  const scheme = useTheme((s) => s.scheme);

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <RootNavigator />
        <Toast />
      </QueryClientProvider>
    </AuthProvider>
  );
}
