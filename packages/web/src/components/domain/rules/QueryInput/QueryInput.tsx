import { hasText } from '@budget/core';
import styles from './QueryInput.module.css';
import { SearchOutlined } from '@ant-design/icons';
import { theme, Typography } from 'antd';
import { Highlight } from './Highlight.tsx';
import { problemId, QueryBox } from './QueryBox.tsx';
import { Suggestions } from './Suggestions.tsx';
import type { QueryInputProperties } from './types.ts';
import { useQueryInput } from './useQueryInput.ts';

export function QueryInput({
  label = 'Search transactions',
  placeholder = label,
  error,
  ...properties
}: QueryInputProperties) {
  const { token } = theme.useToken();
  const query = useQueryInput(properties);
  const { text, mirror, listId, choices, accept, completion } = query;
  const problem = query.problem ?? error;
  const border = hasText(problem) ? token.colorError : 'var(--edge)';
  return (
    <div className={styles['queryInput']}>
      <div
        className={styles['queryInput']}
        style={{
          border: `1px solid ${border}`,
          borderRadius: token.borderRadius,
          background: token.colorBgContainer,
          fontFamily: token.fontFamilyCode,
        }}
      >
        <SearchOutlined
          aria-hidden
          className={styles['queryIcon']}
          style={{ color: token.colorTextTertiary }}
        />
        <Highlight
          text={text}
          rule={properties.rule ?? false}
          mirror={mirror}
          isWrong={query.problem !== null}
        />
        <QueryBox
          query={query}
          problem={hasText(problem) ? problem : undefined}
          label={label}
          placeholder={placeholder}
        />
        <Suggestions listId={listId} choices={choices} accept={accept} completion={completion} />
      </div>
      {hasText(problem) && (
        <Typography.Text
          id={problemId(listId)}
          type="danger"
          style={{ fontSize: '0.75rem' }}
          role="alert"
        >
          {problem}
        </Typography.Text>
      )}
    </div>
  );
}
