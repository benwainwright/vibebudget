import { pieces } from './pieces.ts';
import { useQueryText } from './useQueryText.ts';

interface QueryTextProperties {
  readonly query: string;
  readonly rule?: boolean;
}

export function QueryText({ query, rule = false }: QueryTextProperties) {
  const { colours, token } = useQueryText();
  return (
    <code
      style={{
        fontFamily: token.fontFamilyCode,
        fontSize: '0.75rem',
        whiteSpace: 'pre-wrap',
        background: 'none',
      }}
    >
      {pieces(query, rule).map((piece, index) => (
        <span key={index} data-role={piece.role} style={{ color: colours[piece.role] }}>
          {piece.text}
        </span>
      ))}
    </code>
  );
}
