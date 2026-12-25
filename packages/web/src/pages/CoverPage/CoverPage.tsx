import { PanelStatus } from '../../components/PanelStatus/PanelStatus.tsx';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { CoverForm } from './CoverForm/CoverForm.tsx';
import { useCoverPage } from './useCoverPage.ts';

export function CoverPage() {
  const { panel, error, fromBudget, isLoading, found, known } = useCoverPage();
  return (
    <SlideIn {...panel} title={found ? `Cover ${found.line.name}` : 'Cover'}>
      {found ? (
        <CoverForm {...found} known={known} fromBudget={fromBudget} onClose={panel.onClose} />
      ) : (
        <PanelStatus error={error} missing={!isLoading} />
      )}
    </SlideIn>
  );
}
