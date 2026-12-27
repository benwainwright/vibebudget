import { Flex, Typography } from 'antd';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { LeavingPanel, NOTHING_TO_LOSE } from '#src/components/core/SlideIn/leaving.ts';
import { Panel } from './Panel.tsx';
import { useHasBeenOpen } from './useHasBeenOpen.ts';

interface LeaveQuestionProperties {
  readonly isAsking: boolean;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

export function LeaveQuestion({ isAsking, onStay, onLeave }: LeaveQuestionProperties) {
  const hasBeenOpen = useHasBeenOpen(isAsking);
  return (
    hasBeenOpen && (
      <Panel open={isAsking} title="Leave without saving?" onClose={onStay} short>
        <Flex vertical gap={16}>
          <Typography.Text>The changes you’ve made here will be lost.</Typography.Text>
          <LeavingPanel.Provider value={NOTHING_TO_LOSE}>
            <FormButtons save="Leave" isDanger entered={[]} onCancel={onStay} onSave={onLeave} />
          </LeavingPanel.Provider>
        </Flex>
      </Panel>
    )
  );
}
