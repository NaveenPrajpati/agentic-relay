/**
 * Practice exercises in the store.
 *
 * The rules worth pinning are about what the learner is told: a pass after
 * opening the solution is not the same news as one that counted, and a grading
 * failure must leave them with their answer and a reason, not a blank card.
 */
import * as api from '../learningApi';
import { useLearningStore } from '../store';
import type { Exercise, Roadmap } from '../types';

jest.mock('../widgets/sync', () => ({ syncDigestWidget: jest.fn() }));
jest.mock('../learningApi', () => ({
  startExercise: jest.fn(),
  submitExercise: jest.fn(),
  revealExerciseSolution: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const store = () => useLearningStore.getState();

const exercise = (over: Partial<Exercise> = {}): Exercise => ({
  _id: 'e1',
  roadmapId: 'r1',
  topicId: 't1',
  kind: 'code',
  language: 'python',
  title: 'Reverse a list',
  prompt: 'Write `rev(xs)`.',
  rubric: ['Returns a new list', 'Handles empty input'],
  pass_score: 70,
  passed: false,
  revealed: false,
  solution: null,
  attempts: 0,
  last: null,
  draft: null,
  ...over,
});

const roadmap: Roadmap = {
  _id: 'r1',
  title: 'Python',
  summary: '',
  status: 'active',
  stages: [],
  topics: [{ id: 't1', order: 1, title: 'Lists', description: '', progress_status: 'in_progress' }],
};

const graded = (passed: boolean, counted: boolean) => ({
  result: {
    criteria: [
      { criterion: 'Returns a new list', verdict: 'met', comment: 'yes' },
      { criterion: 'Handles empty input', verdict: passed ? 'met' : 'missing', comment: '…' },
    ],
    feedback: 'Next, handle None.',
    score: passed ? 100 : 50,
    pass_score: 70,
    passed,
    counted,
    exercise: exercise({ passed: passed && counted, attempts: 1 }),
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  store().closeExercise();
  useLearningStore.setState({ roadmaps: [roadmap] });
});

it('opens the exercise underway, with how its last attempt went', async () => {
  const last = { ...graded(false, false).result, exercise: undefined };
  mocked.startExercise.mockResolvedValue({ result: exercise({ last: last as any, attempts: 1 }) });

  await store().startExercise('t1', 'r1');

  expect(mocked.startExercise).toHaveBeenCalledWith('t1', 'r1', false);
  expect(store().exercise?._id).toBe('e1');
  expect(store().exerciseResult?.score).toBe(50);
});

it('says why when there is nothing to practise yet', async () => {
  mocked.startExercise.mockRejectedValue({
    response: { status: 409, data: { detail: 'Start this topic first.' } },
  });

  await store().startExercise('t1', 'r1');

  expect(store().exerciseError).toBe('Start this topic first.');
  expect(store().exercise).toBeNull();
});

it('marks the topic when a pass counts', async () => {
  useLearningStore.setState({ exercise: exercise() });
  mocked.submitExercise.mockResolvedValue(graded(true, true));

  const result = await store().submitExercise('def rev(xs): return xs[::-1]');

  expect(result?.passed).toBe(true);
  expect(store().roadmaps[0].topics[0].exercise_passed).toBe(true);
  expect(store().exercise?.attempts).toBe(1);
});

it('does not mark the topic for a pass made after opening the solution', async () => {
  useLearningStore.setState({ exercise: exercise({ revealed: true }) });
  mocked.submitExercise.mockResolvedValue(graded(true, false));

  const result = await store().submitExercise('def rev(xs): return xs[::-1]');

  expect(result?.counted).toBe(false);
  expect(store().roadmaps[0].topics[0].exercise_passed).toBeUndefined();
});

it('keeps the exercise and says so when grading fails', async () => {
  useLearningStore.setState({ exercise: exercise() });
  mocked.submitExercise.mockRejectedValue({
    response: { status: 503, data: { detail: "Couldn't grade that just now." } },
  });

  expect(await store().submitExercise('def rev(xs): ...')).toBeNull();

  expect(store().exercise?._id).toBe('e1');
  expect(store().exerciseError).toBe("Couldn't grade that just now.");
  expect(store().exerciseLoading).toBe(false);
});

it('shows the worked solution once asked for', async () => {
  useLearningStore.setState({ exercise: exercise() });
  mocked.revealExerciseSolution.mockResolvedValue({
    result: exercise({ revealed: true, solution: 'def rev(xs): return xs[::-1]' }),
  });

  await store().revealExerciseSolution();

  expect(store().exercise).toMatchObject({
    revealed: true,
    solution: 'def rev(xs): return xs[::-1]',
  });
});
