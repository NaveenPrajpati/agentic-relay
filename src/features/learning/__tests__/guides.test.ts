/**
 * The in-app guides (the learning Help screen and the RAG Features modal) render
 * docs/client/*.md through generated TypeScript strings, because Metro can't
 * import .md. That leaves one failure mode: editing a doc and forgetting to
 * regenerate, which ships a screen that quietly disagrees with the documentation.
 * This is the thing that notices.
 *
 * Fix a failure with: npm run gen:guides
 */
import { generate, GUIDES, ROOT } from '../../../../scripts/gen-guides.js';
import { LEARNING_GUIDE_MARKDOWN } from '../learningGuideContent';
import { RAG_FEATURES_MARKDOWN } from '../../rag/ragFeaturesContent';

// The project pins `types: ["jest"]` and has no @types/node, so the builtins this
// needs are declared here rather than adding a dependency for a single file.
// Jest runs this suite in a node environment, so they are there at runtime.
declare function require(id: string): any;
const { readFileSync } = require('fs') as {
  readFileSync: (path: string, encoding: string) => string;
};
const { join } = require('path') as { join: (...parts: string[]) => string };

const BUNDLED: Record<string, string> = {
  LEARNING_GUIDE_MARKDOWN,
  RAG_FEATURES_MARKDOWN,
};

describe.each(GUIDES)('the in-app guide from $source', (guide) => {
  const source = () => readFileSync(join(ROOT, guide.source), 'utf8');

  it('matches its client doc', () => {
    expect(BUNDLED[guide.exportName]).toBe(source());
  });

  it('has a generated file that is up to date', () => {
    expect(readFileSync(join(ROOT, guide.target), 'utf8')).toBe(generate(guide, source()));
  });

  it('leads with the title the screen expects', () => {
    expect(BUNDLED[guide.exportName].startsWith(guide.title)).toBe(true);
  });
});
