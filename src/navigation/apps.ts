import { router } from 'expo-router';

/**
 * This binary ships three things that are navigationally independent: a landing
 * screen (`app/index`), the RAG chatbot (`app/(rag)`) and the agent suite
 * (`app/(agents)`). The landing screen sits outside both groups, so it is a
 * launcher rather than a drawer route — nothing behind it, no drawer over it.
 *
 * Crossing between any two of them is a *launch*, not a navigation. Everything
 * here uses `replace`, so the root stack never holds more than one entry: there
 * is no back gesture out of RAG into the drawer, none out of the drawer into
 * RAG, and none out of either back into the landing screen. Returning to the
 * launcher is an explicit act — the drawer header, or RAG's sidebar.
 */

/** Where a switch into each destination lands. */
export const LANDING_ENTRY = '/';
export const RAG_ENTRY = '/rag-chatbot';
export const AGENTS_ENTRY = '/assistant';

/** Back to the launcher, from wherever. */
export function openLanding() {
  router.replace(LANDING_ENTRY);
}

/**
 * A `?redirect=` value, if it is somewhere this app can actually send someone.
 *
 * The landing screen's cards carry the destination through the auth flow as a
 * URL parameter, which on web means it is whatever a link says it is. Only an
 * in-app absolute path is honoured: `https://…` and `//evil.example` are both
 * things a browser would follow off-site, which would turn the login screen
 * into an open redirect. Anything else falls through to the caller's default.
 */
export function inAppPath(value?: string) {
  return value?.startsWith('/') && !value.startsWith('//') ? value : null;
}

/** Launch the RAG app. */
export function openRagApp() {
  router.replace(RAG_ENTRY);
}

/**
 * Launch the agent suite.
 *
 * @param href a route inside `(agents)` — defaults to the supervisor chat,
 *   which is that app's front door. The landing screen passes a skill route
 *   instead when the user picks one of the specialists directly.
 */
export function openAgentsApp(href: string = AGENTS_ENTRY) {
  router.replace(href);
}
