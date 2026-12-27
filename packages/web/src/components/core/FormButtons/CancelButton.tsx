import { Button } from 'antd';
import { useEntered } from '#src/components/core/SlideIn/useEntered.ts';

interface CancelButtonProperties {
  readonly entered: readonly unknown[];
  readonly onCancel: () => void;
}

export function CancelButton({ entered, onCancel }: CancelButtonProperties) {
  const { leave } = useEntered(entered);
  return (
    <Button
      onClick={() => {
        leave(onCancel);
      }}
    >
      Cancel
    </Button>
  );
}
