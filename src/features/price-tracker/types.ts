/**
 * Shapes returned by `/api/price-tracker`. Prices are whole rupees and
 * timestamps are UTC ISO strings — see the server's
 * `docs/developer/price-tracker/price-tracker.md`.
 */

export interface CardOffer {
  /** "Flipkart Axis" */
  bank: string;
  /** "Credit Card • Cashback" */
  card?: string | null;
  /** Rupees off the listed price. */
  discount: number;
  /** What the product costs with this offer. */
  price: number;
}

export interface PricePoint {
  at: string;
  price: number;
  card_price: number | null;
}

export interface TrackedProduct {
  id: string;
  marketplace: string;
  url: string;
  title: string;
  image?: string | null;
  in_stock?: boolean | null;

  price: number;
  mrp?: number | null;
  /** The price with the best card offer; null when the page lists none. */
  card_price: number | null;
  /** Which offer `card_price` comes from: "Flipkart Axis Credit Card". */
  card_offer?: string | null;
  card_offers: CardOffer[];

  /** The price before the last change; null until it has changed once. */
  previous_price?: number | null;
  start_price: number;
  lowest_price: number;

  track_days: number;
  expires_at: string;
  last_checked_at: string;
  /** Set when the most recent check could not read the page. */
  last_error?: string | null;
  /** Price changes only, oldest first. */
  history: PricePoint[];
}

export interface TrackResult {
  product: TrackedProduct;
  /** False when the product was already tracked and its window was restarted. */
  created: boolean;
}
