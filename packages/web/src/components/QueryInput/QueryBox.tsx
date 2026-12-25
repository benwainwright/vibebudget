import styles from './QueryInput.module.css';
import { theme } from 'antd';
import { textStyle } from './shared-style.ts';
import type { QueryInputProperties } from './types.ts';
import type { useQueryInput } from './useQueryInput.ts';

interface QueryBoxProperties extends Required<Pick<QueryInputProperties, 'label' | 'placeholder'>> {
  readonly query: ReturnType<typeof useQueryInput>;
}

const listAttributes = (listId: string, { isShowing, activeIndex }: ReturnType<typeof useQueryInput>['choices']) =>
  ({
    'aria-expanded': isShowing,
    'aria-controls': listId,
    'aria-autocomplete': 'list',
    'aria-activedescendant': isShowing ? `${listId}-${String(activeIndex)}` : undefined,
  }) as const;

export function QueryBox({ query, label, placeholder }: QueryBoxProperties) {
  const { token } = theme.useToken();
  const { listId, text, problem, input, track, choices, type, onKeyDown } = query;
  return (
    <input
      ref={input}
      role="combobox"
      aria-label={label}
      {...listAttributes(listId, choices)}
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
      className={styles['queryBox']}
      style={{ ...textStyle(token), caretColor: token.colorText, fontFamily: token.fontFamilyCode }}
    />
  );
}
