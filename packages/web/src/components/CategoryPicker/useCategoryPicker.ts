import { useState, useId } from 'react';
import { useCategoryChoices, type Choice } from './useCategoryChoices.ts';
import { type CategoryPickerProperties } from './CategoryPicker.tsx';

export function useCategoryPicker({ value, onChange, income = false }: Pick<CategoryPickerProperties, 'value' | 'onChange' | 'income'>) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const choices = useCategoryChoices(income);
  const chosen = choices.find((choice) => choice.id === value);
  const id = useId();
  const typed = search.trim().toLowerCase();
  const shown = choices.filter(
    (choice) => !typed || choice.name.toLowerCase().includes(typed) || choice.group.toLowerCase().includes(typed),
  );
  const pick = (choice: Choice) => {
    onChange(choice.id);
    setOpen(false);
    setSearch('');
  };
  return { open, setOpen, search, setSearch, chosen, id, shown, pick };
}
