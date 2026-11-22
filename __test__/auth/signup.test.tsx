/**
 * The account-creation screen.
 *
 * The interesting parts are the three-step validation ladder — which message
 * wins when a password is both mismatched and too short — and the hand-off to
 * verify-email, where the address travels in the query string and has to
 * survive characters like `+` that are legal in an email and meaningful in a
 * URL.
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

import SignupScreen from '@/app/auth/signup';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockAuth = { signup: jest.fn() };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const NAME = 'john';
const EMAIL = 'you@example.com';
const PASSWORD = 'Min. 8 characters';
const CONFIRM = '••••••••';

const VALID = {
  [NAME]: 'Ada Lovelace',
  [EMAIL]: 'ada@example.com',
  [PASSWORD]: 'hunter2!',
  [CONFIRM]: 'hunter2!',
};

async function readyToSubmit(overrides: Record<string, string> = {}) {
  const screen = await render(<SignupScreen />);
  await fill(screen, { ...VALID, ...overrides });
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.signup.mockResolvedValue(undefined);
});

describe('validation', () => {
  it('refuses to submit an empty form', async () => {
    const screen = await render(<SignupScreen />);

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.signup).not.toHaveBeenCalled();
  });

  it.each([
    ['name', NAME],
    ['email', EMAIL],
    ['password', PASSWORD],
    ['confirmation', CONFIRM],
  ])('will not create an account without the %s', async (_label, placeholder) => {
    const screen = await readyToSubmit({ [placeholder]: '' });

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.signup).not.toHaveBeenCalled();
  });

  it('treats a whitespace-only name as missing', async () => {
    const screen = await readyToSubmit({ [NAME]: '   ' });

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.signup).not.toHaveBeenCalled();
  });

  it('rejects a confirmation that does not match', async () => {
    const screen = await readyToSubmit({ [CONFIRM]: 'hunter3!' });

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Passwords do not match');
    expect(mockAuth.signup).not.toHaveBeenCalled();
  });

  it('rejects a password under eight characters', async () => {
    const screen = await readyToSubmit({ [PASSWORD]: 'short12', [CONFIRM]: 'short12' });

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Password must be at least 8 characters');
    expect(mockAuth.signup).not.toHaveBeenCalled();
  });

  it('accepts a password of exactly eight characters', async () => {
    const screen = await readyToSubmit({ [PASSWORD]: '12345678', [CONFIRM]: '12345678' });

    await press(screen, 'Create Account');

    expect(mockAuth.signup).toHaveBeenCalled();
  });

  it('reports the mismatch first when the password is also too short', async () => {
    // Two problems, one message slot: the typo is the one the user can see and
    // fix, and the length rule is stated under the field anyway.
    const screen = await readyToSubmit({ [PASSWORD]: 'abc', [CONFIRM]: 'xyz' });

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Passwords do not match');
    expect(visibleText(screen)).not.toContain('at least 8 characters');
  });
});

describe('creating the account', () => {
  it('sends name, email and password in that order, trimmed', async () => {
    // The context type declares `(email, name, password)` while the provider
    // reads `(name, email, password)`; this screen is the caller that settles
    // it — see the matching note in AuthContext's own tests.
    const screen = await readyToSubmit({ [NAME]: ' Ada Lovelace ', [EMAIL]: ' ada@example.com ' });

    await press(screen, 'Create Account');

    expect(mockAuth.signup).toHaveBeenCalledWith('Ada Lovelace', 'ada@example.com', 'hunter2!');
  });

  it('submits from the confirmation field return key', async () => {
    const screen = await readyToSubmit();

    await submitEditing(screen, CONFIRM);

    expect(mockAuth.signup).toHaveBeenCalled();
  });

  it('hands the address to verify-email and replaces itself in the history', async () => {
    const screen = await readyToSubmit();

    await press(screen, 'Create Account');

    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/auth/verify-email',
      params: { email: 'ada@example.com' },
    });
  });

  it('passes an address with `+` through as a param, not a hand-built query string', async () => {
    // `+` is legal in an address and decodes to a space in a query string; the
    // verify screen would then prefill the wrong email and every code would look
    // invalid. Handing it over as `params` leaves the escaping to the router.
    const screen = await readyToSubmit({
      [EMAIL]: 'ada+signup@example.com',
      [CONFIRM]: 'hunter2!',
    });

    await press(screen, 'Create Account');

    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/auth/verify-email',
      params: { email: 'ada+signup@example.com' },
    });
  });

  it('shows a spinner and locks the button while the request is out', async () => {
    const pending = deferred();
    mockAuth.signup.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const submit = button(screen, 'Create Account');

    await press(screen, 'Create Account');

    expect(isBusy(screen)).toBe(true);
    expect(submit.props.disabled).toBe(true);

    pending.resolve();
    await flush();

    expect(submit.props.disabled).toBe(false);
  });
});

describe('a rejected sign-up', () => {
  it('shows the reason the server gave', async () => {
    mockAuth.signup.mockRejectedValue(apiError('Email already registered'));
    const screen = await readyToSubmit();

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Email already registered');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.signup.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Create Account');

    expect(visibleText(screen)).toContain('Failed to create account');
  });

  it('keeps the user on the form instead of sending them to verify an account that does not exist', async () => {
    mockAuth.signup.mockRejectedValue(apiError('Email already registered'));
    const screen = await readyToSubmit();

    await press(screen, 'Create Account');

    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(isBusy(screen)).toBe(false);
    expect(button(screen, 'Create Account').props.disabled).toBe(false);
  });

  it('clears the stale error when the retry succeeds', async () => {
    mockAuth.signup.mockRejectedValueOnce(apiError('Email already registered'));
    const screen = await readyToSubmit();
    await press(screen, 'Create Account');

    await press(screen, 'Create Account');

    expect(visibleText(screen)).not.toContain('Email already registered');
    expect(mockRouter.replace).toHaveBeenCalled();
  });
});

describe('links', () => {
  it('replaces rather than pushes on the way back to sign-in', async () => {
    const screen = await render(<SignupScreen />);

    await press(screen, ' Sign in');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });
});
