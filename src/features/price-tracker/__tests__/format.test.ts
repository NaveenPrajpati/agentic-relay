/**
 * The price tracker's arithmetic.
 *
 * Worth pinning because every one of these is a number a person acts on: a
 * price printed with the wrong grouping reads as a different price, and a
 * tracking window that says "1 day left" after it ended is a product the user
 * believes is still being watched.
 */
import { ago, errorMessage, inr, isActive, lastMove, parseDays, timeLeft } from '../format';

const NOW = new Date('2026-12-07T10:00:00.000Z').getTime();
const inHours = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

describe('inr', () => {
  it.each([
    [0, '₹0'],
    [999, '₹999'],
    [59900, '₹59,900'],
    [104999, '₹1,04,999'],
    [12345678, '₹1,23,45,678'],
  ])('groups %d the Indian way', (amount, text) => {
    expect(inr(amount)).toBe(text);
  });
});

describe('the tracking window', () => {
  it('counts whole days left', () => {
    expect(timeLeft({ expires_at: inHours(24 * 12 + 5) }, NOW)).toBe('12 days left');
    expect(timeLeft({ expires_at: inHours(30) }, NOW)).toBe('1 day left');
  });

  it('says so when the last day has started', () => {
    expect(timeLeft({ expires_at: inHours(3) }, NOW)).toBe('Ends today');
  });

  it('is over the moment it expires', () => {
    expect(timeLeft({ expires_at: inHours(-1) }, NOW)).toBe('Ended');
    expect(isActive({ expires_at: inHours(-1) }, NOW)).toBe(false);
    expect(isActive({ expires_at: inHours(1) }, NOW)).toBe(true);
  });

  it('treats an unreadable date as ended, not as tracking forever', () => {
    expect(timeLeft({ expires_at: 'not a date' }, NOW)).toBe('Ended');
    expect(isActive({ expires_at: 'not a date' }, NOW)).toBe(false);
  });
});

describe('ago', () => {
  it.each([
    [-0.01, 'just now'],
    [-0.5, '30m ago'],
    [-3, '3h ago'],
    [-50, '2d ago'],
  ])('%d hours → %s', (hours, text) => {
    expect(ago(inHours(hours), NOW)).toBe(text);
  });

  it('has an answer for a product that was never checked', () => {
    expect(ago(null, NOW)).toBe('never');
  });
});

describe('lastMove', () => {
  it('is null until the price has changed once', () => {
    expect(lastMove({ price: 59900, previous_price: null })).toBeNull();
  });

  it('is null when only the card price moved', () => {
    expect(lastMove({ price: 59900, previous_price: 59900 })).toBeNull();
  });

  it('reports a drop and a rise by their size', () => {
    expect(lastMove({ price: 57900, previous_price: 59900 })).toEqual({
      direction: 'down',
      amount: 2000,
    });
    expect(lastMove({ price: 61900, previous_price: 59900 })).toEqual({
      direction: 'up',
      amount: 2000,
    });
  });
});

describe('parseDays', () => {
  it('accepts whole days inside the window', () => {
    expect(parseDays('1')).toBe(1);
    expect(parseDays(' 30 ')).toBe(30);
    expect(parseDays('90')).toBe(90);
  });

  it.each(['', '0', '91', '7.5', '-3', 'ten'])('rejects %p', (text) => {
    expect(parseDays(text)).toBeNull();
  });
});

describe('errorMessage', () => {
  it("uses the server's sentence when it sent one", () => {
    const error = { response: { data: { detail: "Amazon links aren't supported yet." } } };
    expect(errorMessage(error, 'fallback')).toBe("Amazon links aren't supported yet.");
  });

  it('falls back for validation arrays and network failures', () => {
    // A 422 from request validation carries field errors, not prose.
    const validation = { response: { data: { detail: [{ msg: 'Input should be >= 1' }] } } };
    expect(errorMessage(validation, 'fallback')).toBe('fallback');
    expect(errorMessage(new Error('Network Error'), 'fallback')).toBe('fallback');
    expect(errorMessage(undefined, 'fallback')).toBe('fallback');
  });
});
