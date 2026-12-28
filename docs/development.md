# Developer guide

## How a document is read

1. The web app (`src/components/UploadZone.tsx`, `src/lib/upload.ts`) uploads the file and creates a job.
2. `server/lib/jobs.js` runs the job; `processDocument.js` and `geminiPipeline.js` read the pages and ask
   Gemini for the type, fields and summary.
3. `server/lib/validate.js` checks the values in code. `idchecks.js` holds the Aadhaar, PAN and GSTIN
   rules, and `confidence.js` scores each value.
4. Across documents, `crossdoc.js` finds conflicts, `twins.js` compares versions and `packet.js` checks a
   set of documents against a circular.

| To change | Open |
| --- | --- |
| Document types, subtypes, fields and keywords | `server/lib/schemas.js` |
| A validation rule | `server/lib/validate.js` |
| Hindi and English search words | `server/lib/translit.js` |
| What High-Privacy Mode masks | `server/lib/redact.js` |
| An API route | `server/routes/` |
| A screen | `src/components/`, with its address in `src/lib/router.ts` |

## Commands

| Command | Use |
| --- | --- |
| `npm run format` | Fix the formatting |
| `npm run lint` | Find likely mistakes with ESLint |
| `npm run typecheck` | Check the types |
| `npm test` | Run the server tests; no key or database needed |
| `npm run check` | Run all of these, the icon check and the build |

## Tests

Server tests use Node's own test runner. To run one file, from `server/`:

```bash
node --import ./test/env.js --test test/idchecks.test.js
```

`TEST_MONGO_URI` also runs the MongoDB suite. It writes test data, so use an empty database.

The browser checks need `node scripts/mock-api.mjs` and `npm run client` running. Then:

```bash
npm run test:ui
```

Set `DOXENTRA_BROWSER_EXECUTABLE` to use an installed Chrome. Otherwise run
`npx playwright install chromium` first.

## Things that surprise people

- **There are two packages**, the web app in the root and the API in `server/`. Install both.
- **The mock API only knows the files in `samples/`.** Other documents need a Gemini key.
- **Icons come from a reduced font.** After using a new icon, run `python scripts/subset_icons.py`.
- **Without `MONGO_URI`**, everything is lost when the server restarts.
