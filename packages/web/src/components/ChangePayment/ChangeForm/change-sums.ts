import { required, sum, type Minor, type PaymentChangeInput } from '@budget/core';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import type { useChangeFields } from './useChangeFields.ts';

type ChangeFields = ReturnType<typeof useChangeFields>;

const sizeOf = (text: string) => {
  const parsed = parseMoneyInput(text);
  return parsed === null ? null : Math.abs(parsed);
};

export function changeSums({ amountText, lines, usual }: Pick<ChangeFields, 'amountText' | 'lines' | 'usual'>) {
  const isBlank = amountText.trim() === '';
  const size = isBlank ? null : sizeOf(amountText);
  const sizes = lines.map((line) => sizeOf(line.amount));
  const parts = sum(sizes.map((part) => part ?? 0));
  const isUsual = usual.amount !== null && size === Math.abs(usual.amount);
  const onTop = isUsual && parts > 0 ? size + parts : null;
  return { isBlank, size, sizes, rest: (size ?? 0) - parts, isSplit: lines.length > 0, onTop };
}

type ChangeSums = ReturnType<typeof changeSums>;

export function isChangeValid({ date, restTo, lines }: ChangeFields, { isBlank, size, sizes, rest, isSplit }: ChangeSums) {
  const isWhole = isBlank || Boolean(size);
  const isEveryPartSet = lines.every((line, index) => line.categoryId !== null && Boolean(sizes.at(index)));
  return date !== '' && isWhole && (!isSplit || (rest > 0 && restTo !== null && isEveryPartSet));
}

export function changeOf(fields: ChangeFields, { size, sizes, rest, isSplit }: ChangeSums): PaymentChangeInput | null {
  const { date, due, usual, sign, restTo, lines } = fields;
  const amount: Minor | null = size === null ? null : sign * size;
  if (!isSplit) {
    return date === due && amount === usual.amount ? null : { date, amount, splits: [] };
  }
  const parts = lines.map((line, index) => ({ categoryId: required(line.categoryId), amount: sign * required(sizes.at(index)) }));
  return { date, amount, splits: [{ categoryId: required(restTo), amount: sign * rest }, ...parts] };
}
