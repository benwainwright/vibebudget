import styles from './QueryInput.module.css';
import { theme } from 'antd';
import { DatePanel } from '#src/components/DatePanel/DatePanel.tsx';
import { popupStyle } from './shared-style.ts';
import { SuggestionList } from './SuggestionList.tsx';
import type { useQueryInput } from './useQueryInput.ts';

type SuggestionsProperties = Readonly<Pick<ReturnType<typeof useQueryInput>, 'listId' | 'choices' | 'accept' | 'completion'>>;

export function Suggestions({ listId, choices, accept, completion }: SuggestionsProperties) {
  const { token } = theme.useToken();
  if (!choices.isPicking && !choices.isShowing) {
    return null;
  }
  return (
    <div className={styles['queryPopups']}>
      {choices.isShowing && <SuggestionList listId={listId} choices={choices} accept={accept} />}
      {choices.isPicking && (
        <div style={{ ...popupStyle(token), fontFamily: token.fontFamily }}>
          <DatePanel
            typed={completion.prefix}
            onPick={(date) => {
              accept({ kind: 'value', label: date, insert: completion.inList === true ? date : `${date} ` });
            }}
          />
        </div>
      )}
    </div>
  );
}
