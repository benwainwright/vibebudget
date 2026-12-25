import styles from './AssignCell.module.css';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { MoneyInput } from '#src/components/MoneyInput/MoneyInput.tsx';
import type { RowProperties } from '#src/pages/BudgetPage/GroupRows/row-tools.ts';

export function AssignCell({ category, tools }: RowProperties) {
  return (
    <td className={styles['assignCell']}>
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
