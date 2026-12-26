import type { InputHTMLAttributes, MouseEvent } from 'react';

const keepRightPressesFromFocus = (event: MouseEvent) => {
  if (event.button !== 0 || event.ctrlKey) {
    event.preventDefault();
  }
};

export function CategoryInput(properties: Readonly<InputHTMLAttributes<HTMLInputElement>>) {
  return <input {...properties} readOnly onMouseDown={keepRightPressesFromFocus} />;
}
