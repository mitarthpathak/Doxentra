# Security policy

Fixes go to `master`, which is what [doxentra.vercel.app](https://doxentra.vercel.app) runs.
Older releases are not patched.

## Reporting a vulnerability

Please do not open a public issue. Use
**[Report a vulnerability](https://github.com/mitarthpathak/Doxentra/security/advisories/new)**.
If that page is not available, send a private message to
[Mitarth Pathak on LinkedIn](https://www.linkedin.com/in/mitarth-pathak/).

Tell us what is affected, how to reproduce it, and what an attacker could do with it.
Use invented documents, such as those in `samples/`, and never someone's real ID. We are a
small team, so allow a few days for a reply.

## What matters most here

- One account or guest reading, changing or deleting another's documents.
- A document leaving the server in High-Privacy Mode.
- Unmasked Aadhaar numbers being stored or returned.
- Exposure of server keys, or a way around upload and rate limits.
- Script injection through a document's text or file name.

## Known limits

- In Deep Intelligence Mode documents are sent to Google Gemini, and to Groq as a backup if
  the server has a `GROQ_API_KEY`.
- High-Privacy Mode still uploads the document to the Doxentra server. For documents that must
  not leave your computer, run the server there ([details](docs/privacy-mode.md)).
- Rate limits are counted in memory by each server instance.
