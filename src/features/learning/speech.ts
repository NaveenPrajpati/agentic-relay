/**
 * Turning what the tutor writes into what a voice can say.
 *
 * Lessons arrive as Markdown with LaTeX in it, and a speech engine reads both
 * literally — "asterisk asterisk", "backslash frac". This flattens the markup
 * to its words and reads the common maths aloud the way a teacher would say it.
 *
 * Deliberately modest about the maths. It covers what a lesson bullet actually
 * contains — powers, fractions, roots, Greek letters, relations — and leaves
 * anything it doesn't recognise as its plain characters rather than guessing.
 * A matrix read aloud is not a listening experience anyone wants; a learner who
 * meets one will look at the screen.
 */

const GREEK = [
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'varepsilon',
  'zeta',
  'eta',
  'theta',
  'vartheta',
  'iota',
  'kappa',
  'lambda',
  'mu',
  'nu',
  'xi',
  'pi',
  'rho',
  'sigma',
  'tau',
  'upsilon',
  'phi',
  'varphi',
  'chi',
  'psi',
  'omega',
];

/** Commands that are a word, or a few. Longest first where one is a prefix of
 *  another, so `\leq` is not read as `\le` followed by a stray "q". */
const SAID: [RegExp, string][] = [
  [/\\(?:leq|le)\b/g, ' less than or equal to '],
  [/\\(?:geq|ge)\b/g, ' greater than or equal to '],
  [/\\(?:neq|ne)\b/g, ' not equal to '],
  [/\\approx\b/g, ' approximately equal to '],
  [/\\equiv\b/g, ' is equivalent to '],
  [/\\(?:times|cdot)\b/g, ' times '],
  [/\\div\b/g, ' divided by '],
  [/\\pm\b/g, ' plus or minus '],
  [/\\infty\b/g, ' infinity '],
  [/\\(?:to|rightarrow)\b/g, ' goes to '],
  [/\\Rightarrow\b/g, ' implies '],
  [/\\(?:iff|Leftrightarrow)\b/g, ' if and only if '],
  [/\\in\b/g, ' in '],
  [/\\notin\b/g, ' not in '],
  [/\\subseteq\b/g, ' is a subset of '],
  [/\\cup\b/g, ' union '],
  [/\\cap\b/g, ' intersect '],
  [/\\forall\b/g, ' for all '],
  [/\\exists\b/g, ' there exists '],
  [/\\partial\b/g, ' partial '],
  [/\\nabla\b/g, ' del '],
  [/\\sum\b/g, ' the sum '],
  [/\\prod\b/g, ' the product '],
  [/\\int\b/g, ' the integral '],
  [/\\lim\b/g, ' the limit '],
  [/\\(log|ln|sin|cos|tan|exp|max|min)\b/g, ' $1 '],
  [/\\ldots\b|\\cdots\b|\\dots\b/g, ' and so on '],
];

/** The argument of a command: `{…}` with nesting, or a single character. */
function takeArg(src: string, at: number): [string, number] {
  while (src[at] === ' ') at += 1;
  if (src[at] !== '{') return [src[at] ?? '', at + 1];
  let depth = 0;
  for (let i = at; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return [src.slice(at + 1, i), i + 1];
    }
  }
  return [src.slice(at + 1), src.length];
}

/** How a power is said. Squares and cubes have names; the rest are powers. */
function power(exp: string): string {
  const e = exp.trim();
  if (e === '2') return ' squared ';
  if (e === '3') return ' cubed ';
  if (e === '-1') return ' inverse ';
  return ` to the power ${mathToSpeech(e)} `;
}

/** One LaTeX expression, without its delimiters, as words. */
export function mathToSpeech(tex: string): string {
  let out = '';
  let i = 0;
  while (i < tex.length) {
    const rest = tex.slice(i);
    let m: RegExpMatchArray | null;

    if ((m = rest.match(/^\\[dt]?frac/))) {
      const [num, a] = takeArg(tex, i + m[0].length);
      const [den, b] = takeArg(tex, a);
      out += ` ${mathToSpeech(num)} over ${mathToSpeech(den)} `;
      i = b;
    } else if ((m = rest.match(/^\\sqrt/))) {
      let at = i + m[0].length;
      let root = '';
      if (tex[at] === '[') {
        const close = tex.indexOf(']', at);
        root = tex.slice(at + 1, close);
        at = close + 1;
      }
      const [arg, end] = takeArg(tex, at);
      const which =
        root === '3' ? 'cube root' : root ? `root ${mathToSpeech(root)}` : 'square root';
      out += ` the ${which} of ${mathToSpeech(arg)} `;
      i = end;
    } else if (rest[0] === '^') {
      const [arg, end] = takeArg(tex, i + 1);
      out += power(arg);
      i = end;
    } else if (rest[0] === '_') {
      const [arg, end] = takeArg(tex, i + 1);
      out += ` sub ${mathToSpeech(arg)} `;
      i = end;
    } else if ((m = rest.match(/^\\(text|mathrm|mathbf|mathit|operatorname)\b/))) {
      const [arg, end] = takeArg(tex, i + m[0].length);
      out += ` ${arg} `;
      i = end;
    } else if ((m = rest.match(/^\\([A-Za-z]+)/))) {
      const name = m[1];
      if (GREEK.includes(name.toLowerCase())) out += ` ${name.replace(/^var/, '').toLowerCase()} `;
      else out += m[0]; // left for the SAID pass, or as-is
      i += m[0].length;
    } else if ((m = rest.match(/^\\[,;:! ]/))) {
      out += ' ';
      i += m[0].length;
    } else if (rest[0] === '{' || rest[0] === '}') {
      i += 1;
    } else if (rest[0] === '=') {
      out += ' equals ';
      i += 1;
    } else if (rest[0] === '+') {
      out += ' plus ';
      i += 1;
    } else if (rest[0] === '-') {
      out += ' minus ';
      i += 1;
    } else if (rest[0] === '<') {
      out += ' less than ';
      i += 1;
    } else if (rest[0] === '>') {
      out += ' greater than ';
      i += 1;
    } else {
      out += rest[0];
      i += 1;
    }
  }
  for (const [pattern, words] of SAID) out = out.replace(pattern, words);
  return out
    .replace(/\\left|\\right/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A Markdown lesson point as plain, speakable text.
 *
 * Maths first, while its `$` delimiters still mark where it is; then the
 * Markdown is stripped to the words it decorates. Code is kept as words — "use
 * `let` for a binding" should say "let" — but a fenced block is announced
 * rather than read, because a voice reading forty characters of punctuation is
 * noise, not a lesson.
 */
export function toSpeech(markdown: string): string {
  return (
    markdown
      .replace(/```[\s\S]*?```/g, ' (there is a code example on screen) ')
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => ` ${mathToSpeech(tex)}. `)
      .replace(/\$([^$\n]+?)\$/g, (_, tex) => ` ${mathToSpeech(tex)} `)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/\*(.+?)\*/g, '$1')
      // Only an underscore pair standing apart from a word is emphasis; inside one
      // it is a snake_case name, and should be read as one.
      .replace(/(^|[^\w])_(.+?)_(?=[^\w]|$)/g, '$1$2')
      .replace(/~~(.+?)~~/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** What a digest sounds like: where it's from, then each point in turn. One
 *  string per utterance, so a long lesson stays under the engine's input limit
 *  and Stop takes effect between points rather than at the end. */
export function digestUtterances(digest: { topicTitle: string; bullets: string[] }): string[] {
  return [
    `${digest.topicTitle}.`,
    ...digest.bullets.map(toSpeech).filter((line) => line.length > 0),
  ];
}
