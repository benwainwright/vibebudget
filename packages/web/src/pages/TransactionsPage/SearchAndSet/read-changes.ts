import {
  bulkEditSchema,
  hasText,
  isSameText,
  parseRuleStatement,
  requirePresent,
  TRANSFER_PAYEE_FIXED,
  type Account,
  type BulkEditInput,
  type Category,
  type RuleStatement,
} from '@budget/core';
import { findTarget } from '#src/lib/rule-statements.ts';

export type Changes = Omit<BulkEditInput, 'ids'>;

export interface WantedChanges {
  readonly changes: Changes;
  readonly set: RuleStatement['set'];
  readonly where: string;
}

interface ReadChangesInput {
  readonly text: string;
  readonly categories: readonly Category[];
  readonly accounts: readonly Account[];
}

type Read<Value> = ({ ok: true } & Value) | { ok: false; message: string };

const NO_CATEGORY = 'none';

const changesSchema = bulkEditSchema.omit({ ids: true });

export const isClearingCategory = ({ category }: RuleStatement['set']) => category !== undefined && isSameText(category, NO_CATEGORY);

function readTarget(set: RuleStatement['set'], input: ReadChangesInput): Read<{ target: Changes }> {
  if (isClearingCategory(set)) {
    return { ok: true, target: { categoryId: null, transferAccountId: null } };
  }
  return set.category === undefined && set.transfer === undefined ? { ok: true, target: {} } : findTarget(set, input);
}

export function readChanges(input: ReadChangesInput): Read<{ wanted: WantedChanges }> {
  const parsed = parseRuleStatement(input.text);
  if (!parsed.ok) {
    return { ok: false, message: parsed.error.message };
  }
  const { set, where } = parsed.statement;
  if (hasText(set.transfer) && set.payee !== undefined) {
    return { ok: false, message: TRANSFER_PAYEE_FIXED };
  }
  const found = readTarget(set, input);
  if (!found.ok) {
    return found;
  }
  const { payee, memo } = set;
  const checked = changesSchema.safeParse({ ...found.target, payee, memo });
  return checked.success
    ? { ok: true, wanted: { changes: checked.data, set, where } }
    : { ok: false, message: requirePresent(checked.error.issues[0]).message };
}
