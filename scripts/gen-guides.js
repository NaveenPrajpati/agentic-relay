#!/usr/bin/env node
/**
 * Bundles the user guides in docs/client/ into TypeScript strings for the
 * screens that show them in the app.
 *
 * Metro cannot import .md directly, so a doc has to reach the bundle as source.
 * The markdown file stays the original — it is what renders on GitHub and what
 * anyone reads in the repo — and this copies it across on demand, so the two
 * cannot drift silently.
 *
 *   node scripts/gen-guides.js      (or: npm run gen:guides)
 *
 * `guides.test.ts` fails if a generated file is out of date, so a doc edit that
 * skips this step is caught by the test run rather than shipping a stale screen.
 */
/* global __dirname */ // a plain Node script; the lint config is set up for the app
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

/** One entry per in-app guide: the client doc, the file it becomes, the constant
 *  the screen imports, and the heading the screen expects it to open with. */
const GUIDES = [
  {
    source: 'docs/client/learning-assistant.md',
    target: 'src/features/learning/learningGuideContent.ts',
    exportName: 'LEARNING_GUIDE_MARKDOWN',
    title: '# Learning Assistant',
  },
  {
    source: 'docs/client/rag.md',
    target: 'src/features/rag/ragFeaturesContent.ts',
    exportName: 'RAG_FEATURES_MARKDOWN',
    title: '# Ask your documents',
  },
];

function generate(guide, markdown) {
  const header =
    `// AUTO-GENERATED from ${guide.source} — do not edit by hand.\n` +
    `// Regenerate with: npm run gen:guides\n` +
    `// (Metro cannot import .md directly, so the doc is bundled here as a string.)\n\n`;
  return `${header}export const ${guide.exportName} = ${JSON.stringify(markdown)};\n`;
}

function main() {
  for (const guide of GUIDES) {
    const markdown = fs.readFileSync(path.join(ROOT, guide.source), 'utf8');
    const next = generate(guide, markdown);
    const targetPath = path.join(ROOT, guide.target);
    const current = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : '';

    if (current === next) {
      console.log(`${guide.target} is already up to date`);
      continue;
    }
    fs.writeFileSync(targetPath, next);
    console.log(`wrote ${guide.target} (${markdown.length.toLocaleString()} chars)`);
  }
}

module.exports = { generate, GUIDES, ROOT };

if (require.main === module) main();
