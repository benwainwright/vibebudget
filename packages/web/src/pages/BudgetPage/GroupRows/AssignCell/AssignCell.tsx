import { isUnsaved } from '../../../../cache/temporary-id.ts';
import { MoneyInput } from '../../../../components/MoneyInput/MoneyInput.tsx';
import type { RowProperties } from '../row-tools.ts';

export function AssignCell({ category, tools }: RowProperties) {
  return (
    <td className="assign-cell">
      <MoneyInput
        label={`Assigned to ${category.name}`}
        value={category.assigned}
        disabled={isUnsaved(category.id)}
        onCommit={(amount) => {
          tools.lineEdits.assign.mutate({ categoryId: category.id, amount });
        }}
      />
    </td>
  );
}
