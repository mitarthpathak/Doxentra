# Contributing to Doxentra

Thank you for helping. Code is welcome, and so are bug reports, Hindi corrections and
invented sample documents. Everyone follows the [code of conduct](CODE_OF_CONDUCT.md).

**Never post a real document or ID number**, not even your own, in an issue, a pull request or a test.
Use the files in `samples/`, or invent the details.

## Report a problem

- **Something is broken or read wrongly:** [open a bug report](https://github.com/mitarthpathak/Doxentra/issues/new?template=bug_report.yml).
- **A security problem:** follow the [security policy](SECURITY.md), not a public issue.

## Your first contribution

1. Pick a [good first issue](https://github.com/mitarthpathak/Doxentra/labels/good%20first%20issue).
   Each one names the files to open and how to check the result.
2. Comment on it to say you are working on it. If someone else said so and two weeks have
   passed without news, ask whether you can take over.
3. Fork the repository and set it up:

   ```bash
   git clone https://github.com/<your-username>/Doxentra.git
   cd Doxentra
   npm install
   npm install --prefix server
   ```

4. Start it **without any API key**, with canned answers for the files in `samples/`:

   ```bash
   node scripts/mock-api.mjs
   ```

   and in a second terminal:

   ```bash
   npm run client
   ```

5. Make the change on a new branch and open a pull request. A draft with questions is fine.

You need Node.js 20.9 or later; CI uses 22. The [developer guide](docs/development.md) explains
how the code fits together. For an idea without an issue, open one before writing much code.

## Before you open a pull request

1. Keep it to one topic, and branch from `master`.
2. Add or update a test when behaviour changes.
3. Run `npm run format`, then `npm run check`. It covers formatting, lint, types, icons, server
   tests and the build. Lint shows 7 known warnings; do not add new ones.
4. If you changed the interface, run the [browser checks](docs/development.md#tests), look at it
   at phone width, and add screenshots.
5. Add a line under `## Unreleased` in [CHANGELOG.md](CHANGELOG.md) if users would notice the change.

One commit reformatted all the code. To keep it out of `git blame`, run
`git config blame.ignoreRevsFile .git-blame-ignore-revs` once.

Contributions are published under the project's [ISC License](LICENSE). List anything made by
others in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
