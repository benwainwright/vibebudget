import styles from './QueryInput.module.css';
import { theme } from 'antd';
import type { QueryInputProperties } from './types.ts';
import type { useQueryInput } from './useQueryInput.ts';

interface QueryBoxProperties extends Required<Pick<QueryInputProperties, 'label' | 'placeholder'>> {
  readonly problem: string | undefined;
  readonly query: ReturnType<typeof useQueryInput>;
}

export const problemId = (listId: string) => `${listId}-problem`;

const listAttributes = (
  listId: string,
  { isChosen, activeIndex }: ReturnType<typeof useQueryInput>['choices'],
) =>
  ({
    'aria-autocomplete': 'list',
    'aria-activedescendant': isChosen ? `${listId}-${String(activeIndex)}` : undefined,
  }) as const;

const showing = ({ track, choices }: ReturnType<typeof useQueryInput>) => ({
  onClick: () => {
    track();
    choices.restart();
  },
  onFocus: () => {
    choices.track(true);
  },
  onBlur: () => {
    choices.track(false);
  },
});

export function QueryBox({ query, label, placeholder, problem }: QueryBoxProperties) {
  const { token } = theme.useToken();
  const { listId, text, input, track, choices, type, onKeyDown } = query;
  return (
    <input
      ref={input}
      role="combobox"
      aria-label={label}
      aria-expanded={choices.isShowing}
      aria-controls={choices.isShowing ? listId : undefined}
      {...listAttributes(listId, choices)}
      aria-invalid={problem !== undefined}
      aria-describedby={problem === undefined ? undefined : problemId(listId)}
      spellCheck={false}
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      onChange={type}
      onKeyDown={onKeyDown}
      onKeyUp={track}
      onScroll={track}
      {...showing(query)}
      className={styles['queryBox']}
      style={{ caretColor: token.colorText, fontFamily: token.fontFamilyCode }}
    />
  );
}
