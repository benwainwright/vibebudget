import type { Minor } from '../money.ts';
import type { IsoDate } from '../month.ts';
import { LONGEST_MONTH_DAYS, PENCE_DIGITS, PENCE_PER_POUND } from '../units.ts';
import { lower, QUERY_FIELDS, type QueryField, type QueryToken } from './language.ts';
import type { QueryValue } from './nodes.ts';
import { ParseError } from './parse-error.ts';

/** Pounds and pence, written 12, 12.5 or £1,234.56, as minor units. */
function money(text: string): Minor | null {
  const match = /^£?(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number((match[1] as string).replaceAll(',', '')) * PENCE_PER_POUND + Number((match[2] ?? '0').padEnd(PENCE_DIGITS, '0'));
}

function isDate(text: string): text is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** What a clause compares against, checked against the field's kind. */
export function compareValue(field: QueryField, token: QueryToken): QueryValue {
  const fail = (message: string): never => {
    throw new ParseError(message, token.start, token.end);
  };
  const { value } = token;
  switch (QUERY_FIELDS[field].kind) {
    case 'money':
      return money(value) ?? fail(`Expected an amount for ${field}, like 12.50`);
    case 'date':
      return isDate(value) ? value : fail(`Expected a date for ${field}, like 2026-12-31 or last month`);
    case 'month':
      return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : fail(`Expected a month for ${field}, like 2026-12 or last month`);
    case 'day': {
      const day = /^\d{1,2}$/.test(value) ? Number(value) : 0;
      return day >= 1 && day <= LONGEST_MONTH_DAYS ? day : fail('Expected a day of the month, 1 to 31');
    }
    case 'direction':
      return ['in', 'out'].includes(lower(value)) ? lower(value) : fail('Expected in or out');
    case 'flag':
      return (
        ['yes', 'true'].includes(lower(value)) || (['no', 'false'].includes(lower(value)) ? false : fail(`Expected yes or no for ${field}`))
      );
    case 'text':
      return value;
  }
}
