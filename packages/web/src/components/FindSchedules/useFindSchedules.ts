import { useState } from 'react';
import { useScheduleSuggestions } from '../../queries/use-queries.ts';

export function useFindSchedules() {
  const [open, setOpen] = useState(true);
  const suggestions = useScheduleSuggestions('all');
  return { open, setOpen, suggestions };
}
