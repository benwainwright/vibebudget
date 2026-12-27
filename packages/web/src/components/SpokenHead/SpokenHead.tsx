import styles from './SpokenHead.module.css';

interface SpokenHeadProperties {
  readonly columns: readonly string[];
}

export function SpokenHead({ columns }: SpokenHeadProperties) {
  return (
    <thead className={styles['spokenHead']}>
      <tr>
        {columns.map((column) => (
          <th key={column} scope="col">
            {column}
          </th>
        ))}
      </tr>
    </thead>
  );
}
