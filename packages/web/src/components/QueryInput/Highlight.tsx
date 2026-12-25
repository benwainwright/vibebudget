import { theme } from 'antd';
import type { RefObject } from 'react';
import { pieces } from '#src/components/QueryText/pieces.ts';
import { useQueryColours } from '#src/components/QueryText/useQueryColours.ts';
import { textStyle } from './shared-style.ts';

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
      style={{ ...textStyle(token), position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}
    >
      {pieces(text, rule).map((piece, index) => (
        <span
          key={index}
          data-role={piece.role}
          style={{
            color: colours[piece.role],
            textDecoration: isWrong && piece.role === 'error' ? `wavy underline ${token.colorError}` : undefined,
          }}
        >
          {piece.text}
        </span>
      ))}
    </div>
  );
}
