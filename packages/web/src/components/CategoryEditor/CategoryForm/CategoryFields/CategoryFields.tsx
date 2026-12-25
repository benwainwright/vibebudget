import { TextField } from '../../../TextField/TextField.tsx';
import { SelectField } from '../../../SelectField/SelectField.tsx';
import { PotField } from '../../PotField/PotField.tsx';
import { SwitchField } from '../../../SwitchField/SwitchField.tsx';
import type { useCategoryForm } from '../useCategoryForm.ts';
import type { CategoryFormProperties } from '../CategoryForm.tsx';

type CategoryFieldsProperties = Readonly<
  Pick<
    ReturnType<typeof useCategoryForm>,
    'name' | 'setName' | 'groupId' | 'groups' | 'setGroupId' | 'potId' | 'setPotId' | 'hidden' | 'setHidden'
  > &
    Pick<CategoryFormProperties, 'category'>
>;

export function CategoryFields({
  name,
  setName,
  groupId,
  groups,
  setGroupId,
  potId,
  setPotId,
  hidden,
  setHidden,
  category,
}: CategoryFieldsProperties) {
  return (
    <>
      <TextField label="Name" value={name} onChange={setName} />
      <SelectField
        label="Group"
        value={groupId}
        options={groups.map((group) => ({ value: group.id, label: group.name }))}
        onChange={(next) => {
          setGroupId(next as string);
        }}
      />
      <PotField name={category.name} value={potId} groupPotId={groups.find((group) => group.id === groupId)?.potId} onChange={setPotId} />
      <SwitchField
        label="Hide from the budget"
        description="It keeps its money and history. Get it back from “Hidden categories” under the budget."
        checked={hidden}
        onChange={setHidden}
      />
    </>
  );
}
