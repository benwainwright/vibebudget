import type { ComponentProps } from 'react';

interface CutShortProperties extends Omit<ComponentProps<'span'>, 'title'> {
  readonly text: string;
}

export function CutShort({ text, children = text, ...rest }: Readonly<CutShortProperties>) {
  return (
    <span {...rest} title={text}>
      {children}
    </span>
  );
}
