import type { QueryField, RuleSetField } from '@budget/core';

export interface QuerySuggestion {
  kind: 'field' | 'operator' | 'keyword' | 'value';
  label: string;
  insert: string;
  detail?: string;
}

export type ValueField = QueryField | RuleSetField;

export type ValuesFor = (field: ValueField) => readonly string[];

export const MAX_SUGGESTIONS = 8;

export interface QueryInputProperties {
  readonly value: string;
  readonly onSearch?: (query: string) => void;
  readonly onSet?: (statement: string) => void;
  readonly isFinding?: boolean;
  readonly onChange?: (text: string) => void;
  readonly listValues: ValuesFor;
  readonly label?: string;
  readonly placeholder?: string;
  readonly rule?: boolean;
  readonly error?: string | undefined;
}
