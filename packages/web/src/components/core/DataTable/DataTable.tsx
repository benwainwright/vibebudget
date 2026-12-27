import { Table, type TableProps } from 'antd';
import { SPOKEN_HEAD, tableLabel } from './table-parts.tsx';

interface DataTableProperties<Row> extends TableProps<Row> {
  readonly label: string;
  readonly isHeadSpoken?: boolean;
}

export function DataTable<Row extends object>({
  label,
  isHeadSpoken = false,
  components,
  ...rest
}: Readonly<DataTableProperties<Row>>) {
  return (
    <Table<Row>
      pagination={false}
      {...rest}
      components={{
        ...components,
        ...tableLabel(label),
        ...(isHeadSpoken && { header: SPOKEN_HEAD }),
      }}
    />
  );
}
