import styles from './QueryInput.module.css';
import { Typography } from 'antd';
import { getProblemId } from './problem-id.ts';
import { QueryFrame } from './QueryFrame.tsx';
import { ReviewChanges } from './ReviewChanges.tsx';
import type { QueryInputProperties } from './types.ts';
import { useQueryInput } from './useQueryInput.ts';

export function QueryInput({ label = 'Search transactions', placeholder = label, isFinding = false, ...properties }: QueryInputProperties) {
  const query = useQueryInput(properties);
  const { listId, problem, canReview, searchNow } = query;
  return (
    <div className={styles['queryInput']}>
      <QueryFrame query={query} label={label} placeholder={placeholder} />
      {problem !== undefined && (
        <Typography.Text id={getProblemId(listId)} type="danger" style={{ fontSize: '0.75rem' }} role="alert">
          {problem}
        </Typography.Text>
      )}
      {canReview && <ReviewChanges isFinding={isFinding} onReview={searchNow} />}
    </div>
  );
}
