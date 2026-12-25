import { useState } from 'react';
import { useSimilarPayees } from '../../../queries/use-queries.ts';

export function useDuplicates() {
  const [isChecking, setIsChecking] = useState(false);
  const similar = useSimilarPayees(isChecking);
  const check = () => {
    if (isChecking) {
      void similar.refetch();
    } else {
      setIsChecking(true);
    }
  };
  const isClear = similar.data?.length === 0 && !similar.isFetching && !similar.error;
  return { isChecking, isClear, similar, check };
}
