import { CutShort } from '#src/components/core/CutShort.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

interface QuietTextProperties {
  readonly kind: 'memo' | 'note';
  readonly text: string;
}

export function QuietText({ kind, text }: QuietTextProperties) {
  return (
    text !== '' && (
      <CutShort text={text} data-testid={kind}>
        <Muted>{text}</Muted>
      </CutShort>
    )
  );
}
