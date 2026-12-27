import { useState } from 'react';
import { KEEP } from './bulk-choices.ts';

export function useBulkFields() {
  const [category, setCategory] = useState<string | null>(KEEP);
  const [payee, setPayee] = useState('');
  const [tagsToAdd, setAddTags] = useState<string[]>([]);
  const [tagsToRemove, setRemoveTags] = useState<string[]>([]);
  return {
    category,
    setCategory,
    payee,
    setPayee,
    tagsToAdd,
    setAddTags,
    tagsToRemove,
    setRemoveTags,
  };
}
