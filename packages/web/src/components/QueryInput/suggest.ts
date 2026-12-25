import {
  QUERY_FIELDS,
  type QueryField,
  valueFor,
  type RuleSetField,
  type QueryCompletion,
  quoteValue,
  operatorsFor,
  QUERY_OPERATORS,
  ORDER_FIELDS,
  RULE_SET_FIELDS,
} from '@budget/core';

export interface QuerySuggestion {
  kind: 'field' | 'operator' | 'keyword' | 'value';
  label: string;
  insert: string;
  detail?: string;
}

const MAX_SUGGESTIONS = 8;

const FIELDS = Object.keys(QUERY_FIELDS) as QueryField[];

const fieldSuggestions = (): QuerySuggestion[] =>
  FIELDS.map((field) => ({ kind: 'field', label: field, insert: `${field} `, detail: valueFor(QUERY_FIELDS, field).description }));

export type ValueField = QueryField | RuleSetField;

export const isDateField = (field: ValueField | undefined) =>
  field !== undefined && field in QUERY_FIELDS && QUERY_FIELDS[field as QueryField].kind === 'date';

const keyword = ({ label, detail, insert = `${label} ` }: { label: string; detail: string; insert?: string }): QuerySuggestion => ({
  kind: 'keyword',
  label,
  insert,
  detail,
});

export function suggest(completion: QueryCompletion, valuesFor: (field: ValueField) => readonly string[]): QuerySuggestion[] {
  const { expect, field, prefix } = completion;
  const typed = prefix.toLowerCase();
  if (expect === 'value' || expect === 'assigned') {
    const values = [...new Set(valuesFor(field as ValueField))].filter((value) => value.toLowerCase().includes(typed));
    values.sort((first, second) => Number(!first.toLowerCase().startsWith(typed)) - Number(!second.toLowerCase().startsWith(typed)));
    return values
      .filter((value) => value.toLowerCase() !== typed)
      .slice(0, MAX_SUGGESTIONS)
      .map((value) => {
        const written = (field === 'date' || field === 'month') && value.includes(' ') ? value : quoteValue(value);
        return { kind: 'value', label: value, insert: completion.inList ? written : `${written} ` };
      });
  }
  let all: QuerySuggestion[];
  switch (expect) {
    case 'term': {
      all = [
        ...fieldSuggestions(),
        keyword({ label: 'not', detail: 'Turns what follows around' }),
        keyword({ label: '(', detail: 'Groups clauses', insert: '(' }),
      ];
      break;
    }
    case 'operator': {
      all = operatorsFor(field as QueryField).map((operator) => ({
        kind: 'operator',
        label: operator,
        insert: operator === 'in' ? 'in [' : `${operator} `,
        detail: valueFor(QUERY_OPERATORS, operator),
      }));
      break;
    }
    case 'list': {
      all = [keyword({ label: '[', detail: 'Starts the list', insert: '[' })];
      break;
    }
    case 'list-next': {
      all = [
        keyword({ label: ',', detail: 'Another value', insert: ', ' }),
        keyword({ label: ']', detail: 'Ends the list', insert: '] ' }),
      ];
      break;
    }
    case 'next': {
      all = [
        keyword({ label: 'and', detail: 'Both must match' }),
        keyword({ label: 'or', detail: 'Either can match' }),
        ...(completion.open > 0 ? [keyword({ label: ')', detail: 'Closes the group', insert: ') ' })] : []),
        keyword({ label: 'order by', detail: 'Sorts what matches', insert: 'order by ' }),
        ...fieldSuggestions(),
      ];
      break;
    }
    case 'by': {
      all = [keyword({ label: 'by', detail: 'Then the field to order by' })];
      break;
    }
    case 'order-field': {
      all = ORDER_FIELDS.map((name) => ({ kind: 'field', label: name, insert: `${name} ` }));
      break;
    }
    case 'direction': {
      all = [
        keyword({ label: 'asc', detail: 'Smallest, earliest or A first' }),
        keyword({ label: 'desc', detail: 'Largest, latest or Z first' }),
      ];
      break;
    }
    case 'set': {
      all = [keyword({ label: 'set', detail: 'What the rule does to what matches' })];
      break;
    }
    case 'assign': {
      all = (Object.keys(RULE_SET_FIELDS) as RuleSetField[]).map((name) => ({
        kind: 'field',
        label: name,
        insert: `${name} `,
        detail: valueFor(RULE_SET_FIELDS, name),
      }));
      break;
    }
    case 'equals': {
      all = [{ kind: 'operator', label: '=', insert: '= ', detail: 'Sets it to' }];
      break;
    }
    case 'assign-next': {
      all = [
        keyword({ label: 'and', detail: 'Sets something else too' }),
        keyword({ label: 'where', detail: 'Then which transactions it applies to' }),
      ];
      break;
    }
    default: {
      all = [];
    }
  }
  return all.filter((item) => item.label.startsWith(typed) && item.label !== typed).slice(0, MAX_SUGGESTIONS);
}
