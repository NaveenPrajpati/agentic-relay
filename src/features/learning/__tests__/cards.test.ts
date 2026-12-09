/**
 * The flashcard queue in the store.
 *
 * A session is a queue: rate the front card and the next is there at once. A
 * card rated "again" comes due within minutes, so it goes to the back of the
 * queue rather than vanishing until tomorrow's fetch.
 */
import * as api from '../learningApi';
import { useLearningStore } from '../store';
import type { Flashcard } from '../types';

jest.mock('../widgets/sync', () => ({ syncDigestWidget: jest.fn() }));
jest.mock('../learningApi', () => ({
  getDueCards: jest.fn(),
  reviewCard: jest.fn(),
  deleteCard: jest.fn(),
  getStats: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const store = () => useLearningStore.getState();
const ids = () => store().cards.map((c) => c._id);

const card = (id: string): Flashcard => ({
  _id: id,
  front: `Q ${id}`,
  back: `A ${id}`,
  due_at: '2026-08-02T09:00:00+00:00',
  reps: 0,
  lapses: 0,
  preview: { again: '10m', hard: '1d', good: '1d', easy: '3d' },
});

beforeEach(() => {
  jest.clearAllMocks();
  mocked.getStats.mockResolvedValue({ result: null });
  useLearningStore.setState({ cards: [card('c1'), card('c2'), card('c3')], cardsError: '' });
});

it('loads the due queue', async () => {
  mocked.getDueCards.mockResolvedValue({ result: [card('x')] });

  await store().fetchDueCards();

  expect(mocked.getDueCards).toHaveBeenCalledWith({ limit: 50 });
  expect(ids()).toEqual(['x']);
});

it('says why when the queue cannot load', async () => {
  mocked.getDueCards.mockRejectedValue(new Error('Network Error'));

  await store().fetchDueCards();

  expect(store().cardsError).toBe('Could not load your cards.');
  expect(store().cardsLoading).toBe(false);
});

it('takes a rated card off the front, and refreshes the Today count', async () => {
  mocked.reviewCard.mockResolvedValue({ result: card('c1') });

  await store().reviewCard('c1', 'good');

  expect(mocked.reviewCard).toHaveBeenCalledWith('c1', 'good');
  expect(ids()).toEqual(['c2', 'c3']);
  expect(mocked.getStats).toHaveBeenCalled();
});

it('puts a failed card at the back of the queue', async () => {
  mocked.reviewCard.mockResolvedValue({ result: { ...card('c1'), lapses: 1 } });

  await store().reviewCard('c1', 'again');

  expect(ids()).toEqual(['c2', 'c3', 'c1']);
});

it('puts the queue back when a rating does not save', async () => {
  mocked.reviewCard.mockRejectedValue({ response: { data: { detail: 'Card not found.' } } });

  await expect(store().reviewCard('c1', 'good')).rejects.toThrow('Card not found.');

  expect(ids()).toEqual(['c1', 'c2', 'c3']);
});

it('removes a card the learner does not want', async () => {
  mocked.deleteCard.mockResolvedValue({ status: 'done' });

  await store().deleteCard('c2');

  expect(ids()).toEqual(['c1', 'c3']);
});
