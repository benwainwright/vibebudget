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

In CI, each machine builds the web app and tests that build, as its pages load far
faster. `CI=1 npm run test:e2e` does the same here. The app the tests open starts
every page without the data it saved before, as it does on the development server.

Otherwise the tests use Vite's development server, which sends well over a thousand small
files for each page. Chrome keeps some of them open until it collects garbage,
and a page that reaches its limit of open files loses its connection and never
loads again. `e2e/free-loaded-files.ts` asks for a collection every few loads.

### How CI shares the tests out

Each successful run on main saves how long every test file took, in GitHub's cache
for the repository. Later runs use the times to give every machine an even share
(`scripts/share-tests`). A file with no time yet counts as an average one, and
without any times each machine gets the same number of files. All the machines of a
run use the times saved before it was created, so running one again gives it the
same files. If a test file still runs on no machine, the run fails before it
deploys.

### What the end-to-end tests cover

`npm run test:e2e:coverage` runs the end-to-end tests while recording what runs
in the browser and in the API. It isn't part of CI and has no pass mark. To run
it on GitHub instead, open
[End-to-end coverage](https://github.com/benwainwright/vibebudget/actions/workflows/e2e-coverage.yml)
and press **Run workflow**. It leaves three things, in `e2e-coverage` here or on
the run's page on GitHub:

- **A summary** (`summary.md`) of the API routes that nothing called, the pages
  least covered and the files where no function ran.
- **A list** (`never-run.txt`, or the Report job's log) of every function and
  branch that never ran.
- **A report** (`report/index.html`) showing each file line by line.

An API route or function that only a test's setup used still counts as run,
which is why the summary lists apart the routes that the web app itself didn't
call. It misses calls that the MCP server makes inside the API.

The browser forgets what ran when a page is left or reloaded, so
`e2e/measure-coverage.ts` saves it just before. Open pages in tests with
`openApp` or `signedIn`, or what they run isn't counted.

## Storybook

```sh
npm run storybook -w @budget/web  # every component and page, on port 6006
```

The live site has the same thing at `/storybook`, which the app doesn't link to
and which needs no sign-in, as it holds only made-up data. `npm run build` makes
it along with the app. It has its own Vite config
(`packages/web/.storybook/vite.config.ts`), so that the app's service worker and
other public files aren't copied into it. AGENTS.md says how to write stories.

## Committing

Work on `main`: the git hooks refuse commits on other branches and pushes to
them.

Each commit typechecks, lints and formats what you staged, and runs the unit
tests it affects. The end-to-end tests are left to GitHub Actions, where each
run's summary page counts them and names any that failed or needed a retry.

- **To change `.oxlintrc.json`, `eslint.config.js`, `eslint.components.js`,
  `eslint.native.js` or `tsconfig.base.json`**, name the file, so that nobody loosens the rules by
  accident:
  `APPROVED_CONFIG="eslint.config.js" git commit`.
- **Affected tests also run in the background** as you work, and the commit
  skips those that have already passed today. Their output is in
  `node_modules/.cache/watch-tests.log`. To forget the passes, delete
  `node_modules/.cache/passed-tests`. Claude and Codex are told when one fails.
- **Unit tests run on Bun**, which `npm ci` installs, in a process for each file.
- **Oxlint checks each edit and commit.** ESLint, which is slower, checks only
  what Oxlint can’t, and runs in GitHub Actions. To run it on one file, use
  `npm exec -- eslint <file>`.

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

## Working offline

The app opens from files kept by `packages/web/public/sw.js`, shows the data kept
in IndexedDB, and keeps changes in `localStorage` until they can be sent. All of
it is kept per person. The code is in
[`packages/web/src/offline`](../packages/web/src/offline).

- A change is only kept if its request is sent with `sendOnce()` and its
  `useOptimistic` has a `kept` label. Otherwise it's refused while offline.
- Leave out anything that moves real money, or whose result only the server can
  work out.
- `sendOnce()` gives a request a key, so the server makes a change once however
  often it's sent. `was` says what was changed from, so the server can refuse to
  overwrite a change made elsewhere.
- The service worker only runs in a production build. To try one, run
  `npm run build -w @budget/web`, then `npx vite preview` in `packages/web`.

## While the app opens

`packages/web/index.html` draws the app's bars itself, so that there is something to
see before the scripts load. `OnceRestored` takes them away as the app is drawn. If
the height or colour of the top bar, tab bar or sidebar changes, change them there
too.

An iPhone shows a picture before that, from `packages/web/public/launch`. Each has to
fit a phone's screen exactly, so a new size of iPhone needs a new picture and `<link>`.
iPhones appear to fetch it only when the app is added to the home screen.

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
- Card payments from pots, and money only a pot lists, such as interest, are read
  from a part of Monzo's API that it doesn't document. If that stops working,
  syncing carries on without them. Money in is Ready to Assign. Moves and bills
  that the main account lists too are counted once.
- At midnight in London, another job runs auto budget on the 1st, if it's switched on,
  and moves a new month's money between pots when it's due. The daily sync does
  both if that job was missed.
- Monzo can't reach `localhost`, so there are no webhooks while developing.

The code is in [`packages/api/src/monzo`](../packages/api/src/monzo).
