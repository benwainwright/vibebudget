# Instructions for AI Agents

## Key rules

- Work in your own Git worktree. Never share a checkout with another agent.
- Send all work straight to `main`. Commit and push each increment without asking.
- Edit files with your editing tools, not the shell.
- Let the hooks and CI run the checks. Never bypass a hook.
- Do not change the lint or TypeScript configuration without the user's approval.
- Leave other agents' changes alone.
- Do not report work as deployed until you have verified it.

The sections below give the details and exceptions.

## Project

Zero-based budgeting application inspired by YNAB, developed
entirely by AI agents.

Use npm workspaces and Node.js >=22.

Run `npm ci` to install the dependencies and Git hooks. The Claude and Codex hooks protect the lint and
TypeScript configuration, check edits, keep the test watcher alive and report its failures.

## Delivery Workflow

### Worktrees

Each agent works in its own worktree, never in the main checkout or
another agent's worktree. Create one from the main checkout before
changing anything:

```sh
git fetch origin
git worktree add --detach .worktrees/<name> origin/main
cd .worktrees/<name> && npm ci
```

- Keep `HEAD` detached. The Git hooks refuse commits made on a branch
  other than `main`.
- You can start your session in the main checkout or the worktree. The
  edit hooks check each file from the checkout that holds it, keep that
  checkout's test watcher running and report its failures.
- Move between checkouts with `cd`. Do not use a client feature that
  locks the session to a worktree, such as Claude Code's
  `EnterWorktree`, as it then refuses the `git pull` in the main
  checkout that follows a push.
- Remove the worktree with `git worktree remove .worktrees/<name>` once
  its work is pushed. Do not force it if Git refuses.

### Development

- Use test-driven development: write a failing test, implement
  the change, then make the test pass. You do not need to run the
  tests yourself. A new test's failure is reported to you after a
  tool call a few seconds later. Then implement until the reports stop.
- Use unit tests for individual behaviours and journey tests
  for user-facing functionality.
- Do not run lint, typechecks or unit tests manually, before a commit
  or after integrating other work, except to investigate a specific
  failure. The tooling catches problems for you:
  - Every edit you save is formatted with Oxfmt and checked with
    Oxlint, and the projects it can break are typechecked. Problems
    come back to you straight away.
  - The unit tests your changes affect run by themselves in the
    background while you work. A session starts by running every
    test that has no saved result. When a test fails, you are told
    after a later tool call, and again if you try to finish. Silence
    straight after an edit can mean that the tests are still running.
    To see every result so far, read
    `node_modules/.cache/watch-tests.log`.
  - The commit hook typechecks, runs Oxlint and Oxfmt on the staged
    files and runs the affected tests, skipping those that passed if
    nothing they run has changed since. A test that failed in the last
    15 minutes, with nothing it can reach changed since, fails the
    commit at once with what it printed.
  - CI runs everything, including ESLint and the journey tests, which
    no hook runs.
- Run a journey test yourself when you add or change it, but only that
  one. Leave the rest to CI.
- Edit files with your editing tools (such as Edit, Write or
  `apply_patch`), not shell commands such as `sed`, `cat >` or
  scripts. The edit hooks only run for the editing tools.
- Keep changes focused. Avoid unrelated refactoring.

### Incremental Delivery

- Break features into small, independently testable and
  deployable increments.
- An increment does not need to complete the entire feature,
  but must leave the application functional.
- Hide incomplete functionality when exposing it would
  negatively affect the user experience.
- Continue developing subsequent increments while earlier
  increments are being validated by CI.

### Committing and Pushing

- Do not use feature branches. The Git hooks refuse commits made on
  one and pushes to one.
- When an increment is ready, commit it immediately. The pre-commit
  hook validates it. Fix any failures and retry.
- NEVER bypass a Git hook or disable its checks, including when
  integrating changes.
- Once the commit succeeds, push it to mainline without seeking approval:
  `git fetch origin && git rebase origin/main && git push origin HEAD:main`.
- Never force-push or discard another agent's changes.
- Do not stage or commit unrelated changes.
- After pushing, run `git pull --ff-only` in the main checkout. If it
  refuses, leave that checkout as it is.

#### Protected configuration

Do not change `.oxlintrc.json`, `eslint.config.js`, `eslint.components.js`, `eslint.native.js` or
`tsconfig.base.json` unless the user has approved that change. The edit hooks block these files
even after approval, so:

1. Explain the change and ask the user to approve it.
2. Once they have, write it as a patch outside the repository and check it with `git apply --check`.
3. Ask the user to apply the patch, or to let you apply it from the shell. Approval of the change
   alone does not cover going around the edit hook.
4. Commit it with `APPROVED_CONFIG="<paths>" git commit`, naming only the approved files.

### Continuous Integration

- After pushing, monitor the CI run containing your commit.
- Do not delay pushing because another agent's deployment
  is in progress.
- If your CI run is superseded, monitor the replacement run
  containing your changes.
- Investigate and resolve CI failures caused by your changes.
- If another agent's commit caused the failure, tell the user before
  fixing it, as that agent may already be on it.
- Verify the deployment: the **Deploy to Vercel** job in your CI run must
  have succeeded. Do not report work as deployed until it has.

## Engineering Guidelines

### Architecture

- Extract useful abstractions from meaningful duplication.
- Avoid speculative abstractions.
- Prefer composition over inheritance.
- Avoid deep inheritance hierarchies.
- Follow existing architectural boundaries and conventions.
- Use `index.ts` only as a package's public entry point
  (`packages/core/src/index.ts` and `packages/api/src/index.ts`).
  Name every other file after what it contains.
- The MCP server (`packages/api/src/mcp`) lets Claude and other AI
  clients use the API. Whenever you add, change or remove an API
  route, update its tool in `packages/api/src/mcp/tools` in the same
  commit:
  - give a new route a tool, or a reason to have none in `LEFT_OUT`
    in `packages/api/test/mcp/all-tools.test.ts`, which fails until
    you do;
  - keep the tool's description true to what the route now does;
  - build its input from the schemas the route checks, so that the
    two can't drift apart.

### Conditional GET requests

- Declare an ETag policy on every GET. Install `requireEtag` once per independently dispatched Hono router. Missing declarations must fail before the handler runs. Complete authentication and authorisation before permitting an early 304.
- **Depend only on data used by this route.** Trace the response through queries, joins, filters, sorting and derived values. Use the narrowest reliable revisions available. Include optional dependencies only when selected. Never use a global write counter or the current timestamp as a shortcut.
- Include the current day or month only when that boundary can change the result. The middleware already scopes tags by URL including query string, build and supplied owner. Isolate private data by authenticated owner and any other representation dimensions.
- Keep revisions transactionally consistent across every write path, including deletes, imports and background jobs.
- For routes that `withData` doesn't fit, use `declareEtag` with a cheap revision lookup so a match skips the handler, `declareResponseEtag` to hash the successful response, or `declareNoEtag` for live external reads and operations that must always run.
- Keep browser GETs on the shared client. Let the HTTP cache send `If-None-Match` and reuse the saved body on 304. Test unchanged reads, relevant changes, unrelated changes and error responses. Update the generator and tests whenever the route's inputs change.

#### Reading and writing data in routes

Give every route that uses the database `withData`, from the route's context. It
declares the ETag policy and gives the handler, as `request.var.data`, only the
stores it asks for:

```ts
.get('/rules', withData({ read: ['rules.listRules'] }), async (request) =>
  request.json(await request.var.data.rules.listRules(), HttpStatus.Ok))
```

- `read` names each method the route reads with, and nothing else on those
  stores can be called. What each one depends on is in `READ_SOURCES` in
  `packages/api/src/data/read-sources.ts`: when a query changes the tables it
  uses, change its entry in the same commit.
- `readWhen` is for reads that only some requests need, such as a forecast's
  scenario.
- `sources` is for a route that reads through a service, such as `automation`:
  list what the service depends on.
- `addToEtag` adds the day or month, when the answer changes with it.
- `write` names whole stores, and turns the ETag off.
- Do not add another policy to the route: one with two generators fails.
- A new table needs a trigger that calls `bump_data_version`, in its migration.
  `packages/api/test/data/with-data.test.ts` fails without one.

### TypeScript

- Write small, readable, single-purpose functions.
- Prefer pure functions and immutable data.
- Extract operations into descriptively named functions when
  their purpose can be expressed concisely in a function name.
- Write self-documenting code. Do not add code comments.
- Function names and signatures must communicate their intent
  without requiring the caller to inspect the implementation.
- Start the name of every function and method with a verb, such as
  `findAccount` or `createApp`, not `account` or `headersFor`. The
  exceptions are React components, `use` hooks, yes-or-no questions
  (`isBusy`, `hasText`), event handlers (`onVisible`), conversions
  (`toWords`) and wrappers (`withData`). ESLint enforces this in CI for
  TypeScript outside tests, from the verbs in `FUNCTION_VERBS` in
  `eslint.config.js`. Prefer a verb from that list. Adding one is a
  protected configuration change.
- Prefer explicit, descriptive names over short, vague names.
- Consider decomposing functions whose names become unwieldy.
- Preserve type safety. Do not weaken types merely to satisfy
  the compiler.
- Do not use type assertions (`value as Type`, `<Type>value` or
  `value!`). Oxlint refuses them everywhere but in tests; `as const`
  is fine. Let the compiler narrow the type instead:
  - check the properties that tell the types apart, with a
    discriminant such as `node.kind === 'text'`, `'code' in error`,
    `typeof` or `instanceof`;
  - write a custom type guard (`(value): value is Type`) when the
    same check is needed in several places, and make it check
    everything that it claims;
  - parse data from outside the app, such as JSON or a request,
    with a Zod schema;
  - use `requirePresent` from `@budget/core` for a value that is always
    there but that the compiler can't tell is, such as a map entry
    that was just set. It throws if the value is missing;
  - otherwise correct the type where the value comes from.
- Import from the same directory or below with a relative path, and
  from anywhere else in the package from its root, such as
  `#src/lib/format.ts` or `#test/support/harness.tsx`. Never use
  `../` in an import.

### React

- Every non-presentational component must have a corresponding
  custom hook that encapsulates its behaviour.
- Every custom hook must have its own test suite.
- Components should primarily contain declarative markup,
  consuming behaviour exposed by their associated hook.
- Shared components live in `packages/web/src/components`, split by
  what they know:
  - `core` holds pieces that any application could use, such as a
    button, a date field or a panel. They never import a component from
    outside `core`, or anything about budgets, payments or Monzo:
    pass what they need in as props. ESLint checks their imports;
  - `domain` holds pieces about this application's subjects that
    several features share, in a folder for the subject, such as
    `domain/payments` or `domain/categories`. They never import from
    `features`;
  - `features` holds pieces that only one feature uses, in a folder for
    that feature, such as `features/forecast`. One feature never
    imports from another: when a second needs a piece, move it to its
    subject in `domain`.
- When a component has other files associated with it, such as
  a hook, styles or subcomponents, co-locate them all
  in a dedicated directory.
- A component with no associated files does not get
  its own directory.
- Prefer scoped styles. Put a component's styles in a CSS module
  in its directory, such as `Layout/Layout.module.css`.
- Use the global stylesheets in `packages/web/src/styles` only for
  styles shared by unrelated components or for overriding
  third-party markup.
- Decompose large components into focused subcomponents.
- Do not introduce unnecessary hooks for purely
  presentational components.
- Do not memoise by hand. React Compiler does it, so leave out
  `useMemo`, `useCallback` and `memo` except for:
  - an effect dependency that must stay the same until its
    inputs change, where re-running the effect would do harm;
  - expensive work outside components and hooks, which the
    compiler does not cover;
  - a component the compiler skips and that cannot be corrected.
    Correct the component first where possible;
  - `KeptWhileClosing`, which uses `memo` to hold a closing
    panel's contents still rather than to save work.

### Testing

- Maintain 100% unit test coverage across lines, branches,
  functions and statements.
- React Compiler is off while coverage is measured, as the
  branches it adds would count as untested. It is on in every
  other unit test run and in journey tests.
- Keep each package's unit tests in its `test` folder, laid out like
  `src`, and shared helpers in `test/support`.
- Test observable behaviour rather than implementation details.
- Do not weaken assertions, exclude code from coverage or
  modify quality thresholds merely to make checks pass.
- Use mutation testing periodically to identify ineffective
  tests and missing assertions.
- Maintain complete E2E coverage of supported user journeys.
- End-to-end tests always exercise behaviour from the web
  application: act through its pages and check what they show.
  Call the API only to set up data, or to stand in for what comes
  from outside the app, such as Monzo sending a payment or the
  scheduler starting a sync. Test the API's own behaviour with
  unit tests.
- Remove code that nothing done in the web application can run:
  it is dead code. Do not write an API-only end-to-end test to
  cover it.
- Add or update journey tests when changing user-facing
  behaviour.
- Review test sharding as the suite grows to maintain
  reasonable CI execution times.

### Financial Correctness

- Preserve existing financial and budgeting invariants.
- Use the application's established monetary representation.
- Maintain consistency across related financial operations.
- Protect financial operations against unintended duplicate
  execution.
- Enforce authorisation at backend boundaries.
- Never use real banking operations in automated tests.

### UX and Performance

- Design mobile-first and responsively.
- Aim for a near-local application experience.
- Prefer optimistic writes, with rollback or reconciliation
  when requests fail.
- Cache and preload reads wherever practical.
- Provide immediate feedback for non-instant operations.
- Show progress for long-running operations where measurable.
- Avoid unnecessary database queries and data transfer.

### Layout Stability

Design for zero layout shift: once something is on screen, it
moves only as the direct result of what the user just did. Data
arriving, a slow request or a notice must never move it.

- Decide what a component looks like while loading, empty, failed
  and full before building it, and give each state the same space.
- Wait for everything that affects a list's size, order or labels,
  then draw it once. Do not draw ids or fallback names and swap
  them when a second query arrives.
- Reserve room for content that arrives late. Where its size
  depends on the user's data, remember the last size, as
  `HomeCard` does.
- Put content that may or may not appear below what is already
  drawn, or float it over the page, as `AutoBudgetNotice` does.
  Never insert it above.
- Show a control that isn't usable yet as disabled rather than
  adding it later.
- Give tables `tableLayout="fixed"` with column widths, so that
  the data does not decide them.
- Choose between phone and desktop layouts with `useIsAtLeast`,
  which is right on the first draw, not `Grid.useBreakpoint()`.
- Give images a width and height.
- Check changes to a page at phone and desktop widths, with an
  empty cache and with responses delayed and arriving in different
  orders. Chrome's layout shift score misses content moving
  between CSS columns, so check that by position.

### Consistency

The same thing looks, works and is worded the same everywhere.

- Before building a control, look for one in
  `packages/web/src/components`, in `core` first. ESLint refuses the
  plain Ant Design piece wherever a shared one exists, and names the
  one to use. If none fits, extend the shared one rather than making a
  second.
- Do not add a file to `SHARED_PIECES` in `eslint.components.js` to
  get past the rule. That is a config change, so it needs the user's
  approval.
- Write dates, times and money with `packages/web/src/lib/format.ts`,
  and counts with `formatCount`. Dates this year leave the year out.
- Forms open in `SlideIn`. They check with the schemas in
  `packages/core/src/schemas`, show each problem under its field when
  the form is submitted, and are a `PanelForm`, which keeps its
  `FormButtons` in view below the fields: Save for a change, Add for
  something new. Give `FormButtons` everything typed as `entered`, so
  that closing the panel asks before losing it.
- What only works with a connection is a `ConnectedButton`, or
  `FormButtons` with `needsConnection`, which turns off offline and says
  why. Everything else is kept and saved later.
- Deleting asks first: in the small bubble (`DeleteButton`,
  `deleteItem`) for one thing in a list or form, and in `ConfirmPanel`
  for a transaction, account or user, or for many things at once.
  The question names the thing, and ends "This can't be undone." when
  it can't. Where it can be put back whole, such as a rule, schedule or
  target,
  also offer Undo afterwards (`notifyUndoable`). Moving money and
  settling a payment happen at once, with Undo.
- Settings save as they are changed and show `SavedNote`.
- An empty page is `EmptyPage`, with a button for the obvious next
  step; a search with no results is `NoMatches`, which can clear it; a
  first load is
  `Loading`; and something that couldn't load is `LoadFailed`, with a
  way to try again.
- Use one word for one thing: Delete (not Remove), Add (not Create or
  New), Edit, Save, Cancel, payee, category, scheduled
  payment, Ready to Assign, Overdue. Stop is for ending a scheduled
  payment, and Undo split for taking a split away. Links to a page say
  "Go to" and its name.
  Revoke is only for access tokens.
- Write buttons, headings and labels in sentence case, with curly
  apostrophes and quotation marks. Failures say "Couldn't" and what
  didn't happen.
- With a mouse, a row's actions are only in its right-click menu: no ⋮
  and no icon buttons on any row that has one. `MoreMenu` and
  `KeyboardMenu` do this, and keep a ⋮ that shows only when Tab reaches
  it. On a touch screen the ⋮ shows. Delete is always last.
- When you change how one place looks, works or is worded, change
  every other place that does the same thing in the same commit, and
  the getting started guide (`packages/web/public/guide.html`) if it
  names or shows it.

### Storybook

Storybook, at `/storybook` on the live site, shows every component in
`packages/web/src/components` and every page in `packages/web/src/pages`.
The app never links to it.

- Every component has a story in `packages/web/stories/components`, in
  the same folder as the component has in `src/components`:
  `core/SlideIn/SlideIn.tsx` is shown by `core/SlideIn.stories.tsx`.
  Storybook's menu comes from those folders, so never give a story a
  `title`.
- Every page has a story in `packages/web/stories/pages`, in the same
  folder as the page has in `src/pages`. It draws the whole page, so
  components that live in a page's folder need no story of their own.
- A page's story says where the page is and what the server answers with
  `onPage` from `stories/support/on-page.ts`. Show the usual page first,
  then states such as empty and failed.
- Add, move, rename or delete a story in the same commit as its
  component or page. `packages/web/test/stories.test.tsx` fails until the two
  match, and draws every story.
- Parts that only one component uses, in its folder, are shown by that
  component's story.
- Give a component a story for each state worth seeing, such as empty,
  failed and disabled.
- Stories show made-up data only. `/storybook` shares its address with
  the live app, so `stories/support/keep-apart-from-app.ts` answers
  every API request from `sample-replies.ts` and keeps stories away from
  the app's storage. Add a reply there when a component asks for
  something new, and never let a story reach the real API.

### Accessibility

Anyone can use every part of the app: with a keyboard, a screen
reader, voice control or tired eyes.

- `e2e/accessibility-pages.spec.ts` and
  `e2e/accessibility-panels.spec.ts` run Axe, against WCAG 2.2 A and
  AA and its best practices, on a computer and a phone. Add a new page
  to `e2e/every-page.ts`, and a new panel or menu to the panels spec,
  in the commit that makes it.
- Fix what Axe finds in the app. Do not turn a rule off, or leave an
  element out of the check, without the user's approval.
- Axe finds only some problems. Also reach and use everything new with
  the keyboard alone, see where the focus is at each step, and check
  that it goes back to where it was when a panel closes.
- Use the element made for the job (`button`, `a`, `label`, `table`)
  before adding a `role`.
- A control's name includes the words shown on it. Where they need
  more to make sense, add it with `SpokenOnly` rather than replacing
  them with an `aria-label`, which hides an amount or a status from
  screen readers. Icons alone need an `aria-label`.
- The shared components do most of this for you, so use them, and fix a
  problem there rather than on one page:
  - `Field` ties its label, help and error to its control. Spread what it
    gives you: `{(control) => <Input {...control} />}`. `useProblems`
    moves to the first problem when a form is sent.
  - `ChoiceList` says what's chosen, `DropMenu` opens a menu, and `PopUp`
    (or `ButtonWithPopover`) takes the keyboard in and puts it back.
  - `Notice` interrupts only for errors. Set `kind="news"` when it
    appears after something happened.
  - `Announced` says what changed without moving anyone, such as how many
    results a search found. `SearchBox` does that itself.
  - A notice with a button (`notifyUndoable`) waits while it's in use,
    and F8 goes to it.
  - `DataTable` asks for the table's name, and speaks its headings when
    `isHeadSpoken` keeps them out of sight. A plain `<table>` needs an
    `aria-label`, and a `SpokenHead` where it shows no headings. Mark
    the cell that names each row: `rowScope: 'row'` on the column, or
    `<th scope="row">`.
  - `ButtonLink` is for a button that only goes somewhere, so that it's
    a link.
  - `AmountOrDash` shows a dash for nothing, and says £0.00.
  - `CardTitle` and `Subtitle` give a card and its parts real headings.
- Anything that's pressed is at least 24 pixels tall and wide.
  `PlainButton` sees to it; elsewhere use `--smallest-target` from
  `styles/controls.css`.
- Never explain something only on hover. ESLint refuses `title` on
  elements, as only a mouse can open it:
  - on a control, spread `addTip('What it does')`, or `nameTip('Its name')`
    for an icon. It shows for the mouse and the keyboard, and is read
    out;
  - for words that aren't a control, use `Explained`, which opens by
    touch too. Say it on the page instead where there's room;
  - for a name that may not fit, use `CutShort`.
- When what has the focus disappears, `useKeptFocus` moves it to what
  comes next. Check that this lands somewhere sensible.
- The focus ring comes from `--focus-ring` in `styles/controls.css`.
  Never take an outline away without putting that one in its place.
- Each page has one level 1 heading (`PageHeader`), and headings go
  down one level at a time.
- Take text colours from the theme (`packages/web/src/app/theme.ts`):
  they are dark enough on every background the app uses. Never say
  something with colour alone.

## Repository Layout

- `packages/core` (`@budget/core`) - shared domain logic,
  budgeting calculations and API contracts.
- `packages/api` (`@budget/api`) - backend, persistence,
  Monzo integration and the MCP server.
- `packages/web` (`@budget/web`) - React frontend.
- `e2e` - Playwright journey and end-to-end tests.

## Commands

Run commands from the repository root unless otherwise specified.

### Dependencies

- `npm ci` - install dependencies from the lockfile.
- `npm install <package>` - install a root dependency.
- `npm install -D <package>` - install a root dev dependency.
- `npm install <package> -w <workspace>` - install a workspace dependency.
- `npm install -D <package> -w <workspace>` - install a workspace dev dependency.

Always pin dependencies. Every version in a `package.json` is exact
(`4.6.7`), never a range (`^4.6.7`, `~4.6.7`, `>=4`) or a tag such as
`latest`. `.npmrc` sets `save-exact`, so `npm install <package>` pins
by itself; check any version you type by hand. The only exceptions
are this repository's own packages (`@budget/*`), which stay as `*`.
Commit `package-lock.json` with every change to a dependency.

### Development

- `npm run dev` - start the application.
- `npm run dev:mock-bank` - start the application with a mock Monzo API.
- `npm run dev -w @budget/api` - start the backend.
- `npm run dev -w @budget/web` - start the frontend.
- `npm run storybook -w @budget/web` - start Storybook.

Prefer the mock bank when developing Monzo functionality.

### Unit Testing

- `npm test -- <file>` - run a specific test file with Bun, in a process
  of its own. Passes are not
  remembered for the commit hook.
- `npm test -- <directory>` - run tests matching a directory.
- `npm test -- <file> -t "<name>"` - run a specific test.
- `npm test -- --project <project> <file>` - run a test within a project.

### Journey Testing

- `npm run test:e2e -- <file>` - run a specific test file.
- `npm run test:e2e -- -g "<name>"` - run a matching journey.
- `npm run test:e2e -- <file> -g "<name>"` - run a journey within a file.
- `npm run test:e2e -- <file> --debug` - debug a test.
- `npm run test:e2e -- --list` - discover available tests.
- `npm run test:e2e:coverage` - report what the journeys cover, on demand
  only. See [docs/development.md](docs/development.md).

Playwright starts the application servers, mock bank and
test database automatically.

### Static Checks

Use these commands only to investigate or resolve specific
failures, not as a separate pre-commit validation step.

- `npm exec -- oxlint <files>` - lint specific files.
- `npm exec -- eslint <files>` - lint specific files with the rules
  that only CI runs.
- `npm exec -- eslint <files> --fix` - fix lint errors.
- `npm exec -- oxfmt --check <files>` - check formatting.
- `npm exec -- oxfmt --write <files>` - format specific files.
- `npm run typecheck -w <workspace>` - type-check a workspace.

Do not automatically fix or format unrelated files.

### Database

- `npm run db:generate` - generate database migrations.

### CI

- `gh run list --branch main --limit 5` - discover recent CI runs.
- `gh run watch <run-id> --exit-status` - monitor a CI run.
- `gh run view <run-id> --log-failed` - investigate failures.

Production deployment is handled by CI. Do not manually deploy.
