import { useState } from 'react';
import { useSimilarPayees } from '#src/queries/use-queries.ts';

export function useDuplicates() {
  const [isChecking, setIsChecking] = useState(false);
  const [hasCheckFailed, setHasCheckFailed] = useState(false);
  const similar = useSimilarPayees(isChecking);
  const checkAgain = async () => {
    const { isError } = await similar.refetch();
    setHasCheckFailed(isError);
  };
  const check = () => {
    if (isChecking) {
      void checkAgain();
    } else {
      setIsChecking(true);
    }
  };
  const hasFailed = similar.isLoadingError || (hasCheckFailed && similar.isError);
  const isClear = similar.data?.length === 0 && !similar.isFetching && !hasFailed;
  return { isChecking, isClear, hasFailed, similar, check };
}
