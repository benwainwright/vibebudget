import type { Minor } from '@budget/core';

export type LeftTone = 'danger' | 'warning' | 'success' | 'secondary';

export function getLeftTone(available: Minor, needs: Minor): LeftTone {
  if (available < 0) {
    return 'danger';
  }
  if (needs > 0) {
    return 'warning';
  }
  return available > 0 ? 'success' : 'secondary';
}
