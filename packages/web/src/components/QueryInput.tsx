import {
  completeQuery,
  highlightQuery,
  operatorsFor,
  parseQuery,
  QUERY_FIELDS,
  QUERY_OPERATORS,
  quoteValue,
  type QueryCompletion,
  type QueryField,
  type QueryRole,
} from '@budget/core';
import { SearchOutlined } from '@ant-design/icons';
import { theme, Typography } from 'antd';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

export interface QuerySuggestion {
  kind: 'field' | 'operator' | 'keyword' | 'value';
  /** What the list shows. */
  label: string;
  /** What goes in the query. */
  insert: string;
  detail?: string;
}

const MAX_SUGGESTIONS = 8;
const FIELDS = Object.keys(QUERY_FIELDS) as QueryField[];

const fieldSuggestions = (): QuerySuggestion[] =>
  FIELDS.map((field) => ({ kind: 'field', label: field, insert: `${field} `, detail: QUERY_FIELDS[field].description }));

/**
 * What can go at the cursor, given what's typed so far: fields, NOT and a
 * bracket to start a clause; the field's operators after it; the field's own
 * values after an operator; and AND, OR or a closing bracket after a clause.
 */
export function suggest(completion: QueryCompletion, valuesFor: (field: QueryField) => readonly string[]): QuerySuggestion[] {
  const { expect, field, prefix } = completion;
  let all: QuerySuggestion[];
  if (expect === 'term') {
    all = [
      ...fieldSuggestions(),
      { kind: 'keyword', label: 'not', insert: 'not ', detail: 'Turns what follows around' },
      { kind: 'keyword', label: '(', insert: '(', detail: 'Groups clauses' },
    ];
  } else if (expect === 'operator') {
    all = operatorsFor(field as QueryField).map((operator) => ({
      kind: 'operator',
      label: operator,
      insert: `${operator} `,
      detail: QUERY_OPERATORS[operator],
    }));
  } else if (expect === 'value') {
    // Starting with what's typed first, then containing it.
    const typed = prefix.toLowerCase();
    const values = [...new Set(valuesFor(field as QueryField))].filter((value) => value.toLowerCase().includes(typed));
    values.sort((a, b) => Number(!a.toLowerCase().startsWith(typed)) - Number(!b.toLowerCase().startsWith(typed)));
    return values
      .filter((value) => value.toLowerCase() !== typed)
      .slice(0, MAX_SUGGESTIONS)
      .map((value) => ({ kind: 'value', label: value, insert: `${quoteValue(value)} ` }));
  } else {
    all = [
      { kind: 'keyword', label: 'and', insert: 'and ', detail: 'Both must match' },
      { kind: 'keyword', label: 'or', insert: 'or ', detail: 'Either can match' },
      ...(completion.open > 0 ? [{ kind: 'keyword' as const, label: ')', insert: ') ', detail: 'Closes the group' }] : []),
      ...fieldSuggestions(),
    ];
  }
  const typed = prefix.toLowerCase();
  return all.filter((item) => item.label.startsWith(typed) && item.label !== typed).slice(0, MAX_SUGGESTIONS);
}

interface Props {
  /** The query last searched for, or to start with. */
  value: string;
  /** Called with a query that reads correctly, as you pause typing or press Enter. */
  onSearch?: (query: string) => void;
  /** Called with what's typed as it changes, for a form that saves a query. */
  onChange?: (text: string) => void;
  /** The values a field has, to suggest after its operator. */
  valuesFor: (field: QueryField) => readonly string[];
  label?: string;
  placeholder?: string;
}

/** The colour of each part of a query. */
function useQueryColours(): Record<QueryRole, string> {
  const { token } = theme.useToken();
  return {
    keyword: token.purple6,
    field: token.colorPrimary,
    operator: token.orange6,
    value: token.green7,
    text: token.colorText,
    bracket: token.colorTextSecondary,
    error: token.colorError,
  };
}

/** A query split into its parts, each with what it is. */
function pieces(text: string): { text: string; role: QueryRole }[] {
  const parts: { text: string; role: QueryRole }[] = [];
  let at = 0;
  for (const part of highlightQuery(text)) {
    if (part.start > at) parts.push({ text: text.slice(at, part.start), role: 'text' });
    parts.push({ text: text.slice(part.start, part.end), role: part.role });
    at = part.end;
  }
  return parts;
}

/** A query shown, coloured as the search box colours it, such as a rule's in a list. */
export function QueryText({ query }: { query: string }) {
  const colours = useQueryColours();
  const { token } = theme.useToken();
  return (
    <code style={{ fontFamily: token.fontFamilyCode, fontSize: 12, whiteSpace: 'pre-wrap', background: 'none' }}>
      {pieces(query).map((piece, index) => (
        <span key={index} data-role={piece.role} style={{ color: colours[piece.role] }}>
          {piece.text}
        </span>
      ))}
    </code>
  );
}

const PAUSE_MS = 400;

/** A search box for the query language, coloured as you type, with suggestions for what can come next. */
export function QueryInput({
  value,
  onSearch,
  onChange = () => undefined,
  valuesFor,
  label = 'Search transactions',
  placeholder = 'Search, e.g. payee ~ tesco and amount > 20',
}: Props) {
  const { token } = theme.useToken();
  const colours = useQueryColours();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [text, setTyped] = useState(value);
  const setText = (next: string) => {
    setTyped(next);
    onChange(next);
  };
  const [cursor, setCursor] = useState(value.length);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  // Where to put the cursor once a suggestion is in.
  const [moveTo, setMoveTo] = useState<number | null>(null);

  const parsed = parseQuery(text);
  const completion = completeQuery(text, cursor);
  const suggestions = focused && !dismissed ? suggest(completion, valuesFor) : [];
  const showing = suggestions.length > 0;

  const [paused, setPaused] = useState(true);
  // A search set from elsewhere, such as going back, replaces what's typed.
  const [searched, setSearched] = useState(value);
  if (value !== searched) {
    setSearched(value);
    if (value !== text.trim()) setTyped(value);
  }

  // Searches once you pause, if the query reads correctly; otherwise says what's wrong.
  useEffect(() => {
    const timer = setTimeout(() => {
      setPaused(true);
      if (parsed.ok && text.trim() !== value) onSearch?.(text.trim());
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, parsed.ok, value, onSearch]);
  const problem = !parsed.ok && paused ? parsed.error.message : null;

  useLayoutEffect(() => {
    if (moveTo === null || !input.current) return;
    input.current.setSelectionRange(moveTo, moveTo);
    setMoveTo(null);
  }, [moveTo]);

  const track = () => {
    const box = input.current as HTMLInputElement;
    setCursor(box.selectionStart as number);
    (mirror.current as HTMLDivElement).scrollLeft = box.scrollLeft;
  };

  const accept = (suggestion: QuerySuggestion) => {
    const next = text.slice(0, completion.from) + suggestion.insert + text.slice(completion.to).trimStart();
    const at = completion.from + suggestion.insert.length;
    setText(next);
    setCursor(at);
    setMoveTo(at);
    setActive(0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (showing && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + step + suggestions.length) % suggestions.length);
    } else if (showing && (event.key === 'Enter' || event.key === 'Tab')) {
      event.preventDefault();
      accept(suggestions[Math.min(active, suggestions.length - 1)] as QuerySuggestion);
    } else if (event.key === 'Escape') {
      setDismissed(true);
    } else if (event.key === 'Enter' && parsed.ok) {
      onSearch?.(text.trim());
    }
  };

  const shared = {
    font: 'inherit',
    fontSize: token.fontSize,
    letterSpacing: 'normal',
    padding: `4px 11px 4px 32px`,
    whiteSpace: 'pre' as const,
  };
  const listId = `${id}-suggestions`;
  const activeIndex = Math.min(active, suggestions.length - 1);

  return (
    <div style={{ position: 'relative' }}>
      <div
        style={{
          position: 'relative',
          border: `1px solid ${problem ? token.colorError : token.colorBorder}`,
          borderRadius: token.borderRadius,
          background: token.colorBgContainer,
          fontFamily: token.fontFamilyCode,
        }}
      >
        <SearchOutlined
          aria-hidden
          style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: token.colorTextTertiary }}
        />
        <div
          ref={mirror}
          aria-hidden
          data-testid="query-highlight"
          style={{ ...shared, position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', lineHeight: '22px' }}
        >
          {pieces(text).map((piece, index) => (
            <span
              key={index}
              data-role={piece.role}
              style={{
                color: colours[piece.role],
                textDecoration: piece.role === 'error' && problem ? `wavy underline ${token.colorError}` : undefined,
              }}
            >
              {piece.text}
            </span>
          ))}
        </div>
        <input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-expanded={showing}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showing ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={problem !== null}
          spellCheck={false}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setPaused(false);
            setCursor(event.target.selectionStart as number);
            setDismissed(false);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          onKeyUp={track}
          onClick={track}
          onScroll={track}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            ...shared,
            position: 'relative',
            width: '100%',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'transparent',
            caretColor: token.colorText,
            lineHeight: '22px',
            fontFamily: token.fontFamilyCode,
          }}
        />
        {showing && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Suggestions"
            style={{
              position: 'absolute',
              zIndex: 1050,
              top: '100%',
              left: 0,
              marginTop: 4,
              padding: 4,
              listStyle: 'none',
              minWidth: 280,
              maxWidth: '100%',
              background: token.colorBgElevated,
              borderRadius: token.borderRadiusLG,
              boxShadow: token.boxShadowSecondary,
            }}
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.kind}-${suggestion.label}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                // Before the input loses focus.
                onMouseDown={(event) => {
                  event.preventDefault();
                  accept(suggestion);
                }}
                onMouseEnter={() => setActive(index)}
                style={{
                  display: 'flex',
                  gap: 12,
                  justifyContent: 'space-between',
                  padding: '4px 8px',
                  borderRadius: token.borderRadiusSM,
                  cursor: 'pointer',
                  background: index === activeIndex ? token.controlItemBgActive : undefined,
                }}
              >
                <span style={{ fontFamily: token.fontFamilyCode, color: colours[suggestion.kind === 'value' ? 'value' : suggestion.kind] }}>
                  {suggestion.label}
                </span>
                {suggestion.detail && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                    {suggestion.detail}
                  </Typography.Text>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {problem && (
        <Typography.Text type="danger" style={{ fontSize: 12 }} role="alert">
          {problem}
        </Typography.Text>
      )}
    </div>
  );
}
