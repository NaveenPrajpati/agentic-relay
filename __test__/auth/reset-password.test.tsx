/**
 * The "enter the emailed code and pick a new password" screen.
 *
 * Its validation ladder is four rungs deep and the order is the whole point:
 * the code is checked before the passwords, so someone who mistypes both is
 * told about the code first — the one they cannot simply retype from memory.
 *
 * The address arrives as a query parameter from forgot-password but stays
 * editable, because the deep link can be opened on a device where the parameter
 * was never set.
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

import ResetPasswordScreen from '@/app/auth/reset-password';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockAuth = { resetPassword: jest.fn() };
const mockParams: { email?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const EMAIL = 'you@example.com';
const CODE = '000000';
const PASSWORD = 'Min. 8 characters';
const CONFIRM = '••••••••';

const VALID = {
  [EMAIL]: 'ada@example.com',
  [CODE]: '123456',
  [PASSWORD]: 'hunter2!',
  [CONFIRM]: 'hunter2!',
};

async function readyToSubmit(overrides: Record<string, string> = {}) {
  const screen = await render(<ResetPasswordScreen />);
  await fill(screen, { ...VALID, ...overrides });
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  delete mockParams.email;
  mockAuth.resetPassword.mockResolvedValue(undefined);
});

describe('the address from the link', () => {
  it('prefills the email carried over from forgot-password', async () => {
    mockParams.email = 'ada@example.com';

    const screen = await render(<ResetPasswordScreen />);

    expect(field(screen, EMAIL).props.value).toBe('ada@example.com');
  });

  it('starts empty when the screen is opened without one', async () => {
    const screen = await render(<ResetPasswordScreen />);

    expect(field(screen, EMAIL).props.value).toBe('');
  });

  it('lets the user correct the prefilled address', async () => {
    mockParams.email = 'typo@example.com';
    const screen = await readyToSubmit();

    await press(screen, 'Reset Password');

    expect(mockAuth.resetPassword).toHaveBeenCalledWith('ada@example.com', '123456', 'hunter2!');
  });
});

describe('validation', () => {
  it('refuses an empty form', async () => {
    const screen = await render(<ResetPasswordScreen />);

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(mockAuth.resetPassword).not.toHaveBeenCalled();
  });

  it.each([['12345'], ['1234567'], ['']])('rejects a code of %p', async (code) => {
    const screen = await readyToSubmit({ [CODE]: code });

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(mockAuth.resetPassword).not.toHaveBeenCalled();
  });

  it('rejects a whitespace-only email', async () => {
    const screen = await readyToSubmit({ [EMAIL]: '   ' });

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(mockAuth.resetPassword).not.toHaveBeenCalled();
  });

  it('asks about the code before the passwords', async () => {
    // Both halves are wrong here. The code is the one the user has to go back
    // to their inbox for, so it is the message worth spending the slot on.
    const screen = await readyToSubmit({ [CODE]: '12345', [PASSWORD]: '', [CONFIRM]: '' });

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Enter your email and the 6-digit code');
    expect(visibleText(screen)).not.toContain('Please fill in all fields');
  });

  it.each([
    ['password', PASSWORD],
    ['confirmation', CONFIRM],
  ])('will not reset without the %s', async (_label, placeholder) => {
    const screen = await readyToSubmit({ [placeholder]: '' });

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.resetPassword).not.toHaveBeenCalled();
  });

  it('rejects a confirmation that does not match', async () => {
    const screen = await readyToSubmit({ [CONFIRM]: 'hunter3!' });

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Passwords do not match');
    expect(mockAuth.resetPassword).not.toHaveBeenCalled();
  });

  it('rejects a new password under eight characters', async () => {
    const screen = await readyToSubmit({ [PASSWORD]: 'short12', [CONFIRM]: 'short12' });

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Password must be at least 8 characters');
    expect(mockAuth.resetPassword).not.toHaveBeenCalled();
  });
});

describe('resetting', () => {
  it('trims the email and the code, and sends the password as typed', async () => {
    const screen = await readyToSubmit({
      [EMAIL]: ' ada@example.com ',
      [CODE]: ' 123456 ',
      [PASSWORD]: ' hunter2! ',
      [CONFIRM]: ' hunter2! ',
    });

    await press(screen, 'Reset Password');

    expect(mockAuth.resetPassword).toHaveBeenCalledWith('ada@example.com', '123456', ' hunter2! ');
  });

  it('submits from the confirmation field return key', async () => {
    const screen = await readyToSubmit();

    await submitEditing(screen, CONFIRM);

    expect(mockAuth.resetPassword).toHaveBeenCalled();
  });

  it('replaces the form with a confirmation', async () => {
    const screen = await readyToSubmit();

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Password updated');
    // The form is gone, so the spent code cannot be submitted a second time.
    expect(visibleText(screen)).not.toContain('Reset Password');
  });

  it('waits for the user before navigating anywhere', async () => {
    const screen = await readyToSubmit();

    await press(screen, 'Reset Password');

    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('sends the user back to sign in from the confirmation', async () => {
    // Note the reset itself returns a session, so the root guard may well take
    // them straight into the app instead — /auth/login is the destination this
    // screen asks for, not necessarily where they land.
    const screen = await readyToSubmit();
    await press(screen, 'Reset Password');

    await press(screen, 'Back to Sign In');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });

  it('shows a spinner and locks the button while the request is out', async () => {
    const pending = deferred();
    mockAuth.resetPassword.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const submit = button(screen, 'Reset Password');

    await press(screen, 'Reset Password');

    expect(isBusy(screen)).toBe(true);
    expect(submit.props.disabled).toBe(true);

    pending.resolve();
    await flush();
  });
});

describe('a rejected reset', () => {
  it('shows the reason the server gave', async () => {
    mockAuth.resetPassword.mockRejectedValue(apiError('This code has expired'));
    const screen = await readyToSubmit();

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('This code has expired');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.resetPassword.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).toContain('Failed to reset password');
  });

  it('keeps the form up with the entries intact so the code can be corrected', async () => {
    mockAuth.resetPassword.mockRejectedValue(apiError('Invalid code'));
    const screen = await readyToSubmit();

    await press(screen, 'Reset Password');

    expect(visibleText(screen)).not.toContain('Password updated');
    expect(field(screen, EMAIL).props.value).toBe('ada@example.com');
    expect(field(screen, PASSWORD).props.value).toBe('hunter2!');
    expect(isBusy(screen)).toBe(false);
    expect(button(screen, 'Reset Password').props.disabled).toBe(false);
  });
});

describe('links', () => {
  it('replaces rather than pushes on the way back to sign-in', async () => {
    const screen = await render(<ResetPasswordScreen />);

    await press(screen, ' Back to sign in');

    expect(mockRouter.replace).toHaveBeenCalledWith('/auth/login');
  });
});
