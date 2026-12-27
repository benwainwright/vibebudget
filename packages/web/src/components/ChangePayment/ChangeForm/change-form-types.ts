import type { ExpectedPayment } from '@budget/core';

export interface ChangeFormProperties {
  readonly payment: ExpectedPayment;
  readonly onDone: () => void;
}
