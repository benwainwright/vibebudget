# Budget

An envelope budgeting app in the style of YNAB: every pound of income goes into
**Ready to Assign**, and each month you give it a job by assigning it to
categories. Transactions come straight from your bank through
[Enable Banking](https://enablebanking.com) (free for your own accounts) or the
[GoCardless Bank Account Data API](https://developer.gocardless.com/bank-account-data/overview).

It is TypeScript end to end (TypeScript 7), fully serverless when deployed, and
runs locally with one command and no database to install.

| Part       | What it uses                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend   | React 19, [Ant Design](https://ant.design) components, TanStack Query, React Router, Vite                                               |
| API        | [Hono](https://hono.dev), with a typed RPC client shared with the frontend                                                              |
| Data       | Postgres through Drizzle ORM: embedded [PGlite](https://pglite.dev) locally, [Neon](https://neon.com) serverless Postgres in production |
| Hosting    | Vercel: static site, one Node.js function for `/api`, Vercel Cron for bank syncs                                                        |
| Deployment | [`vercel.json`](vercel.json) and the Vercel CLI, from GitHub Actions once the tests pass                                                |
| Tests      | Vitest (100% line, branch and function coverage, enforced) and Playwright end to end                                                    |

## How the budget works

- **Ready to Assign** is income received up to the end of the month, minus
  everything you've assigned, minus any overspending from earlier months. It also
  never shows more than you could assign without making a later month negative,
  leaving out overspending in this month or later, which can still be covered.
- Each category shows **Assigned**, **Activity** (spending) and **Available**.
- Money left in a category rolls over to next month.
- Overspending doesn't roll over: the category resets to zero next month and the
  overspend is taken out of next month's Ready to Assign. Until then this month's
  Ready to Assign isn't affected, and the page says what's still to be covered.
- **Reset available** leaves every category with nothing available: money not yet
  spent goes back to Ready to Assign, and overspending is taken out of it.
- Categorise income as **Ready to Assign**.
- Moves between your own accounts are **transfers**: pick "Transfer: <account>"
  as the category and the money's other side appears in that account (or is
  paired with a matching transaction already imported there, within 5 days).
  Transfers between budget accounts don't change the budget; one to a tracking
  account takes the money out of Ready to Assign. A rule can make transactions
  transfers too, for example "payee contains ATM → Transfer: Cash". When the
  other account's bank later sends its side, that replaces the one the app made.
- **Cash on hand** is an account like any other: **Add cash** on the Accounts page.
- Under each category, the budget shows how many **scheduled payments** fall in
  the month (a weekly cleaner shows 4 or 5); click it to see each one and whether
  it has been paid, is still due, or hasn't been seen around its date. A red
  **"£x short"** badge means the category's available money won't cover the
  payments still to come that month.
- **Recent**, on the home page, lists the last seven transactions in any account
  or pot, leaving out transfers, each with the category it went to. Older ones
  with no category stay too, until you choose one; those from before your budget
  starts don't. Tap one that says **Uncategorised** to choose, seeing what each
  category would have left; the pencil edits everything about it (just the
  category while it's still pending).
- Editors opened from the home page (**Cover**, **Fund**, **Categorise**, **Add
  transaction** and the rest) slide in over it: a sidebar on a wide screen, a
  full width sheet on a phone. Close one, or go back, and you're where you were.
- Pressing a category's **available money** on the budget opens the same panels:
  one to move money from it, or **Cover** if it's overspent. Cover lists the
  category's own group first, and last any group where taking the money would put
  a bill at risk.
- When a scheduled payment is **overdue** on the home page, **Match or dismiss**
  settles that one payment: pick the transaction that paid it if the schedule
  didn't recognise it, or dismiss it if it isn't coming. Later payments stay
  scheduled, and the Scheduled page can undo it.
- **Change**, beside a payment coming up on the home page or next due on the
  Scheduled page, changes just that one: its date, its amount, and how it's
  split between categories, such as pay that comes early with expenses in it.
  The budget, forecast, pay periods and auto budget all go by the change. The
  transaction is still recognised when it arrives, and split as you planned
  before auto budget shares it out; if it comes to a different amount, the part
  marked "the rest" takes the difference.
- **View all**, under Coming up on the home page, lists scheduled payments
  further ahead: the next month, unless you pick another stretch or your own
  dates. Each can be changed there, however far off it is.
- Imported transactions are categorised automatically when you've categorised
  the same payee before.
- Linking a bank imports its full history (as far back as the bank allows), plus
  a **Starting balance** for anything before that, so balances match your bank.
- Tracking accounts (for example pensions) can be left out of the budget, and
  any account can be hidden from the sidebar.
- Budgeting starts in the first month you assign anything (this month until
  then). Imported history before that isn't budgeted month by month: it only
  adds up to the money you started with, so years of unbudgeted spending don't
  show as overspending.
- **Settings** holds the pages for scheduled transactions, rules,
  payees, Monzo pots, notifications, import and export, and access from other
  programs. Their old addresses still work.
- **Categories** and their groups can be added, renamed, moved, hidden and
  deleted on the budget, and kept in Monzo pots.
- Each category can have a **target**, set on the Budget page under its name:
  what you want given to it each month. A target carries on into later months
  until a later month sets a different one (or none), so it can change over the
  year. It can be **snoozed** for a single month: it asks for nothing then,
  though the category's scheduled payments are still funded. A longer target
  finds the difference over the other months up to when it's due.
- A transaction can be **split** across several categories, each part with its
  own payee if you like.
- **Rules** categorise imports, rename payees and set memos, such as
  `set category = Fun and memo = "Film night" where payee ~ cinema`; **scheduled transactions** (repeating or
  one-off, with an expected amount) recognise bills and pay. Mark your pay as
  **salary**. Any transaction's menu can start a rule or a schedule from it.
- **Forecast** plays the budget and schedules forward, and says whether every
  target and payment is funded. **Create scenario** there asks "what if": a grid
  of what each category needs each month, where pressing an amount changes its
  target, or adds, changes and removes payments, with recurring income above it.
  A scenario is laid over the budget from this month on and never changes it.
  Pick one at the top of the page to forecast that instead. A payment added to a
  category with a target comes on top of the target, unless it's what a longer
  target is saving for.
- **Auto budget** first takes money back from overfunded categories: ones
  with more towards their target than it asks for. What they haven't spent goes
  back to Ready to Assign, less what their scheduled payments still need. A
  category with scheduled payments but no target gives back what those payments
  and next month's don't need, such as money for one you've cancelled; with neither, it gives back all it has.
  One whose monthly (or more frequent) target is snoozed is left alone. Hiding a category
  only takes it off the budget page: auto budget and the forecast treat it like any other. Next it covers any category overspent
  this month, top to bottom, so the overspending doesn't come out of next month. Then it works
  one pay period at a time, from today: it funds each
  unpaid scheduled payment up to the day before the next pay day, starting with any
  up to a month late, then tops
  categories up to their targets from the top of the list down. When pay has to last into
  the next month, weekly and monthly targets due there before the next pay day come next, ahead of
  any later payments. A target is per
  calendar month, so planning next month while this one runs funds both months'
  targets. A category with no target is only topped up to what its scheduled payments
  need, counting money it already has; last month's leftovers and what's assigned in those months count
  towards them, and a month's payments stand in for its target when larger. Then
  it moves on to the next pay period until
  Ready to Assign runs out. Money taken out of a later month, by resetting it say, is put
  back before that month's payments and targets, so they don't use up what was saved. It can run by itself whenever a sync or webhook brings in
  income, or leaves a category overfunded that wasn't before (a refund, or a
  bill smaller than expected); changes you make never set it off. Each run is kept: a notice above every page says while one is
  running, and when one has run since you last looked (with a push
  notification too, if they're on), and the **What auto budget did** page
  lists each amount it took back or gave a category and why, month by month, and the pots
  it moved money between.
- **Monzo pots** can follow the budget. Link a pot to a group or a category and
  it holds what's available there this month; a **later** pot holds what's
  assigned to future months, and moves into the other pots a chosen number of
  days before the month starts. Moving money is off until you switch it on;
  until then the **Monzo pots** settings show the transfers it would make. Once
  it's on, a payment made from the account, or from the wrong pot, is paid back
  from its category's pot as soon as Monzo sends it. Card payments still pending
  count as spent here, though the budget waits for them to settle. Pots count
  as part of the Monzo account's balance. Card payments made straight from a
  pot come in at each sync, and before money moves between pots, as Monzo
  sends no webhook for them. Reading them relies on a part of Monzo's API it
  doesn't document; if that stops working, syncing carries on without them.

The maths lives in [`packages/core/src`](packages/core/src): `budget.ts`, `autobudget.ts` and `pots.ts`.

## People

The app is for you and people you know. The first person is the **admin**, who
adds and removes the others in **Settings**, **Users**. There's no signing up.
Each person has their own budget, accounts, settings, notifications and access
tokens, and changes their name and password in **Settings**, **Your account**.
The admin doesn't see anyone else's budget in the app, though whoever runs the
database can read what's in it.

- **The first person** starts as `admin` (or `ADMIN_NAME`), with `APP_PASSWORD`
  as their password until they choose another in the app. If the app was in use
  before it had users, that budget is theirs, where it always was.
- **Linking Monzo**: Monzo only lets a client reach the accounts of whoever
  made it, so everyone else makes their own at
  [developers.monzo.com](https://developers.monzo.com) and gives it to the app,
  which says how. It's kept encrypted.
- **Removing someone** deletes their budget for good.
- **Forgotten password**: the admin sets a new one from **Users**. If the admin
  forgets theirs, `update shared.users set password_hash = null, session_version = session_version + 1 where id = 'owner'`
  in the database goes back to `APP_PASSWORD`.

Each budget is a Postgres schema with the same tables: `public` for the first
person, `budget_…` for the rest, and `shared` for who can sign in. Queries never
name a schema, so one can't reach another budget by leaving out a condition
(see [`budget-schema.ts`](packages/api/src/db/budget-schema.ts)). A new
migration made with `npm run db:generate` is applied to every budget, each when
it's next opened; it can use plain table names or `"public".`, which is taken off
for the others.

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

Open http://localhost:5173 and sign in as `admin` with the password `budget`. Data is kept
in `packages/api/.data/budget` (embedded Postgres), so it survives restarts. Copy
`.env.example` to `.env` (or `.env.local`, which wins over `.env`) to change the
password or other settings.

### Linking a bank

The app talks to banks through an open-banking provider. Three are built in,
and each linked account remembers which one it came through:

- **Monzo**, through Monzo's own [Developer API](https://docs.monzo.com). Free,
  for your own Monzo accounts only.
  1. Sign in at [developers.monzo.com](https://developers.monzo.com) with your
     Monzo email and create a client: **Confidential**, with redirect URLs
     `http://localhost:5173/bank/callback` and your deployed URL plus
     `/bank/callback`.
  2. Put `MONZO_CLIENT_ID` and `MONZO_CLIENT_SECRET` in `.env` (and in Vercel).
  3. Link Monzo in the app. After signing in, Monzo asks you to allow access in
     the Monzo app; do that, then press Continue. The app imports your whole
     history straight away (Monzo only allows that in the first five minutes;
     after that it shares the last 90 days).
  4. Monzo makes you approve access again every 90 days. Each account shows its
     "Reconnect by" date, and when access lapses the account shows **Reconnect**:
     press it and approve again. Nothing is lost if you reconnect within 90 days.

  The access tokens are stored in the database, encrypted with a key derived
  from `AUTH_SECRET` (changing it means reconnecting).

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

If more than one is set up, the linking page lets you choose; the default is Monzo, then Enable Banking.

To try the whole flow without any accounts, run `npm run dev:mock-bank`. It
starts fake Monzo, Enable Banking and GoCardless APIs, each with an account and
a few transactions (`POST http://localhost:4010/monzo/mock/expire` simulates
Monzo's 90-day re-approval).

Banks limit how often each account can be fetched (often 4 times a day), so the
app syncs once a day automatically, plus whenever you press Sync. That daily
sync looks back over five weeks. The rest do too, except with Monzo, which is
only asked for what's new and what was still pending.

Monzo has no such limit, and doesn't say when a pot pays by card, so every
minute the app asks it what your account and pots hold, and syncs if that has
changed. What it saw last is kept, encrypted, in Vercel's Runtime Cache, and quiet
minutes (when nobody's has changed) are answered without starting the rest of the app, so they leave the
database asleep: Neon's free plan would run out if it were woken every minute.
It also syncs after an hour without changes, for payments that have settled.

Monzo also tells the app about each transaction as it happens. When you link
Monzo from the deployed app, it registers a webhook at
`/api/webhooks/monzo/<secret>` (the secret comes from `AUTH_SECRET`, since
Monzo doesn't sign its webhooks, and is different for each person), and each one syncs that account straight
away. The daily sync re-registers the webhook and picks up anything a lost
webhook missed. Monzo can't reach `localhost`, so there are no webhooks while
developing.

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
- Vercel Cron calls `/api/cron/quick-sync` every minute, which needs Vercel's
  Pro plan, and `/api/cron/sync` every day at 18:00 UTC (6pm in winter, 7pm in
  British Summer Time).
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

   | Variable                                 | Value                                                          |
   | ---------------------------------------- | -------------------------------------------------------------- |
   | `APP_PASSWORD`                           | The password you'll sign in with, as `admin`                   |
   | `AUTH_SECRET`                            | A long random string, e.g. `openssl rand -hex 32`              |
   | `CRON_SECRET`                            | Another long random string; Vercel sends it with cron requests |
   | `MONZO_CLIENT_ID`, `MONZO_CLIENT_SECRET` | Your Monzo client, for Monzo                                   |

   Add `ENABLE_BANKING_APPLICATION_ID` and `ENABLE_BANKING_PRIVATE_KEY` (the
   `.pem` file's contents), or `GOCARDLESS_SECRET_ID` and
   `GOCARDLESS_SECRET_KEY`, for other banks.

4. After the first deploy, add `https://<your-app>.vercel.app/bank/callback`
   to your Monzo client's (or Enable Banking application's) redirect URLs.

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

- **Secret** `VERCEL_API_TOKEN`: a Vercel token (Account Settings, Tokens).
- **Variables** `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`: copy them from
  `.vercel/project.json` after `npx vercel link`.

The app's own settings stay in Vercel; `vercel pull` fetches them for the build.
Optionally, add yourself as a required reviewer on the `production`
environment so every deploy waits for your approval.

## Configuration reference

| Variable                                                          | Where | Purpose                                                                                     |
| ----------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------- |
| `APP_PASSWORD`                                                    | API   | The first person's password, until they choose another in the app                           |
| `ADMIN_NAME`                                                      | API   | The first person's name to begin with (`admin`)                                             |
| `AUTH_SECRET`                                                     | API   | Signs session tokens (30-day sessions)                                                      |
| `DATABASE_URL`                                                    | API   | `postgres://…`, a folder for embedded Postgres, or `memory://`                              |
| `MONZO_CLIENT_ID`, `MONZO_CLIENT_SECRET`                          | API   | Monzo Developer API client                                                                  |
| `MONZO_API_URL`, `MONZO_AUTH_URL`                                 | API   | Override Monzo's URLs (used for the mock bank)                                              |
| `ENABLE_BANKING_APPLICATION_ID`                                   | API   | Enable Banking application id                                                               |
| `ENABLE_BANKING_PRIVATE_KEY` or `ENABLE_BANKING_PRIVATE_KEY_FILE` | API   | The application's private key (PEM text, `\n` escapes allowed) or a path to the `.pem` file |
| `GOCARDLESS_SECRET_ID`, `GOCARDLESS_SECRET_KEY`                   | API   | GoCardless credentials                                                                      |
| `ENABLE_BANKING_BASE_URL`, `GOCARDLESS_BASE_URL`                  | API   | Override the providers' API URLs (used for the mock banks)                                  |
| `CRON_SECRET`                                                     | API   | Vercel sends it with cron requests                                                          |

## Not built yet

- Credit-card payment categories (YNAB's special handling of card spending)
- Moving money between categories from the UI (the API supports it)
