import { TextField } from '#src/components/TextField.tsx';
import { SelectField } from '#src/components/SelectField.tsx';
import { PotField } from '#src/components/CategoryEditor/PotField.tsx';
import { SwitchField } from '#src/components/SwitchField.tsx';
import type { useCategoryForm } from './useCategoryForm.ts';
import type { CategoryFormProperties } from './CategoryForm.tsx';

interface CategoryFieldsProperties extends Pick<CategoryFormProperties, 'category'> {
  readonly fields: Omit<ReturnType<typeof useCategoryForm>, 'save'>;
}

export function CategoryFields({ fields, category }: CategoryFieldsProperties) {
  const { name, setName, groupId, groups, setGroupId, potId, setPotId, hidden, setHidden } = fields;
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
