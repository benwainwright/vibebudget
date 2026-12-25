import { hasText } from '@budget/core';
import type { ButtonHTMLAttributes } from 'react';

export function PlainButton({ className, ...properties }: Readonly<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return <button type="button" className={hasText(className) ? `plain-button ${className}` : 'plain-button'} {...properties} />;
}
