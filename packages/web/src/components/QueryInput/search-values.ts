import type { ValueField } from './suggest.ts';
import { type Account, type Transaction, inTextOrder, RELATIVE_DATES, toIsoDate } from '@budget/core';

export function searchValues(
  field: ValueField,
  data: {
    payees?: { name: string; tags?: string[] }[] | undefined;
    categories?: { name: string }[] | undefined;
    accounts?: Account[] | undefined;
    tags?: { tag: string }[] | undefined;
    schedules?: { name: string }[] | undefined;
    rows: readonly Transaction[];
  },
): string[] {
  const categories = (data.categories ?? []).map((category) => category.name);
  const accounts = (data.accounts ?? []).map((account) => account.name);
  switch (field) {
    case 'payee':
    case 'text': {
      return (data.payees ?? []).map((payee) => payee.name);
    }
    case 'memo': {
      return data.rows.map((row) => row.memo).filter(Boolean);
    }
    case 'note': {
      return data.rows.map((row) => row.note).filter(Boolean);
    }
    case 'category': {
      return ['none', 'Ready to Assign', 'Transfer', 'Split', ...categories];
    }
    case 'account': {
      return accounts;
    }
    case 'transfer': {
      return (data.accounts ?? []).filter((account) => !account.closed).map((account) => account.name);
    }
    case 'schedule': {
      return ['none', ...(data.schedules ?? []).map((schedule) => schedule.name)];
    }
    case 'tag': {
      return (data.tags ?? []).map((tag) => tag.tag);
    }
    case 'payee.tag': {
      return [...new Set((data.payees ?? []).flatMap((payee) => payee.tags ?? []))].toSorted(inTextOrder);
    }
    case 'direction': {
      return ['in', 'out'];
    }
    case 'settled':
    case 'split': {
      return ['yes', 'no'];
    }
    case 'date': {
      return [...RELATIVE_DATES];
    }
    case 'month': {
      return ['this month', 'last month', 'next month', toIsoDate(new Date()).slice(0, 7)];
    }
    default: {
      return [];
    }
  }
}
