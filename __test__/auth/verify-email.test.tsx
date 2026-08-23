/**
 * The email-verification screen.
 *
 * It is reachable in two states and behaves differently in each: straight after
 * signup there is a session, and the screen is a detour the user can skip back
 * into the app; opened cold from the emailed link there is none, and the only
 * way out is sign-in. `token` is what tells them apart, so most of what is
 * tested here is which of the two it picks.
 *
 * It also owns two independent requests — verify and resend — each with its own
 * busy flag and its own message slot, which is where the banners can go stale.
 */
import {
  apiError,
  button,
  deferred,
  field,
  fill,
  flush,
  isBusy,
  press,
  render,
  submitEditing,
  visibleText,
} from '../helpers/screen';

import VerifyEmailScreen from '@/app/auth/verify-email';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockAuth = {
  verifyEmail: jest.fn(),
  resendVerification: jest.fn(),
  token: null as string | null,
};
const mockParams: { email?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const EMAIL = 'you@example.com';
const CODE = '000000';

async function readyToSubmit(overrides: Record<string, string> = {}) {
  const screen = await render(<VerifyEmailScreen />);
  await fill(screen, { [EMAIL]: 'ada@example.com', [CODE]: '123456', ...overrides });
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  delete mockParams.email;
  mockAuth.token = null;
  mockAuth.verifyEmail.mockResolvedValue(undefined);
  mockAuth.resendVerification.mockResolvedValue(undefined);
});

describe('the address from the link', () => {
  it('prefills the email signup passed along', async () => {
    mockParams.email = 'ada@example.com';

    const screen = await render(<VerifyEmailScreen />);

    expect(field(screen, EMAIL).props.value).toBe('ada@example.com');
  });

  it('starts empty when the screen is opened without one', async () => {
    const screen = await render(<VerifyEmailScreen />);

    expect(field(screen, EMAIL).props.value).toBe('');
  });
});

describe('validation', () => {
  it('refuses an empty form', async () => {
    const screen = await render(<VerifyEmailScreen />);

    await press(screen, 'Verify Email');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(mockAuth.verifyEmail).not.toHaveBeenCalled();
  });

  it.each([['12345'], ['1234567'], ['']])('rejects a code of %p', async (code) => {
    const screen = await readyToSubmit({ [CODE]: code });

    await press(screen, 'Verify Email');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(mockAuth.verifyEmail).not.toHaveBeenCalled();
  });

  it('rejects a whitespace-only email', async () => {
    const screen = await readyToSubmit({ [EMAIL]: '   ' });

    await press(screen, 'Verify Email');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(mockAuth.verifyEmail).not.toHaveBeenCalled();
  });
});

describe('verifying', () => {
  it('sends the trimmed email and code', async () => {
    const screen = await readyToSubmit({ [EMAIL]: ' ada@example.com ', [CODE]: ' 123456 ' });

    await press(screen, 'Verify Email');

    expect(mockAuth.verifyEmail).toHaveBeenCalledWith('ada@example.com', '123456');
  });

  it('submits from the code field return key', async () => {
    const screen = await readyToSubmit();

    await submitEditing(screen, CODE);

    expect(mockAuth.verifyEmail).toHaveBeenCalledWith('ada@example.com', '123456');
  });

  it('returns a signed-in user to the app', async () => {
    mockAuth.token = 'token-1';
    const screen = await readyToSubmit();

    await press(screen, 'Verify Email');

    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('sends a signed-out user to sign in', async () => {
    // Verifying from the emailed link on a fresh device creates no session, so
    // there is nothing for the root guard to let through — home would bounce
    // straight back here.
    const screen = await readyToSubmit();

    await press(screen, 'Verify Email');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });

  it('shows a spinner and locks the button while the request is out', async () => {
    const pending = deferred();
    mockAuth.verifyEmail.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const submit = button(screen, 'Verify Email');

    await press(screen, 'Verify Email');

    expect(isBusy(screen)).toBe(true);
    expect(submit.props.disabled).toBe(true);

    pending.resolve();
    await flush();
  });
});

describe('a rejected code', () => {
  it('shows the reason the server gave', async () => {
    mockAuth.verifyEmail.mockRejectedValue(apiError('This code has already been used'));
    const screen = await readyToSubmit();

    await press(screen, 'Verify Email');

    expect(visibleText(screen)).toContain('This code has already been used');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.verifyEmail.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Verify Email');

    expect(visibleText(screen)).toContain('Invalid or expired code');
  });

  it('keeps the user here so they can retype the code', async () => {
    mockAuth.verifyEmail.mockRejectedValue(apiError('Invalid code'));
    const screen = await readyToSubmit();

    await press(screen, 'Verify Email');

    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(isBusy(screen)).toBe(false);
    expect(button(screen, 'Verify Email').props.disabled).toBe(false);
  });
});

describe('resending the code', () => {
  it('needs an address but not a code', async () => {
    const screen = await render(<VerifyEmailScreen />);

    await press(screen, 'Resend code');

    expect(visibleText(screen)).toContain('Enter your email first');
    expect(mockAuth.resendVerification).not.toHaveBeenCalled();
  });

  it('sends the trimmed address', async () => {
    const screen = await readyToSubmit({ [EMAIL]: ' ada@example.com ', [CODE]: '' });

    await press(screen, 'Resend code');

    expect(mockAuth.resendVerification).toHaveBeenCalledWith('ada@example.com');
  });

  it('confirms without revealing whether the address needed verifying', async () => {
    const screen = await readyToSubmit();

    await press(screen, 'Resend code');

    expect(visibleText(screen)).toContain('a new code is on its way');
  });

  it('marks the link as busy without disturbing the verify button', async () => {
    const pending = deferred();
    mockAuth.resendVerification.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const resend = button(screen, 'Resend code');

    await press(screen, 'Resend code');

    expect(visibleText(screen)).toContain('Sending…');
    expect(resend.props.disabled).toBe(true);
    expect(button(screen, 'Verify Email').props.disabled).toBe(false);

    pending.resolve();
    await flush();

    expect(resend.props.disabled).toBe(false);
    expect(visibleText(screen)).toContain('Resend code');
  });

  it('shows the reason a resend was refused', async () => {
    mockAuth.resendVerification.mockRejectedValue(apiError('Wait 60 seconds between requests'));
    const screen = await readyToSubmit();

    await press(screen, 'Resend code');

    expect(visibleText(screen)).toContain('Wait 60 seconds between requests');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.resendVerification.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Resend code');

    expect(visibleText(screen)).toContain('Could not resend the code');
  });
});

describe('the two message slots', () => {
  it('drops the resend confirmation once a code is submitted', async () => {
    // Otherwise "a new code is on its way" sits above "invalid code" and the
    // user cannot tell which of the two codes the app is complaining about.
    mockAuth.verifyEmail.mockRejectedValue(apiError('Invalid code'));
    const screen = await readyToSubmit();
    await press(screen, 'Resend code');
    expect(visibleText(screen)).toContain('a new code is on its way');

    await press(screen, 'Verify Email');

    expect(visibleText(screen)).not.toContain('a new code is on its way');
    expect(visibleText(screen)).toContain('Invalid code');
  });

  it('drops a failed verification once a fresh code is requested', async () => {
    mockAuth.verifyEmail.mockRejectedValue(apiError('Invalid code'));
    const screen = await readyToSubmit();
    await press(screen, 'Verify Email');

    await press(screen, 'Resend code');

    expect(visibleText(screen)).not.toContain('Invalid code');
    expect(visibleText(screen)).toContain('a new code is on its way');
  });
});

describe('the escape hatch', () => {
  it('offers a signed-in user a skip back into the app', async () => {
    mockAuth.token = 'token-1';
    const screen = await render(<VerifyEmailScreen />);

    await press(screen, 'Skip for now');

    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('offers a signed-out user the way back to sign in', async () => {
    const screen = await render(<VerifyEmailScreen />);

    await press(screen, 'Back to sign in');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });
});
