# Instructions for AI Agents

This is a 'zero based' budgeting app in the style of YNAB. It has been built **entirely** using AI agents.

## Workflow

- Use TDD (journey test and unit test) to determine whether your feature or change works as expected
- When you believe the feature is complete, attempt to commit it without any further verification
- if the pre-commit hook passes, you can push to the mainline without seeking approval
- Do NOT run all checks and tests against the whole project, the pipeline will do that
- When combining multiple threads that have already been validated, don't run any checks again - leave that for the pipeline
- Once you have pushed to the mainline, monitor the pipeline and fix any failures that arise
- If another thread is waiting for deploy, its ok to still push to the mainline - this will cancel your deploy and roll your change into theirs
- If this happens, switch to monitoring the new CI run instead

## Trunk Based Delivery

- Try to deliver smaller changes to production where possible
- Achieve this by breaking down each task/feature into smaller testable deliverables
- A code change doesn't have to be _complete_ to be delivered to production, it just has to not break the application
- If an incomplete experience would be jarring to the user, you can hide it in the UX until it is complete
- Once you've pushed one part to production, you can get straight on with the next part, while monitoring the pipeline in another thread so you can fix what arises
- Don't bother branching. All changes are made directly to the mainline
- Don't forget to sync to the users mac when you push part of your feature to the mainline

## Design and Guidelines

### Structure

- Unit test files live next to the unit under test
- Identify repeated code and create useful abstractions
- Avoid deep inheritance hierarchies
- Favour composition over inheritance

### TypeScript

- Small, readable functions that do one thing
- Prefer pure functions and avoid mutation where possible
- Generally sections of code that can be easily explained in a short statement (where you might put a comment if they weren't disallowed) deserve to be moved into a function named after that statement
- All code should be self documenting without comments
- You should be able to look at function signatures and completely understand what the function does, without reading its implementation
- Prefer long, explicit function names that make it clear what the function does than short vague names
- If the name becomes too long though, maybe the function can be broken down further

### React

- Each component has its own custom hook that encapsulates the logic for that component, with the exception of purely presentational components
- Each custom hook has its own test suite
- The component itself should be mostly markup, with a call to its paired custom hook that owns behaviour
- Components live in their own folder, containing their CSS, tests, and logic split out into a custom hook
- Break large components down into smaller components

### Testing

- 100% unit test coverage (line, branch, function and statement)
- Use mutation testing periodically to identify gaps in testing
- Complete E2E coverage of all user journeys
- When implementing new features ensure you write journey tests to cover them
- As more tests get added, consider whether the number of shards (journey and E2E) needs changing to keep the duration of the test run down

### Design

- Design for responsiveness and performance. Aiming for a near-local feel
  - Writes should be optimistic
  - Reads should be cached and preloaded where possible
  - Where transitions or actions cannot be instant, the UX should provide visual feedback that something is happening and the progress through that action if its going to take a long time
- Try to be aware of how much data is being read and written from the database; avoid unnecessary queries
- UX should be mobile first

## Commands

- `npm install <package> - install a dependency
- `npm install -D <package> - install a development dependency
- `npm install <package> -w <workspace>` - add a workspace dependency
