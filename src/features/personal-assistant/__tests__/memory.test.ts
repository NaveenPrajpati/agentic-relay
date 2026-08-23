import { EMPTY_MEMORY_VIEW, formatMemoryValue, partitionMemory } from '../memory';

describe('formatMemoryValue', () => {
  it('passes strings through', () => {
    expect(formatMemoryValue('brief')).toBe('brief');
  });

  it('joins string lists', () => {
    expect(formatMemoryValue(['fitness', 'job hunt'])).toBe('fitness, job hunt');
  });

  it('renders numbers and booleans', () => {
    expect(formatMemoryValue(3)).toBe('3');
    expect(formatMemoryValue(false)).toBe('false');
  });

  it('drops objects rather than coercing them to [object Object]', () => {
    expect(formatMemoryValue({ content: 'x' })).toBeNull();
    expect(formatMemoryValue([{ content: 'x' }])).toBeNull();
  });

  it('treats empty and absent values as nothing to show', () => {
    expect(formatMemoryValue('')).toBeNull();
    expect(formatMemoryValue([])).toBeNull();
    expect(formatMemoryValue(null)).toBeNull();
    expect(formatMemoryValue(undefined)).toBeNull();
  });
});

describe('partitionMemory', () => {
  it('has nothing to show for an empty document', () => {
    expect(partitionMemory([])).toEqual(EMPTY_MEMORY_VIEW);
    expect(partitionMemory(undefined)).toEqual(EMPTY_MEMORY_VIEW);
  });

  it('labels the PA profile fields', () => {
    const view = partitionMemory([
      { key: 'communication_style', value: 'brief' },
      { key: 'priorities', value: ['fitness', 'job hunt'] },
    ]);

    expect(view.profile).toEqual([
      { key: 'priorities', label: 'Standing priorities', value: 'fitness, job hunt' },
      { key: 'communication_style', label: 'Preferred style', value: 'brief' },
    ]);
  });

  it('orders the profile by declaration, not by document order', () => {
    // Two documents with the same facts in different orders must render the
    // same, or the list reshuffles between visits.
    const a = partitionMemory([
      { key: 'communication_style', value: 'brief' },
      { key: 'work_hours', value: '9-5' },
    ]);
    const b = partitionMemory([
      { key: 'work_hours', value: '9-5' },
      { key: 'communication_style', value: 'brief' },
    ]);

    expect(a.profile.map((f) => f.key)).toEqual(['work_hours', 'communication_style']);
    expect(a.profile).toEqual(b.profile);
  });

  it('surfaces the two history lists newest first', () => {
    // `append_memory_list` pushes onto the end, so the tail is the recent end.
    const view = partitionMemory([
      { key: 'pa_completed_history', value: ['old task', 'new task'] },
      { key: 'pa_research_history', value: ['note apps', 'standing desks'] },
    ]);

    expect(view.completed).toEqual(['new task', 'old task']);
    expect(view.researched).toEqual(['standing desks', 'note apps']);
  });

  it('leaves notes to the screen that owns them', () => {
    const view = partitionMemory([
      { key: 'pa_notes', value: [{ content: 'allergic to peanuts' }] },
    ]);

    expect(view.other).toEqual([]);
    expect(view.profile).toEqual([]);
  });

  it('keeps other agents’ facts under a humanised key', () => {
    const view = partitionMemory([{ key: 'preferred_cuisine', value: 'thai' }]);

    expect(view.other).toEqual([
      { key: 'preferred_cuisine', label: 'Preferred cuisine', value: 'thai' },
    ]);
  });

  it('omits a key whose value cannot be rendered', () => {
    const view = partitionMemory([
      { key: 'work_hours', value: { from: 9, to: 5 } },
      { key: 'some_blob', value: { a: 1 } },
    ]);

    expect(view.profile).toEqual([]);
    expect(view.other).toEqual([]);
  });
});
