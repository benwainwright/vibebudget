import type { ButtonHTMLAttributes } from 'react';

export function PlainButton({ className, ...properties }: Readonly<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return <button type="button" className={className ? `plain-button ${className}` : 'plain-button'} {...properties} />;
}
