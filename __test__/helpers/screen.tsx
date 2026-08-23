/**
 * Driving screens with react-test-renderer.
 *
 * The project has no @testing-library/react-native and the auth screens do not
 * need one: every control is addressable by its placeholder or its button
 * label, each unique within a screen.
 *
 * Two details of the rendered tree these helpers hide:
 *
 *  - Every element appears twice, once as the composite and once as the host
 *    node, so the searches filter on `typeof type === 'string'` to get one hit.
 *  - `onPress` lives on the TouchableOpacity, two or three wrappers above the
 *    Text a user actually reads, so `press` walks up from the label.
 *
 * The instances handed back are views onto the fiber rather than snapshots, so
 * a node found before an interaction still reports current props after it —
 * which is how the in-flight `disabled` assertions read a button whose label
 * has meanwhile been replaced by a spinner.
 */
import type { ReactElement } from 'react';
import { ActivityIndicator } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

export type Screen = ReactTestRenderer;

/** The host component's name, or null for composite nodes. */
function hostType(node: ReactTestInstance): string | null {
  return typeof node.type === 'string' ? (node.type as string) : null;
}

/** Mounts `element` and flushes its mount effects. */
export async function render(element: ReactElement): Promise<Screen> {
  let screen!: Screen;
  await act(async () => {
    screen = TestRenderer.create(element);
  });
  return screen;
}

/** The TextInput carrying `placeholder`; throws unless there is exactly one. */
export function field(screen: Screen, placeholder: string): ReactTestInstance {
  return screen.root.find(
    (node) => hostType(node) === 'TextInput' && node.props.placeholder === placeholder
  );
}

export async function typeInto(screen: Screen, placeholder: string, value: string) {
  const input = field(screen, placeholder);
  await act(async () => {
    input.props.onChangeText(value);
  });
}

/** Fills a form in one call, keyed by placeholder. */
export async function fill(screen: Screen, values: Record<string, string>) {
  for (const [placeholder, value] of Object.entries(values)) {
    await typeInto(screen, placeholder, value);
  }
}

/** Presses the keyboard's return key on a field, i.e. `onSubmitEditing`. */
export async function submitEditing(screen: Screen, placeholder: string) {
  const input = field(screen, placeholder);
  await act(async () => {
    input.props.onSubmitEditing();
  });
}

/** The pressable that owns `label`. */
export function button(screen: Screen, label: string): ReactTestInstance {
  let node: ReactTestInstance | null = screen.root.find(
    (candidate) => hostType(candidate) === 'Text' && candidate.props.children === label
  );
  while (node && typeof node.props.onPress !== 'function') node = node.parent ?? null;
  if (!node) throw new Error(`"${label}" has no pressable ancestor`);
  return node;
}

export async function press(screen: Screen, label: string) {
  const target = button(screen, label);
  await act(async () => {
    target.props.onPress();
  });
}

/** Everything on screen a user can read, flattened in render order. */
export function visibleText(screen: Screen): string {
  return screen.root
    .findAll((node) => hostType(node) === 'Text')
    .flatMap((node) => [node.props.children].flat())
    .filter((child): child is string => typeof child === 'string')
    .join('\n');
}

/** Whether any control has swapped its label for a spinner. */
export function isBusy(screen: Screen): boolean {
  return screen.root.findAllByType(ActivityIndicator).length > 0;
}

/** Lets already-settled promises run their `.then`s, and flushes the renders. */
export async function flush() {
  await act(async () => {});
}

/** A promise the test settles by hand, to observe the in-flight state. */
export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** An axios-shaped rejection, the form `e?.response?.data?.detail` reads. */
export function apiError(detail: string) {
  return { response: { data: { detail } } };
}
