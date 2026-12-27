import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import styles from './QueryInput.module.css';

interface ReviewChangesProperties {
  readonly isFinding: boolean;
  readonly onReview: () => void;
}

export function ReviewChanges({ isFinding, onReview }: ReviewChangesProperties) {
  return (
    <div className={styles['reviewChanges']}>
      <ConnectedButton loading={isFinding} onClick={onReview}>
        Review changes
      </ConnectedButton>
    </div>
  );
}
