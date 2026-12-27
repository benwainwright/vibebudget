import { PanelStatus } from '#src/components/domain/categories/PanelStatus.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { CoverForm } from './CoverForm/CoverForm.tsx';
import { useCoverPage } from './useCoverPage.ts';

export function CoverPage() {
  const { panel, error, fromBudget, isLoading, found, known } = useCoverPage();
  return (
    <SlideIn isWide {...panel} title={found ? `Cover ${found.line.name}` : 'Cover'}>
      {found ? (
        <CoverForm {...found} known={known} fromBudget={fromBudget} onClose={panel.onClose} />
      ) : (
        <PanelStatus error={error} missing={!isLoading} />
      )}
    </SlideIn>
  );
}
