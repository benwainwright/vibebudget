# Budget

An envelope budgeting app in the style of YNAB: every pound of income goes into
**Ready to Assign**, and each month you give it a job by assigning it to
categories. Transactions come straight from your bank through the
[GoCardless Bank Account Data API](https://developer.gocardless.com/bank-account-data/overview).

It is TypeScript end to end (TypeScript 7), fully serverless when deployed, and
runs locally with one command and no database to install.

| Part | What it uses |
| --- | --- |
| Frontend | React 19, [Mantine](https://mantine.dev) components, TanStack Query, React Router, Vite |
| API | [Hono](https://hono.dev), with a typed RPC client shared with the frontend |
| Data | Postgres through Drizzle ORM: embedded [PGlite](https://pglite.dev) locally, [Neon](https://neon.com) serverless Postgres in production |
| Hosting | Vercel: static site, one Node.js function for `/api`, Vercel Cron for a daily bank sync |
| Infrastructure | [Pulumi](https://www.pulumi.com) in TypeScript: Neon database, Vercel project, secrets and deployment |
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
  api/    Hono API, database schema and migrations, GoCardless client, mock bank
  web/    React app
  infra/  Pulumi program and the Vercel build step
e2e/      Playwright tests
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

### Linking a bank locally

- **Without a GoCardless account:** `npm run dev:mock-bank` starts a fake
  GoCardless API with one bank ("Mock Bank") and a few transactions, so you can
  try the whole linking flow.
- **With real credentials:** put `GOCARDLESS_SECRET_ID` and
  `GOCARDLESS_SECRET_KEY` in `.env` and run `npm run dev`. GoCardless also has a
  sandbox bank, `SANDBOXFINANCE_SFIN0000`, for testing with real credentials.

GoCardless limits how often you can fetch each account's transactions (often 4
times a day), and most banks need you to re-approve access every 90 days.

> **Note:** GoCardless has stopped accepting new sign-ups for Bank Account Data.
> If you already have credentials they keep working. The bank client is one file
> ([`packages/api/src/gocardless/client.ts`](packages/api/src/gocardless/client.ts)),
> so another open-banking provider could be swapped in.

## Tests

```sh
npm test               # unit tests
npm run test:coverage  # unit tests, failing below 100% coverage
npm run typecheck
npx playwright install chromium   # once
npm run test:e2e       # end-to-end tests
```

The Playwright tests start the real API (in-memory database), the web app and
the fake GoCardless API, then walk through signing in, setting up categories,
linking a bank, categorising transactions, assigning money, rolling over to the
next month, syncing new transactions and adding transactions by hand. Set
`PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome.

Entry-point files that only read environment variables and start servers
(`server.ts`, `vercel.ts`, `main.ts(x)`, `mock-server.ts`, `cli/`) are left out
of the coverage figures; the Playwright tests exercise them.

## Deploying to Vercel

Everything is created by Pulumi from `packages/infra`:

- a **Neon** serverless Postgres project (London by default), protected from
  accidental deletion,
- a **Vercel** project with its environment variables (database URL, your
  password, a generated session secret, a generated cron secret and your
  GoCardless credentials, all marked sensitive),
- a **production deployment** of the app, built locally into Vercel's
  [Build Output API](https://vercel.com/docs/build-output-api/v3) format,
  including the daily sync cron job (06:00 UTC).

### One-time setup

1. Install the [Pulumi CLI](https://www.pulumi.com/docs/iac/download-install/)
   and log in (`pulumi login`, or `pulumi login --local` to keep state on your
   machine).
2. Create a Vercel token (Account Settings, Tokens) and a Neon API key (Neon
   console, Account settings, API keys).
3. Configure a stack:

```sh
cd packages/infra
pulumi stack init prod
pulumi config set --secret appPassword 'a-long-password'
pulumi config set --secret neonApiKey 'neon-api-key'
pulumi config set --secret gocardlessSecretId '...'
pulumi config set --secret gocardlessSecretKey '...'
# Optional, see Pulumi.example.yaml:
pulumi config set projectName my-budget
pulumi config set vercel:team my-team-slug
```

To use a Postgres database you already have instead of creating one on Neon,
set `databaseUrl` (as a secret) instead of `neonApiKey`.

### Deploy

```sh
export VERCEL_API_TOKEN=...
npm run deploy
```

This builds the app into `.vercel/output`, then runs `pulumi up`. Run it again
to deploy changes. The database schema is migrated automatically when the API
starts. Pulumi prints the app's URLs when it finishes.

## Configuration reference

| Variable | Where | Purpose |
| --- | --- | --- |
| `APP_PASSWORD` | API | Password you sign in with |
| `AUTH_SECRET` | API | Signs session tokens (30-day sessions) |
| `DATABASE_URL` | API | `postgres://…`, a folder for embedded Postgres, or `memory://` |
| `GOCARDLESS_SECRET_ID`, `GOCARDLESS_SECRET_KEY` | API | GoCardless credentials; bank linking is off without them |
| `GOCARDLESS_BASE_URL` | API | Override the GoCardless API URL (used for the mock bank) |
| `CRON_SECRET` | API | Vercel sends it with cron requests; set by Pulumi |

## Not built yet

- Credit-card payment categories (YNAB's special handling of card spending)
- Reordering, renaming and deleting categories from the UI (the API supports it)
- Moving money between categories from the UI (the API supports it), targets and goals
- Splitting a transaction across categories
