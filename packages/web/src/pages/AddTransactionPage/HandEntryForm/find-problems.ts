import { CHOOSE_CATEGORY, ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import type { Minor } from '@budget/core';
import { isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { listPartProblems, type Part } from '#src/components/domain/transactions/SplitParts/parts.ts';

interface EntryInput {
  total: Minor | null;
  payee: string;
  choice: string | null;
  accountId: string | null;
  parts: readonly Part[];
}

export function findProblems({ total, payee, choice, accountId, parts }: EntryInput) {
  const isWhole = parts.length === 0;
  const isTransfer = isWhole && isTransferChoice(choice);
  return {
    whole: {
      amount: total === null ? ENTER_AMOUNT : undefined,
      payee: !isTransfer && payee.trim() === '' ? 'Who was it paid to?' : undefined,
      category: isWhole && choice === null ? CHOOSE_CATEGORY : undefined,
      account: accountId === null ? 'Choose an account' : undefined,
    },
    parts: listPartProblems({ parts, total }),
  };
}
