import { theme } from 'antd';
import { textStyle } from '../shared-style.ts';
import type { QueryInputProperties } from '../types.ts';
import type { useQueryInput } from '../useQueryInput.ts';

interface QueryBoxProperties extends Required<Pick<QueryInputProperties, 'label' | 'placeholder'>> {
  readonly query: ReturnType<typeof useQueryInput>;
}

export function QueryBox({ query, label, placeholder }: QueryBoxProperties) {
  const { token } = theme.useToken();
  const { listId, text, problem, input, track, choices, type, onKeyDown } = query;
  return (
    <input
      ref={input}
      role="combobox"
      aria-label={label}
      aria-expanded={choices.isShowing}
      aria-controls={listId}
      aria-autocomplete="list"
      aria-activedescendant={choices.isShowing ? `${listId}-${String(choices.activeIndex)}` : undefined}
      aria-invalid={problem !== null}
      spellCheck={false}
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      onChange={type}
      onKeyDown={onKeyDown}
      onKeyUp={track}
      onClick={track}
      onScroll={track}
      onFocus={() => {
        choices.setFocused(true);
      }}
      onBlur={() => {
        choices.setFocused(false);
      }}
      className="query-box"
      style={{ ...textStyle(token), caretColor: token.colorText, fontFamily: token.fontFamilyCode }}
    />
  );
}
