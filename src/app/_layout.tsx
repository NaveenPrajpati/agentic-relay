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

function RootNavigator() {
  const { token, isReady } = useAuth();
  const segments = useSegments();
  const pathname = usePathname();
  // Read globally rather than per-screen: this sits above the auth stack, so
  // the params it cares about belong to whichever screen is focused there.
  const { redirect } = useGlobalSearchParams<{ redirect?: string }>();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const colors = useColors();
  const themeHydrated = useTheme((s) => s.hydrated);

  // Where a signed-out user was headed when the gate below turned them away.
  // The `?redirect=` parameter covers the same ground for links the app builds
  // itself (the landing screen's cards), and is preferred because it survives a
  // web reload — this ref does not.
  const pendingRedirect = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isReady || !token) return;
    useLearningStore.getState().fetchUnreadDigests();
  }, [isReady, token]);

  const inAuth = segments[0] === 'auth';

  /**
   * The landing screen is the app's front door, so it is reachable without a
   * session: a first-time visitor sees what the products are before being asked
   * for an account. It stays the only public route — every card on it launches
   * into `(agents)` or `(rag)`, which the gate below still stops, and that
   * bounce is what stashes the destination for after sign-in.
   */
  const isPublicRoute = pathname === '/';

  const onAuthedAuthRoute =
    inAuth && (segments.includes('convert-guest') || segments.includes('verify-email'));

  useEffect(() => {
    if (!mounted || !isReady) return;
    if (!token && !inAuth && !isPublicRoute) {
      // Stash the intended destination (skip the home route — that's the default).
      if (pathname && pathname !== '/') pendingRedirect.current = pathname;
      router.replace('/auth/login');
    } else if (token && inAuth && !onAuthedAuthRoute) {
      // Leaving auth is routed from here for every way in — password, guest,
      // signup, password reset — rather than from each screen's submit handler.
      // A handler cannot see the token it just created (that state lands on the
      // next render, not in the closure it is running in), and a handler that
      // navigated anyway would be racing this effect for the same decision.
      const target = inAppPath(redirect) ?? pendingRedirect.current ?? '/';
      pendingRedirect.current = null;
      router.replace(target);
    }
  }, [token, segments, mounted, isReady]);

  // A signed-out visitor sitting on the landing screen is already where they
  // belong — without this the splash would hang over it until the 5s bail.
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
