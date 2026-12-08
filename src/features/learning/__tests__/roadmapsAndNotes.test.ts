/**
 * The roadmap list is paged, and notes can be edited.
 *
 * The paging rules are the ones worth pinning, because each failure is silent:
 * a roadmap beyond the first page rendering as "not found", a refresh snapping a
 * long list back to twenty, a "load more" that skips an entry. None of them
 * throws; each just shows the learner less than they have.
 */
import * as api from '../learningApi';
import { ROADMAP_PAGE, useLearningStore } from '../store';
import type { LearningNote, Roadmap } from '../types';

jest.mock('../widgets/sync', () => ({ syncDigestWidget: jest.fn() }));
jest.mock('../learningApi', () => ({
  getRoadmaps: jest.fn(),
  getRoadmap: jest.fn(),
  deleteRoadmap: jest.fn(),
  getStats: jest.fn(),
  getFocus: jest.fn(),
  updateNote: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const store = () => useLearningStore.getState();
const ids = () => store().roadmaps.map((r) => r._id);

const roadmap = (id: string, over: Partial<Roadmap> = {}): Roadmap => ({
  _id: id,
  title: `Roadmap ${id}`,
  summary: '',
  status: 'active',
  stages: [],
  topics: [],
  ...over,
});
const page = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => roadmap(`r${from + i}`));

const note = (id: string, over: Partial<LearningNote> = {}): LearningNote => ({
  _id: id,
  roadmapId: 'r1',
  topicId: 't1',
  kind: 'note',
  body: 'original',
  resolved: false,
  createdAt: '2026-08-01T09:00:00.000Z',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mocked.getStats.mockResolvedValue({ result: null });
  mocked.getFocus.mockResolvedValue({ result: null });
  useLearningStore.setState({
    roadmaps: [],
    roadmapsListed: 0,
    roadmapsHasMore: false,
    roadmapsLoadingMore: false,
    roadmapsPinned: [],
    roadmapsError: '',
    notes: [],
    unreadDigests: [],
    digests: [],
    reviews: [],
  });
});

describe('the roadmap list', () => {
  it('knows there is more when the first page comes back full', async () => {
    mocked.getRoadmaps.mockResolvedValue({ result: page(0, ROADMAP_PAGE) });

    await store().fetchRoadmaps();

    expect(mocked.getRoadmaps).toHaveBeenCalledWith({ limit: ROADMAP_PAGE });
    expect(store().roadmapsHasMore).toBe(true);
  });

  it('knows it has everything when the page comes back short', async () => {
    mocked.getRoadmaps.mockResolvedValue({ result: page(0, 3) });

    await store().fetchRoadmaps();

    expect(store().roadmapsHasMore).toBe(false);
  });

  it('appends the next page, asking for exactly what follows', async () => {
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(0, ROADMAP_PAGE) });
    await store().fetchRoadmaps();
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(ROADMAP_PAGE, 5) });

    await store().fetchMoreRoadmaps();

    expect(mocked.getRoadmaps).toHaveBeenLastCalledWith({
      limit: ROADMAP_PAGE,
      skip: ROADMAP_PAGE,
    });
    expect(store().roadmaps).toHaveLength(ROADMAP_PAGE + 5);
    expect(store().roadmapsHasMore).toBe(false);
  });

  it('refreshes as many as are on screen, not just the first page', async () => {
    // Otherwise coming back to the list after "show more" snaps it to twenty.
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(0, ROADMAP_PAGE) });
    await store().fetchRoadmaps();
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(ROADMAP_PAGE, 5) });
    await store().fetchMoreRoadmaps();
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(0, ROADMAP_PAGE + 5) });

    await store().fetchRoadmaps();

    expect(mocked.getRoadmaps).toHaveBeenLastCalledWith({ limit: ROADMAP_PAGE + 5 });
    expect(store().roadmaps).toHaveLength(ROADMAP_PAGE + 5);
  });

  it('does not ask for a page that is not there, or for one twice at once', async () => {
    await store().fetchMoreRoadmaps();
    expect(mocked.getRoadmaps).not.toHaveBeenCalled();

    useLearningStore.setState({ roadmapsHasMore: true, roadmapsLoadingMore: true });
    await store().fetchMoreRoadmaps();
    expect(mocked.getRoadmaps).not.toHaveBeenCalled();
  });

  it('keeps the next page aligned after a roadmap is deleted', async () => {
    // The list shifted up by one server-side; skipping the old count would
    // step over whichever roadmap slid into the gap.
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(0, ROADMAP_PAGE) });
    await store().fetchRoadmaps();
    mocked.deleteRoadmap.mockResolvedValue({ result: { linked_tasks: 0 } });

    await store().removeRoadmap('r3');
    mocked.getRoadmaps.mockResolvedValueOnce({ result: [] });
    await store().fetchMoreRoadmaps();

    expect(mocked.getRoadmaps).toHaveBeenLastCalledWith({
      limit: ROADMAP_PAGE,
      skip: ROADMAP_PAGE - 1,
    });
  });
});

describe('a roadmap opened by id', () => {
  it('is loaded even though the list has not reached it', async () => {
    // A notification for a topic on an older roadmap. Looking for it in the
    // first page and not finding it is what used to say "Roadmap not found".
    mocked.getRoadmap.mockResolvedValue({ result: roadmap('old') });

    const loaded = await store().fetchRoadmap('old');

    expect(loaded?._id).toBe('old');
    expect(ids()).toEqual(['old']);
    expect(store().roadmapsLoading).toBe(false);
  });

  it('resolves to null when it really is not there', async () => {
    mocked.getRoadmap.mockRejectedValue({ response: { status: 404 } });

    expect(await store().fetchRoadmap('gone')).toBeNull();
    expect(ids()).toEqual([]);
    expect(store().roadmapsLoading).toBe(false);
  });

  it('survives a list refresh, and is refreshed with it', async () => {
    // fetchRoadmaps runs after a passed checkpoint to pick up the topic that
    // was handed the slot. If the roadmap on screen is beyond the page, it has
    // to be re-read too — not dropped, and not left showing the old topic.
    mocked.getRoadmap.mockResolvedValueOnce({ result: roadmap('old', { title: 'Before' }) });
    await store().fetchRoadmap('old');
    mocked.getRoadmaps.mockResolvedValue({ result: page(0, 2) });
    mocked.getRoadmap.mockResolvedValueOnce({ result: roadmap('old', { title: 'After' }) });

    await store().fetchRoadmaps();

    expect(ids()).toEqual(['r0', 'r1', 'old']);
    expect(store().roadmaps.find((r) => r._id === 'old')?.title).toBe('After');
    // Not counted as part of the list, or the next page would skip one.
    expect(store().roadmapsListed).toBe(2);
  });

  it('keeps the copy in hand when the refresh cannot reach the server', async () => {
    mocked.getRoadmap.mockResolvedValueOnce({ result: roadmap('old') });
    await store().fetchRoadmap('old');
    mocked.getRoadmaps.mockResolvedValue({ result: page(0, 2) });
    mocked.getRoadmap.mockRejectedValueOnce(new Error('Network Error'));

    await store().fetchRoadmaps();

    expect(ids()).toContain('old');
  });

  it('is let go once the server says it no longer exists', async () => {
    mocked.getRoadmap.mockResolvedValueOnce({ result: roadmap('old') });
    await store().fetchRoadmap('old');
    mocked.getRoadmaps.mockResolvedValue({ result: page(0, 2) });
    mocked.getRoadmap.mockRejectedValueOnce({ response: { status: 404 } });

    await store().fetchRoadmaps();

    expect(ids()).toEqual(['r0', 'r1']);
    expect(store().roadmapsPinned).toEqual([]);
  });

  it('takes its place in the list when a later page includes it', async () => {
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(0, ROADMAP_PAGE) });
    await store().fetchRoadmaps();
    mocked.getRoadmap.mockResolvedValue({ result: roadmap(`r${ROADMAP_PAGE}`) });
    await store().fetchRoadmap(`r${ROADMAP_PAGE}`);
    mocked.getRoadmaps.mockResolvedValueOnce({ result: page(ROADMAP_PAGE, 2) });

    await store().fetchMoreRoadmaps();

    expect(store().roadmaps).toHaveLength(ROADMAP_PAGE + 2);
    expect(new Set(ids()).size).toBe(ROADMAP_PAGE + 2);
    expect(store().roadmapsPinned).toEqual([]);
    expect(store().roadmapsListed).toBe(ROADMAP_PAGE + 2);
  });

  it('just refreshes a roadmap the list already holds', async () => {
    mocked.getRoadmaps.mockResolvedValue({ result: page(0, 2) });
    await store().fetchRoadmaps();
    mocked.getRoadmap.mockResolvedValue({ result: roadmap('r1', { title: 'Renamed' }) });

    await store().fetchRoadmap('r1');

    expect(ids()).toEqual(['r0', 'r1']);
    expect(store().roadmaps[1].title).toBe('Renamed');
    expect(store().roadmapsPinned).toEqual([]);
  });
});

describe('editing a note', () => {
  it('changes the text at once and saves it', async () => {
    useLearningStore.setState({ notes: [note('n1'), note('n2')] });
    mocked.updateNote.mockResolvedValue({ status: 'done' });

    await store().editNote('n1', { body: '  rewritten  ' });

    expect(mocked.updateNote).toHaveBeenCalledWith('n1', { body: 'rewritten' });
    expect(store().notes.map((n) => n.body)).toEqual(['rewritten', 'original']);
  });

  it('saves a link’s address with its text', async () => {
    useLearningStore.setState({ notes: [note('n1', { kind: 'link', url: 'https://old' })] });
    mocked.updateNote.mockResolvedValue({ status: 'done' });

    await store().editNote('n1', { body: 'the docs', url: 'https://new' });

    expect(mocked.updateNote).toHaveBeenCalledWith('n1', { body: 'the docs', url: 'https://new' });
    expect(store().notes[0]).toMatchObject({ body: 'the docs', url: 'https://new' });
  });

  it('puts the note back and says so when the save fails', async () => {
    // Rejecting is what keeps the editor open on what was typed, instead of
    // closing over a change that did not happen.
    useLearningStore.setState({ notes: [note('n1')] });
    mocked.updateNote.mockRejectedValue({ response: { data: { detail: 'Too long.' } } });

    await expect(store().editNote('n1', { body: 'rewritten' })).rejects.toThrow('Too long.');

    expect(store().notes[0].body).toBe('original');
  });

  it('will not save a note down to nothing', async () => {
    useLearningStore.setState({ notes: [note('n1')] });

    await store().editNote('n1', { body: '   ' });

    expect(mocked.updateNote).not.toHaveBeenCalled();
    expect(store().notes[0].body).toBe('original');
  });
});
