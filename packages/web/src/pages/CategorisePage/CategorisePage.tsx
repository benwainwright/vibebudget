import { PanelStatus } from '#src/components/domain/categories/PanelStatus.tsx';
import { AllDone } from '#src/components/domain/categories/AllDone/AllDone.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { CategoriseForm } from './CategoriseForm/CategoriseForm.tsx';
import { useCategorisePage } from './useCategorisePage.ts';

export function CategorisePage() {
  const { panel, error, ready, list, item } = useCategorisePage();
  return (
    <SlideIn isWide {...panel} title={item ? `Categorise ${item.payee}` : 'Categorise'}>
      {!ready && <PanelStatus error={error} />}
      {ready && !item && <AllDone onClose={panel.onClose}>Every transaction has a category.</AllDone>}
      {ready && item && <CategoriseForm {...ready} list={list} item={item} onClose={panel.onClose} />}
    </SlideIn>
  );
}
