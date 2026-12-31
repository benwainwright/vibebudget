import { getValue, type TransactionColumn } from '@budget/core';
import { clsx } from 'clsx';
import styles from './TransactionTable.module.css';

const CLASSES: Record<TransactionColumn, string | undefined> = {
  date: styles['cDate'],
  account: styles['cAccount'],
  payee: styles['cPayee'],
  category: styles['cCat'],
  memo: styles['cMemo'],
  note: styles['cNote'],
  amount: clsx('num', styles['cAmt']),
  balance: clsx('num', styles['cBal']),
};

export const findCellClass = (column: TransactionColumn) => getValue(CLASSES, column);
