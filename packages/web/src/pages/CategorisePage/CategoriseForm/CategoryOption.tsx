import { PickerOption } from '#src/components/domain/categories/PickerOption.tsx';
import { LeftNote } from '#src/pages/CategorisePage/LeftNote.tsx';
import type { CategoryOptionDetails } from './category-options.ts';

interface CategoryOptionProperties {
  readonly option: CategoryOptionDetails;
  readonly onChoose: () => void;
}

export function CategoryOption({
  option: { name, available, needs, left, risk },
  onChoose,
}: CategoryOptionProperties) {
  return (
    <PickerOption
      action="Put it in"
      name={name}
      note={<LeftNote left={left} risk={risk} />}
      warn={left < 0 || Boolean(risk?.atRisk)}
      available={available}
      needs={needs}
      onChoose={onChoose}
    />
  );
}
