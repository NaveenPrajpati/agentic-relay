/**
 * The app's single TanStack Query client.
 *
 * `@tanstack/react-query` has been a dependency for a while without a provider
 * mounted, so every screen fetched by hand: an effect on mount, a `loading`
 * flag, an `error` string, and a slice of Zustand to keep the result in. That is
 * fine until two screens want the same data — and it is how the digest switch
 * came to render from an assumption instead of from the server, because nothing
 * owned "the current state of the digest" except whichever screen last touched
 * it.
 *
 * Server state that several screens read now lives here instead. Genuinely
 * local state — the chat thread, form drafts, which filter chip is selected —
 * stays in Zustand and in components, which is what those are good at.
 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      /**
       * A phone spends most of its life with the screen off. Treating data
       * fetched two minutes ago as current avoids a refetch storm every time
       * the app is brought back, while still being short enough that a digest
       * toggled on another device shows up on the next visit.
       */
      staleTime: 2 * 60 * 1000,
      /**
       * Auth failures are the one thing retrying cannot fix — the token is
       * either accepted or it isn't, and three more attempts only delay the
       * error the user needs to see. Everything else gets one retry, which
       * covers the dropped-packet case without making a real outage feel like
       * a hang.
       */
      retry: (failureCount, error: any) => {
        const status = error?.response?.status;
        if (status === 401 || status === 403 || status === 404) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
    },
    mutations: {
      // A mutation that failed changed nothing; replaying it blind risks
      // applying it twice against a server that did receive the first one.
      retry: false,
    },
  },
});
