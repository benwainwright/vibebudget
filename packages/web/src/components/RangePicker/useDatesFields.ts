import { useId } from 'react';

export const useDatesFields = () => ({ from: useId(), to: useId() });
