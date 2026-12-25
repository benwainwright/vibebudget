import { hasText } from '@budget/core';
import styles from './QueryInput.module.css';
import { theme, Typography } from 'antd';
import { useQueryColours } from '#src/components/QueryText/useQueryColours.ts';
import type { QuerySuggestion } from './types.ts';

interface SuggestionItemProperties {
  readonly id: string;
  readonly suggestion: QuerySuggestion;
  readonly isActive: boolean;
  readonly onAccept: () => void;
  readonly onActivate: () => void;
}

export function SuggestionItem({ id, suggestion, isActive, onAccept, onActivate }: SuggestionItemProperties) {
  const { token } = theme.useToken();
  const colours = useQueryColours();
  return (
    <li
      id={id}
      role="option"
      aria-selected={isActive}
      onMouseDown={(event) => {
        event.preventDefault();
        onAccept();
      }}
      onMouseEnter={onActivate}
      className={styles['querySuggestion']}
      style={{ borderRadius: token.borderRadiusSM, background: isActive ? token.controlItemBgActive : undefined }}
    >
      <span style={{ fontFamily: token.fontFamilyCode, color: colours[suggestion.kind] }}>{suggestion.label}</span>
      {hasText(suggestion.detail) && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }} ellipsis>
          {suggestion.detail}
        </Typography.Text>
      )}
    </li>
  );
}
