# Decidra

**From possibilities to priorities.**

[![ci](https://github.com/JamesKevinJones/decidra/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JamesKevinJones/decidra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

![The GymBuddy sample backlog ranked by RICE score, with the working shown under each score](docs/img/backlog.png)

Decidra is a small local web app that turns a feature backlog into a ranked,
explainable priority list using the RICE framework. You enter estimates. Decidra
calculates the scores, suggests an order, flags assumptions worth a second look,
and shows how fragile each ranking is. Then the product manager makes the final
call, with a recorded reason. **The tool recommends; the PM decides.**

Every calculation is plain, deterministic code: same input, same output, no AI
and no API calls. It runs on your own machine. One optional feature, "Challenge
my top 3", asks Claude to argue against your plan. It's off by default and never
changes a score or a priority.

Built phase by phase from the Airtribe workshop deck *Build a RICE
Prioritization Agent with Codex* (Anitha Kishorekumar), using its fictional
fitness app GymBuddy as sample data.

## The RICE formula

```
RICE score = (Reach × Impact × Confidence) ÷ Effort
```

| Input | Meaning | Allowed values |
|---|---|---|
| Reach | Users affected per quarter | Whole number, 0 or more |
| Impact | How much it helps each of them | 3 Massive, 2 High, 1 Medium, 0.5 Low, 0.25 Minimal |
| Confidence | How strong the evidence is | 100% strong, 80% some, 50% weak (80% is used as 0.8) |
| Effort | Total work in person-months | More than 0; decimals allowed |

Example: (1,000 × 2 × 0.8) ÷ 2 = **800**. Scores compare features with each
other. They are not revenue, ROI or a guaranteed outcome.

Equal scores are ordered by lower effort, then higher confidence, then the order
the features were added.

![Editing the Planner's effort from 2 to 4: all three features tie at 400 and the Planner drops from first to third](docs/img/rerank.gif)

*Doubling the Planner's effort halves its score to 400. That makes a three-way tie,
and lower effort settles the order.*

## What it does

- **Backlog editing:** add, edit and delete features in a side panel, with
  validation beside each field.
- **Live scoring:** the score, suggested rank and the working (1,000 × 2 × 0.8 ÷ 2)
  update as you type.
- **Assumption flags:** 100% confidence with no evidence; every feature rated
  Massive; effort under a quarter of the backlog's median; zero reach; a
  dependency or strategic note.
- **Sensitivity:** for each feature, how its score and rank would change at the
  other confidence levels.
- **PM override:** set a manual priority with a required reason. The score and
  suggested rank never change.
- **Saving:** changes are saved in the browser automatically and restored on
  reload.
- **Exports:** CSV export (opens in Excel or Google Sheets) and a plain-text
  stakeholder summary.
- **Challenge my top 3 (optional, Claude):** a devil's-advocate review of your
  top three priorities: questionable assumptions, missing evidence, and one
  question to answer before building each. See below.

## Getting started

You need Node.js 24. The tests rely on Node running TypeScript directly, which
needs Node 22.18 or newer.

Install dependencies:

```bash
npm install
```

Start the app, then open http://localhost:5173:

```bash
npm run dev
```

Run the tests (Node's built-in test runner, no extra packages):

```bash
npm test
```

Check types and build for production:

```bash
npm run build
```

Lint:

```bash
npm run lint
```

## Optional: Challenge my top 3 with Claude

By default this runs in **mock mode**: rule-based text, no API calls, no cost.
To get a real review from Claude Opus 5.5:

1. Copy `.env.example` to `.env.local`. It's git-ignored.
2. Set `ANTHROPIC_API_KEY` in it, or leave that empty and use an `ant auth login`
   profile.
3. Restart `npm run dev`. The section's description changes to show live mode.

How it behaves:

- **One call per click,** never on page load, typing or re-ranking. Each review
  costs roughly 5 to 8 US cents, and the page shows the real token count and an
  estimate afterwards. Re-running with an unchanged top 3 reuses the last reply
  for free until the dev server restarts.
- **The key stays server-side.** The call is made by a small route on the Vite dev
  server (`POST /api/challenge`, in `server/`), not by the browser. The route
  refuses requests from other websites, so a page you visit can't spend your
  credits.
- **What is sent to Anthropic:** the top three features' names, descriptions,
  estimates, scores, evidence and dependency notes, flags and override reasons.
  Nothing else from the backlog.
- **Advice only.** Replies are checked against a fixed schema and must cover
  exactly the features that were sent. They never change a score, rank or
  priority.
- **Development servers only.** It works under `npm run dev` and `npm run preview`.
  A static build has no server, so the button reports an error there.

## Resetting the demo

Click **Reset demo data** above the backlog and confirm. This replaces the whole
backlog, including PM decisions, with the three GymBuddy samples.

To start completely fresh, delete the `decidra.features.v1` key in your browser's
DevTools (Application tab, then Local Storage) and reload.

If saved data can't be read, Decidra starts from the samples, shows a notice,
and keeps the unreadable copy under `decidra.features.v1.unreadable`.

## Project layout

```
src/
  features.ts      Feature type, rating scales, sample data, form validation
  scoring.ts       RICE score and ranking (pure functions, the only place maths happens)
  decisions.ts     assumption flags, sensitivity analysis, PM overrides
  storage.ts       saving to and loading from localStorage, with validation
  report.ts        CSV export and the stakeholder summary
  challenge.ts     "Challenge my top 3": input, schema, reply validation, mock
  ChallengePanel.tsx the review section on the page
  App.tsx          the page and backlog table
  FeaturePanel.tsx the add/edit side panel
  *.test.ts        tests for every module above
server/
  challenge-api.ts     Vite plugin adding POST /api/challenge
  challenge-handler.ts origin and JSON checks, validation, mock mode, cache
  claude.ts            the only code that calls Claude (Opus 5.5)
```

## Tests and CI

`npm test` runs 59 tests on Node's built-in runner in under a second, with no test
framework installed. They cover the parts that must never be wrong:

- **Scoring and ranking:** the workshop's golden number (800), confidence converted
  from a percentage, every tie-break rule, and ties that floating point would
  otherwise split.
- **Decisions:** each assumption flag, sensitivity, and PM overrides that never
  change a score or suggested rank, including clashing overrides.
- **Storage:** round trips, plus unreadable or invalid saved data, which is backed up
  instead of overwritten.
- **Export:** CSV escaping, spreadsheet-formula neutralising and Unicode.
- **The Claude review:** reply validation, the mock, and the server route's origin,
  content-type and caching rules, all against a fake Claude. No test calls the API.

[CI](.github/workflows/ci.yml) runs lint, the typecheck and build, and the tests on
every push and pull request.

## What broke and what I learned

The workshop deck's own worked example shows the classic RICE bug: confidence used as
80 instead of 0.8, giving 80,000 instead of 800. So the conversion lives in exactly
one function with a test pinned to the golden number. A `type="number"` input reports
an empty value for both "missing" and "abc", so the form couldn't tell the user which
one they'd done; plain text inputs with their own validation fixed that. A quieter
bug lived in the side panel: pressing inside a field and releasing over the backdrop
closed the panel and lost the edit. That's fixed, but there's no browser test
runner here, so it's a manual check in `docs/VERIFY.md`. The lesson: keep the maths
pure and tested, and write down the checks a unit test can't reach.

## Known limitations

- **Saved per browser, per device.** Data lives in that browser's localStorage.
  It isn't shared between people, devices or browsers, and clearing site data
  deletes it. Export a CSV to keep a copy.
- **Two open tabs overwrite each other.** The last change saved wins.
- **No undo.** Delete and Reset ask first but can't be reversed.
- **One backup only.** A second unreadable save replaces the earlier backup.
- **Garbage in, garbage out.** Flags catch outliers within one backlog, but not
  a team that underestimates everything by the same amount.
- **Sensitivity covers confidence only,** not reach, impact or effort.
- **Not secure storage.** localStorage is fine for a local prototype. Never put
  passwords or API keys in it.
- **The Claude review has never been run live by its author.** It's covered by
  unit tests against a fake Claude and checked end to end in mock mode, but the
  first real API call will be yours.
- **One manual regression check.** The panel's drag-to-backdrop fix has no
  automated test, because there's no browser test runner. See `docs/VERIFY.md`.

## Possible future enhancements

- AI-assisted parsing of a messy feature list into suggested estimates, reviewed
  by the PM before saving (deck Option A). The server route, mock pattern and
  schema validation from "Challenge my top 3" are ready to reuse.
- CSV import, multiple named backlogs, and sensitivity for the other inputs.
- Shared storage, so a team can work on the same backlog.

## Three-minute demo

1. **The problem (30 s).** GymBuddy has three feature requests and capacity for
   one. Point at the RICE explainer.
2. **The calculation (45 s).** The Planner scores 800: 1,000 × 2 × 0.8 ÷ 2. Edit
   it, set effort to 4, and save. All three now score 400, and the order flips to
   Reminders, Videos, Planner, settled by effort. Zero AI calls.
3. **Challenge an assumption (45 s).** Edit Exercise Videos (100% confidence),
   clear its evidence note, and save. A flag appears. Open Reminders' "What if
   confidence changes?": at 50% it drops from rank 1 to rank 3.
4. **The human decision (30 s).** Edit the Planner, choose "Set a manual
   priority", enter 1 and a reason, and save. It moves to Priority 1 with a PM
   badge. Its score (400) and suggested rank (3) stay as they were.
5. **The finished product (30 s).** Refresh the page, and everything is still
   there. Click Export CSV and open it in a spreadsheet. Show the stakeholder
   summary.

Click **Reset demo data** before you start.

## Licence

[MIT](LICENSE)
