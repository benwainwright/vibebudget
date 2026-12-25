import type { CategoryOptionDetails } from '../category-options.ts';
import { CategoryOption } from '../CategoryOption/CategoryOption.tsx';

interface CategoryOptionsProperties {
  readonly options: readonly CategoryOptionDetails[];
  readonly onChoose: (option: CategoryOptionDetails) => void;
}

export function CategoryOptions({ options, onChoose }: CategoryOptionsProperties) {
  return (
    <div role="list" aria-label="Put it in" className="cover-sources">
      {options.map((option, index) => (
        <div key={option.id} role="listitem" data-testid={`option-${option.name}`}>
          {options[index - 1]?.group !== option.group && <div className="picker-group">{option.group}</div>}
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
