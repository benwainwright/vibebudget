import type { Account } from '@budget/core';
import type { Choice } from './category-choice.ts';

export interface ChoosingProperties {
  readonly value: string | null;
  readonly onChange: (categoryId: string | null) => void;
  readonly onSplit?: (() => void) | undefined;
  readonly transferAccounts?: readonly Account[] | undefined;
  readonly isRequired?: boolean | undefined;
  readonly isOwnOnly?: boolean | undefined;
  readonly first?: readonly Choice[] | undefined;
}

export interface CategorySelectProperties extends ChoosingProperties {
  readonly label: string;
  readonly description?: string | undefined;
  readonly optional?: boolean | undefined;
  readonly error?: string | undefined;
}
