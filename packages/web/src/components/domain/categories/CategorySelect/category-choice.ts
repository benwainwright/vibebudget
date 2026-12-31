import { hasText, INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Account, type Minor } from '@budget/core';

export interface Choice {
  readonly id: string;
  readonly name: string;
  readonly group: string;
  readonly available: Minor | null;
  readonly needs: Minor;
}

const TRANSFER_PREFIX = `${TRANSFER_CATEGORY_ID}:`;

export function toChoice(categoryId: string | null, transferAccountId: string | null): string | null {
  return categoryId === TRANSFER_CATEGORY_ID && hasText(transferAccountId) ? `${TRANSFER_PREFIX}${transferAccountId}` : categoryId;
}

export function buildFromChoice(choice: string | null): { categoryId: string | null; transferAccountId: string | null } {
  return choice?.startsWith(TRANSFER_PREFIX) === true
    ? { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: choice.slice(TRANSFER_PREFIX.length) }
    : { categoryId: choice, transferAccountId: null };
}

export const isTransferChoice = (choice: string | null) => buildFromChoice(choice).categoryId === TRANSFER_CATEGORY_ID;

export const buildPlainChoice = ({ group = '', ...choice }: Pick<Choice, 'id' | 'name'> & Partial<Pick<Choice, 'group'>>): Choice => ({
  ...choice,
  group,
  available: null,
  needs: 0,
});

export const READY_TO_ASSIGN = buildPlainChoice({ id: INCOME_CATEGORY_ID, name: 'Ready to Assign' });

export const NONE_OPTION = '__none__';

export const NONE = buildPlainChoice({ id: NONE_OPTION, name: 'Uncategorised' });

export const SPLIT_OPTION = '__split__';

export const SPLIT = buildPlainChoice({ id: SPLIT_OPTION, name: 'Split across categories…', group: 'More' });

export const buildTransferChoice = ({ id, name }: Account): Choice =>
  buildPlainChoice({ id: `${TRANSFER_PREFIX}${id}`, name: `Transfer: ${name}`, group: 'Transfer to or from' });

interface ChoiceFollowers {
  readonly onChange: (categoryId: string | null) => void;
  readonly onSplit?: (() => void) | undefined;
}

export function followChoice(choice: string | undefined, { onChange, onSplit }: ChoiceFollowers) {
  if (choice === SPLIT_OPTION) {
    onSplit?.();
  } else {
    onChange(choice === undefined || choice === NONE_OPTION ? null : choice);
  }
}
