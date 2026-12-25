import { hasText } from '@budget/core';
import { CategoryChoices } from './CategoryChoices.tsx';

import { CategorySearch } from './CategorySearch.tsx';
import { PickerButton } from './PickerButton.tsx';

import { Typography } from 'antd';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';

import { useCategoryPicker } from './useCategoryPicker.ts';

export interface CategoryPickerProperties {
  readonly label: string;
  readonly value: string | null;
  readonly onChange: (categoryId: string) => void;
  readonly income?: boolean | undefined;
  readonly error?: string | undefined;
}

export function CategoryPicker({ label, value, onChange, income, error }: CategoryPickerProperties) {
  const { open, setOpen, search, setSearch, chosen, id, shown, pick } = useCategoryPicker({ value, onChange, income });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span id={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
      </span>
      <PickerButton id={id} setOpen={setOpen} chosen={chosen} error={error} />
      {hasText(error) && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {error}
        </Typography.Text>
      )}
      <SlideIn
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={label}
        bodyStyle={{ padding: 0, display: 'flex', flexDirection: 'column' }}
      >
        <CategorySearch search={search} setSearch={setSearch} />
        <CategoryChoices shown={shown} pick={pick} value={value} />
      </SlideIn>
    </div>
  );
}
