import { Muted } from '#src/components/Muted.tsx';

interface QuietTextProperties {
  readonly kind: 'memo' | 'note';
  readonly text: string;
}

export function QuietText({ kind, text }: QuietTextProperties) {
  return (
    text !== '' && (
      <span title={text} data-testid={kind}>
        <Muted>{text}</Muted>
      </span>
    )
  );
}
