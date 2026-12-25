import {
  addDays,
  findSchedules,
  matchesQueryText,
  type IsoDate,
  type QueryNames,
  type RecurringTransaction,
  type ScheduleSuggestion,
  type Transaction,
} from '@budget/core';
import type { Repository } from '../repository/index.ts';
import { readQueryNames } from './names.ts';

const DISMISSED_KEY = 'dismissedScheduleSuggestions';
const SUGGESTIONS_CACHE_KEY = 'scheduleSuggestionsCache';
const FIRST_DAY = '0000-01-01';

/**
 * Which transactions a scan for repeating payments looks through: the last
 * `RECENT_SUGGESTION_DAYS` (for the home page, which shows patterns that
 * started lately), or all of them (on the Scheduled page, when asked).
 */
export type SuggestionScope = 'recent' | 'all';
export const RECENT_SUGGESTION_DAYS = 183;

/** A suggestion with its newest payment, so a schedule set up since can be seen to cover it. */
interface FoundSuggestion {
  suggestion: ScheduleSuggestion;
  latest: Transaction;
}

/** A scan's result, kept for the rest of the day it was made. */
interface CachedSuggestions {
  date: IsoDate;
  found: FoundSuggestion[];
}

function scan(transactions: Transaction[], recurring: RecurringTransaction[], today: IsoDate, names: QueryNames): FoundSuggestion[] {
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  return findSchedules(transactions, recurring, today, [], names).map((suggestion) => {
    const newest = suggestion.examples[0]?.id as string;
    return { suggestion, latest: byId.get(newest) as Transaction };
  });
}

/** Payments that look like a schedule nobody has set up. */
export class ScheduleSuggestions {
  constructor(private readonly repository: Repository) {}

  /**
   * What a scan finds, leaving out the ones you dismissed. A scan reads a lot
   * of transactions, so its result is kept until the day changes. Whether a
   * schedule covers one is checked afresh each time from its newest payment,
   * which needs only the schedules.
   */
  async list(today: IsoDate, scope: SuggestionScope): Promise<ScheduleSuggestion[]> {
    const [cached, dismissed, recurring, names] = await Promise.all([
      this.repository.settings.getSetting<CachedSuggestions>(`${SUGGESTIONS_CACHE_KEY}:${scope}`),
      this.dismissed(),
      this.repository.schedules.listRecurring(),
      readQueryNames(this.repository),
    ]);
    const found = cached?.date === today ? cached.found : await this.scanAfresh(today, scope, recurring, names);
    const isCovered = (latest: Transaction) => recurring.some((schedule) => matchesQueryText(schedule.query, latest, names));
    return found
      .filter(({ suggestion, latest }) => !dismissed.includes(suggestion.key) && !isCovered(latest))
      .map(({ suggestion }) => suggestion);
  }

  private async scanAfresh(today: IsoDate, scope: SuggestionScope, recurring: RecurringTransaction[], names: QueryNames) {
    const from = scope === 'recent' ? addDays(today, -RECENT_SUGGESTION_DAYS) : FIRST_DAY;
    const found = scan(await this.repository.transactions.scheduleCandidates(from, today), recurring, today, names);
    await this.repository.settings.setSetting(`${SUGGESTIONS_CACHE_KEY}:${scope}`, { date: today, found } satisfies CachedSuggestions);
    return found;
  }

  private async dismissed(): Promise<string[]> {
    return (await this.repository.settings.getSetting<string[]>(DISMISSED_KEY)) ?? [];
  }

  async dismiss(key: string): Promise<void> {
    const dismissed = await this.dismissed();
    if (!dismissed.includes(key)) await this.repository.settings.setSetting(DISMISSED_KEY, [...dismissed, key]);
  }
}
