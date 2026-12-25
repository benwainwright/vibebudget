# Instructions for AI Agents

This is a 'zero based' budgeting app in the style of YNAB. It has been built **entirely** using AI agents.

## Workflow

- Once you have finished the work you have been given, you can push to the mainline without seeking approval
- Ensure tests directly related to your change (unit and end to end) pass before committing
- Don't feel like you have to run the whole suite - the pipeline will verify that
- When combining multiple threads, don't run all the tests again - again, the pipeline will verify
- Ensure all static checks pass
- Once you have pushed to the mainline, monitor the pipeline and fix any failures that arise
- If another thread is waiting for deploy, its ok to still push to the mainline - both threads can monitor your deploy for failures

## Structure

- Unit test files live next to the unit under test
- Identify repeated code and create useful abstractions
- Avoid deep inheritance hierarchies
- Favour composition over inheritance

## TypeScript

- Avoid comments that don't add anything you can't get from the function name
- Small, readable functions that do one thing
- Prefer pure functions and avoid mutation where possible
- Generally sections of code that can be easily explained in a short statement deserve to be moved into a function named after that statement
- You should be able to look at function signatures and completely understand what the function does, without reading its implementation
- Prefer long function names that make it explicit what the function does than short vague names
- If the name becomes too long though, maybe the function can be broken down further

## React

- Each component has its own custom hook that encapsulates the logic for that component
- Each custom hook has its own test suite
- The component itself should be mostly markup, with a call to its paired custom hook that owns behaviour
- Components live in their own folder, containing their CSS, tests, and logic split out into a custom hook
- Break large components down into smaller components

## Testing

- 100% unit test coverage
- Use mutation testing to identify gaps in testing
- Complete E2E coverage of all user journeys
- When implementing new features ensure you write journey tests to cover them
- As more tests get added, consider whether the number of shards (journey and E2E) needs changing to keep the duration of the test run down

## Design

- Design for responsiveness and performance. Aiming for a near-local feel
  - Writes should be optimistic
  - Reads should be cached and preloaded where possible
  - Where transitions or actions cannot be instant, the UX should provide visual feedback that something is happening and the progress through that action if its going to take a long time
- Try to be aware of how much data is being read and written from the database; avoid unnecessary queries
- UX should be mobile first
