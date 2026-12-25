import { SearchOutlined } from '@ant-design/icons';
import { theme, Typography } from 'antd';
import { Highlight } from './Highlight/Highlight.tsx';
import { QueryBox } from './QueryBox/QueryBox.tsx';
import './QueryInput.css';
import { Suggestions } from './Suggestions/Suggestions.tsx';
import type { QueryInputProperties } from './types.ts';
import { useQueryInput } from './useQueryInput.ts';

const EXAMPLE = 'Search, e.g. payee ~ tesco and amount > 20';

export function QueryInput({ label = 'Search transactions', placeholder = EXAMPLE, ...properties }: QueryInputProperties) {
  const { token } = theme.useToken();
  const query = useQueryInput(properties);
  const { text, problem, mirror, listId, choices, accept, completion } = query;
  const border = problem ? token.colorError : token.colorBorder;
  return (
    <div className="query-input">
      <div
        className="query-input"
        style={{
          border: `1px solid ${border}`,
          borderRadius: token.borderRadius,
          background: token.colorBgContainer,
          fontFamily: token.fontFamilyCode,
        }}
      >
        <SearchOutlined aria-hidden className="query-icon" style={{ color: token.colorTextTertiary }} />
        <Highlight text={text} rule={properties.rule ?? false} mirror={mirror} isWrong={problem !== null} />
        <QueryBox query={query} label={label} placeholder={placeholder} />
        <Suggestions listId={listId} choices={choices} accept={accept} completion={completion} />
      </div>
      {problem && (
        <Typography.Text type="danger" style={{ fontSize: 12 }} role="alert">
          {problem}
        </Typography.Text>
      )}
    </div>
  );
}
