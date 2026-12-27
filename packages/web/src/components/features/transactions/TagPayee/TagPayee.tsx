import { Typography } from 'antd';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { PayeeTags } from '#src/components/domain/payees/PayeeTags/PayeeTags.tsx';
import { useTagPayee } from './useTagPayee.ts';

interface TagPayeeProperties {
  readonly name: string | null;
  readonly onClose: () => void;
}

export function TagPayee({ name, onClose }: TagPayeeProperties) {
  const { payee, known } = useTagPayee(name);
  return (
    <SlideIn open={payee !== undefined} onClose={onClose} title={payee ? `Tag ${payee.name}` : ''}>
      {payee && (
        <>
          <Typography.Paragraph>
            Press Enter or comma after each tag. They’re for {payee.name}, so they count for all its transactions.
          </Typography.Paragraph>
          <PayeeTags payee={payee} known={known} autoFocus isBoxed />
        </>
      )}
    </SlideIn>
  );
}
