# Budget

An envelope budgeting app in the style of YNAB: every pound of income goes into
**Ready to Assign**, and each month you give it a job by assigning it to
categories. Transactions come straight from your bank through
[Enable Banking](https://enablebanking.com) (free for your own accounts) or the
[GoCardless Bank Account Data API](https://developer.gocardless.com/bank-account-data/overview).

It is TypeScript end to end (TypeScript 7), fully serverless when deployed, and
runs locally with one command and no database to install.

| Part | What it uses |
| --- | --- |
| Frontend | React 19, [Mantine](https://mantine.dev) components, TanStack Query, React Router, Vite |
| API | [Hono](https://hono.dev), with a typed RPC client shared with the frontend |
| Data | Postgres through Drizzle ORM: embedded [PGlite](https://pglite.dev) locally, [Neon](https://neon.com) serverless Postgres in production |
| Hosting | Vercel: static site, one Node.js function for `/api`, Vercel Cron for a daily bank sync |
| Deployment | [`vercel.json`](vercel.json) and the Vercel CLI, from GitHub Actions once the tests pass |
| Tests | Vitest (100% line, branch and function coverage, enforced) and Playwright end to end |

## How the budget works

- **Ready to Assign** is income received up to the end of the month, minus
  everything you've assigned, minus any overspending from earlier months. It also
  never shows more than you could assign without making a later month negative.
- Each category shows **Assigned**, **Activity** (spending) and **Available**.
- Money left in a category rolls over to next month.
- Overspending doesn't roll over: the category resets to zero next month and the
  overspend is taken out of next month's Ready to Assign.
- Categorise income as **Ready to Assign**. Moves between your own accounts are
  **Transfers** and don't affect the budget.
- Imported transactions are categorised automatically when you've categorised
  the same payee before.
- Linking a bank imports its full history (as far back as the bank allows), plus
  a **Starting balance** for anything before that, so balances match your bank.
- Tracking accounts (for example pensions) can be left out of the budget.

The maths lives in [`packages/core/src/budget.ts`](packages/core/src/budget.ts).

## Repository layout

```
packages/
  core/   Budget maths, money and month helpers, and the API's input schemas (shared)
  api/    Hono API, database schema and migrations, bank providers and mock banks
  web/    React app
api/      Vercel Function entry point (re-exports packages/api's handler)
e2e/      Playwright tests
vercel.json  Build, function, routing and cron settings for Vercel
```

## Running locally

You need Node.js 22 or later.

```sh
npm install
npm run dev
```

Open http://localhost:5173 and sign in with the password `budget`. Data is kept
in `packages/api/.data/budget` (embedded Postgres), so it survives restarts. Copy
`.env.example` to `.env` to change the password or other settings.

### Linking a bank

The app talks to banks through an open-banking provider. Two are built in, and
each linked account remembers which one it came through:

- **Enable Banking** (recommended). Its free "restricted production" mode gives
  real data for accounts you link yourself, across about 2,500 European banks.
  Consents last up to 180 days.
  1. Sign up at [enablebanking.com](https://enablebanking.com) and register an
     application in the Production environment
     ([control panel](https://enablebanking.com/cp/applications)). Let the
     browser generate the key, and keep the `.pem` file it downloads.
  2. Add the app's callback URLs to the application's allowed redirect URLs.
     Enable Banking only accepts `https`, so for local use register
     `https://localhost:5173/bank/callback` and run the app with
     `npm run dev:https` (a self-signed certificate: accept the browser's
     warning once). Add your deployed URL with `/bank/callback` too.
  3. Link your own bank accounts to the application in the control panel, as
     restricted mode only returns accounts linked there.
  4. Put `ENABLE_BANKING_APPLICATION_ID` and `ENABLE_BANKING_PRIVATE_KEY_FILE`
     in `.env` (see `.env.example`).
- **GoCardless Bank Account Data**: closed to new sign-ups, but existing
  credentials work. Set `GOCARDLESS_SECRET_ID` and `GOCARDLESS_SECRET_KEY`.

If both are set up, the linking page lets you choose; Enable Banking is the default.

To try the whole flow without any accounts, run `npm run dev:mock-bank`. It
starts fake Enable Banking and GoCardless APIs with one bank ("Mock Bank") and a
few transactions.

Banks limit how often each account can be fetched (often 4 times a day), so the
app syncs once a day automatically, plus whenever you press Sync.

Providers live in `packages/api/src/enablebanking` and
`packages/api/src/gocardless`. Each implements the small `BankProvider`
interface in [`bank-provider.ts`](packages/api/src/bank-provider.ts), so others
can be added.

## Tests

```sh
npm test               # unit tests
npm run test:coverage  # unit tests, failing below 100% coverage
npm run typecheck
npx playwright install chromium   # once
npm run test:e2e       # end-to-end tests
```

The Playwright tests start the real API (in-memory database), the web app and
the fake Enable Banking and GoCardless APIs, then walk through signing in,
setting up categories, linking a bank through each provider, categorising
transactions, assigning money, rolling over to the next month, syncing new
transactions and adding transactions by hand. Set
`PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome.

Entry-point files that only read environment variables and start servers
(`server.ts`, `vercel.ts`, `main.ts(x)`, `mock-bank-server.ts`, `cli/`) are left out
of the coverage figures; the Playwright tests exercise them.

## Deploying to Vercel

Deployment follows Vercel's own setup: [`vercel.json`](vercel.json) says how
to build the app, and Vercel does the rest.

- `npm run build -w @budget/web` builds the React app into
  `packages/web/dist`, which Vercel serves as static files.
- [`api/index.ts`](api/index.ts) is a Vercel Function (Node.js, London
  `lhr1`) serving every `/api/*` request; the database migrations are
  included with it and run when it starts.
- Every other path serves `index.html`, so the app's routes work on reload.
- Vercel Cron calls `/api/cron/sync` every day at 06:00 UTC.
- Git deploys are turned off (`git.deploymentEnabled`), so production only
  changes when CI has passed or when you deploy by hand.

### One-time setup

1. Create the project and link this folder to it:

   ```sh
   npx vercel link
   ```

2. Create the database: in the Vercel dashboard, open the project, then
   Storage, Create Database, Neon (London), and connect it to the project.
   Vercel sets `DATABASE_URL` for you.
3. Add the app's settings (Settings, Environment Variables, or
   `npx vercel env add NAME production`), marked sensitive:

   | Variable | Value |
   | --- | --- |
   | `APP_PASSWORD` | The password you'll sign in with |
   | `AUTH_SECRET` | A long random string, e.g. `openssl rand -hex 32` |
   | `CRON_SECRET` | Another long random string; Vercel sends it with cron requests |
   | `ENABLE_BANKING_APPLICATION_ID` | Your Enable Banking application id |
   | `ENABLE_BANKING_PRIVATE_KEY` | The whole contents of the `.pem` file |

   Add `GOCARDLESS_SECRET_ID` and `GOCARDLESS_SECRET_KEY` too if you use
   GoCardless.
4. After the first deploy, add `https://<your-app>.vercel.app/bank/callback`
   to your Enable Banking application's redirect URLs.

### Deploy from your machine

```sh
npm run deploy        # vercel deploy --prod
```

`npx vercel build` builds exactly what Vercel would, into `.vercel/output`,
without deploying.

### Continuous deployment (GitHub Actions)

`.github/workflows/ci.yml` runs on every push and pull request:

1. **Static checks**, as three parallel jobs: typecheck, Vitest with the 100%
   coverage threshold, and a build.
2. **End-to-end tests**, once all three pass: Playwright against the mock
   banks. The report is uploaded as an artifact when a test fails.
3. **Deploy**: only for pushes to `main` where everything passed. It follows
   [Vercel's guide for GitHub Actions](https://vercel.com/guides/how-can-i-use-github-actions-with-vercel):
   `vercel pull`, `vercel build --prod`, then `vercel deploy --prebuilt --prod`.
   Deploys are serialised, so two pushes in a row never overlap.

To set it up, go to the GitHub repository's Settings, Environments, create an
environment called `production` and add:

- **Secret** `VERCEL_TOKEN`: a Vercel token (Account Settings, Tokens).
- **Variables** `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`: copy them from
  `.vercel/project.json` after `npx vercel link`.

The app's own settings stay in Vercel; `vercel pull` fetches them for the build.
Optionally, add yourself as a required reviewer on the `production`
environment so every deploy waits for your approval.

## Configuration reference

| Variable | Where | Purpose |
| --- | --- | --- |
| `APP_PASSWORD` | API | Password you sign in with |
| `AUTH_SECRET` | API | Signs session tokens (30-day sessions) |
| `DATABASE_URL` | API | `postgres://…`, a folder for embedded Postgres, or `memory://` |
| `ENABLE_BANKING_APPLICATION_ID` | API | Enable Banking application id |
| `ENABLE_BANKING_PRIVATE_KEY` or `ENABLE_BANKING_PRIVATE_KEY_FILE` | API | The application's private key (PEM text, `\n` escapes allowed) or a path to the `.pem` file |
| `GOCARDLESS_SECRET_ID`, `GOCARDLESS_SECRET_KEY` | API | GoCardless credentials |
| `ENABLE_BANKING_BASE_URL`, `GOCARDLESS_BASE_URL` | API | Override the providers' API URLs (used for the mock banks) |
| `CRON_SECRET` | API | Vercel sends it with cron requests |

## Not built yet

- Credit-card payment categories (YNAB's special handling of card spending)
- Reordering, renaming and deleting categories from the UI (the API supports it)
- Moving money between categories from the UI (the API supports it), targets and goals
- Splitting a transaction across categories
