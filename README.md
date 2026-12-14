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
| Infrastructure | [OpenTofu](https://opentofu.org): Neon database, Vercel project, secrets and deployment, with state in your own Postgres |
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
  infra/  OpenTofu config (tofu/) and the Vercel build step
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
  2. Add the app's callback URLs to the application's allowed redirect URLs:
     `http://localhost:5173/bank/callback`, plus your deployed URL with
     `/bank/callback` once you deploy.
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

Everything is created by [OpenTofu](https://opentofu.org) from
`packages/infra/tofu`:

- a **Vercel** project with its environment variables (your password, a
  generated session secret, a generated cron secret and your bank provider
  credentials, all marked sensitive),
- a connection from the project to your **Neon** serverless Postgres
  database, which you create once in Vercel (see below); Vercel then sets
  `DATABASE_URL` itself,
- a **production deployment** of the app, built locally into Vercel's
  [Build Output API](https://vercel.com/docs/build-output-api/v3) format,
  including the daily sync cron job (06:00 UTC).

### Databases (one-off, in Vercel)

The Vercel provider can connect a Neon database to the project but can't
create one, so make two in the Vercel dashboard (Storage, Create Database,
Neon, London region). Don't connect either to a project; OpenTofu does that.

1. **`budget-db`**, the app's database. OpenTofu finds it by name and connects
   it to the project for production and preview. Disconnecting it (even
   `tofu destroy`) never deletes it.
2. **`budget-tofu-state`**, where OpenTofu keeps its state (the
   [`pg` backend](https://opentofu.org/docs/language/settings/backends/pg/)),
   so there's no Terraform Cloud, Pulumi Cloud or AWS involved. Copy its
   **unpooled** connection string (`DATABASE_URL_UNPOOLED` on the database's
   `.env.local` tab), because OpenTofu locks the state with Postgres advisory
   locks, which don't work through the pooler.

The state contains secrets, so it is encrypted with a passphrase of your choice
(OpenTofu state encryption) before it is written. Keep the passphrase safe:
the state can't be read without it.

### Settings

Every setting is an environment variable:

| Variable | Required | Purpose |
| --- | --- | --- |
| `PG_CONN_STR` | yes | Direct connection string of the state database |
| `TF_VAR_state_passphrase` | yes | Encrypts the state (16+ characters) |
| `VERCEL_API_TOKEN` | yes | Vercel token (Account Settings, Tokens) |
| `TF_VAR_app_password` | yes | The password you sign in with |
| `TF_VAR_enable_banking_application_id` | no | Enable Banking application id |
| `TF_VAR_enable_banking_private_key` | no | Enable Banking private key (PEM contents) |
| `TF_VAR_gocardless_secret_id` / `TF_VAR_gocardless_secret_key` | no | GoCardless credentials |
| `TF_VAR_database_name` | no | Name of the app's database in Vercel (default `budget-db`) |
| `TF_VAR_database_url` | no | Use another Postgres instead of the Vercel Neon database |
| `TF_VAR_project_name` | no | Vercel project name (default `budget`) |
| `TF_VAR_vercel_team` | no | Vercel team slug, for a team account |

### Deploy from your machine

Install [OpenTofu](https://opentofu.org/docs/intro/install/) (1.10 or later),
export the settings above, then:

```sh
export TF_VAR_enable_banking_private_key="$(cat path/to/your-application-id.pem)"
npm run deploy
```

This builds the app into `.vercel/output`, then runs `tofu apply`. Run it again
to deploy changes. The database schema is migrated automatically when the API
starts. OpenTofu prints the app's URLs when it finishes. Add the production URL
plus `/bank/callback` to your Enable Banking application's redirect URLs.
`npm run plan -w @budget/infra` shows what would change without changing it.

### Continuous deployment (GitHub Actions)

`.github/workflows/ci.yml` runs on every push and pull request:

1. **Static checks**, as four parallel jobs: typecheck, Vitest with the 100%
   coverage threshold, a build of the Vercel output, and OpenTofu (`fmt`,
   `validate` and `tofu test` against mock providers).
2. **End-to-end tests**, once all four pass: Playwright against the mock
   banks. The report is uploaded as an artifact when a test fails.
3. **Deploy**: only for pushes to `main` where everything passed. It runs
   `tofu apply`. Deploys are serialised, so two pushes in a row never apply at
   the same time.

To set it up, go to the GitHub repository's Settings, Environments, create an
environment called `production` and add:

- **Secrets:** `TOFU_STATE_DATABASE_URL`, `TOFU_STATE_PASSPHRASE`,
  `VERCEL_API_TOKEN`, `APP_PASSWORD`, and whichever of
  `ENABLE_BANKING_PRIVATE_KEY`, `GOCARDLESS_SECRET_ID`,
  `GOCARDLESS_SECRET_KEY` and `DATABASE_URL` you use. Paste the private key
  file's whole contents.
- **Variables:** `ENABLE_BANKING_APPLICATION_ID`, and optionally
  `PROJECT_NAME`, `DATABASE_NAME` and `VERCEL_TEAM`.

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
| `CRON_SECRET` | API | Vercel sends it with cron requests; set by OpenTofu |

## Not built yet

- Credit-card payment categories (YNAB's special handling of card spending)
- Reordering, renaming and deleting categories from the UI (the API supports it)
- Moving money between categories from the UI (the API supports it), targets and goals
- Splitting a transaction across categories
