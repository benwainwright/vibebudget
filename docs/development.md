# Development

[AGENTS.md](../AGENTS.md) has the coding guidelines and the full list of
commands. This page covers what happens around them.

## Tests

```sh
npm test                          # unit tests
npm run test:coverage             # unit tests, failing below 100% coverage
npx playwright install chromium   # once, before the end-to-end tests
npm run test:e2e                  # end-to-end tests
```

The end-to-end tests start the API, the web app and a fake Monzo themselves. Set
`PLAYWRIGHT_CHANNEL=chrome` to use your installed Google Chrome.

Files that only start something, such as `server.ts` and `main.tsx`, don't count
towards coverage.

## Committing

Work on `main`: the git hooks refuse commits on other branches and pushes to
them.

Each commit typechecks, lints and formats what you staged, and runs the unit
tests it affects. The end-to-end tests are left to GitHub Actions.

- **To change `eslint.config.js` or `tsconfig.base.json`**, name the file, so
  that nobody loosens the rules by accident:
  `APPROVED_CONFIG="eslint.config.js" git commit`.
- **Affected tests also run in the background** as you work, and the commit
  skips those that have already passed today. Their output is in
  `node_modules/.cache/watch-tests.log`. To forget the passes, delete
  `node_modules/.cache/passed-tests`.
- **To lint one file quickly**, run `scripts/lint-edit.sh <file>`.

## The fake Monzo

`npm run dev:mock-bank` runs the app against a fake Monzo with an account and a
few transactions, and keeps its data apart from `npm run dev`. To see what
happens when access runs out after 90 days:

```sh
curl -X POST http://localhost:4010/monzo/mock/expire
```

## The database

Each person's budget is a separate Postgres schema with the same tables:
`public` for the admin and `budget_…` for everyone else. `shared` holds who can
sign in. Queries never name a schema, so one can't reach another person's budget
by leaving out a condition.

After changing the tables, run `npm run db:generate`. The new migration is
applied to each budget when it's next opened.

## How syncing works

New transactions reach the deployed app in four ways:

| When         | What happens                                                      |
| ------------ | ----------------------------------------------------------------- |
| As you spend | Monzo calls a webhook, which syncs that account                   |
| Every minute | The app checks your balances, and syncs if they've changed        |
| Every day    | A full sync looks back five weeks and registers the webhook again |
| When you ask | **Sync** fetches what's new or was still pending                  |

- The check every minute is there because Monzo sends no webhook when a pot pays
  by card. It leaves the database asleep if nothing has changed, to stay within
  Neon's free plan.
- Card payments from pots are read from a part of Monzo's API that it doesn't
  document. If that stops working, syncing carries on without them.
- At midnight in London, another job moves a new month's money between pots when
  it's due.
- Monzo can't reach `localhost`, so there are no webhooks while developing.

The code is in [`packages/api/src/monzo`](../packages/api/src/monzo).
