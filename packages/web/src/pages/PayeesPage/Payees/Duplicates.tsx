import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Notice } from '#src/components/core/Notice.tsx';
import { SimilarPayees } from '#src/pages/PayeesPage/SimilarPayees/SimilarPayees.tsx';
import type { PayeeList } from './usePayeeList.ts';

type DuplicatesProperties = Readonly<
  Pick<PayeeList, 'isChecking' | 'isClear' | 'similar' | 'setMerging'>
>;

export function Duplicates({ isChecking, isClear, similar, setMerging }: DuplicatesProperties) {
  if (!isChecking) {
    return null;
  }
  const { data: groups = [], error } = similar;
  return (
    <>
      {error && <LoadFailed what="possible duplicates" />}
      {similar.isFetching && groups.length === 0 && (
        <Notice kind="news" type="info" showIcon={false} title="Checking for duplicates…" />
      )}
      {groups.length > 0 && <SimilarPayees groups={groups} onMerge={setMerging} />}
      {isClear && <Notice kind="news" type="success" title="No duplicates found." />}
    </>
  );
}
