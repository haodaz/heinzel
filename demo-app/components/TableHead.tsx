export interface TableColumn {
  label: string;
  /** Right-aligned number column. */
  numeric?: boolean;
}

/** Header row of a data table: one column header per column, numbers right-aligned. */
export function TableHead({ columns }: Readonly<{ columns: readonly TableColumn[] }>) {
  return (
    <thead>
      <tr>
        {columns.map((column) => (
          <th key={column.label} scope="col" className={column.numeric ? "number" : undefined}>
            {column.label}
          </th>
        ))}
      </tr>
    </thead>
  );
}
