import styles from './QueryInput.module.css';
import { theme } from 'antd';
import type { RefObject } from 'react';
import { pieces } from '#src/components/domain/rules/QueryText/pieces.ts';
import { useQueryColours } from '#src/components/domain/rules/QueryText/useQueryColours.ts';

interface HighlightProperties {
  readonly text: string;
  readonly rule: boolean;
  readonly mirror: RefObject<HTMLDivElement | null>;
  readonly isWrong: boolean;
}

export function Highlight({ text, rule, mirror, isWrong }: HighlightProperties) {
  const { token } = theme.useToken();
  const colours = useQueryColours();
  return (
    <div
      ref={mirror}
      aria-hidden
      data-testid="query-highlight"
      className={styles['queryHighlight']}
    >
      {pieces(text, rule).map((piece, index) => (
        <span
          key={index}
          data-role={piece.role}
          style={{
            color: colours[piece.role],
            textDecoration:
              isWrong && piece.role === 'error' ? `wavy underline ${token.colorError}` : undefined,
          }}
        >
          {piece.text}
        </span>
      ))}
    </div>
  );
}
