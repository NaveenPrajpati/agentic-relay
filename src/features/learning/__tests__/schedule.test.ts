/**
 * Which weekdays digests go out on, as the store holds them.
 *
 * The server has three spellings for this — no field (every day), a list, and
 * a bare number left over from single-day rows — and the settings screen
 * compares the learner's picks against the stored value to decide whether
 * there is anything to save. One normal form is what keeps "every day" from
 * looking like a change from "every day".
 */
import * as api from '../learningApi';
import { digestDaysOf, useLearningStore } from '../store';

jest.mock('../widgets/sync', () => ({ syncDigestWidget: jest.fn() }));
jest.mock('../learningApi', () => ({
  getTriggers: jest.fn(),
  updateTriggerSettings: jest.fn(),
  getFocus: jest.fn(),
}));

const getTriggers = api.getTriggers as jest.Mock;
const updateTriggerSettings = api.updateTriggerSettings as jest.Mock;
const getFocus = api.getFocus as jest.Mock;

const trigger = (over: object) => ({
  result: [{ _id: 't', user_id: 'u', action_type: 'learning_digest', enabled: true, ...over }],
});

beforeEach(() => {
  jest.clearAllMocks();
  getFocus.mockResolvedValue({ result: null });
  useLearningStore.setState({ digestDays: [], digestHour: 8 });
});

describe('digestDaysOf', () => {
  it('reads a missing field as every day', () => {
    expect(digestDaysOf(undefined)).toEqual([]);
  });

  it('sorts and de-duplicates a list', () => {
    expect(digestDaysOf([4, 0, 2, 0])).toEqual([0, 2, 4]);
  });

  it('reads the older single-day form', () => {
    expect(digestDaysOf(6)).toEqual([6]);
  });

  it('treats all seven days as every day', () => {
    expect(digestDaysOf([0, 1, 2, 3, 4, 5, 6])).toEqual([]);
  });

  it('drops anything that is not a weekday', () => {
    expect(digestDaysOf([1, 7, -1, 2.5] as number[])).toEqual([1]);
  });
});

describe('the store', () => {
  it('loads the saved days with the rest of the schedule', async () => {
    getTriggers.mockResolvedValue(trigger({ schedule_hour: 7, schedule_dow: [0, 2, 4] }));

    await useLearningStore.getState().fetchTriggers();

    expect(useLearningStore.getState().digestDays).toEqual([0, 2, 4]);
    expect(useLearningStore.getState().digestHour).toBe(7);
  });

  it('goes back to every day when the server no longer stores any', async () => {
    useLearningStore.setState({ digestDays: [0, 2, 4] });
    getTriggers.mockResolvedValue(trigger({}));

    await useLearningStore.getState().fetchTriggers();

    expect(useLearningStore.getState().digestDays).toEqual([]);
  });

  it('sends the chosen days and reflects them once saved', async () => {
    updateTriggerSettings.mockResolvedValue({ status: 'done' });

    await useLearningStore.getState().saveTriggerSettings({ schedule_dow: [1, 3] });

    expect(updateTriggerSettings).toHaveBeenCalledWith({ schedule_dow: [1, 3] });
    expect(useLearningStore.getState().digestDays).toEqual([1, 3]);
    // The home screen's countdown is computed from these.
    expect(getFocus).toHaveBeenCalled();
  });

  it('keeps the old days when the save fails', async () => {
    useLearningStore.setState({ digestDays: [0] });
    updateTriggerSettings.mockRejectedValue(new Error('offline'));

    await expect(
      useLearningStore.getState().saveTriggerSettings({ schedule_dow: [1, 3] })
    ).rejects.toThrow('offline');

    expect(useLearningStore.getState().digestDays).toEqual([0]);
    expect(useLearningStore.getState().digestSaving).toBe(false);
  });
});
