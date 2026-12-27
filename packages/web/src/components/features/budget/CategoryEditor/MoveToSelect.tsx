import { required, type Category, type CategoryGroup } from '@budget/core';
import { sorted } from '#src/budget/arrange-budget.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { Field } from '#src/components/core/Field.tsx';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';

interface MoveToSelectProperties {
  readonly value: string | null;
  readonly onChange: (id: string | null) => void;
  readonly exclude: (category: Category) => boolean;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
}

export function MoveToSelect({
  value,
  onChange,
  exclude,
  groups,
  categories,
}: MoveToSelectProperties) {
  const options = sorted(groups)
    .map((group) => ({
      label: group.name,
      title: group.name,
      options: sorted(categories)
        .filter(
          (category) =>
            category.groupId === group.id && !exclude(category) && !isUnsaved(category.id),
        )
        .map((category) => ({ value: category.id, label: category.name })),
    }))
    .filter((group) => group.options.length > 0);
  return (
    <Field label="Move its transactions and money to">
      {(control) => (
        <ChoiceList
          {...control}
          placeholder="Nowhere: leave them uncategorised"
          size="small"
          options={options}
          value={value ?? undefined}
          onChange={(next: string | undefined) => {
            onChange(next ?? null);
          }}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          getPopupContainer={(node: HTMLElement) => required(node.parentElement)}
        />
      )}
    </Field>
  );
}
