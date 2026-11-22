/**
 * The sign-in screen.
 *
 * `useAuth` is mocked rather than driven through a real AuthProvider: what the
 * session calls do with a response is already pinned in
 * `src/context/__tests__/AuthContext.test.tsx`, and what is left for the screen
 * to get right is the part with no other coverage — which fields it refuses to
 * submit, what the user is told when the server says no, whether the buttons
 * lock while a request is out, and where each link goes.
 *
 * These suites live outside `src/app/` on purpose: expo-router builds its route
 * table from `require.context` over that directory and its ignore list covers
 * only `+api` and `+html` files, so a `__tests__` folder under a route group
 * would ship as navigable routes.
 */
import {
  apiError,
  button,
  deferred,
  fill,
  flush,
  isBusy,
  press,
  render,
  submitEditing,
  visibleText,
} from '../helpers/screen';

import LoginScreen from '@/app/auth/login';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockAuth = { login: jest.fn(), createGuest: jest.fn() };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const EMAIL = 'you@example.com';
const PASSWORD = '••••••••';

/** A screen with valid credentials already typed in. */
async function readyToSubmit() {
  const screen = await render(<LoginScreen />);
  await fill(screen, { [EMAIL]: 'ada@example.com', [PASSWORD]: 'hunter2' });
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.login.mockResolvedValue(undefined);
  mockAuth.createGuest.mockResolvedValue(undefined);
});

describe('validation', () => {
  it('refuses to submit an empty form', async () => {
    const screen = await render(<LoginScreen />);

    await press(screen, 'Sign In');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.login).not.toHaveBeenCalled();
  });

  it('treats a whitespace-only email as missing', async () => {
    // Autofill and keyboards both leave trailing spaces behind, and the server
    // would answer a blank email with a 422 the user cannot act on.
    const screen = await render(<LoginScreen />);
    await fill(screen, { [EMAIL]: '   ', [PASSWORD]: 'hunter2' });

    await press(screen, 'Sign In');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.login).not.toHaveBeenCalled();
  });

  it('requires a password', async () => {
    const screen = await render(<LoginScreen />);
    await fill(screen, { [EMAIL]: 'ada@example.com' });

    await press(screen, 'Sign In');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.login).not.toHaveBeenCalled();
  });
});

describe('signing in', () => {
  it('trims the email but sends the password exactly as typed', async () => {
    const screen = await render(<LoginScreen />);
    await fill(screen, { [EMAIL]: '  ada@example.com ', [PASSWORD]: '  hunter2  ' });

    await press(screen, 'Sign In');

    expect(mockAuth.login).toHaveBeenCalledWith('ada@example.com', '  hunter2  ');
  });

  it('submits from the password field return key', async () => {
    const screen = await readyToSubmit();

    await submitEditing(screen, PASSWORD);

    expect(mockAuth.login).toHaveBeenCalledWith('ada@example.com', 'hunter2');
  });

  it('leaves navigation to the root guard', async () => {
    // The session landing in AuthContext is what moves the user on. A push from
    // here as well would show the app twice over.
    const screen = await readyToSubmit();

    await press(screen, 'Sign In');

    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('locks both buttons and shows a spinner while the request is out', async () => {
    const pending = deferred();
    mockAuth.login.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    // Captured before the press: the label is swapped for a spinner, and these
    // instances stay pointed at the same fibers.
    const signIn = button(screen, 'Sign In');
    const guest = button(screen, 'Continue as Guest');

    await press(screen, 'Sign In');

    expect(isBusy(screen)).toBe(true);
    expect(signIn.props.disabled).toBe(true);
    // Both of them, or a bored tap on the guest button mid-login throws away
    // the session that is about to arrive.
    expect(guest.props.disabled).toBe(true);

    pending.resolve();
    await flush();
  });

  it('unlocks the buttons once the request settles', async () => {
    const pending = deferred();
    mockAuth.login.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const signIn = button(screen, 'Sign In');
    const guest = button(screen, 'Continue as Guest');

    await press(screen, 'Sign In');
    pending.resolve();
    await flush();

    expect(isBusy(screen)).toBe(false);
    expect(signIn.props.disabled).toBe(false);
    expect(guest.props.disabled).toBe(false);
  });
});

describe('rejected credentials', () => {
  it('shows the reason the server gave', async () => {
    mockAuth.login.mockRejectedValue(apiError('Account locked after 5 attempts'));
    const screen = await readyToSubmit();

    await press(screen, 'Sign In');

    expect(visibleText(screen)).toContain('Account locked after 5 attempts');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    // A dropped connection has no response body, and "undefined" is not an
    // error message.
    mockAuth.login.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Sign In');

    expect(visibleText(screen)).toContain('Invalid email or password');
    expect(visibleText(screen)).not.toContain('Network Error');
  });

  it('stops spinning so the user can try again', async () => {
    mockAuth.login.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Sign In');

    expect(isBusy(screen)).toBe(false);
    expect(button(screen, 'Sign In').props.disabled).toBe(false);
  });

  it('clears the stale error when the retry succeeds', async () => {
    mockAuth.login.mockRejectedValueOnce(apiError('Invalid credentials'));
    const screen = await readyToSubmit();
    await press(screen, 'Sign In');
    expect(visibleText(screen)).toContain('Invalid credentials');

    await press(screen, 'Sign In');

    expect(visibleText(screen)).not.toContain('Invalid credentials');
  });
});

describe('guest sessions', () => {
  it('starts one without asking for anything', async () => {
    const screen = await render(<LoginScreen />);

    await press(screen, 'Continue as Guest');

    expect(mockAuth.createGuest).toHaveBeenCalledWith();
    expect(visibleText(screen)).not.toContain('Please fill in all fields');
  });

  it('reports a guest session that could not be created', async () => {
    mockAuth.createGuest.mockRejectedValue(apiError('Guest sign-up is disabled'));
    const screen = await render(<LoginScreen />);

    await press(screen, 'Continue as Guest');

    expect(visibleText(screen)).toContain('Guest sign-up is disabled');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.createGuest.mockRejectedValue(new Error('timeout'));
    const screen = await render(<LoginScreen />);

    await press(screen, 'Continue as Guest');

    expect(visibleText(screen)).toContain('Failed to create guest session');
  });

  it('locks sign-in too while the guest session is being created', async () => {
    const pending = deferred();
    mockAuth.createGuest.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const signIn = button(screen, 'Sign In');

    await press(screen, 'Continue as Guest');

    expect(signIn.props.disabled).toBe(true);

    pending.resolve();
    await flush();
    expect(signIn.props.disabled).toBe(false);
  });
});

describe('links', () => {
  it('pushes password recovery, keeping sign-in in the history', async () => {
    const screen = await render(<LoginScreen />);

    await press(screen, 'Forgot password?');

    expect(mockRouter.push).toHaveBeenCalledWith('/auth/forgot-password');
  });

  it('replaces rather than pushes on the way to sign-up', async () => {
    // login and signup swap each other out, so back from either leaves auth
    // instead of walking a stack of alternating forms.
    const screen = await render(<LoginScreen />);

    await press(screen, ' Sign up');

    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/auth/signup', params: {} });
  });
});
