/**
 * Lessons read aloud.
 *
 * What is pinned here is what a learner would otherwise *hear*: "dollar x caret
 * two dollar", "asterisk asterisk". Each case is a sentence the tutor actually
 * writes.
 */
import * as Speech from 'expo-speech';

import { toggleLesson, useLessonAudio } from '../audio';
import { digestUtterances, mathToSpeech, toSpeech } from '../speech';

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  maxSpeechInputLength: 4000,
}));

const speak = Speech.speak as jest.Mock;

describe('maths, said aloud', () => {
  it.each([
    ['x^2', 'x squared'],
    ['x^3', 'x cubed'],
    ['e^{i\\pi}', 'e to the power i pi'],
    ['\\frac{a}{b}', 'a over b'],
    ['\\sqrt{x+1}', 'the square root of x plus 1'],
    ['\\sqrt[3]{8}', 'the cube root of 8'],
    ['a_i', 'a sub i'],
    ['x \\leq 5', 'x less than or equal to 5'],
    ['\\alpha + \\beta', 'alpha plus beta'],
    ['n \\to \\infty', 'n goes to infinity'],
    ['O(n \\log n)', 'O(n log n)'],
    ['\\sum_{i=1}^{n} i', 'the sum sub i equals 1 to the power n i'],
    ['\\text{speed} = \\frac{d}{t}', 'speed equals d over t'],
  ])('%s → %s', (tex, said) => {
    expect(mathToSpeech(tex)).toBe(said);
  });

  it('reads a fraction inside a fraction', () => {
    expect(mathToSpeech('\\frac{1}{\\frac{1}{x}}')).toBe('1 over 1 over x');
  });

  it('leaves what it does not recognise as plain characters', () => {
    expect(mathToSpeech('\\mathcal{F}')).toContain('mathcal');
  });
});

describe('a lesson point, said aloud', () => {
  it('says the words markup decorates, not the markup', () => {
    expect(toSpeech('**Ownership** moves by _default_ — see [the book](https://x.y)')).toBe(
      'Ownership moves by default — see the book'
    );
  });

  it('reads inline code as the word it is', () => {
    expect(toSpeech('Use `let` to bind')).toBe('Use let to bind');
  });

  it('does not take a snake_case name for emphasis', () => {
    expect(toSpeech('Call my_var_name first')).toBe('Call my_var_name first');
  });

  it('announces a code block instead of reading its punctuation', () => {
    expect(toSpeech('Like this:\n```rust\nlet x = 5;\n```')).toBe(
      'Like this: (there is a code example on screen)'
    );
  });

  it('reads inline and display maths', () => {
    expect(toSpeech('The area is $\\pi r^2$.')).toBe('The area is pi r squared .');
    expect(toSpeech('$$E = mc^2$$')).toBe('E equals mc squared.');
  });

  it('turns a digest into its title, then each point', () => {
    expect(
      digestUtterances({ topicTitle: 'Ownership', bullets: ['**One** owner', '', 'Moves'] })
    ).toEqual(['Ownership.', 'One owner', 'Moves']);
  });
});

describe('the player', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLessonAudio.getState().stop();
    jest.clearAllMocks();
  });

  /** The options passed with the nth `speak` call. */
  const call = (n: number) => speak.mock.calls[n][1];

  it('speaks each utterance in turn, then stops', () => {
    useLessonAudio.getState().play('d1', ['one', 'two']);
    expect(speak).toHaveBeenLastCalledWith('one', expect.any(Object));
    expect(useLessonAudio.getState()).toMatchObject({ playing: 'd1', index: 0, total: 2 });

    call(0).onDone();
    expect(speak).toHaveBeenLastCalledWith('two', expect.any(Object));
    expect(useLessonAudio.getState().index).toBe(1);

    call(1).onDone();
    expect(useLessonAudio.getState().playing).toBeNull();
  });

  it('stops the first lesson when a second starts, without the first clearing it', () => {
    useLessonAudio.getState().play('d1', ['one', 'two']);
    useLessonAudio.getState().play('d2', ['three']);

    // The interrupted utterance reports itself stopped after d2 has begun.
    call(0).onStopped();

    expect(Speech.stop).toHaveBeenCalled();
    expect(useLessonAudio.getState().playing).toBe('d2');
  });

  it('toggles: the same button stops what it started', () => {
    toggleLesson('d1', () => ['one']);
    expect(useLessonAudio.getState().playing).toBe('d1');

    toggleLesson('d1', () => ['one']);
    expect(useLessonAudio.getState().playing).toBeNull();
  });

  it('ends on an engine error rather than hanging in "playing"', () => {
    useLessonAudio.getState().play('d1', ['one', 'two']);
    call(0).onError(new Error('no voice'));
    expect(useLessonAudio.getState().playing).toBeNull();
  });

  it('plays nothing for a lesson with nothing to say', () => {
    useLessonAudio.getState().play('d1', ['', '  ']);
    expect(speak).not.toHaveBeenCalled();
    expect(useLessonAudio.getState().playing).toBeNull();
  });
});
