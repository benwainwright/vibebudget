import { CHANGE_KEY_HEADER } from '@budget/core';

export const sendOnce = () => ({ headers: { [CHANGE_KEY_HEADER]: crypto.randomUUID() } });
