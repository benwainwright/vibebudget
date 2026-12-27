import { useState } from 'react';

export function useChangePayment() {
  const [open, setOpen] = useState(false);
  return { open, setOpen };
}
