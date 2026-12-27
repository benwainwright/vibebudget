import { PanelStatus } from '#src/components/domain/categories/PanelStatus.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { MoveForm } from './MoveForm/MoveForm.tsx';
import { useMovePage } from './useMovePage.ts';

export function MovePage() {
  const { panel, error, isLoading, found, isGiven, give } = useMovePage();
  return (
    <SlideIn isWide {...panel} title={found ? `Move money from ${found.line.name}` : 'Move money'}>
      {found ? (
        <MoveForm {...found} given={isGiven} onGiven={give} />
      ) : (
        <PanelStatus error={error} missing={!isLoading} />
      )}
    </SlideIn>
  );
}
