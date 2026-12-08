/**
 * `useLearning` subscribes a component to the slices it names and nothing else.
 *
 * The thing being guarded is a cost, not a behaviour, so nothing on screen
 * changes when it regresses: every learning screen used to read the store with
 * no selector, which re-renders on any `set` at all — and the tutor writes
 * `chatMessages` once per streamed token. The only way to see that is to count
 * renders, which is what this does.
 */
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

import { useLearning, useLearningStore } from '../store';
import type { ChatMessage, LearningFocus } from '../types';

jest.mock('../widgets/sync', () => ({ syncDigestWidget: jest.fn() }));
jest.mock('../learningApi', () => ({}));

const FOCUS: LearningFocus = {
  roadmaps: [],
  unread: 0,
  cap: 3,
  next_at: null,
  blocked_reason: null,
};

const token = (text: string): ChatMessage[] => [
  { id: 'm1', role: 'assistant', content: text, streaming: true },
];

function mount() {
  const renders = { count: 0 };
  function Today() {
    const { focus, fetchFocus } = useLearning('focus', 'fetchFocus');
    renders.count += 1;
    return <Text onPress={fetchFocus}>{focus ? `cap ${focus.cap}` : 'none'}</Text>;
  }
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<Today />);
  });
  return { renders, text: () => JSON.stringify(tree.toJSON()) };
}

beforeEach(() => {
  useLearningStore.setState({ focus: null, chatMessages: [] });
});

it('does not re-render for a field it did not ask for', () => {
  const { renders } = mount();
  const before = renders.count;

  // A streamed reply: one store write per token, none of it shown here.
  act(() => {
    for (const text of ['O', 'Ow', 'Own', 'Owne', 'Owner']) {
      useLearningStore.setState({ chatMessages: token(text) });
    }
  });

  expect(renders.count).toBe(before);
});

it('re-renders when a field it asked for changes', () => {
  const { renders, text } = mount();
  const before = renders.count;

  act(() => {
    useLearningStore.setState({ focus: FOCUS });
  });

  expect(renders.count).toBe(before + 1);
  expect(text()).toContain('cap 3');
});

it('does not re-render when a field is set to the value it already has', () => {
  useLearningStore.setState({ focus: FOCUS });
  const { renders } = mount();
  const before = renders.count;

  act(() => {
    useLearningStore.setState({ focus: FOCUS });
  });

  expect(renders.count).toBe(before);
});

it('hands back the same action every render, so effects keyed on it do not re-run', () => {
  const seen: unknown[] = [];
  function Probe() {
    const { fetchFocus } = useLearning('fetchFocus');
    seen.push(fetchFocus);
    return null;
  }
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<Probe />);
  });
  act(() => {
    tree.update(<Probe />);
  });

  expect(seen.length).toBeGreaterThan(1);
  expect(new Set(seen).size).toBe(1);
});
