import { Table, type TableProps } from 'antd';
import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { Loading } from '#src/components/core/Loading.tsx';
import { SortArrows } from '#src/components/core/SortArrows.tsx';
import styles from './DataTable.module.css';
import { SPOKEN_HEAD, buildTableLabel } from './table-parts.tsx';

interface DataTableProperties<Row> extends Omit<TableProps<Row>, 'loading' | 'locale' | 'columns'> {
  readonly label: string;
  readonly columns: NonNullable<TableProps<Row>['columns']>;
  readonly isHeadSpoken?: boolean;
  readonly isLoading?: boolean;
  readonly empty?: ReactNode;
}

const ARROWS = { ascend: 'up', descend: 'down', none: null } as const;

const sortIcon = ({ sortOrder }: { sortOrder?: 'ascend' | 'descend' | null }) => <SortArrows direction={ARROWS[sortOrder ?? 'none']} />;

export function DataTable<Row extends object>({
  label,
  columns,
  isHeadSpoken = false,
  isLoading = false,
  empty,
  components,
  className,
  ...rest
}: Readonly<DataTableProperties<Row>>) {
  return (
    <Table<Row>
      pagination={false}
      showSorterTooltip={false}
      {...rest}
      className={clsx(styles['dataTable'], className)}
      columns={columns.map((column) => ({ ...column, sortIcon }))}
      locale={{ emptyText: isLoading ? <Loading /> : empty }}
      components={{ ...components, ...buildTableLabel(label), ...(isHeadSpoken && { header: SPOKEN_HEAD }) }}
    />
  );
}
