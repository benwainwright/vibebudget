import { GroupHeading } from '#src/components/domain/categories/GroupHeading.tsx';
import type { CategoryOptionDetails } from './category-options.ts';
import { CategoryOption } from './CategoryOption.tsx';

interface CategoryOptionsProperties {
  readonly options: readonly CategoryOptionDetails[];
  readonly onChoose: (option: CategoryOptionDetails) => void;
}

export function CategoryOptions({ options, onChoose }: CategoryOptionsProperties) {
  return (
    <div role="list" aria-label="Put it in" className="cover-sources">
      {options.map((option, index) => (
        <div key={option.id} role="listitem" data-testid={`option-${option.name}`}>
          <GroupHeading before={options[index - 1]?.group} group={option.group} />
          <CategoryOption
            option={option}
            onChoose={() => {
              onChoose(option);
            }}
          />
        </div>
      ))}
    </div>
  );
}
