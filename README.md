# Doxentra

Doxentra turns invoices, marksheets, certificates, ID cards, notices and scans into checked, searchable data. It reads each document, validates what it read, compares documents with each other, and shows a person what still needs a decision, always with the place on the page the value came from.

It is built for Indian documents: Aadhaar, PAN and GSTIN checks, GST arithmetic, and Hindi and English text.

**[Open the live app](https://doxentra.vercel.app)** (please try it with the files in [`samples/`](samples/), not with real IDs) · [Run it without any key](#run-it) · [Help build it](#contributing)

[![CI](https://github.com/mitarthpathak/Doxentra/actions/workflows/ci.yml/badge.svg)](https://github.com/mitarthpathak/Doxentra/actions/workflows/ci.yml) [![ISC License](https://img.shields.io/badge/license-ISC-blue)](LICENSE)

![An invoice with its summary, confidence and the errors found](docs/screenshots/document.png)

## What it does

| | |
| --- | --- |
| **Extract** | Fields, tables, summary and entities from PDFs and images, each with a confidence score and its source on the page |
| **Validate** | Aadhaar (Verhoeff), PAN and GSTIN checks, invoice and marksheet arithmetic, GST rates, date order, missing fields |
| **Compare** | Conflicts between documents, duplicate invoice numbers, and changes between two versions of an invoice |
| **Review** | Correct, approve or flag; every change goes to an audit trail and can be reset |
| **Insights** | What needs attention first, coming deadlines (with calendar export), invoice spend by month and seller, extraction quality |
| **Packets** | A checklist built from a circular or rule, checked against a person's documents: missing proof, mismatches, expired certificates |
| **Search and ask** | Search every document, or ask a question and get an answer with citations |
| **Concept maps** | A map, entity graph and quiz for each document |
| **Privacy** | High-Privacy Mode reads and masks documents without any cloud AI, database or storage call |

![Insights: documents that need attention, deadlines and spend](docs/screenshots/insights.png)

Everything works without an account; documents then belong to the browser. Signing in moves them to the account, where the profile, password, sessions, a full data export and deletion are under **Account and data**.

Press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> anywhere to open a document or a screen.

![On a phone: home, scanning, a document and the menu](docs/screenshots/phone.png)

On a phone it works like an app: a tab bar, the camera one tap away, sheets you can swipe down, and a concept map you can pinch. Use **Add to Home Screen** to install it.

## Run it

You need Node.js 20.9 or later. A [Google AI Studio key](https://aistudio.google.com/apikey) is needed for cloud reading; MongoDB and Supabase are optional.

```bash
git clone https://github.com/mitarthpathak/Doxentra.git
cd Doxentra
npm install
npm install --prefix server
cp server/.env.example server/.env   # then add GEMINI_API_KEY
npm run dev
```

The app is on http://localhost:5173 and the API on http://localhost:3001.

To try the whole app **without any key**, use canned answers for the files in `samples/`:

```bash
node scripts/mock-api.mjs   # instead of the real API
npm run client              # in a second terminal
```

### Things to try

- **Changes between versions:** upload `samples/workflow-invoice-v1.pdf`, then `samples/workflow-invoice-v2.pdf`, and open the second one. The total and the bank account changed.
- **A packet:** upload `samples/workflow-eligibility-circular.pdf` with the marksheet and certificate from `samples/`, open **Packets**, build the checklist and create a case.
- **Conflicts:** upload `a-invoice-digital.pdf` and `j-invoice-duplicate-number.pdf`.

## Settings

Set these in `server/.env`, or in the Vercel project. [`server/.env.example`](server/.env.example) lists them all.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For cloud reading | Google AI Studio key. `GEMINI_API_KEY_1`, `_2`, … add more keys to the pool |
| `MONGO_URI` | Recommended | Without it, data is kept in memory and lost on restart |
| `AUTH_SECRET` | Recommended | Long random string that signs login tokens |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Optional | Direct uploads up to 50 MB. Without them, uploads on Vercel are limited to 4 MB |
| `CORS_ORIGIN` | Optional | Only if the web app is served from another origin |
| `OCR_STRICT_REVIEW_ENABLED` | Optional | `1` makes two local OCR engines agree before a value is accepted ([details](docs/ocr-review.md)) |
| `DOXENTRA_PRIVACY_ONLY` | Optional | `1` forces High-Privacy Mode for a local installation |

## How it works

```mermaid
flowchart TD
  U[PDF or image] --> S[Store the original<br/>Supabase, MongoDB or memory]
  S --> J[Job queue<br/>leases, chunks, checkpoints]
  J --> T{Usable text in the PDF?}
  T -- yes --> P[Page text]
  T -- no --> O[Gemini page OCR<br/>local Tesseract as fallback]
  O --> P
  P --> R[Gemini reasoning<br/>type, fields, summary, concepts]
  R --> V[Validation in code<br/>checksums, arithmetic, dates]
  V --> C[Selective second look at doubtful fields]
  C --> D[(Documents)]
  D --> X[Cross-checks, insights, packets, search, review]
```

- [Gemini pipeline](docs/gemini-pipeline.md): stages, key pool, quota recovery, benchmarks
- [OCR review](docs/ocr-review.md): two-engine agreement and its settings
- [Processing modes](docs/privacy-mode.md): what High-Privacy Mode does and does not guarantee

```
src/              React 19 + TypeScript web app
  components/     screens, dialogs and charts
  lib/            API client, routing, theme, uploads
server/           Express 5 API (ES modules)
  routes/         one file per area
  lib/            pipeline, validation, cross-checks, insights, storage
  models/         Mongoose schemas
  test/           node:test suites and fixtures
samples/          synthetic documents with ground truth
scripts/          mock API, browser checks, benchmarks
```

## API

Every route is under `/api`. Send `Authorization: Bearer <token>` for an account, or `X-Guest-Id` for a guest workspace. `X-Processing-Mode: privacy` selects High-Privacy Mode.

| Area | Routes |
| --- | --- |
| Account | `POST /auth/signup`, `POST /auth/login`, `GET` `PATCH /auth/me`, `POST /auth/password`, `POST /auth/logout-all`, `GET /account/export`, `DELETE /account`, `DELETE /workspace` (guest data) |
| Upload | `POST /uploads/sign`, `POST /uploads`, `POST /jobs`, `GET /jobs/:id`, or `POST /extract` in one request |
| Documents | `GET /documents`, `GET` `DELETE /documents/:id`, `POST /documents/:id/reprocess`, `GET /documents/:id/export`, `GET /documents/export?format=csv\|json&type=` |
| Review | `PATCH /documents/:id/fields/:key`, `POST /documents/:id/review`, `GET /documents/:id/audit`, `GET /documents/:id/twin` |
| Across documents | `GET /insights`, `GET /deadlines.ics`, `GET /crosscheck`, `GET /entity-graph`, `GET /search`, `POST /ask` |
| Packets | `POST /policies/:id/build`, `GET` `POST /packets`, `GET` `PUT` `DELETE /packets/:id` |
| Status | `GET /health` |

New passwords need at least 8 characters; older accounts keep working. Changing a password signs out every other device.

## Checks

```bash
npm run check   # formatting, lint, types, icons, server tests and build
npm test        # server tests only; no key or database needed
```

Set `TEST_MONGO_URI` to also run the MongoDB suite. It writes test data, so point it at an empty database.

Browser checks need the mock API and the web app running:

```bash
node scripts/mock-api.mjs
npm run client
npm run test:ui
```

`DOXENTRA_BROWSER_EXECUTABLE` can point at an installed Chrome or Chromium. The same checks run on every push through [GitHub Actions](.github/workflows/ci.yml).

Benchmarks against the ground truth in `samples/`: `npm run benchmark`, `npm run benchmark:gemini -- --replay --only a,f,g` and `npm run benchmark:ocr -- --replay --only e,f`.

## Contributing

Pick a [good first issue](https://github.com/mitarthpathak/Doxentra/labels/good%20first%20issue) and read [CONTRIBUTING.md](CONTRIBUTING.md). You can run the whole app without an API key. The [developer guide](docs/development.md) explains the code, and [docs](docs/README.md) lists everything else.

If Doxentra is useful to you, a star helps others find it.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Report security problems [privately](SECURITY.md).

## License

[ISC License](LICENSE) © 2026 Mitarth Pathak. Bundled fonts and the OCR model have [their own licenses](THIRD_PARTY_NOTICES.md).
