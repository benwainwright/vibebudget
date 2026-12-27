import { LeavingPanel } from '#src/components/core/SlideIn/leaving.ts';
import { useLeaving } from '#src/components/core/SlideIn/useLeaving.ts';
import { LeaveQuestion } from './LeaveQuestion.tsx';
import { Panel, type PanelProperties } from './Panel.tsx';
import { useHasBeenOpen } from './useHasBeenOpen.ts';

export function SlideIn(properties: PanelProperties) {
  const hasBeenOpen = useHasBeenOpen(properties.open);
  const { leaving, isAsking, stay, leaveAnyway } = useLeaving();
  return (
    hasBeenOpen && (
      <>
        <LeavingPanel.Provider value={leaving}>
          <Panel
            {...properties}
            onClose={() => {
              leaving.leave(properties.onClose);
            }}
          />
        </LeavingPanel.Provider>
        <LeaveQuestion isAsking={isAsking} onStay={stay} onLeave={leaveAnyway} />
      </>
    )
  );
}
