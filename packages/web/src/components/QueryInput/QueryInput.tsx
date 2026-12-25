import { type ValueField, isDateField, suggest, type QuerySuggestion } from './suggest.ts';
import { GRAMMARS, useQueryColours, pieces } from '../QueryText/QueryText.tsx';
import { theme, Typography } from 'antd';
import { useId, useRef, useState, useEffect, useLayoutEffect, type KeyboardEvent } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { DatePanel } from '../DatePanel/DatePanel.tsx';

interface Properties {
  value: string;
  onSearch?: (query: string) => void;
  onChange?: (text: string) => void;
  valuesFor: (field: ValueField) => readonly string[];
  label?: string;
  placeholder?: string;
  rule?: boolean;
}

const PAUSE_MS = 400;

export function QueryInput({
  value,
  onSearch,
  onChange = () => undefined,
  valuesFor,
  label = 'Search transactions',
  placeholder = 'Search, e.g. payee ~ tesco and amount > 20',
  rule = false,
}: Properties) {
  const grammar = GRAMMARS[rule ? 'rule' : 'search'];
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
  const [moveTo, setMoveTo] = useState<number | null>(null);

  const parsed = grammar.parse(text);
  const completion = grammar.complete(text, cursor);
  const isOpen = focused && !dismissed;
  const isPicking = isOpen && (completion.expect === 'value' || completion.expect === 'assigned') && isDateField(completion.field);
  const suggestions = isOpen ? suggest(completion, valuesFor) : [];
  const isShowing = suggestions.length > 0;

  const [paused, setPaused] = useState(true);
  const [searched, setSearched] = useState(value);
  if (value !== searched) {
    setSearched(value);
    if (value !== text.trim()) setTyped(value);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setPaused(true);
      if (parsed.ok && text.trim() !== value) onSearch?.(text.trim());
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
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
    const isJoined = completion.from === 0 || /[\s([]/.test(text[completion.from - 1] as string) || /^[,\])]/.test(suggestion.insert);
    const insert = isJoined ? suggestion.insert : ` ${suggestion.insert}`;
    const next = text.slice(0, completion.from) + insert + text.slice(completion.to).trimStart();
    const at = completion.from + insert.length;
    setText(next);
    setCursor(at);
    setMoveTo(at);
    setActive(0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isShowing && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + step + suggestions.length) % suggestions.length);
    } else if (isShowing && event.key === 'Tab') {
      event.preventDefault();
      accept(suggestions[Math.min(active, suggestions.length - 1)] as QuerySuggestion);
    } else if (event.key === 'Escape') {
      if (isShowing || isPicking) event.stopPropagation();
      setDismissed(true);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      setDismissed(true);
      setPaused(true);
      if (parsed.ok) onSearch?.(text.trim());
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
          {pieces(text, rule).map((piece, index) => (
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
          aria-expanded={isShowing}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={isShowing ? `${listId}-${String(activeIndex)}` : undefined}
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
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
          }}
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
        {(isPicking || isShowing) && (
          <div
            style={{
              position: 'absolute',
              zIndex: 1050,
              top: '100%',
              left: 0,
              marginTop: 4,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 4,
              alignItems: 'flex-start',
            }}
          >
            {isShowing && (
              <ul
                id={listId}
                role="listbox"
                aria-label="Suggestions"
                style={{
                  margin: 0,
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
                    id={`${listId}-${String(index)}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      accept(suggestion);
                    }}
                    onMouseEnter={() => {
                      setActive(index);
                    }}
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
                    <span
                      style={{ fontFamily: token.fontFamilyCode, color: colours[suggestion.kind === 'value' ? 'value' : suggestion.kind] }}
                    >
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
            {isPicking && (
              <div
                style={{
                  padding: 4,
                  background: token.colorBgElevated,
                  borderRadius: token.borderRadiusLG,
                  boxShadow: token.boxShadowSecondary,
                  fontFamily: token.fontFamily,
                }}
              >
                <DatePanel
                  typed={completion.prefix}
                  onPick={(date) => {
                    accept({ kind: 'value', label: date, insert: completion.inList ? date : `${date} ` });
                  }}
                />
              </div>
            )}
          </div>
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
