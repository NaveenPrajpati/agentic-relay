/**
 * Where a tapped notification lands.
 *
 * Kept apart from the Expo plumbing so the mapping can be read — and tested — as
 * the one thing it is: the server's `data.type` on one side, a route in this app
 * on the other. Every type the backend sends is listed here; each is raised by
 * the `triggers.py` of the agent it belongs to, under `server/app/agents`.
 *
 * An unrecognised type returns null, which means "open the app and stay put".
 * Tapping always foregrounds the app regardless, so that degrades to landing
 * wherever the user last was — the right outcome for a build that predates a
 * notification type the server has started sending.
 */

/** Payload values arrive as JSON and are typed as unknown, so every read is
 *  narrowed rather than asserted — a number where a string was expected should
 *  drop out of the route, not end up in it as "[object Object]". */
function str(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

/**
 * `URLSearchParams` is only partially polyfilled in React Native, so the query
 * is assembled by hand. Undefined values are dropped rather than serialised:
 * `?roadmapId=undefined` is a filter that matches nothing, which the digest
 * screen would render as an empty archive.
 */
function query(params: Record<string, string | undefined>): string {
  const pairs = Object.entries(params)
    .filter((entry): entry is [string, string] => !!entry[1])
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
}

/**
 * The three learning notifications are the same artefact — a digest, a revision
 * and a re-teach — and all three are about one topic, so they land on that
 * topic's screen: the lesson is there, unread, with its recall check attached and
 * answerable in place.
 *
 * They used to open the archive filtered to the topic, which was the closest
 * thing available before topics had a route of their own. It could show the
 * lesson but not accept the check, so acting on the notification meant a second
 * hop to Today. A payload without both ids still falls back to the archive, since
 * the topic route cannot be addressed without them.
 */
const DIGEST_TYPES = ['learning_digest', 'learning_revision', 'learning_reteach'];

/**
 * A spaced-repetition review that has come due. It names the topic due soonest,
 * and the review is taken on that topic's screen — so it shares the digest
 * types' destination, but not their fallback: with no topic to address there is
 * no digest to show either, and Today is where due reviews are listed.
 */
const REVIEW_TYPE = 'learning_review';

export function routeForNotification(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  const type = str(payload.type);
  if (!type) return null;

  if (type === REVIEW_TYPE) {
    const roadmapId = str(payload.roadmapId);
    const topicId = str(payload.topicId);
    return roadmapId && topicId
      ? `/learning/${encodeURIComponent(roadmapId)}/${encodeURIComponent(topicId)}`
      : '/learning';
  }

  // Due flashcards are one deck, not one card, so the deck is where it goes.
  if (type === 'learning_cards') return '/learning/cards';

  if (DIGEST_TYPES.includes(type)) {
    const roadmapId = str(payload.roadmapId);
    const topicId = str(payload.topicId);
    // Encoded for the same reason the query values are: an id carrying a slash
    // would otherwise add a path segment and address a route nobody chose.
    if (roadmapId && topicId) {
      return `/learning/${encodeURIComponent(roadmapId)}/${encodeURIComponent(topicId)}`;
    }
    return `/learning/digests${query({ roadmapId, topicId })}`;
  }

  // The agenda is what the digest is a summary of — the tasks themselves, in
  // the same overdue/today/upcoming order the notification body lists them.
  if (type === 'pa_digest') return '/personal-assistant/agenda';

  // A due-date reminder names exactly one task, so it opens that task rather
  // than the list it sits in: the reminder is a prompt to finish, reschedule or
  // drop it, and all three are on the detail screen. Unlike every other type
  // here this one is raised on the device, by `personal-assistant/reminders`.
  if (type === 'pa_task_due') {
    const taskId = str(payload.taskId);
    // Without an id there is no detail route to address; the agenda is the
    // nearest screen that still contains the task the reminder was about.
    return taskId
      ? `/personal-assistant/task/${encodeURIComponent(taskId)}`
      : '/personal-assistant/agenda';
  }

  // A follow-up nudge is about applications that have gone quiet, and the list
  // is where they can be acted on — the notification names a count, not one
  // application, so there is no single detail route to open.
  if (type === 'job_followup') return '/job-helper/applications';

  // A price drop names one product, but every tracked product lives on the one
  // tracker screen, so the id travels as a parameter that marks its card.
  if (type === 'price_drop') {
    return `/price-tracker${query({ productId: str(payload.productId) })}`;
  }

  return null;
}
