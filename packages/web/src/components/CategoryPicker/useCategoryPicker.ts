import { useState, useId } from 'react';
import { useCategoryChoices, type Choice } from './useCategoryChoices.ts';
import { matching } from './matching.ts';
import { type CategoryPickerProperties } from './CategoryPicker.tsx';

export function useCategoryPicker({ value, onChange, income = false }: Pick<CategoryPickerProperties, 'value' | 'onChange' | 'income'>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const choices = useCategoryChoices(income);
  const chosen = choices.find((choice) => choice.id === value);
  const id = useId();
  const shown = matching(choices, search);
  const pick = (choice: Choice) => {
    onChange(choice.id);
    setOpen(false);
    setSearch('');
  };
  return { open, setOpen, search, setSearch, chosen, id, shown, pick };
}
