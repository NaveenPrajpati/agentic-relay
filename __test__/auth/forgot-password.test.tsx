/**
 * The "email me a code" screen.
 *
 * It does two things on success — swaps the form for a confirmation *and*
 * pushes on to reset-password — and neither on failure. The pair matters
 * because the confirmation is deliberately vague ("if an account exists"), so
 * nothing on screen tells the user whether the address was recognised; if the
 * push were skipped they would be left staring at a dead end.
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

import ForgotPasswordScreen from '@/app/auth/forgot-password';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockAuth = { forgotPassword: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const EMAIL = 'you@example.com';

async function readyToSubmit(email = 'ada@example.com') {
  const screen = await render(<ForgotPasswordScreen />);
  await fill(screen, { [EMAIL]: email });
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.forgotPassword.mockResolvedValue(undefined);
});

describe('validation', () => {
  it('will not send without an email', async () => {
    const screen = await render(<ForgotPasswordScreen />);

    await press(screen, 'Send Reset Link');

    expect(visibleText(screen)).toContain('Please enter your email');
    expect(mockAuth.forgotPassword).not.toHaveBeenCalled();
  });

  it('treats a whitespace-only email as missing', async () => {
    const screen = await readyToSubmit('   ');

    await press(screen, 'Send Reset Link');

    expect(visibleText(screen)).toContain('Please enter your email');
    expect(mockAuth.forgotPassword).not.toHaveBeenCalled();
  });
});

describe('requesting a code', () => {
  it('sends the trimmed address', async () => {
    const screen = await readyToSubmit('  ada@example.com  ');

    await press(screen, 'Send Reset Link');

    expect(mockAuth.forgotPassword).toHaveBeenCalledWith('ada@example.com');
  });

  it('submits from the return key', async () => {
    const screen = await readyToSubmit();

    await submitEditing(screen, EMAIL);

    expect(mockAuth.forgotPassword).toHaveBeenCalledWith('ada@example.com');
  });

  it('confirms without revealing whether the account exists', async () => {
    const screen = await readyToSubmit();

    await press(screen, 'Send Reset Link');

    const text = visibleText(screen);
    expect(text).toContain('If an account exists for');
    expect(text).toContain('ada@example.com');
  });

  it('retires the form once the code is on its way', async () => {
    // Leaving the button up invites a second request, and the codes the server
    // issues supersede each other — the one in the user's inbox would stop
    // working the moment they tapped again.
    const screen = await readyToSubmit();

    await press(screen, 'Send Reset Link');

    expect(visibleText(screen)).not.toContain('Send Reset Link');
  });

  it('pushes on to the reset form with the address prefilled', async () => {
    const screen = await readyToSubmit(' ada+reset@example.com ');

    await press(screen, 'Send Reset Link');

    expect(mockRouter.push).toHaveBeenCalledWith(
      '/auth/reset-password?email=ada%2Breset%40example.com'
    );
  });

  it('shows a spinner and locks the button while the request is out', async () => {
    const pending = deferred();
    mockAuth.forgotPassword.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const submit = button(screen, 'Send Reset Link');

    await press(screen, 'Send Reset Link');

    expect(isBusy(screen)).toBe(true);
    expect(submit.props.disabled).toBe(true);

    pending.resolve();
    await flush();
  });
});

describe('a rejected request', () => {
  it('shows the reason the server gave', async () => {
    mockAuth.forgotPassword.mockRejectedValue(apiError('Too many attempts, try again in an hour'));
    const screen = await readyToSubmit();

    await press(screen, 'Send Reset Link');

    expect(visibleText(screen)).toContain('Too many attempts, try again in an hour');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.forgotPassword.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Send Reset Link');

    expect(visibleText(screen)).toContain('Failed to send reset code');
  });

  it('keeps the form up and does not claim a code was sent', async () => {
    mockAuth.forgotPassword.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Send Reset Link');

    expect(visibleText(screen)).not.toContain('If an account exists for');
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(isBusy(screen)).toBe(false);
    expect(button(screen, 'Send Reset Link').props.disabled).toBe(false);
  });
});

describe('links', () => {
  it('replaces rather than pushes on the way back to sign-in', async () => {
    const screen = await render(<ForgotPasswordScreen />);

    await press(screen, ' Back to sign in');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });

  it('still offers the way back after the code has been sent', async () => {
    const screen = await readyToSubmit();
    await press(screen, 'Send Reset Link');

    await press(screen, ' Back to sign in');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });
});
