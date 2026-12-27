import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import type { ChoosingProperties } from '#src/components/domain/categories/CategorySelect/types.ts';
import { CategorySheet } from './CategorySheet.tsx';

interface CategoryPanelProperties extends ChoosingProperties {
  readonly label: string;
  readonly open: boolean;
  readonly onClose: () => void;
}

export function CategoryPanel({ label, open, onClose, ...choosing }: CategoryPanelProperties) {
  return (
    <SlideIn
      open={open}
      onClose={onClose}
      title={label}
      bodyStyle={{ padding: 0, display: 'flex', flexDirection: 'column' }}
    >
      <CategorySheet {...choosing} />
    </SlideIn>
  );
}
