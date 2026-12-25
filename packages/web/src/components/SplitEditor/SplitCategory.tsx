import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import type { Line, Properties } from './types.ts';
import type { useSplitEditor } from './useSplitEditor.ts';

interface SplitCategoryProperties
  extends Pick<ReturnType<typeof useSplitEditor>, 'change'>, Pick<Properties, 'groups' | 'categories' | 'transferAccounts'> {
  readonly index: number;
  readonly line: Line;
}

export function SplitCategory({ change, groups, categories, transferAccounts, index, line }: Readonly<SplitCategoryProperties>) {
  return (
    <div style={{ flex: 1, minWidth: 180 }}>
      <CategorySelect
        label={`Category ${String(index + 1)}`}
        hideLabel={false}
        value={line.choice}
        groups={groups}
        categories={categories}
        transferAccounts={transferAccounts}
        onChange={(choice) => {
          change(index, { choice });
        }}
      />
    </div>
  );
}
