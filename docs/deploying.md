# Deploying

The app runs on Vercel, with a Neon Postgres database. GitHub Actions deploys
every push to `main` that passes its checks.

## Set up Vercel

1. Create the project and link this folder to it with `npx vercel link`.
2. In the Vercel dashboard, open the project's **Storage** and create a Neon
   database in London. Connecting it to the project sets `DATABASE_URL`.
3. Add `APP_PASSWORD`, `AUTH_SECRET` and `CRON_SECRET` from the
   [settings](#settings) below, marked as sensitive. Use
   `npx vercel env add NAME production` or the dashboard.
4. Deploy with `npm run deploy`.

Vercel's Pro plan is needed, because [`vercel.json`](../vercel.json) has a job
that runs every minute. Database migrations run by themselves.

## Connect Monzo

Monzo's [Developer API](https://docs.monzo.com) is free, for your own accounts
only.

1. Sign in at [developers.monzo.com](https://developers.monzo.com) and create a
   **Confidential** client with these redirect URLs:
   - `http://localhost:5173/bank/callback`
   - `https://<your-app>.vercel.app/bank/callback`
2. Set `MONZO_CLIENT_ID` and `MONZO_CLIENT_SECRET`, in `.env` locally and in
   Vercel for the deployed app. Deploy again to pick them up.
3. Link Monzo in the app, approve access in the Monzo app when it asks, then
   press **Continue** straight away. Monzo only shares your full history for the
   first five minutes; after that, it's the last 90 days.

Monzo asks you to approve access again every 90 days. The app shows the date,
and a **Reconnect** button when access has lapsed.

## Deploy from GitHub

In the repository's **Settings**, **Environments**, create an environment called
`production` with:

- the secret `VERCEL_API_TOKEN`, a token from your Vercel account settings
- the variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`, copied from
  `.vercel/project.json` after `npx vercel link`

[`ci.yml`](../.github/workflows/ci.yml) does the rest. It uploads each build to
Vercel while the tests run, and makes it live only once everything has passed, so
a build whose tests failed stays in Vercel's list without ever going live. A newer
push cancels the run before it, deploy included. To approve each deploy yourself,
add yourself as a required reviewer on the environment: GitHub then asks before
the upload, and again before it goes live.

## Settings

Locally, copy `.env.example` to `.env`. Nothing in it is required.
`.env.local` wins over `.env`.

| Variable                                 | What it's for                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `APP_PASSWORD`                           | The admin's password, until they choose another in the app              |
| `ADMIN_NAME`                             | The admin's name to begin with (`admin`)                                |
| `AUTH_SECRET`                            | Signs sessions and encrypts bank access. Use `openssl rand -hex 32`     |
| `CRON_SECRET`                            | Another long random string, which Vercel sends with its scheduled jobs  |
| `DATABASE_URL`                           | A `postgres://` address, a folder for embedded Postgres, or `memory://` |
| `MONZO_CLIENT_ID`, `MONZO_CLIENT_SECRET` | The admin's Monzo client                                                |
| `MONZO_API_URL`, `MONZO_AUTH_URL`        | Point the app at a fake Monzo                                           |
| `LOG_LEVEL`                              | How much the API logs (`info`)                                          |

Changing `AUTH_SECRET` signs everyone out and makes them connect Monzo again.

## Users

There's no signing up. The admin adds and removes people in **Settings**,
**Users**, and can set a new password for anyone who forgets theirs. Removing
someone deletes their budget for good.

Everyone but the admin makes their own Monzo client and enters it in the app,
because Monzo only lets a client reach its owner's accounts.

The admin can't see other people's budgets in the app, but whoever runs the
database can read what's in it.

If the admin forgets their password, this goes back to `APP_PASSWORD`:

```sql
update shared.users
set password_hash = null, session_version = session_version + 1
where id = 'owner';
```
