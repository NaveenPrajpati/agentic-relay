/**
 * The guest-upgrade screen.
 *
 * Unlike the rest of the auth stack this one is reached from inside the app,
 * with a session already in hand, so it starts by deciding whether it applies
 * at all: only a guest has anything to upgrade. That guard is the first thing
 * tested here, including the case where there is no user yet — the form must
 * not appear on a hunch.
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

import ConvertGuestScreen from '@/app/auth/convert-guest';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockAuth = {
  convertGuest: jest.fn(),
  user: null as { is_guest: boolean } | null,
};

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const EMAIL = 'you@example.com';
const PASSWORD = 'Min. 8 characters';
const CONFIRM = '••••••••';

const VALID = {
  [EMAIL]: 'ada@example.com',
  [PASSWORD]: 'hunter2!',
  [CONFIRM]: 'hunter2!',
};

async function readyToSubmit(overrides: Record<string, string> = {}) {
  const screen = await render(<ConvertGuestScreen />);
  await fill(screen, { ...VALID, ...overrides });
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.user = { is_guest: true };
  mockAuth.convertGuest.mockResolvedValue(undefined);
});

describe('who the screen is for', () => {
  it('offers the upgrade form to a guest', async () => {
    const screen = await render(<ConvertGuestScreen />);

    expect(visibleText(screen)).toContain('Upgrade account');
    expect(visibleText(screen)).toContain('Upgrade to Full Account');
  });

  it('turns away an account that is already registered', async () => {
    mockAuth.user = { is_guest: false };

    const screen = await render(<ConvertGuestScreen />);

    expect(visibleText(screen)).toContain('Already registered');
    expect(visibleText(screen)).not.toContain('Upgrade to Full Account');
  });

  it('turns away a session that has not loaded a user yet', async () => {
    // `is_guest` unknown is not `is_guest` true: offering to convert here would
    // post credentials against whichever session eventually turns up.
    mockAuth.user = null;

    const screen = await render(<ConvertGuestScreen />);

    expect(visibleText(screen)).toContain('Already registered');
    expect(visibleText(screen)).not.toContain('Upgrade to Full Account');
  });

  it('sends a registered account home', async () => {
    mockAuth.user = { is_guest: false };
    const screen = await render(<ConvertGuestScreen />);

    await press(screen, 'Go to Home');

    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });
});

describe('validation', () => {
  it('refuses an empty form', async () => {
    const screen = await render(<ConvertGuestScreen />);

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.convertGuest).not.toHaveBeenCalled();
  });

  it.each([
    ['email', EMAIL],
    ['password', PASSWORD],
    ['confirmation', CONFIRM],
  ])('will not upgrade without the %s', async (_label, placeholder) => {
    const screen = await readyToSubmit({ [placeholder]: '' });

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.convertGuest).not.toHaveBeenCalled();
  });

  it('treats a whitespace-only email as missing', async () => {
    const screen = await readyToSubmit({ [EMAIL]: '   ' });

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Please fill in all fields');
    expect(mockAuth.convertGuest).not.toHaveBeenCalled();
  });

  it('rejects a confirmation that does not match', async () => {
    const screen = await readyToSubmit({ [CONFIRM]: 'hunter3!' });

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Passwords do not match');
    expect(mockAuth.convertGuest).not.toHaveBeenCalled();
  });

  it('rejects a password under eight characters', async () => {
    const screen = await readyToSubmit({ [PASSWORD]: 'short12', [CONFIRM]: 'short12' });

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Password must be at least 8 characters');
    expect(mockAuth.convertGuest).not.toHaveBeenCalled();
  });

  it('reports the mismatch first when the password is also too short', async () => {
    const screen = await readyToSubmit({ [PASSWORD]: 'abc', [CONFIRM]: 'xyz' });

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Passwords do not match');
    expect(visibleText(screen)).not.toContain('at least 8 characters');
  });
});

describe('upgrading', () => {
  it('trims the email and sends the password as typed', async () => {
    const screen = await readyToSubmit({
      [EMAIL]: ' ada@example.com ',
      [PASSWORD]: ' hunter2! ',
      [CONFIRM]: ' hunter2! ',
    });

    await press(screen, 'Upgrade to Full Account');

    expect(mockAuth.convertGuest).toHaveBeenCalledWith('ada@example.com', ' hunter2! ');
  });

  it('submits from the confirmation field return key', async () => {
    const screen = await readyToSubmit();

    await submitEditing(screen, CONFIRM);

    expect(mockAuth.convertGuest).toHaveBeenCalledWith('ada@example.com', 'hunter2!');
  });

  it('drops the user back into the app, with no way back to this form', async () => {
    // `replace`, not `back`: the session is no longer a guest one, and the
    // screen would refuse to render a second time anyway.
    const screen = await readyToSubmit();

    await press(screen, 'Upgrade to Full Account');

    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('shows a spinner and locks the button while the request is out', async () => {
    const pending = deferred();
    mockAuth.convertGuest.mockReturnValue(pending.promise);
    const screen = await readyToSubmit();
    const submit = button(screen, 'Upgrade to Full Account');

    await press(screen, 'Upgrade to Full Account');

    expect(isBusy(screen)).toBe(true);
    expect(submit.props.disabled).toBe(true);

    pending.resolve();
    await flush();
  });
});

describe('a rejected upgrade', () => {
  it('shows the reason the server gave', async () => {
    mockAuth.convertGuest.mockRejectedValue(apiError('Email already registered'));
    const screen = await readyToSubmit();

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Email already registered');
  });

  it('falls back to a generic message when the failure carries no detail', async () => {
    mockAuth.convertGuest.mockRejectedValue(new Error('Network Error'));
    const screen = await readyToSubmit();

    await press(screen, 'Upgrade to Full Account');

    expect(visibleText(screen)).toContain('Failed to upgrade account');
  });

  it('keeps the guest on the form rather than dropping them into the app', async () => {
    mockAuth.convertGuest.mockRejectedValue(apiError('Email already registered'));
    const screen = await readyToSubmit();

    await press(screen, 'Upgrade to Full Account');

    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(isBusy(screen)).toBe(false);
    expect(button(screen, 'Upgrade to Full Account').props.disabled).toBe(false);
  });
});

describe('declining', () => {
  it('goes back rather than home, since the upgrade is a detour', async () => {
    const screen = await render(<ConvertGuestScreen />);

    await press(screen, 'Maybe later');

    expect(mockRouter.back).toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
