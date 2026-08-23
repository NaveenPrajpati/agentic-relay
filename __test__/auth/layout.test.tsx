/**
 * The auth stack.
 *
 * expo-router would route these screens with or without the declarations, so
 * what is worth pinning is the chrome: the whole flow is headerless, and every
 * screen in it is accounted for in one place. A screen that quietly falls out
 * of this list still works, which is exactly why nothing else would catch it.
 */
import { render } from '../helpers/screen';

import { Stack } from 'expo-router';

import AuthLayout from '@/app/auth/_layout';

jest.mock('expo-router', () => {
  const React = require('react');
  const Stack = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  Stack.Screen = () => null;
  return { Stack };
});

it('hides the navigator header across the whole flow', async () => {
  // These screens draw their own headings; a stack header would sit above them
  // with nothing in it.
  const screen = await render(<AuthLayout />);

  expect(screen.root.findByType(Stack).props.screenOptions).toEqual({ headerShown: false });
});

it('registers every screen the flow can reach', async () => {
  const screen = await render(<AuthLayout />);

  const names = screen.root.findAllByType(Stack.Screen).map((node) => node.props.name);

  expect(names).toEqual([
    'login',
    'signup',
    'forgot-password',
    'reset-password',
    'verify-email',
    'convert-guest',
  ]);
});
