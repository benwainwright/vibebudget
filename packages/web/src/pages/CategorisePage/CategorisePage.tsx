import { PanelStatus } from '#src/components/domain/categories/PanelStatus.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { AllCategorised } from './AllCategorised.tsx';
import { CategoriseForm } from './CategoriseForm/CategoriseForm.tsx';
import { useCategorisePage } from './useCategorisePage.ts';

export function CategorisePage() {
  const { panel, error, ready, list, item } = useCategorisePage();
  return (
    <SlideIn isWide {...panel} title={item ? `Categorise ${item.payee}` : 'Categorise'}>
      {!ready && <PanelStatus error={error} />}
      {ready && !item && <AllCategorised onClose={panel.onClose} />}
      {ready && item && (
        <CategoriseForm {...ready} list={list} item={item} onClose={panel.onClose} />
      )}
    </SlideIn>
  );
}
