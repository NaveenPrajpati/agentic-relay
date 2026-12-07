# App docs

One doc per feature, in two kinds:

- **`client/`** — for people using the app: what each feature does and how to use it,
  in plain language. These are also shown **inside the app** (see below), so write
  them for a user, not a developer.
- **`developer/`** — for whoever builds the app: how a screen talks to the server,
  data shapes, and the client-side rules behind it.

How the server works internally is documented in the server repo, under
`server/docs/developer/`.

| Feature | Client doc | Developer doc |
|---|---|---|
| **Learning Assistant** | [client/learning-assistant.md](client/learning-assistant.md) | Server: `server/docs/developer/learning-assistant/learning-system.md` |
| **RAG (Ask your documents)** | [client/rag.md](client/rag.md) | [developer/rag/frontend-integration.md](developer/rag/frontend-integration.md) |
| **Price Tracker** | [client/price-tracker.md](client/price-tracker.md) | Server: `server/docs/developer/price-tracker/price-tracker.md` |

## Client docs are in-app screens

Metro can't import `.md`, so `npm run gen:guides` (`scripts/gen-guides.js`) bundles each
client doc into a TypeScript string that its screen renders:

| Client doc | Generated file | Shown in |
|---|---|---|
| `client/learning-assistant.md` | `src/features/learning/learningGuideContent.ts` | Learning → Help |
| `client/rag.md` | `src/features/rag/ragFeaturesContent.ts` | RAG → Features (ⓘ) |

Never edit a generated file by hand. After changing a client doc, run
`npm run gen:guides`. `guides.test.ts` fails if a generated file is out of date.

To add a guide: write it in `client/`, add an entry to `GUIDES` in
`scripts/gen-guides.js`, and import the generated constant in its screen.

## Keeping docs current

Docs are part of the change, not a follow-up. **A change that alters behaviour updates
the doc that describes it, in the same commit.**

- **Something a user would notice** (a new button, a changed message, a rule they'd
  hit) → the feature's client doc, then `npm run gen:guides`.
- **A change to how the app talks to the server** (endpoint, payload, event) → the
  feature's developer doc, and the server repo's doc if the server changed too.
- **A new feature** → a client doc, a row in the table above, and, if it has an
  in-app guide, an entry in `GUIDES`.
- **Moving or renaming a doc** → fix every link to it.

Write docs as the current truth: describe how it works *now*, not its history.
