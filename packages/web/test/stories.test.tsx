import { readdirSync } from 'node:fs';
import path from 'node:path';
import { composeStories, type Meta, type StoryObj } from '@storybook/react-vite';
import { act, render } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import preview from '#storybook/preview.tsx';
import { chooseReplies } from '#stories/support/chosen-replies.ts';
import { repliesIn } from '#stories/support/on-page.ts';

type StoryFile = { default: Meta } & Record<string, StoryObj>;

const PACKAGE = path.join(import.meta.dirname, '..');
const TIME_TO_LOAD = 20;
const NO_SAMPLE = 404;

const BROKEN_ON_PURPOSE = 'Broken on purpose';

const inText = (first: string, second: string) => first.localeCompare(second);

const isGroup = (name: string) => /^[a-z]/.test(name);

function namesIn(folder: string, ending: string): string[] {
  const entries = readdirSync(path.join(PACKAGE, folder), { withFileTypes: true });
  const folders = entries.filter((entry) => entry.isDirectory()).map(({ name }) => name);
  const files = entries
    .map(({ name }) => name)
    .filter((name) => name.endsWith(ending) && !isGroup(name));
  return [
    ...files.map((name) => name.slice(0, -ending.length)),
    ...folders.filter((name) => !isGroup(name)),
    ...folders
      .filter((name) => isGroup(name))
      .flatMap((group) => namesIn(`${folder}/${group}`, ending).map((name) => `${group}/${name}`)),
  ];
}

const files = import.meta.glob<StoryFile>('../stories/**/*.stories.tsx', { eager: true });

const stories = Object.entries(files).flatMap(([file, exported]) =>
  Object.entries(composeStories(exported, preview)).map(([name, Story]) => ({
    name: `${file.replace('../stories/', '').replace('.stories.tsx', '')}, ${name}`,
    Story,
  })),
);

describe('Storybook', () => {
  test.each(['components', 'pages'])(
    'has a story for everything in src/%s, in a folder that matches its own',
    (kind) => {
      expect(namesIn(`stories/${kind}`, '.stories.tsx').toSorted(inText)).toEqual(
        namesIn(`src/${kind}`, '.tsx').toSorted(inText),
      );
    },
  );

  test.each(stories)('draws $name with made-up data', async ({ Story }) => {
    const complaints = vi.spyOn(console, 'error');
    const asked = vi.spyOn(globalThis, 'fetch');
    chooseReplies(repliesIn(Story.parameters));
    render(<Story />);
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, TIME_TO_LOAD);
      });
    });
    const replies = await Promise.all(
      asked.mock.results.map(({ value }) => value as Promise<Response>),
    );
    expect(replies.filter(({ status }) => status === NO_SAMPLE)).toEqual([]);
    expect(
      complaints.mock.calls.filter((said) => !said.join(' ').includes(BROKEN_ON_PURPOSE)),
    ).toEqual([]);
  });
});
