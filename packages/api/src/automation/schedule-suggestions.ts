import {
  required,
  addDays,
  findSchedules,
  isQueryTextMatch,
  type IsoDate,
  type QueryNames,
  type RecurringTransaction,
  type ScheduleSuggestion,
  type Transaction,
} from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';
import { readQueryNames } from './names.ts';

const DISMISSED_KEY = 'dismissedScheduleSuggestions';
const SUGGESTIONS_CACHE_KEY = 'scheduleSuggestionsCache';
const FIRST_DAY = '0000-01-01';

export type SuggestionScope = 'recent' | 'all';
export const RECENT_SUGGESTION_DAYS = 183;

interface FoundSuggestion {
  suggestion: ScheduleSuggestion;
  latest: Transaction;
}

interface CachedSuggestions {
  date: IsoDate;
  found: FoundSuggestion[];
}

interface ScanInput {
  transactions: Transaction[];
  recurring: RecurringTransaction[];
  today: IsoDate;
  names: QueryNames;
}

function scan({ transactions, recurring, today, names }: ScanInput): FoundSuggestion[] {
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  return findSchedules({ transactions, schedules: recurring, today, dismissed: [], names }).map(
    (suggestion) => {
      const newest = required(suggestion.examples[0]?.id);
      return { suggestion, latest: required(byId.get(newest)) };
    },
  );
}

interface ScanAfreshInput {
  today: IsoDate;
  scope: SuggestionScope;
  recurring: RecurringTransaction[];
  names: QueryNames;
}

export class ScheduleSuggestions {
  public constructor(private readonly repository: Repository) {}

  public async list(today: IsoDate, scope: SuggestionScope): Promise<ScheduleSuggestion[]> {
    const [cached, dismissed, recurring, names] = await Promise.all([
      this.repository.settings.getSetting<CachedSuggestions>(`${SUGGESTIONS_CACHE_KEY}:${scope}`),
      this.dismissed(),
      this.repository.schedules.listRecurring(),
      readQueryNames(this.repository),
    ]);
    const found =
      cached?.date === today
        ? cached.found
        : await this.scanAfresh({ today, scope, recurring, names });
    const isCovered = (latest: Transaction) =>
      recurring.some((schedule) => isQueryTextMatch({ text: schedule.query, item: latest, names }));
    return found
      .filter(({ suggestion, latest }) => !dismissed.includes(suggestion.key) && !isCovered(latest))
      .map(({ suggestion }) => suggestion);
  }

  public async dismiss(key: string): Promise<void> {
    const dismissed = await this.dismissed();
    if (!dismissed.includes(key)) {
      await this.repository.settings.setSetting(DISMISSED_KEY, [...dismissed, key]);
    }
  }

  private async scanAfresh({ today, scope, recurring, names }: ScanAfreshInput) {
    const from = scope === 'recent' ? addDays(today, -RECENT_SUGGESTION_DAYS) : FIRST_DAY;
    const found = scan({
      transactions: await this.repository.transactions.scheduleCandidates(from, today),
      recurring,
      today,
      names,
    });
    await this.repository.settings.setSetting(`${SUGGESTIONS_CACHE_KEY}:${scope}`, {
      date: today,
      found,
    } satisfies CachedSuggestions);
    return found;
  }

  private async dismissed(): Promise<string[]> {
    return (await this.repository.settings.getSetting<string[]>(DISMISSED_KEY)) ?? [];
  }
}
