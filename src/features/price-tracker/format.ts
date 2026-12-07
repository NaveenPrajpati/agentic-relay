/**
 * Formatting and small derivations for the price tracker — the parts of the
 * screen that are arithmetic, kept out of it so they can be tested.
 */
import type { TrackedProduct } from './types';

export const MAX_TRACK_DAYS = 90;

/**
 * ₹1,04,999 — Indian grouping: the last three digits, then pairs.
 *
 * Done by hand rather than with `toLocaleString('en-IN')`, so the grouping
 * does not depend on which locale data the JS engine was built with.
 */
export function inr(amount: number): string {
  const digits = String(Math.abs(Math.round(amount)));
  const tail = digits.slice(-3);
  let head = digits.slice(0, -3);
  const groups: string[] = [];
  while (head.length > 2) {
    groups.unshift(head.slice(-2));
    head = head.slice(0, -2);
  }
  if (head) groups.unshift(head);
  return '₹' + [...groups, tail].join(',');
}

/** Whether the product is still inside its tracking window. */
export function isActive(product: Pick<TrackedProduct, 'expires_at'>, now = Date.now()): boolean {
  return new Date(product.expires_at).getTime() > now;
}

/** "12 days left", "Ends today", "Ended". */
export function timeLeft(product: Pick<TrackedProduct, 'expires_at'>, now = Date.now()): string {
  const ms = new Date(product.expires_at).getTime() - now;
  if (!(ms > 0)) return 'Ended';
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return 'Ends today';
  return days === 1 ? '1 day left' : `${days} days left`;
}

/** "just now", "5m ago", "3h ago", "2d ago". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (!(minutes >= 1)) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * How the listed price moved at its last change, or null if it has not changed
 * since tracking started (or only the card price did).
 */
export function lastMove(
  product: Pick<TrackedProduct, 'price' | 'previous_price'>
): { direction: 'down' | 'up'; amount: number } | null {
  const previous = product.previous_price;
  if (previous == null || previous === product.price) return null;
  return previous > product.price
    ? { direction: 'down', amount: previous - product.price }
    : { direction: 'up', amount: product.price - previous };
}

/** A whole number of days in range, or null — what the days field must hold. */
export function parseDays(text: string): number | null {
  if (!/^\d{1,3}$/.test(text.trim())) return null;
  const days = Number(text.trim());
  return days >= 1 && days <= MAX_TRACK_DAYS ? days : null;
}

/**
 * The server's reason for refusing, when it gave one.
 *
 * FastAPI puts a sentence in `detail` for the errors this feature raises itself
 * (an Amazon link, the tracking limit, an unreadable page) and an array of
 * field errors for a request that failed validation. Only the first is written
 * for a person, so anything else falls back to the caller's wording.
 */
export function errorMessage(error: unknown, fallback: string): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === 'string' && detail ? detail : fallback;
}
