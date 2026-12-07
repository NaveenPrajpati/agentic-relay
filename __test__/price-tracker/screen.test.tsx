/**
 * The price tracker screen.
 *
 * The screen holds no prices of its own — everything on it is the server's last
 * reading — so what is worth pinning is the wiring: that the link and the days
 * reach the API as typed, that the server's reason for refusing a link is the
 * one the user is shown, and that a product's two prices are both on screen.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import { act } from 'react-test-renderer';

import { apiError, button, fill, press, render, visibleText } from '../helpers/screen';
import type { Screen } from '../helpers/screen';

import PriceTrackerScreen from '@/app/(agents)/price-tracker';
import * as api from '@/features/price-tracker/priceTrackerApi';
import type { TrackedProduct } from '@/features/price-tracker/types';

jest.mock('@/features/price-tracker/priceTrackerApi');
jest.mock('@/context/AuthContext', () => ({ useAuth: () => ({ token: 'token-1' }) }));
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ dispatch: jest.fn() }),
  useRouter: () => ({ back: jest.fn() }),
}));
// The icon package ships ESM only, which this Jest setup does not transform; the
// header's two icons are not what is under test.
jest.mock('lucide-react-native', () => ({ ChevronLeftIcon: () => null, MenuIcon: () => null }));
jest.mock('expo-router/react-navigation', () => ({
  DrawerActions: { openDrawer: () => ({ type: 'OPEN_DRAWER' }) },
}));

const mockApi = api as jest.Mocked<typeof api>;
const LINK = 'https://www.flipkart.com/…';
const DAY = 86_400_000;

const product = (over: Partial<TrackedProduct> = {}): TrackedProduct => ({
  id: 'p1',
  marketplace: 'flipkart',
  url: 'https://www.flipkart.com/apple-iphone-15/p/itm1?pid=MOB1',
  title: 'Apple iPhone 15 (Black, 128 GB)',
  image: null,
  in_stock: true,
  price: 59900,
  mrp: 69900,
  card_price: 56905,
  card_offer: 'Flipkart Axis Credit Card',
  card_offers: [{ bank: 'Flipkart Axis', card: 'Credit Card', discount: 2995, price: 56905 }],
  previous_price: 61900,
  start_price: 61900,
  lowest_price: 59900,
  track_days: 30,
  expires_at: new Date(Date.now() + 12 * DAY + DAY / 2).toISOString(),
  last_checked_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  last_error: null,
  history: [],
  ...over,
});

/**
 * Lets a request finish and its result reach the screen.
 *
 * TanStack Query delivers results on a timer tick, not in the microtask the
 * request resolved in, so the helpers' `flush` (microtasks only) returns while
 * the list is still loading. A few real ticks cover fetch → notify → render.
 */
async function settle() {
  for (let tick = 0; tick < 3; tick++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

let mounted: { screen: Screen; client: QueryClient } | null = null;

async function open(products: TrackedProduct[] = []) {
  mockApi.listProducts.mockResolvedValue(products);
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      // A finished mutation is kept for five minutes by default, on a timer
      // that `clear()` does not cancel and that keeps Jest from exiting.
      mutations: { gcTime: Infinity },
    },
  });
  const screen = await render(
    <QueryClientProvider client={client}>
      <PriceTrackerScreen />
    </QueryClientProvider>
  );
  mounted = { screen, client };
  await settle();
  return screen;
}

beforeEach(() => jest.clearAllMocks());

// Unmounted and emptied so no query outlives its test: a result landing after
// the environment is torn down is an error in whichever test runs next.
afterEach(async () => {
  const current = mounted;
  mounted = null;
  if (!current) return;
  await act(async () => current.screen.unmount());
  current.client.clear();
});

describe('the list', () => {
  it('says how to get a link when nothing is tracked', async () => {
    const screen = await open([]);
    expect(visibleText(screen)).toContain('Nothing tracked yet');
  });

  it('shows the price, the card price and the card it comes from', async () => {
    const text = visibleText(await open([product()]));

    expect(text).toContain('Apple iPhone 15 (Black, 128 GB)');
    expect(text).toContain('₹59,900');
    expect(text).toContain('₹56,905');
    expect(text).toContain('Flipkart Axis Credit Card');
    expect(text).toContain('12 days left');
  });

  it('says so when no card offer is listed, instead of repeating the price', async () => {
    const text = visibleText(await open([product({ card_price: null, card_offer: null })]));

    expect(text).toContain('No card offer listed');
    expect(text).not.toContain('₹56,905');
  });

  it('separates products whose tracking has ended', async () => {
    const ended = product({
      id: 'p2',
      title: 'Old phone',
      expires_at: new Date(Date.now() - DAY).toISOString(),
    });
    const text = visibleText(await open([product(), ended]));

    expect(text).toContain('Tracking · 1');
    expect(text).toContain('Ended · 1');
    // An ended product offers to start again rather than to change its days.
    expect(text).toContain('Track again');
  });

  it('warns when the last check could not read the price', async () => {
    const text = visibleText(await open([product({ last_error: 'marketplace answered 403' })]));

    expect(text).toContain('The last check couldn’t read the price.');
    // The upstream detail is the server's to log, not the user's to read.
    expect(text).not.toContain('403');
  });
});

describe('tracking a product', () => {
  it('sends the link and the days, and shows the product that comes back', async () => {
    mockApi.trackProduct.mockResolvedValue({ product: product(), created: true });
    const screen = await open([]);

    // '30' is the days field, addressed by its placeholder like the link is.
    await fill(screen, { [LINK]: '  https://dl.flipkart.com/s/Ab12Cd  ', '30': '15' });
    await press(screen, 'Track price');
    await settle();

    expect(mockApi.trackProduct).toHaveBeenCalledWith(
      'token-1',
      'https://dl.flipkart.com/s/Ab12Cd',
      15
    );
    expect(visibleText(screen)).toContain('₹59,900');
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
  });

  it('cannot be submitted without a link', async () => {
    const screen = await open([]);

    expect(button(screen, 'Track price').props.accessibilityState.disabled).toBe(true);
    await press(screen, 'Track price');

    expect(mockApi.trackProduct).not.toHaveBeenCalled();
  });

  it("shows the server's reason when a link is refused", async () => {
    mockApi.trackProduct.mockRejectedValue(apiError("Amazon links aren't supported yet."));
    const screen = await open([]);

    await fill(screen, { [LINK]: 'https://www.amazon.in/dp/B0CHX1W1XY' });
    await press(screen, 'Track price');
    await settle();

    expect(Toast.show).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error', text2: "Amazon links aren't supported yet." })
    );
  });
});

describe('a tracked product', () => {
  it('checks the price on demand and shows the new one', async () => {
    mockApi.refreshProduct.mockResolvedValue(product({ price: 57900, card_price: 54905 }));
    const screen = await open([product()]);

    await press(screen, 'Check now');
    await settle();

    expect(mockApi.refreshProduct).toHaveBeenCalledWith('token-1', 'p1');
    expect(visibleText(screen)).toContain('₹57,900');
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ text1: 'Price dropped' }));
  });
});
