import { useState } from 'react';

export function useOverduePayment() {
  const [open, setOpen] = useState(false);
  return { open, setOpen };
}
