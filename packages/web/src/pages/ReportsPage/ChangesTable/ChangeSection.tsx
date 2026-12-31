import type { ChangeGroup } from './changes.ts';
import { ChangeCells } from './ChangeCells.tsx';
import type { useChangesTable } from './useChangesTable.ts';

interface ChangeSectionProperties extends Pick<ReturnType<typeof useChangesTable>, 'open'> {
  readonly group: ChangeGroup;
}

export function ChangeSection({ group, open }: Readonly<ChangeSectionProperties>) {
  return (
    <tbody>
      <tr className="app-table-group">
        <th scope="rowgroup" colSpan={4}>
          {group.name}
        </th>
      </tr>
      {group.lines.map((line) => (
        <tr key={String(line.categoryId)} data-testid={`change-${line.name}`}>
          <th scope="row" style={{ overflowWrap: 'anywhere' }}>
            {line.name}
          </th>
          <ChangeCells
            of={line}
            press={{
              name: line.name,
              open: (when) => {
                open(line, when);
              },
            }}
          />
        </tr>
      ))}
    </tbody>
  );
}
