import type { ExpectedPayment } from '@budget/core';

export interface Line {
  categoryId: string | null;
  amount: string;
}

export interface ChangeFormProperties {
  readonly payment: ExpectedPayment;
  readonly onDone: () => void;
}
