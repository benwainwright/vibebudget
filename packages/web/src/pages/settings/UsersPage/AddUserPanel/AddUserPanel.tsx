import { SlideIn } from '../../../../components/SlideIn/SlideIn.tsx';
import { AddUserForm } from '../AddUserForm/AddUserForm.tsx';
import type { useUsersPage } from '../useUsersPage.ts';

type AddUserPanelProperties = Readonly<Pick<ReturnType<typeof useUsersPage>, 'adding' | 'setAdding'>>;

export function AddUserPanel({ adding, setAdding }: AddUserPanelProperties) {
  return (
    <SlideIn
      open={adding}
      onClose={() => {
        setAdding(false);
      }}
      title="Add user"
    >
      <AddUserForm
        onDone={() => {
          setAdding(false);
        }}
      />
    </SlideIn>
  );
}
