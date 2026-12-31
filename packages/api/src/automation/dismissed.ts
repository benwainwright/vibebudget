import type { Repository } from '#src/repository/repository.ts';

export const DISMISSED_KEY = 'dismissedScheduleSuggestions';

export const listDismissed = async ({ settings }: Pick<Repository, 'settings'>): Promise<string[]> =>
  (await settings.getSetting<string[]>(DISMISSED_KEY)) ?? [];
