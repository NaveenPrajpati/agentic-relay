/**
 * What the store does with a chat turn.
 *
 * A turn comes back in one of three shapes — a finished result, a roadmap
 * awaiting approval, or the onboarding questions — and each leaves different
 * state behind for the buttons on screen to act on. The branches under test are
 * the ones where getting that state wrong does something the learner did not
 * ask for: approving a roadmap other than the one on the card, or rendering a
 * resumed turn as raw JSON.
 */
import * as api from '../learningApi';
import { useLearningStore } from '../store';
import type { ChatMessage } from '../types';

jest.mock('../widgets/sync', () => ({ syncDigestWidget: jest.fn() }));
jest.mock('../learningApi', () => ({
  query: jest.fn(),
  queryStream: jest.fn(),
  resolveApproval: jest.fn(),
  submitOnboarding: jest.fn(),
  getRoadmaps: jest.fn(),
  getBriefing: jest.fn(),
  getFocus: jest.fn(),
  getDigests: jest.fn(),
  getStats: jest.fn(),
  getNotes: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const store = () => useLearningStore.getState();
const lastAssistant = (): ChatMessage =>
  [...store().chatMessages].reverse().find((m) => m.role === 'assistant')!;

const proposal = (title: string) => ({
  status: 'needs_approval',
  thread_id: 'thread-1',
  proposal: {
    type: 'save_roadmap',
    approvalId: `ap-${title}`,
    roadmap: { title, summary: '', stages: [], topics: [] },
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of [
    mocked.getRoadmaps,
    mocked.getBriefing,
    mocked.getFocus,
    mocked.getDigests,
    mocked.getStats,
    mocked.getNotes,
  ]) {
    fn.mockResolvedValue({ result: null });
  }
  store().resetChat();
});

describe('a roadmap proposal', () => {
  it('becomes the pending proposal, on the thread the server named', async () => {
    mocked.query.mockResolvedValue(proposal('Rust'));

    await store().sendChatMessage('teach me rust');

    expect(store().pendingProposal?.roadmap.title).toBe('Rust');
    expect(store().pendingProposalMessageId).toBe(lastAssistant().id);
    // Approval resumes a thread, so the store has to follow the server's id.
    expect(store().chatThreadId).toBe('thread-1');
  });

  it('is retired when the learner types instead of answering', async () => {
    // A new message starts a new run on the thread; the old proposal can no
    // longer be resumed, and Approve on its card would resolve whatever is
    // pending next.
    mocked.query.mockResolvedValueOnce(proposal('Rust'));
    await store().sendChatMessage('teach me rust');
    const card = lastAssistant().id;

    mocked.query.mockResolvedValueOnce({
      result: { intent: 'explain', topic_explaination: 'Ownership is…' },
    });
    await store().sendChatMessage('actually, what is ownership?');

    const retired = store().chatMessages.find((m) => m.id === card)!;
    expect(retired.data).toMatchObject({ type: 'approval_request', decision: 'superseded' });
    expect(store().pendingProposal).toBeNull();
  });

  it('switches to a confirmation once approved, so it cannot be approved twice', async () => {
    mocked.query.mockResolvedValue(proposal('Rust'));
    await store().sendChatMessage('teach me rust');
    mocked.resolveApproval.mockResolvedValue({
      result: { roadmapId: 'r1', roadmap: { status: 'active' } },
    });

    const saved = await store().resolveProposal('approved');

    expect(saved).toBe('r1');
    expect(mocked.resolveApproval).toHaveBeenCalledWith({
      thread_id: 'thread-1',
      decision: 'approved',
    });
    expect(lastAssistant().data).toMatchObject({ decision: 'approved', savedRoadmapId: 'r1' });
    expect(store().pendingProposal).toBeNull();
    // A second tap has nothing to resolve.
    expect(await store().resolveProposal('approved')).toBeUndefined();
    expect(mocked.resolveApproval).toHaveBeenCalledTimes(1);
  });

  it('says so when the saved roadmap was parked by the active-roadmap cap', async () => {
    mocked.query.mockResolvedValue(proposal('Go'));
    await store().sendChatMessage('teach me go');
    mocked.resolveApproval.mockResolvedValue({
      result: { roadmapId: 'r2', roadmap: { status: 'paused' } },
    });

    await store().resolveProposal('approved');

    expect(lastAssistant().data).toMatchObject({ savedParked: true });
  });
});

describe('onboarding', () => {
  it('pauses for the questions, then renders the approval the resume runs into', async () => {
    // Answering onboarding finishes the turn that triggered it — which, on a
    // first run, is "build me a roadmap". So the resume is another pause, and
    // handling that only on the first send is what once rendered it as JSON.
    mocked.query.mockResolvedValue({
      status: 'needs_input',
      thread_id: 'thread-1',
      proposal: { questions: [{ key: 'skill_level', q: 'Level?', options: ['beginner'] }] },
    });
    await store().sendChatMessage('teach me rust');
    expect(store().pendingOnboarding?.questions).toHaveLength(1);

    mocked.submitOnboarding.mockResolvedValue(proposal('Rust'));
    await store().resolveOnboarding({ skill_level: 'beginner' });

    expect(store().pendingOnboarding).toBeNull();
    expect(lastAssistant().data).toMatchObject({ type: 'approval_request' });
    expect(store().pendingProposal?.roadmap.title).toBe('Rust');
    expect(store().memory).toMatchObject({ skill_level: 'beginner', onboarded: true });
  });
});

describe('a turn that did something', () => {
  it('refreshes what the tools touched, and only that', async () => {
    mocked.query.mockResolvedValue({
      result: {
        intent: 'take_action',
        topic_explaination: 'Started Borrowing.',
        actions_taken: ['start_topic'],
      },
    });

    await store().sendChatMessage('start the next topic');

    expect(lastAssistant().content).toBe('Started Borrowing.');
    expect(mocked.getRoadmaps).toHaveBeenCalled();
    expect(mocked.getFocus).toHaveBeenCalled();
    expect(mocked.getBriefing).toHaveBeenCalled();
    // A started topic is not a saved note.
    expect(mocked.getNotes).not.toHaveBeenCalled();
  });

  it('refreshes nothing when no tool ran', async () => {
    mocked.query.mockResolvedValue({
      result: { intent: 'take_action', topic_explaination: "I can't do that.", actions_taken: [] },
    });

    await store().sendChatMessage('mark this lesson as read');

    expect(mocked.getBriefing).not.toHaveBeenCalled();
    expect(mocked.getRoadmaps).not.toHaveBeenCalled();
  });
});

describe('a turn that failed', () => {
  it('shows the failure in the bubble and stops loading', async () => {
    mocked.query.mockRejectedValue({ response: { data: { detail: 'Too many requests.' } } });

    await store().sendChatMessage('hello');

    expect(lastAssistant().content).toBe('Too many requests.');
    expect(lastAssistant().streaming).toBe(false);
    expect(store().chatLoading).toBe(false);
    expect(store().chatError).toBe('Too many requests.');
  });
});

describe('a streamed turn', () => {
  /** A stream the test steps through, so what the store holds can be read
   *  between two events rather than only after the last one. */
  function controlledStream() {
    const waiting: ((value: IteratorResult<any>) => void)[] = [];
    const ready: IteratorResult<any>[] = [];
    const push = (result: IteratorResult<any>) => {
      const next = waiting.shift();
      if (next) next(result);
      else ready.push(result);
    };
    mocked.queryStream.mockReturnValue({
      [Symbol.asyncIterator]: () => ({
        next: () =>
          new Promise<IteratorResult<any>>((resolve) => {
            const result = ready.shift();
            if (result) resolve(result);
            else waiting.push(resolve);
          }),
      }),
    } as any);
    const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));
    return {
      emit: async (event: object) => {
        push({ value: event, done: false });
        await settle();
      },
      end: async () => {
        push({ value: undefined, done: true });
        await settle();
      },
    };
  }

  it('says what a slow turn is doing, without opening the bubble', async () => {
    const stream = controlledStream();
    const turn = store().sendChatMessage('teach me rust', undefined, true);

    await stream.emit({ type: 'status', intent: 'create_roadmap' });

    expect(store().chatStatus).toBe('Building your roadmap…');
    // Still the spinner: there is nothing to show yet.
    expect(store().chatLoading).toBe(true);
    expect(store().chatMessages.filter((m) => m.role === 'assistant')).toHaveLength(0);

    await stream.emit({ type: 'needs_approval', ...proposal('Rust') });
    await stream.end();
    await turn;

    expect(store().chatStatus).toBe('');
    expect(store().pendingProposal?.roadmap.title).toBe('Rust');
  });

  it('shows an explanation as it arrives, then settles on the final text', async () => {
    const stream = controlledStream();
    const turn = store().sendChatMessage('what is ownership?', undefined, true);

    await stream.emit({ type: 'status', intent: 'explain' });
    // An explanation is not labelled — its own text is about to say it better.
    expect(store().chatStatus).toBe('');

    await stream.emit({ type: 'token', token: 'Each value ' });
    await stream.emit({ type: 'token', token: 'has one owner.' });
    expect(lastAssistant()).toMatchObject({
      content: 'Each value has one owner.',
      streaming: true,
    });
    expect(store().chatLoading).toBe(false);

    await stream.emit({
      type: 'done',
      result: { intent: 'explain', topic_explaination: 'Each value has one owner.' },
    });
    await stream.end();
    await turn;

    expect(lastAssistant()).toMatchObject({
      content: 'Each value has one owner.',
      streaming: false,
    });
  });

  it('clears the status when the stream fails', async () => {
    const stream = controlledStream();
    const turn = store().sendChatMessage('find resources', undefined, true);

    await stream.emit({ type: 'status', intent: 'find_resources' });
    expect(store().chatStatus).toBe('Searching for resources…');
    await stream.emit({ type: 'error', message: 'search is down' });
    await turn;

    expect(store().chatStatus).toBe('');
    expect(lastAssistant()).toMatchObject({ content: 'search is down', streaming: false });
  });
});
