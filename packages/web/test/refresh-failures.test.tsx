import { composeStories, type Meta, type StoryObj } from '@storybook/react-vite';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'bun:test';
import preview from '#storybook/preview.tsx';
import { chooseReplies } from '#stories/support/chosen-replies.ts';
import { readReplies } from '#stories/support/on-page.ts';

type StoryFile = { default: Meta } & Record<string, StoryObj>;

const TIME_TO_LOAD = 40;
const LOADED_AT = new Date('2026-12-14T12:00:00Z');
const MUCH_LATER = new Date('2026-12-14T12:10:00Z');

const files = import.meta.glob<StoryFile>('../stories/**/*.stories.tsx', { eager: true });

const stories = Object.entries(files)
  .filter(([file]) => file.includes('/pages/') || file.includes('/features/') || file.includes('/domain/'))
  .flatMap(([file, exported]) =>
    Object.entries(composeStories(exported, preview)).map(([name, Story]) => ({
      name: `${file.replace('../stories/', '').replace('.stories.tsx', '')}, ${name}`,
      Story,
    })),
  );

const settle = () =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, TIME_TO_LOAD);
    });
  });

const countFailures = () => document.body.textContent.split('Couldn’t load').length - 1;

const countFields = () => document.querySelectorAll('input, textarea').length;

type Fetch = (...request: Parameters<typeof globalThis.fetch>) => Promise<Response>;

function answerUntilBroken() {
  const answered = new Set<string>();
  const server = { isDown: false };
  const answer: Fetch = globalThis.fetch;
  vi.stubGlobal('fetch', async (...request: Parameters<Fetch>) => {
    const { url } = new Request(...request);
    if (server.isDown && answered.has(url)) {
      return Response.json({ error: 'The server is having trouble.' }, { status: 500 });
    }
    const response = await answer(...request);
    answered.add(url);
    return response;
  });
  return server;
}

const comeBackLater = async () => {
  vi.setSystemTime(MUCH_LATER);
  globalThis.dispatchEvent(new Event('visibilitychange'));
  await settle();
};

describe('a server error once everything has loaded', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(LOADED_AT);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test.each(stories)('leaves $name as it was', async ({ Story }) => {
    const server = answerUntilBroken();
    chooseReplies(readReplies(Story.parameters));
    render(<Story />);
    await settle();
    const before = { failures: countFailures(), fields: countFields() };
    server.isDown = true;
    await comeBackLater();
    expect(countFailures()).toBe(before.failures);
    expect(countFields()).toBeGreaterThanOrEqual(before.fields);
  });
});
