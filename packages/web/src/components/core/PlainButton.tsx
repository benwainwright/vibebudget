import { hasText } from '@budget/core';
import type { ComponentProps } from 'react';

export function PlainButton({ className, ...properties }: Readonly<ComponentProps<'button'>>) {
  return (
    <button
      type="button"
      className={hasText(className) ? `plain-button ${className}` : 'plain-button'}
      {...properties}
    />
  );
}
