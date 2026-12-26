import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { Alert } from 'antd';
import { SimilarPayees } from '#src/pages/PayeesPage/SimilarPayees/SimilarPayees.tsx';
import type { PayeeList } from './usePayeeList.ts';

type DuplicatesProperties = Readonly<Pick<PayeeList, 'isChecking' | 'isClear' | 'similar' | 'setMerging'>>;

export function Duplicates({ isChecking, isClear, similar, setMerging }: DuplicatesProperties) {
  if (!isChecking) {
    return null;
  }
  const { data: groups = [], error } = similar;
  return (
    <>
      {error && <LoadFailed what="possible duplicates" />}
      {similar.isFetching && groups.length === 0 && <Alert type="info" showIcon={false} title="Checking for duplicates…" />}
      {groups.length > 0 && <SimilarPayees groups={groups} onMerge={setMerging} />}
      {isClear && <Alert type="success" title="No duplicates found." />}
    </>
  );
}
