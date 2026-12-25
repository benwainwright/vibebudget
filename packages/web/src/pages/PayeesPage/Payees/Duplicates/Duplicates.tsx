import type { usePayeeList } from '../usePayeeList.ts';
import { Alert } from 'antd';
import { SimilarPayees } from '../../SimilarPayees/SimilarPayees.tsx';

interface DuplicatesProperties {
  readonly checking: ReturnType<typeof usePayeeList>['checking'];
  readonly similar: ReturnType<typeof usePayeeList>['similar'];
  readonly setMerging: ReturnType<typeof usePayeeList>['setMerging'];
}

export function Duplicates({ checking, similar, setMerging }: DuplicatesProperties) {
  return (
    <>
      {checking && similar.error && <Alert type="error" title={similar.error.message} />}
      {checking && similar.data && similar.data.length > 0 && <SimilarPayees groups={similar.data} onMerge={setMerging} />}
      {checking && similar.data?.length === 0 && !similar.isFetching && !similar.error && (
        <Alert type="success" title="No duplicates found." />
      )}
    </>
  );
}
