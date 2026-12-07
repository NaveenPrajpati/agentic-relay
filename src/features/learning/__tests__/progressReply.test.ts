import { progressReply } from '../topicActions';

describe('progressReply', () => {
  it('points at the checkpoint when the server matched the topic', () => {
    // The server never sends `updated`; testing for it answered every success
    // with "Topic not found."
    expect(progressReply('checkpoint_required', 'Pointers')).toMatch(/checkpoint for "Pointers"/);
  });

  it('says a finished topic is finished', () => {
    expect(progressReply('already_complete', 'Pointers')).toBe('"Pointers" is already complete.');
    expect(progressReply('already_complete')).toBe('That topic is already complete.');
  });

  it('owns up when nothing matched', () => {
    expect(progressReply('not_found')).toMatch(/couldn't match/);
    expect(progressReply(undefined)).toMatch(/couldn't match/);
  });
});
