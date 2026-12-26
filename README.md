# Budget

An envelope budgeting app in the style of YNAB, for people who bank with Monzo.
Every pound you have gets a job, and transactions arrive by themselves.

- **Budget** by category and month, with targets, and an auto budget that shares
  out your money for you.
- **Sync with Monzo**, and keep your pots in step with the budget.
- **Look ahead** with scheduled payments, a forecast and "what if" scenarios.
- **Use it with Claude** or another AI client, through the built-in MCP server.
- **Share the app** with people you know, each with a separate budget.

## Run it locally

You need Node.js 22 or later. There's no database to install.

```sh
npm install
npm run dev:mock-bank
```

Open http://localhost:5173 and sign in as `admin` with the password `budget`.
This runs against a fake Monzo, so you can try everything without a bank account.

New to the app? The getting started guide is at http://localhost:5173/guide.html,
and in **Settings** on any copy of the app.

To use your real accounts, [set up a Monzo client](docs/deploying.md#connect-monzo)
and run `npm run dev` instead.

## How it's built

TypeScript throughout, in one npm workspace:

| Folder                           | What's in it                                            |
| -------------------------------- | ------------------------------------------------------- |
| [`packages/core`](packages/core) | Budget calculations and the types the API and web share |
| [`packages/api`](packages/api)   | Hono API, Postgres through Drizzle, Monzo and MCP       |
| [`packages/web`](packages/web)   | React app, with Ant Design and TanStack Query           |
| [`e2e`](e2e)                     | Playwright tests                                        |

It runs on Vercel with a Neon database. Locally, an embedded Postgres keeps its
data in `packages/api/.data`.

## Find out more

- [Deploying](docs/deploying.md): Vercel, Monzo, settings and looking after users
- [Development](docs/development.md): tests, commit checks and how syncing works
- [AGENTS.md](AGENTS.md): the coding guidelines, for people and AI agents
