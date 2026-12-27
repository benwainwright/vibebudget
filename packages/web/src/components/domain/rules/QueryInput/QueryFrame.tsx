import styles from './QueryInput.module.css';
import { SearchOutlined } from '@ant-design/icons';
import { theme } from 'antd';
import { Highlight } from './Highlight.tsx';
import { QueryBox } from './QueryBox.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { QueryInputProperties } from './types.ts';
import type { useQueryInput } from './useQueryInput.ts';

interface QueryFrameProperties extends Required<Pick<QueryInputProperties, 'label' | 'placeholder'>> {
  readonly query: ReturnType<typeof useQueryInput>;
}

export function QueryFrame({ query, label, placeholder }: QueryFrameProperties) {
  const { token } = theme.useToken();
  const { text, mirror, listId, choices, accept, completion, problem, isSetting, isMistyped } = query;
  return (
    <div
      className={styles['queryInput']}
      style={{
        border: `1px solid ${problem === undefined ? 'var(--edge)' : token.colorError}`,
        borderRadius: token.borderRadius,
        background: token.colorBgContainer,
        fontFamily: token.fontFamilyCode,
      }}
    >
      <SearchOutlined aria-hidden className={styles['queryIcon']} style={{ color: token.colorTextTertiary }} />
      <Highlight text={text} rule={isSetting} mirror={mirror} isWrong={isMistyped} />
      <QueryBox query={query} problem={problem} label={label} placeholder={placeholder} />
      <Suggestions listId={listId} choices={choices} accept={accept} completion={completion} />
    </div>
  );
}
