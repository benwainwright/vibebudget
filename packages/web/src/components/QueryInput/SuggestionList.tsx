import styles from './QueryInput.module.css';
import { theme } from 'antd';
import { popupStyle } from './shared-style.ts';
import { SuggestionItem } from './SuggestionItem.tsx';
import type { useQueryInput } from './useQueryInput.ts';

type SuggestionListProperties = Readonly<Pick<ReturnType<typeof useQueryInput>, 'listId' | 'choices' | 'accept'>>;

export function SuggestionList({ listId, choices, accept }: SuggestionListProperties) {
  const { token } = theme.useToken();
  return (
    <ul id={listId} role="listbox" aria-label="Suggestions" className={styles['querySuggestions']} style={popupStyle(token)}>
      {choices.suggestions.map((suggestion, index) => (
        <SuggestionItem
          key={`${suggestion.kind}-${suggestion.label}`}
          id={`${listId}-${String(index)}`}
          suggestion={suggestion}
          isActive={index === choices.activeIndex}
          onAccept={() => {
            accept(suggestion);
          }}
          onActivate={() => {
            choices.setActive(index);
          }}
        />
      ))}
    </ul>
  );
}
